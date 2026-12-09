import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  SAAS_FLAT_PRICING_INR,
  SAAS_PLAN_PRICING_INR,
  type OnboardingInquiry,
  type PlatformBillingConfig,
  type SaasPayment,
  type Tenant,
} from '../../types/schema.js';
import {
  resolveSafeReturnUrl,
  resolveTrustedAppBaseUrl,
  sanitizePlainText,
  verifyCashfreeWebhookSignature,
} from '../../utils/securityHelpers.js';
import {
  computeSubscriptionCheckoutAmount,
  isTenantAccessBlocked,
} from '../../utils/tenant.js';
import { extractTimestampDate } from '../../utils/gymOperations.js';
import { writeAuditLog } from '../auditLog.js';
import {
  authenticateRequest,
  getAdminDb,
  type AuthenticatedUser,
} from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import { activateTenantSubscription } from '../payments/activateSubscription.js';
import {
  createCashfreeOrder,
  fetchCashfreeOrder,
  getCashfreeConfig,
  isCashfreeConfigured,
} from '../payments/cashfreeGateway.js';
import {
  generateUpiPayload,
  generateUpiQrCode,
  getDefaultPlatformUpiConfig,
  verifyUpiWebhookSignature,
  verifyUtrFormat,
} from '../payments/upiGateway.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from '../rateLimit.js';

export interface RouteContext {
  authHeader: string | string[] | undefined;
  inspectSessionId?: string | string[];
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  ip?: string;
}

export interface RawWebhookContext {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface BillingRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  rateLimitStore?: DistributedRateLimitStore;
  upiWebhookSecret?: string;
  cashfreeSecret?: string;
  cashfreeEnv?: 'sandbox' | 'production';
  cashfreeConfigured?: boolean;
  createCashfreeOrderFn?: typeof createCashfreeOrder;
  fetchCashfreeOrderFn?: typeof fetchCashfreeOrder;
  now?: () => Date;
}

export interface RouteResult {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const match = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === name.toLowerCase(),
  );
  if (!match || !match[1]) return '';
  return Array.isArray(match[1]) ? match[1][0] || '' : match[1];
}

async function resolveActor(
  authHeader: string | string[] | undefined,
  deps?: BillingRouteDeps,
): Promise<{ actor?: AuthenticatedUser; error?: RouteResult }> {
  try {
    const authFn = deps?.authenticate ?? authenticateRequest;
    const actor = await authFn(authHeader);
    return { actor };
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return {
      error: {
        status,
        body: { error: err instanceof Error ? err.message : 'Authentication required.' },
      },
    };
  }
}

async function loadPlatformBilling(db: Firestore): Promise<{
  upiVpa: string;
  upiPayeeName: string;
  enableManualUpi: boolean;
  enableCashfree: boolean;
}> {
  const defaults = getDefaultPlatformUpiConfig();
  try {
    const snap = await db.collection('platformConfig').doc('billing').get();
    if (snap.exists) {
      const data = snap.data() as Partial<PlatformBillingConfig> & {
        payeeName?: string;
        gatewayActive?: boolean;
      };
      return {
        upiVpa: data.upiVpa?.trim() || defaults.upiVpa,
        upiPayeeName: data.upiPayeeName?.trim() || data.payeeName?.trim() || defaults.payeeName,
        enableManualUpi: data.enableManualUpi ?? data.gatewayActive ?? true,
        enableCashfree: data.enableCashfree ?? isCashfreeConfigured(),
      };
    }
  } catch {
    // Fall back to environment defaults cleanly
  }

  return {
    upiVpa: defaults.upiVpa,
    upiPayeeName: defaults.payeeName,
    enableManualUpi: true,
    enableCashfree: isCashfreeConfigured(),
  };
}

function generateOrderId(prefix: string): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}_${Date.now()}_${suffix}`;
}

function getTargetTenantId(actor: AuthenticatedUser, bodyOrQueryTenant?: unknown): string | null {
  if (actor.role === 'super_admin' && typeof bodyOrQueryTenant === 'string' && bodyOrQueryTenant.trim()) {
    return bodyOrQueryTenant.trim();
  }
  return actor.tenantId;
}

const CreateUpiOrderSchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
});

export async function handleCreateUpiOrder(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'owner' && actor.role !== 'super_admin') {
    return { status: 403, body: { error: 'Only gym owners can initiate subscription payments.' } };
  }

  const parsed = CreateUpiOrderSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid subscription order request payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const targetTenantId = getTargetTenantId(actor, parsed.data.tenantId);

  if (!targetTenantId) {
    return { status: 400, body: { error: 'No gym workspace is linked to this account.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(targetTenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  if (actor.role !== 'super_admin' && tenant.ownerUid !== actor.uid) {
    return { status: 403, body: { error: 'You do not have billing permission for this gym.' } };
  }

  if (tenant.status === 'suspended') {
    return {
      status: 403,
      body: {
        error:
          'This gym account has been suspended by Fixia GMS Administration. Contact support@fixia.in.',
      },
    };
  }

  // Server computes exact flat no-GST price — ignores any client amount
  const { amountInr, paymentType } = computeSubscriptionCheckoutAmount(tenant);
  const billingCfg = await loadPlatformBilling(db);
  if (!billingCfg.enableManualUpi) {
    return { status: 503, body: { error: 'Manual UPI billing is currently disabled.' } };
  }

  const now = (deps?.now ?? (() => new Date()))();
  const isoNow = now.toISOString();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
  const orderId = generateOrderId('FIXUPI');
  const note =
    paymentType === 'onboarding_and_month_1'
      ? `Fixia GMS Setup ${tenant.name}`
      : `Fixia GMS Monthly ${tenant.name}`;

  const upiPayload = generateUpiPayload({
    vpa: billingCfg.upiVpa,
    payeeName: billingCfg.upiPayeeName,
    amount: amountInr,
    orderId,
    note,
  });
  const qrDataUrl = await generateUpiQrCode(upiPayload.upiLink);

  const paymentDoc: Omit<SaasPayment, 'id'> = {
    orderId,
    tenantId: targetTenantId,
    tenantName: tenant.name,
    ownerUid: tenant.ownerUid,
    ownerEmail: actor.email,
    paymentType,
    amountInr,
    gateway: 'manual_upi',
    status: 'pending_payment',
    utr: null,
    gatewayPaymentId: null,
    invoiceNo: `INV-${orderId}`,
    expiresAt,
    createdAt: isoNow,
  };

  await db.collection('saasPayments').doc(orderId).set({
    ...paymentDoc,
    createdAt: Timestamp.fromDate(now),
  });

  return {
    status: 201,
    body: {
      orderId,
      amountInr,
      paymentType,
      gstAmount: 0,
      vpa: billingCfg.upiVpa,
      payeeName: billingCfg.upiPayeeName,
      upiLink: upiPayload.upiLink,
      deepLinks: upiPayload.deepLinks,
      qrDataUrl,
      expiresAt,
    },
  };
}

const VerifyUtrSchema = z.object({
  orderId: z.string().min(3).max(80),
  utr: z.string().trim().min(6).max(32),
});

export async function handleVerifyUpiUtr(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'owner' && actor.role !== 'super_admin') {
    return { status: 403, body: { error: 'Only gym owners can submit payment UTRs.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const utrRate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.utrSubmit,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!utrRate.allowed) {
    return buildRateLimitExceededResponse(utrRate, 'Too many UTR verification attempts');
  }

  const parsed = VerifyUtrSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Please provide a valid orderId and 12-digit UTR.' } };
  }

  const cleanUtr = parsed.data.utr.trim();
  if (!verifyUtrFormat(cleanUtr)) {
    return {
      status: 400,
      body: { error: 'Invalid UTR format. Enter the exact 12-digit numeric UPI reference number.' },
    };
  }

  const isoNow = now.toISOString();
  const orderRef = db.collection('saasPayments').doc(parsed.data.orderId);
  const lockRef = db.collection('utrLocks').doc(`saas_${cleanUtr}`);

  const existingUtrSnap = await db
    .collection('saasPayments')
    .where('utr', '==', cleanUtr)
    .get();
  const legacyConflict = existingUtrSnap.docs.find((doc) => {
    const data = doc.data() as SaasPayment;
    return doc.id !== parsed.data.orderId && data.status !== 'rejected';
  });
  if (legacyConflict) {
    return {
      status: 409,
      body: {
        error:
          'This 12-digit UTR has already been used for another payment. Contact support@fixia.in if you need help.',
      },
    };
  }

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error('NOT_FOUND:Payment order not found.');
      }
      const order = orderSnap.data() as SaasPayment;
      if (
        actor.role !== 'super_admin' &&
        order.ownerUid !== actor.uid &&
        order.tenantId !== actor.tenantId
      ) {
        throw new Error('FORBIDDEN:You cannot submit a UTR for another gym order.');
      }

      if (order.status === 'paid') {
        return { alreadyPaid: true, utr: order.utr };
      }
      if (order.gateway && order.gateway !== 'manual_upi') {
        throw new Error('CONFLICT:UTR submission is only allowed for manual UPI orders.');
      }
      if (order.status !== 'pending_payment' && order.status !== 'rejected') {
        throw new Error(
          `CONFLICT:Order cannot accept a new UTR in status "${order.status}".`,
        );
      }
      if (order.expiresAt) {
        const expDate = extractTimestampDate(order.expiresAt);
        if (expDate && now.getTime() > expDate.getTime()) {
          throw new Error('CONFLICT:This payment order has expired. Please generate a fresh QR.');
        }
      }

      const tenantSnap = await tx.get(db.collection('tenants').doc(order.tenantId));
      if (tenantSnap.exists && (tenantSnap.data() as Tenant).status === 'suspended') {
        throw new Error('FORBIDDEN:Suspended gym accounts cannot submit UTR verifications.');
      }

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists) {
        const lockData = lockSnap.data() as { orderId?: string; paymentId?: string };
        const lockedOrderId = lockData.orderId || lockData.paymentId;
        if (lockedOrderId && lockedOrderId !== parsed.data.orderId) {
          const lockedOrderSnap = await tx.get(
            db.collection('saasPayments').doc(lockedOrderId),
          );
          const lockedStatus = (lockedOrderSnap.data() as SaasPayment | undefined)?.status;
          if (lockedOrderSnap.exists && lockedStatus !== 'rejected') {
            throw new Error(
              'CONFLICT:This 12-digit UTR has already been used for another payment. Contact support@fixia.in if you need help.',
            );
          }
        }
      }

      tx.set(lockRef, {
        orderId: parsed.data.orderId,
        paymentId: parsed.data.orderId,
        utr: cleanUtr,
        tenantId: order.tenantId,
        lockedByUid: actor.uid,
        status: 'pending_verification',
        amountInr: order.amountInr,
        lockedAt: Timestamp.fromDate(now),
        createdAt: isoNow,
      });
      tx.update(orderRef, {
        utr: cleanUtr,
        status: 'pending_verification',
        rejectionReason: null,
        submittedByUid: actor.uid,
        submittedAt: isoNow,
      });

      return { alreadyPaid: false, utr: cleanUtr };
    });

    if (txResult.alreadyPaid) {
      return {
        status: 200,
        body: { orderId: parsed.data.orderId, status: 'paid', utr: txResult.utr },
      };
    }

    return {
      status: 200,
      body: {
        orderId: parsed.data.orderId,
        status: 'pending_verification',
        utr: cleanUtr,
        message: 'UTR received. Your payment is queued for quick verification.',
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to submit UTR.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

export async function handleUpiWebhook(
  ctx: RawWebhookContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const secret = deps?.upiWebhookSecret ?? process.env.UPI_GATEWAY_SECRET?.trim() ?? '';
  const signature = headerValue(ctx.headers, 'x-gateway-signature');

  if (!secret || !verifyUpiWebhookSignature(ctx.rawBody, signature, secret)) {
    return { status: 401, body: { error: 'Invalid UPI gateway webhook signature.' } };
  }

  let payload: {
    orderId?: string;
    status?: string;
    txStatus?: string;
    utr?: string;
    gatewayPaymentRef?: string;
    amount?: number | string;
    data?: { orderId?: string; status?: string; utr?: string; amount?: number | string };
  };

  try {
    payload = JSON.parse(ctx.rawBody);
  } catch {
    return { status: 400, body: { error: 'Malformed webhook JSON payload.' } };
  }

  const orderId = (payload.orderId || payload.data?.orderId || '').trim();
  const txStatus = (payload.status || payload.txStatus || payload.data?.status || '').toUpperCase();
  const rawGatewayRef = (payload.utr || payload.gatewayPaymentRef || payload.data?.utr || '').trim();
  const webhookAmount = payload.amount ?? payload.data?.amount;

  if (!orderId) {
    return { status: 400, body: { error: 'Missing orderId in webhook payload.' } };
  }

  if (!['SUCCESS', 'COMPLETED', 'PAID'].includes(txStatus)) {
    return { status: 200, body: { ok: true, ignored: true, status: txStatus } };
  }

  const db = deps?.db ?? getAdminDb();
  const orderSnap = await db.collection('saasPayments').doc(orderId).get();
  if (!orderSnap.exists) {
    return { status: 404, body: { error: 'Payment order not found.' } };
  }

  const order = orderSnap.data() as SaasPayment;
  if (webhookAmount !== undefined) {
    const parsedAmount =
      typeof webhookAmount === 'number'
        ? webhookAmount
        : typeof webhookAmount === 'string' && webhookAmount.trim() !== ''
          ? Number(webhookAmount)
          : NaN;
    if (!Number.isFinite(parsedAmount) || Math.abs(parsedAmount - Number(order.amountInr)) > 0.01) {
      return { status: 400, body: { error: 'Webhook amount does not match order amount.' } };
    }
  }

  const gatewayRef = rawGatewayRef || order.utr || orderId;

  try {
    const result = await activateTenantSubscription({
      db,
      orderId,
      gatewayPaymentRef: gatewayRef,
      verifiedBy: 'webhook:upi_micro_gateway',
      now: deps?.now?.(),
    });
    return { status: 200, body: { ok: true, ...result } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Activation rejected.';
    if (msg.toLowerCase().includes('suspended')) {
      return { status: 403, body: { error: msg } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const BillingStatusQuerySchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
});

export async function handleBillingStatus(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const rawQueryTenant = Array.isArray(ctx.query?.tenantId)
    ? ctx.query?.tenantId[0]
    : ctx.query?.tenantId;
  const parsedQuery = BillingStatusQuerySchema.safeParse({
    tenantId: rawQueryTenant?.trim() || undefined,
  });
  if (!parsedQuery.success) {
    return { status: 400, body: { error: 'Invalid tenantId query parameter.' } };
  }

  const targetTenantId = getTargetTenantId(actor, parsedQuery.data.tenantId);
  if (!targetTenantId) {
    return { status: 400, body: { error: 'No gym workspace linked to account.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantSnap = await db.collection('tenants').doc(targetTenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  if (
    actor.role !== 'super_admin' &&
    !(actor.role === 'owner' && tenant.ownerUid === actor.uid)
  ) {
    return { status: 403, body: { error: 'Billing status is restricted to the gym owner.' } };
  }

  const [billingCfg, paymentsSnap] = await Promise.all([
    loadPlatformBilling(db),
    db.collection('saasPayments').where('tenantId', '==', targetTenantId).get(),
  ]);

  const payments = paymentsSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<SaasPayment, 'id'>) }))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 25);

  const checkout = computeSubscriptionCheckoutAmount(tenant);
  const access = isTenantAccessBlocked(tenant);

  return {
    status: 200,
    body: {
      tenantId: targetTenantId,
      tenantName: tenant.name,
      subscriptionStatus: tenant.subscriptionStatus ?? (tenant.onboardingFeePaid ? 'active' : 'trialing'),
      onboardingFeePaid: Boolean(tenant.onboardingFeePaid),
      trialEndsAt: tenant.trialEndsAt ?? null,
      currentPeriodEnd: tenant.currentPeriodEnd ?? null,
      nextPayment: checkout,
      pricing: SAAS_PLAN_PRICING_INR,
      flatPricing: SAAS_FLAT_PRICING_INR,
      accessBlocked: access.blocked,
      blockReason: access.reason,
      upiConfig: {
        upiVpa: billingCfg.upiVpa,
        payeeName: billingCfg.upiPayeeName,
        enableManualUpi: billingCfg.enableManualUpi,
      },
      cashfreeConfigured: deps?.cashfreeConfigured ?? (billingCfg.enableCashfree && isCashfreeConfigured()),
      payments,
    },
  };
}

const CreateCashfreeOrderSchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
  returnUrl: z.string().trim().max(500).optional(),
  returnOrigin: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(30).optional(),
});

export async function handleCreateCashfreeOrder(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'owner' && actor.role !== 'super_admin') {
    return { status: 403, body: { error: 'Only gym owners can create subscription orders.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const billingCfg = await loadPlatformBilling(db);
  const cashfreeEnabled =
    deps?.cashfreeConfigured ?? (billingCfg.enableCashfree && isCashfreeConfigured());
  if (!cashfreeEnabled) {
    return {
      status: 503,
      body: { error: 'Instant card/netbanking gateway is not configured yet. Please use UPI QR checkout.' },
    };
  }

  const parsed = CreateCashfreeOrderSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid Cashfree checkout request payload.' } };
  }
  const bodyObj = parsed.data;

  const targetTenantId = getTargetTenantId(actor, bodyObj.tenantId);
  if (!targetTenantId) {
    return { status: 400, body: { error: 'No gym workspace linked to account.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(targetTenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  if (actor.role !== 'super_admin' && tenant.ownerUid !== actor.uid) {
    return { status: 403, body: { error: 'Access denied.' } };
  }
  if (tenant.status === 'suspended') {
    return { status: 403, body: { error: 'Suspended gym accounts cannot initiate payment.' } };
  }

  const { amountInr, paymentType } = computeSubscriptionCheckoutAmount(tenant);
  const orderId = generateOrderId('FIXCF');
  const trustedBaseUrl = resolveTrustedAppBaseUrl();
  const returnUrl = resolveSafeReturnUrl(
    bodyObj.returnUrl,
    trustedBaseUrl,
    `/owner/subscription?cf_order_id=${orderId}`,
  );
  const notifyUrl = `${trustedBaseUrl}/api/webhooks/cashfree`;

  const createFn = deps?.createCashfreeOrderFn ?? createCashfreeOrder;
  const cfOrder = await createFn({
    orderId,
    orderAmount: amountInr,
    customerId: actor.uid,
    customerEmail: actor.email,
    customerPhone: bodyObj.phone || tenant.phone || '9999999999',
    customerName: actor.name || tenant.name,
    returnUrl,
    notifyUrl,
    orderNote:
      paymentType === 'onboarding_and_month_1'
        ? `Fixia GMS Onboarding + Month 1 (${tenant.name})`
        : `Fixia GMS Monthly Renewal (${tenant.name})`,
  });

  const cfNow = (deps?.now ?? (() => new Date()))();
  const isoNow = cfNow.toISOString();
  const paymentDoc: Omit<SaasPayment, 'id'> = {
    orderId,
    tenantId: targetTenantId,
    tenantName: tenant.name,
    ownerUid: tenant.ownerUid,
    ownerEmail: actor.email,
    paymentType,
    amountInr,
    gateway: 'cashfree',
    status: 'pending_payment',
    paymentSessionId: cfOrder.paymentSessionId,
    gatewayPaymentId: cfOrder.cfOrderId || null,
    invoiceNo: `INV-${orderId}`,
    createdAt: isoNow,
  };
  await db.collection('saasPayments').doc(orderId).set({
    ...paymentDoc,
    createdAt: Timestamp.fromDate(cfNow),
  });

  const cfCfg = getCashfreeConfig();
  return {
    status: 201,
    body: {
      orderId,
      paymentSessionId: cfOrder.paymentSessionId,
      amountInr,
      paymentType,
      env: deps?.cashfreeEnv ?? cfCfg.env,
    },
  };
}

const CashfreeVerifySchema = z.object({
  orderId: z.string().trim().min(3).max(80),
});

export async function handleCashfreeVerify(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = CashfreeVerifySchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'orderId is required.' } };
  }
  const orderId = parsed.data.orderId;

  const db = deps?.db ?? getAdminDb();
  const orderSnap = await db.collection('saasPayments').doc(orderId).get();
  if (!orderSnap.exists) {
    return { status: 404, body: { error: 'Payment order not found.' } };
  }

  const order = orderSnap.data() as SaasPayment;
  if (
    actor.role !== 'super_admin' &&
    !(actor.role === 'owner' && (order.ownerUid === actor.uid || order.tenantId === actor.tenantId))
  ) {
    return { status: 403, body: { error: 'Only the gym owner can verify subscription orders.' } };
  }

  if (order.status === 'paid') {
    return { status: 200, body: { ok: true, status: 'paid', orderId } };
  }
  if (order.gateway && order.gateway !== 'cashfree') {
    return { status: 409, body: { error: 'Order is not a Cashfree payment order.' } };
  }
  if (order.status === 'rejected' || order.status === 'refunded') {
    return { status: 409, body: { error: `Order cannot be verified in status "${order.status}".` } };
  }

  const fetchFn = deps?.fetchCashfreeOrderFn ?? fetchCashfreeOrder;
  const cfStatus = await fetchFn(orderId);

  if (cfStatus.orderStatus !== 'PAID') {
    return {
      status: 200,
      body: { ok: false, status: cfStatus.orderStatus.toLowerCase(), orderId },
    };
  }

  if (
    !Number.isFinite(Number(cfStatus.orderAmount)) ||
    Math.abs(Number(cfStatus.orderAmount) - Number(order.amountInr)) > 0.01
  ) {
    return { status: 400, body: { error: 'Paid amount mismatch detected.' } };
  }

  const result = await activateTenantSubscription({
    db,
    orderId,
    gatewayPaymentRef: cfStatus.cfOrderId || orderId,
    verifiedBy: 'cashfree:verify_poll',
    now: deps?.now?.(),
  });

  return { status: 200, body: { ok: true, status: 'paid', ...result } };
}

export async function handleCashfreeWebhook(
  ctx: RawWebhookContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const secret = deps?.cashfreeSecret ?? getCashfreeConfig().secretKey;
  const timestamp = headerValue(ctx.headers, 'x-webhook-timestamp');
  const signature = headerValue(ctx.headers, 'x-webhook-signature');

  if (!secret || !verifyCashfreeWebhookSignature(timestamp, ctx.rawBody, signature, secret)) {
    return { status: 401, body: { error: 'Invalid Cashfree webhook signature.' } };
  }

  let payload: {
    type?: string;
    data?: {
      order?: { order_id?: string; order_amount?: number | string };
      payment?: { payment_status?: string; cf_payment_id?: string | number };
      refund?: { order_id?: string; refund_status?: string; cf_refund_id?: string | number };
    };
  };

  try {
    payload = JSON.parse(ctx.rawBody);
  } catch {
    return { status: 400, body: { error: 'Invalid JSON payload.' } };
  }

  const orderId = (payload.data?.order?.order_id || payload.data?.refund?.order_id || '').trim();
  const paymentStatus = (payload.data?.payment?.payment_status || '').toUpperCase();
  const refundStatus = (payload.data?.refund?.refund_status || '').toUpperCase();
  const orderAmount = payload.data?.order?.order_amount;
  const cfPaymentId = String(payload.data?.payment?.cf_payment_id || orderId);

  if (!orderId) {
    return { status: 400, body: { error: 'Missing order_id in Cashfree webhook.' } };
  }

  const db = deps?.db ?? getAdminDb();

  const isConfirmedRefundWebhook = refundStatus === 'SUCCESS';

  if (isConfirmedRefundWebhook) {
    await db.runTransaction(async (tx) => {
      const orderRef = db.collection('saasPayments').doc(orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) return;
      const ord = orderSnap.data() as SaasPayment;
      if (ord.status !== 'paid') return;

      const tenantRef = ord.tenantId ? db.collection('tenants').doc(ord.tenantId) : null;
      const tenantSnap = tenantRef ? await tx.get(tenantRef) : null;

      tx.update(orderRef, {
        status: 'refunded',
        verifiedAt: (deps?.now ?? (() => new Date()))().toISOString(),
      });

      if (tenantRef && tenantSnap?.exists) {
        const tenantData = tenantSnap.data() as Tenant;
        const lastPaidMs = extractTimestampDate(tenantData.lastPaymentAt)?.getTime() ?? 0;
        const orderPaidMs =
          extractTimestampDate(ord.verifiedAt ?? ord.createdAt)?.getTime() ?? 0;
        if (!lastPaidMs || (orderPaidMs > 0 && lastPaidMs <= orderPaidMs)) {
          tx.update(tenantRef, {
            subscriptionStatus: 'expired',
            ...(ord.paymentType === 'onboarding_and_month_1' ? { onboardingFeePaid: false } : {}),
          });
        }
      }
    });
    return { status: 200, body: { ok: true, refunded: true, orderId } };
  }

  if (paymentStatus !== 'SUCCESS' && payload.type !== 'PAYMENT_SUCCESS_WEBHOOK') {
    return { status: 200, body: { ok: true, ignored: true, paymentStatus, refundStatus } };
  }

  const orderSnap = await db.collection('saasPayments').doc(orderId).get();
  if (!orderSnap.exists) {
    return { status: 404, body: { error: 'Order not found.' } };
  }

  const order = orderSnap.data() as SaasPayment;
  if (orderAmount !== undefined) {
    const parsedAmount =
      typeof orderAmount === 'number'
        ? orderAmount
        : typeof orderAmount === 'string' && orderAmount.trim() !== ''
          ? Number(orderAmount)
          : NaN;
    if (!Number.isFinite(parsedAmount) || Math.abs(parsedAmount - Number(order.amountInr)) > 0.01) {
      return { status: 400, body: { error: 'Webhook amount mismatch.' } };
    }
  }

  try {
    const result = await activateTenantSubscription({
      db,
      orderId,
      gatewayPaymentRef: cfPaymentId,
      verifiedBy: 'webhook:cashfree',
      now: deps?.now?.(),
    });
    return { status: 200, body: { ok: true, ...result } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Activation rejected.';
    if (msg.toLowerCase().includes('suspended')) {
      return { status: 403, body: { error: msg } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const ReviewUtrSchema = z.object({
  orderId: z.string().min(3).max(80),
  decision: z.enum(['approve', 'reject']),
  rejectionReason: z.string().max(240).optional(),
});

export async function handleSuperAdminReviewUtr(
  ctx: RouteContext,
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (actor.role !== 'super_admin') {
    return {
      status: 403,
      body: { error: 'Only platform administrators can approve or reject SaaS payments.' },
    };
  }

  const parsed = ReviewUtrSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid review request payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const orderRef = db.collection('saasPayments').doc(parsed.data.orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) {
    return { status: 404, body: { error: 'SaaS payment order not found.' } };
  }

  const order = orderSnap.data() as SaasPayment;

  const reviewNow = (deps?.now ?? (() => new Date()))();
  if (parsed.data.decision === 'approve') {
    if (order.gateway === 'manual_upi' && !order.utr) {
      return { status: 400, body: { error: 'Manual UPI order has no 12-digit UTR submitted yet.' } };
    }
    try {
      const result = await activateTenantSubscription({
        db,
        orderId: parsed.data.orderId,
        gatewayPaymentRef: order.utr || parsed.data.orderId,
        verifiedBy: actor.uid,
        verifiedByEmail: actor.email,
        verifiedByName: actor.name ?? actor.email,
        now: reviewNow,
      });
      if (!result.alreadyPaid) {
        await writeAuditLog(
          {
            actorUid: actor.uid,
            actorEmail: actor.email,
            actorRole: actor.role,
            action: 'SAAS_UTR_APPROVED',
            targetTenantId: order.tenantId,
            targetEntityId: parsed.data.orderId,
            details: {
              utr: order.utr ?? null,
              amountInr: result.amountInr,
              verifiedBy: actor.uid,
              verifiedByEmail: actor.email,
              verifiedAt: result.verifiedAt ?? reviewNow.toISOString(),
            },
            ip: ctx.ip ?? null,
          },
          { db, now: reviewNow },
        );
      }
      return { status: 200, body: { ok: true, decision: 'approve', ...result } };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cannot activate payment.';
      const lower = msg.toLowerCase();
      return {
        status: lower.includes('suspended') ? 403 : lower.includes('already been used') ? 409 : 400,
        body: { error: msg },
      };
    }
  }

  const isoNow = reviewNow.toISOString();
  const reason =
    sanitizePlainText(parsed.data.rejectionReason || '', 240) ||
    'UTR not matched in bank statement.';
  try {
    const rejectResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        throw new Error('NOT_FOUND:SaaS payment order not found.');
      }
      const liveOrder = snap.data() as SaasPayment;
      if (liveOrder.status === 'paid') {
        throw new Error('CONFLICT:Paid orders cannot be marked rejected.');
      }
      if (liveOrder.status === 'rejected') {
        return {
          alreadyRejected: true,
          utr: liveOrder.utr ?? null,
          amountInr: Number(liveOrder.amountInr) || 0,
          rejectionReason: liveOrder.rejectionReason ?? reason,
        };
      }

      const candidateUtr = liveOrder.utr?.trim() || null;
      const lockRef = candidateUtr ? db.collection('utrLocks').doc(`saas_${candidateUtr}`) : null;
      const lockSnap = lockRef ? await tx.get(lockRef) : null;
      const prevLock = lockSnap?.exists ? (lockSnap.data() as Record<string, unknown>) : undefined;

      tx.update(orderRef, {
        status: 'rejected',
        verifiedBy: actor.uid,
        verifiedByEmail: actor.email,
        verifiedByName: actor.name ?? actor.email,
        verifiedAmount: Number(liveOrder.amountInr) || 0,
        rejectionReason: reason,
        paidAt: null,
        verifiedAt: isoNow,
      });

      if (lockRef && candidateUtr) {
        tx.set(lockRef, {
          orderId: parsed.data.orderId,
          paymentId: parsed.data.orderId,
          utr: candidateUtr,
          tenantId: liveOrder.tenantId,
          lockedByUid:
            (typeof prevLock?.lockedByUid === 'string' && prevLock.lockedByUid) ||
            liveOrder.submittedByUid ||
            actor.uid,
          status: 'rejected',
          amountInr: Number(liveOrder.amountInr) || 0,
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedAt: isoNow,
          rejectionReason: reason,
          createdAt: (typeof prevLock?.createdAt === 'string' && prevLock.createdAt) || isoNow,
        });
      }

      return {
        alreadyRejected: false,
        utr: candidateUtr,
        amountInr: Number(liveOrder.amountInr) || 0,
        rejectionReason: reason,
      };
    });

    if (!rejectResult.alreadyRejected) {
      await writeAuditLog(
        {
          actorUid: actor.uid,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: 'SAAS_UTR_REJECTED',
          targetTenantId: order.tenantId,
          targetEntityId: parsed.data.orderId,
          details: {
            utr: rejectResult.utr,
            amountInr: rejectResult.amountInr,
            verifiedBy: actor.uid,
            verifiedByEmail: actor.email,
            verifiedAt: isoNow,
            rejectionReason: rejectResult.rejectionReason,
          },
          ip: ctx.ip ?? null,
        },
        { db, now: reviewNow },
      );
    }

    return {
      status: 200,
      body: {
        ok: true,
        decision: 'reject',
        orderId: parsed.data.orderId,
        alreadyRejected: rejectResult.alreadyRejected,
        rejectionReason: rejectResult.rejectionReason,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reject order.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const PublicContactSchema = z.object({
  ownerName: z.string().trim().min(2).max(100).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  gymName: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional(),
  phone: z.string().trim().min(7).max(24),
  email: z.string().trim().email().max(160),
  memberScale: z.string().trim().max(60).optional(),
  memberCountRange: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(1000).optional(),
  message: z.string().trim().max(1000).optional(),
});

export async function handlePublicContactSubmit(
  ctx: { body: unknown; ip?: string },
  deps?: BillingRouteDeps,
): Promise<RouteResult> {
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const clientIp = ctx.ip || 'unknown';

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.leadCapture,
    ip: clientIp,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many submissions');
  }

  const parsed = PublicContactSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: 'Please complete all required fields with a valid email and phone number.' },
    };
  }

  const data = parsed.data;
  const ownerName = sanitizePlainText(data.ownerName || data.name || '', 100);
  if (ownerName.length < 2) {
    return { status: 400, body: { error: 'Please provide your name.' } };
  }

  const isoNow = now.toISOString();
  const inquiryId = generateOrderId('INQ');
  const cleanCity = sanitizePlainText(data.city || '', 80);
  const cleanNotes = sanitizePlainText(data.notes || data.message || '', 900);
  const noteParts = [
    cleanCity ? `City: ${cleanCity}` : null,
    cleanNotes || null,
  ].filter(Boolean);

  const inquiry: Omit<OnboardingInquiry, 'id'> = {
    gymName: sanitizePlainText(data.gymName, 120),
    ownerName,
    city: cleanCity,
    email: data.email.trim().toLowerCase(),
    phone: sanitizePlainText(data.phone, 24),
    memberScale: sanitizePlainText(data.memberScale || data.memberCountRange || '1-100', 60),
    notes: noteParts.join(' | ') || null,
    status: 'new',
    createdAt: isoNow,
  };

  await db.collection('onboardingInquiries').doc(inquiryId).set({
    ...inquiry,
    createdAt: Timestamp.fromDate(now),
  });

  return {
    status: 201,
    body: {
      ok: true,
      inquiryId,
      message: 'Inquiry submitted. Our onboarding team will contact you shortly.',
    },
  };
}
