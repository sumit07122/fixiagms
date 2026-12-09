import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type {
  Attendance,
  ClassBooking,
  ClassWaitlist,
  GymClass,
  Member,
  Payment,
  Plan,
  StoreItem,
  StoreOrder,
  Tenant,
  TrainerInvite,
  UserGymMembership,
  UserProfile,
} from '../../types/schema.js';
import { generateStoreOrderCode } from '../../utils/storeNutrition.js';
import { buildPaymentTaxSnapshot } from '../../utils/billing.js';
import {
  buildCheckInNotificationMessage,
  buildCheckOutConfirmationMessage,
  calculateDistanceMeters,
  clampGeofenceRadius,
  computeSessionDurationMinutes,
  evaluateGeofenceTransition,
} from '../../utils/geofenceAttendance.js';
import {
  shiftExpiryByFreezeDays,
} from '../../utils/gstReports.js';
import {
  calculateRenewalExpiryDate,
  computeMemberValidity,
  formatLocalDateIso,
  generateInvoiceNumber,
} from '../../utils/gymOperations.js';
import {
  sanitizePlainText,
  verifyConstantTimeSecret,
} from '../../utils/securityHelpers.js';
import {
  hasProFeatureAccess,
  isTenantAccessBlocked,
  resolveRolePermissions,
} from '../../utils/tenant.js';
import { writeAuditLog } from '../auditLog.js';
import {
  authenticateRequest,
  getAdminDb,
  verifyRequestTokenOnly,
  type AuthenticatedUser,
} from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import {
  generateUpiPayload,
  generateUpiQrCode,
  verifyUtrFormat,
} from '../payments/upiGateway.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from '../rateLimit.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface OperationsRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  verifyTokenOnly?: (
    authHeader: string | string[] | undefined,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  rateLimitStore?: DistributedRateLimitStore;
  now?: () => Date;
}

function tenantSub(db: Firestore, tenantId: string, subcollection: string) {
  return db.collection('tenants').doc(tenantId).collection(subcollection);
}

async function txGetQueryDocs(
  tx: { get: (q: unknown) => Promise<{ docs?: Array<{ id: string; data: () => Record<string, unknown> }> }> },
  q: { get: () => Promise<{ docs: Array<{ id: string; data: () => Record<string, unknown> }> }> },
) {
  try {
    const snap = await tx.get(q);
    if (Array.isArray(snap?.docs)) return snap.docs;
  } catch {
    // Fallback for in-memory test mocks whose tx.get only handles DocumentReference
  }
  return (await q.get()).docs;
}

async function resolveActor(
  authHeader: string | string[] | undefined,
  deps?: OperationsRouteDeps,
): Promise<{ actor?: AuthenticatedUser; error?: RouteResult }> {
  try {
    const fn = deps?.authenticate ?? authenticateRequest;
    const actor = await fn(authHeader);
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

async function resolveMemberForActor(
  db: Firestore,
  actor: AuthenticatedUser,
  tenantId: string,
): Promise<(Member & { id: string }) | null> {
  const membersCol = tenantSub(db, tenantId, 'members');
  if (actor.memberId) {
    const snap = await membersCol.doc(actor.memberId).get();
    if (snap.exists) {
      return { ...(snap.data() as Member), id: snap.id };
    }
  }
  const byUidSnap = await membersCol.where('uid', '==', actor.uid).limit(1).get();
  if (!byUidSnap.empty) {
    const doc = byUidSnap.docs[0]!;
    return { ...(doc.data() as Member), id: doc.id };
  }
  return null;
}

const CreateMemberOrderSchema = z.object({
  planId: z.string().trim().min(2).max(80),
});

export async function handleMemberUpiCreateOrder(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member gym workspace access required.' } };
  }

  const parsed = CreateMemberOrderSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid membership planId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  const access = isTenantAccessBlocked(tenant, now);
  if (access.blocked) {
    return {
      status: 403,
      body: {
        error: 'Online member checkout is unavailable because this gym subscription is paused.',
      },
    };
  }

  const gymVpa = tenant.gymUpiVpa?.trim();
  if (!gymVpa || !gymVpa.includes('@')) {
    return {
      status: 400,
      body: {
        error: 'Your gym has not set up direct UPI collection yet. Please pay at the front desk.',
      },
    };
  }

  const [planSnap, member] = await Promise.all([
    tenantSub(db, actor.tenantId, 'plans').doc(parsed.data.planId).get(),
    resolveMemberForActor(db, actor, actor.tenantId),
  ]);

  if (!planSnap.exists) {
    return { status: 404, body: { error: 'Selected membership plan not found.' } };
  }

  const plan = planSnap.data() as Plan;
  if (plan.isActive === false) {
    return { status: 400, body: { error: 'This membership plan is not active.' } };
  }
  if (!Number.isFinite(plan.price) || plan.price <= 0) {
    return {
      status: 400,
      body: { error: 'Online UPI checkout is available only for paid membership plans.' },
    };
  }

  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const orderId = `MEMUPI_${now.getTime()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const payeeName = tenant.gymPayeeName?.trim() || tenant.name;
  const taxSnapshot = buildPaymentTaxSnapshot(plan.price, tenant);
  const upiPayload = generateUpiPayload({
    vpa: gymVpa,
    payeeName,
    amount: plan.price,
    orderId,
    note: `${tenant.name} ${plan.name}`,
  });
  const qrDataUrl = await generateUpiQrCode(upiPayload.upiLink);

  const paymentDoc: Omit<Payment, 'id'> = {
    tenantId: actor.tenantId,
    memberId: member.id,
    memberName: member.name,
    planId: planSnap.id,
    planName: plan.name,
    amount: plan.price,
    currency: tenant.currency || 'INR',
    method: 'UPI',
    status: 'pending',
    invoiceNo: generateInvoiceNumber(now),
    taxLabel: taxSnapshot.taxLabel,
    taxNumber: taxSnapshot.taxNumber,
    taxRate: taxSnapshot.taxRate,
    subtotal: taxSnapshot.subtotal,
    taxAmount: taxSnapshot.taxAmount,
    gateway: 'manual_upi',
    gatewayOrderId: orderId,
    gatewayPaymentId: null,
    createdAt: Timestamp.fromDate(now) as unknown as string,
  };

  await tenantSub(db, actor.tenantId, 'payments').doc(orderId).set(paymentDoc);

  return {
    status: 201,
    body: {
      orderId,
      planName: plan.name,
      durationDays: plan.durationDays,
      amountInr: plan.price,
      vpa: gymVpa,
      payeeName,
      upiLink: upiPayload.upiLink,
      deepLinks: upiPayload.deepLinks,
      qrDataUrl,
    },
  };
}

const MemberVerifyUtrSchema = z.object({
  orderId: z.string().trim().min(3).max(80),
  utr: z.string().trim().min(6).max(32),
});

export async function handleMemberUpiVerifyUtr(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member access required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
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
    return buildRateLimitExceededResponse(utrRate, 'Too many UTR submission attempts');
  }

  const parsed = MemberVerifyUtrSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Order ID and 12-digit UTR are required.' } };
  }

  const cleanUtr = parsed.data.utr.trim();
  if (!verifyUtrFormat(cleanUtr)) {
    return { status: 400, body: { error: 'Please enter an exact 12-digit numeric UTR number.' } };
  }

  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Linked member profile not found.' } };
  }

  const paymentsCol = tenantSub(db, tenantId, 'payments');
  const paymentRef = paymentsCol.doc(parsed.data.orderId);
  const lockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);

  // Pre-check existing payments inside tenant (catches legacy rows without lock doc)
  const dupSnap = await paymentsCol.where('gatewayPaymentId', '==', cleanUtr).get();
  const legacyConflict = dupSnap.docs.find(
    (doc) => doc.id !== parsed.data.orderId && (doc.data() as Payment).status !== 'rejected',
  );
  if (legacyConflict) {
    return {
      status: 409,
      body: { error: 'This 12-digit UTR has already been used inside this gym.' },
    };
  }

  try {
    const result = await db.runTransaction(async (tx) => {
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists) {
        throw new Error('NOT_FOUND:Payment order not found.');
      }

      const payment = paymentSnap.data() as Payment;
      if (payment.tenantId !== tenantId || payment.memberId !== member.id) {
        throw new Error('FORBIDDEN:You do not own this payment order.');
      }

      if (payment.status === 'paid') {
        return { alreadyPaid: true };
      }
      if (payment.status !== 'pending' && payment.status !== 'rejected') {
        throw new Error(
          `CONFLICT:Order cannot accept a new UTR while status is "${payment.status}".`,
        );
      }

      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists) {
        const lockData = lockSnap.data() as {
          paymentId?: string;
          orderId?: string;
          orderType?: string;
        };
        if (lockData.orderId && !lockData.paymentId) {
          throw new Error(
            'CONFLICT:This 12-digit UTR has already been used for a store order inside this gym.',
          );
        }
        if (lockData.paymentId && lockData.paymentId !== parsed.data.orderId) {
          const lockedPaySnap = await tx.get(paymentsCol.doc(lockData.paymentId));
          const lockedStatus = (lockedPaySnap.data() as Payment | undefined)?.status;
          if (lockedPaySnap.exists && lockedStatus !== 'rejected') {
            throw new Error(
              'CONFLICT:This 12-digit UTR has already been used inside this gym.',
            );
          }
        }
      }

      tx.set(lockRef, {
        tenantId,
        paymentId: parsed.data.orderId,
        utr: cleanUtr,
        lockedByUid: actor.uid,
        status: 'pending_verification',
        amount: payment.amount,
        lockedAt: Timestamp.fromDate(now),
        createdAt: now.toISOString(),
      });
      tx.update(paymentRef, {
        gatewayPaymentId: cleanUtr,
        status: 'pending_verification',
        rejectionReason: null,
      });
      return { alreadyPaid: false };
    });

    if (result.alreadyPaid) {
      return { status: 200, body: { orderId: parsed.data.orderId, status: 'paid' } };
    }

    return {
      status: 200,
      body: {
        orderId: parsed.data.orderId,
        status: 'pending_verification',
        utr: cleanUtr,
        message: 'Payment reference submitted to your gym front desk for approval.',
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

const OwnerReviewMemberPaymentSchema = z.object({
  paymentId: z.string().trim().min(3).max(80),
  decision: z.enum(['approve', 'reject']),
  rejectionReason: z.string().trim().max(240).optional(),
});

export async function handleOwnerReviewMemberPayment(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (
    (actor.role !== 'owner' && actor.role !== 'manager' && actor.role !== 'super_admin') ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym owners or managers can approve member payments.' } };
  }

  const parsed = OwnerReviewMemberPaymentSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid payment review request.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const todayIso = formatLocalDateIso(now);
  const isoNow = now.toISOString();

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const tenantSnap = await tx.get(db.collection('tenants').doc(tenantId));
      if (!tenantSnap.exists) {
        throw new Error('NOT_FOUND:Gym workspace not found.');
      }
      const tenant = tenantSnap.data() as Tenant;
      if (isTenantAccessBlocked(tenant, now).blocked) {
        throw new Error(
          'FORBIDDEN:Gym account is suspended or billing-expired. Renew Fixia GMS first.',
        );
      }

      const payRef = tenantSub(db, tenantId, 'payments').doc(parsed.data.paymentId);
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists) {
        throw new Error('NOT_FOUND:Payment record not found.');
      }
      const payment = paySnap.data() as Payment;
      if (actor.role !== 'super_admin' && payment.tenantId !== tenantId) {
        throw new Error('FORBIDDEN:Payment does not belong to your gym.');
      }

      // Strictly idempotent handling for repeat approve or repeat reject requests
      if (parsed.data.decision === 'approve' && payment.status === 'paid') {
        return {
          alreadyPaid: true,
          alreadyRejected: false,
          alreadyReviewed: true,
          decision: 'approve' as const,
          amount: Number(payment.amount) || 0,
          verifiedAt: payment.verifiedAt ?? null,
          utr: payment.gatewayPaymentId ?? null,
        };
      }
      if (parsed.data.decision === 'reject' && payment.status === 'rejected') {
        return {
          alreadyPaid: false,
          alreadyRejected: true,
          alreadyReviewed: true,
          decision: 'reject' as const,
          amount: Number(payment.amount) || 0,
          verifiedAt: payment.verifiedAt ?? null,
          rejectionReason: payment.rejectionReason ?? null,
          utr: payment.gatewayPaymentId ?? null,
        };
      }
      if (parsed.data.decision === 'reject' && payment.status === 'paid') {
        throw new Error('CONFLICT:Already paid transactions cannot be marked rejected.');
      }
      if (payment.status !== 'pending_verification') {
        throw new Error(
          `CONFLICT:Payment must have a submitted UTR awaiting verification before ${parsed.data.decision}.`,
        );
      }

      const cleanUtr = payment.gatewayPaymentId?.trim() || null;
      const lockRef = cleanUtr ? tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr) : null;
      const lockSnap = lockRef ? await tx.get(lockRef) : null;
      const prevLock = lockSnap?.exists ? (lockSnap.data() as Record<string, unknown>) : undefined;

      if (lockRef && lockSnap?.exists && prevLock) {
        const lockedOrderId = typeof prevLock.orderId === 'string' ? prevLock.orderId : null;
        const lockedPayId = typeof prevLock.paymentId === 'string' ? prevLock.paymentId : null;
        if (lockedOrderId && !lockedPayId) {
          throw new Error(
            'CONFLICT:This 12-digit UTR has already been locked to a store order inside this gym.',
          );
        }
        if (lockedPayId && lockedPayId !== parsed.data.paymentId) {
          const otherPaySnap = await tx.get(tenantSub(db, tenantId, 'payments').doc(lockedPayId));
          const otherStatus = (otherPaySnap.data() as Payment | undefined)?.status;
          if (otherPaySnap.exists && otherStatus !== 'rejected') {
            throw new Error(
              'CONFLICT:This 12-digit UTR has already been locked to another payment inside this gym.',
            );
          }
        }
      }

      const verifiedAmount = Number(payment.amount) || 0;

      if (parsed.data.decision === 'reject') {
        const rejectionReason =
          sanitizePlainText(parsed.data.rejectionReason || '', 240) ||
          'UTR could not be matched in bank statement.';

        tx.update(payRef, {
          status: 'rejected',
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedByName: actor.name ?? actor.email,
          verifiedAt: isoNow,
          verifiedAmount,
          rejectionReason,
        });

        if (lockRef && cleanUtr) {
          tx.set(lockRef, {
            tenantId,
            paymentId: parsed.data.paymentId,
            utr: cleanUtr,
            lockedByUid:
              (typeof prevLock?.lockedByUid === 'string' && prevLock.lockedByUid) ||
              payment.memberId,
            status: 'rejected',
            amount: verifiedAmount,
            verifiedBy: actor.uid,
            verifiedByEmail: actor.email,
            verifiedAt: isoNow,
            rejectionReason,
            lockedAt: prevLock?.lockedAt ?? Timestamp.fromDate(now),
            createdAt: (typeof prevLock?.createdAt === 'string' && prevLock.createdAt) || isoNow,
          });
        }

        return {
          alreadyPaid: false,
          alreadyRejected: false,
          alreadyReviewed: false,
          decision: 'reject' as const,
          amount: verifiedAmount,
          verifiedAt: isoNow,
          rejectionReason,
          utr: cleanUtr,
        };
      }

      if (!Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
        throw new Error('CONFLICT:Payment amount must be greater than zero before approval.');
      }

      const memberRef = tenantSub(db, tenantId, 'members').doc(payment.memberId);
      const memberSnap = await tx.get(memberRef);
      if (!memberSnap.exists) {
        throw new Error('NOT_FOUND:Member profile not found.');
      }
      const member = memberSnap.data() as Member;

      let durationDays = 30;
      if (payment.planId) {
        const planSnap = await tx.get(tenantSub(db, tenantId, 'plans').doc(payment.planId));
        if (planSnap.exists) {
          durationDays = Number((planSnap.data() as Plan).durationDays) || 30;
        }
      }

      const nextExpiry = calculateRenewalExpiryDate(member.expiryDate || todayIso, durationDays, now);

      if (lockRef && cleanUtr) {
        tx.set(lockRef, {
          tenantId,
          paymentId: parsed.data.paymentId,
          utr: cleanUtr,
          lockedByUid:
            (typeof prevLock?.lockedByUid === 'string' && prevLock.lockedByUid) ||
            payment.memberId,
          status: 'approved',
          amount: verifiedAmount,
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedAt: isoNow,
          lockedAt: prevLock?.lockedAt ?? Timestamp.fromDate(now),
          createdAt: (typeof prevLock?.createdAt === 'string' && prevLock.createdAt) || isoNow,
        });
      }

      tx.update(payRef, {
        status: 'paid',
        paidAt: todayIso,
        verifiedBy: actor.uid,
        verifiedByEmail: actor.email,
        verifiedByName: actor.name ?? actor.email,
        verifiedAt: isoNow,
        verifiedAmount,
        rejectionReason: null,
      });
      tx.update(memberRef, {
        status: 'active',
        expiryDate: nextExpiry,
        ...(payment.planId ? { planId: payment.planId } : {}),
        ...(payment.planName ? { planName: payment.planName } : {}),
      });

      return {
        alreadyPaid: false,
        alreadyRejected: false,
        alreadyReviewed: false,
        decision: 'approve' as const,
        nextExpiry,
        amount: verifiedAmount,
        verifiedAt: isoNow,
        utr: cleanUtr,
      };
    });

    if (!outcome.alreadyReviewed) {
      await writeAuditLog(
        {
          actorUid: actor.uid,
          actorEmail: actor.email,
          actorRole: actor.role,
          action:
            outcome.decision === 'approve'
              ? 'MEMBER_PAYMENT_UTR_APPROVED'
              : 'MEMBER_PAYMENT_UTR_REJECTED',
          targetTenantId: tenantId,
          targetEntityId: parsed.data.paymentId,
          details: {
            utr: outcome.utr,
            amount: outcome.amount,
            verifiedBy: actor.uid,
            verifiedByEmail: actor.email,
            verifiedAt: outcome.verifiedAt,
            ...('nextExpiry' in outcome ? { nextExpiry: outcome.nextExpiry } : {}),
            ...('rejectionReason' in outcome ? { rejectionReason: outcome.rejectionReason } : {}),
          },
          ip: ctx.ip ?? null,
        },
        { db, now },
      );
    }

    return { status: 200, body: { ok: true, ...outcome } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to review payment.';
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

const ClassIdSchema = z.object({
  classId: z.string().trim().min(2).max(80),
});

export async function handleBookClass(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym members can book group classes.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return {
      status: 403,
      body: { error: 'Class booking is unavailable while gym subscription is paused.' },
    };
  }

  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused' || validity.category === 'pending') {
    return {
      status: 403,
      body: { error: 'An active membership plan is required to book group classes.' },
    };
  }

  const bookingId = `${parsed.data.classId}_${actor.uid}`;
  const isoNow = now.toISOString();

  try {
    const booking = await db.runTransaction(async (tx) => {
      const classRef = tenantSub(db, tenantId, 'classes').doc(parsed.data.classId);
      const classSnap = await tx.get(classRef);
      if (!classSnap.exists) {
        throw new Error('NOT_FOUND:Class not found.');
      }

      const gymClass = classSnap.data() as GymClass;
      if (gymClass.status === 'cancelled') {
        throw new Error('CONFLICT:This class has been cancelled.');
      }

      const bookingRef = tenantSub(db, tenantId, 'classBookings').doc(bookingId);
      const existingSnap = await tx.get(bookingRef);
      if (existingSnap.exists && (existingSnap.data() as ClassBooking).status === 'booked') {
        throw new Error('CONFLICT:You have already booked a spot in this class.');
      }

      const currentBooked = Number(gymClass.bookedCount ?? 0);
      const capacity = Number(gymClass.capacity ?? 0);
      if (currentBooked >= capacity) {
        throw new Error('CONFLICT:This class is already full.');
      }

      const bookingDoc: ClassBooking = {
        id: bookingId,
        tenantId,
        classId: parsed.data.classId,
        classTitle: gymClass.title,
        dateIso: gymClass.dateIso,
        startTime: gymClass.startTime,
        memberId: member.id,
        memberUid: actor.uid,
        memberName: member.name || actor.name || 'Member',
        status: 'booked',
        createdAt: isoNow,
      };

      const { id: _omittedBookingId, ...bookingFields } = bookingDoc;
      tx.update(classRef, { bookedCount: currentBooked + 1 });
      tx.set(bookingRef, {
        ...bookingFields,
        createdAt: Timestamp.fromDate(now),
      });
      return bookingDoc;
    });

    return { status: 201, body: { ok: true, booking } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to book class.';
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

export async function handleCancelClassBooking(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!actor.tenantId) {
    return { status: 403, body: { error: 'Workspace membership required.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const bookingId = `${parsed.data.classId}_${actor.uid}`;

  // Pre-query FIFO waiting waitlist candidates before transaction
  const waitSnap = await tenantSub(db, tenantId, 'classWaitlists')
    .where('classId', '==', parsed.data.classId)
    .where('status', '==', 'waiting')
    .get();
  const sortedWaitDocs = [...waitSnap.docs].sort((a, b) => {
    const aTime = String((a.data() as ClassWaitlist).createdAt ?? '');
    const bTime = String((b.data() as ClassWaitlist).createdAt ?? '');
    return aTime.localeCompare(bTime);
  });

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const bookingRef = tenantSub(db, tenantId, 'classBookings').doc(bookingId);
      const bookingSnap = await tx.get(bookingRef);
      if (!bookingSnap.exists) {
        throw new Error('NOT_FOUND:Booking not found.');
      }
      const booking = bookingSnap.data() as ClassBooking;
      if (booking.status === 'cancelled') {
        return { promotedMemberName: null as string | null };
      }

      const classRef = tenantSub(db, tenantId, 'classes').doc(parsed.data.classId);
      const classSnap = await tx.get(classRef);
      const gymClass = classSnap.exists ? (classSnap.data() as GymClass) : null;

      tx.update(bookingRef, { status: 'cancelled' });

      let promotedMemberName: string | null = null;
      for (const waitDoc of sortedWaitDocs) {
        const waitRef = tenantSub(db, tenantId, 'classWaitlists').doc(waitDoc.id);
        const liveWaitSnap = await tx.get(waitRef);
        if (!liveWaitSnap.exists) continue;
        const waitEntry = liveWaitSnap.data() as ClassWaitlist;
        if (waitEntry.status !== 'waiting') continue;

        const promotedBookingId = `${parsed.data.classId}_${waitEntry.memberUid}`;
        const promotedRef = tenantSub(db, tenantId, 'classBookings').doc(promotedBookingId);
        tx.set(promotedRef, {
          tenantId,
          classId: parsed.data.classId,
          classTitle: gymClass?.title || booking.classTitle,
          dateIso: gymClass?.dateIso || booking.dateIso,
          startTime: gymClass?.startTime || booking.startTime,
          memberId: waitEntry.memberId,
          memberUid: waitEntry.memberUid,
          memberName: waitEntry.memberName,
          status: 'booked',
          createdAt: tsNow,
        });
        tx.update(waitRef, { status: 'promoted', promotedAt: now.toISOString() });
        promotedMemberName = waitEntry.memberName;
        break;
      }

      if (!promotedMemberName && classSnap.exists) {
        const currentBooked = Number(gymClass?.bookedCount ?? 0);
        tx.update(classRef, { bookedCount: Math.max(0, currentBooked - 1) });
      }

      return { promotedMemberName };
    });

    return {
      status: 200,
      body: {
        ok: true,
        classId: parsed.data.classId,
        status: 'cancelled',
        promotedMemberName: outcome.promotedMemberName,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to cancel booking.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

export async function handleJoinClassWaitlist(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym members can join a class waitlist.' } };
  }

  const parsed = ClassIdSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'classId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Class waitlist unavailable while subscription is paused.' } };
  }

  const member = await resolveMemberForActor(db, actor, tenantId);
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const classSnap = await tenantSub(db, tenantId, 'classes').doc(parsed.data.classId).get();
  if (!classSnap.exists) {
    return { status: 404, body: { error: 'Class not found.' } };
  }
  const gymClass = classSnap.data() as GymClass;
  if (gymClass.status === 'cancelled') {
    return { status: 409, body: { error: 'This class has been cancelled.' } };
  }

  const waitId = `${parsed.data.classId}_${actor.uid}`;
  const waitRef = tenantSub(db, tenantId, 'classWaitlists').doc(waitId);
  const existing = await waitRef.get();
  if (existing.exists && (existing.data() as ClassWaitlist).status === 'waiting') {
    return { status: 200, body: { ok: true, alreadyWaiting: true, waitlistId: waitId } };
  }

  const waitDoc: Omit<ClassWaitlist, 'id'> = {
    tenantId,
    classId: parsed.data.classId,
    classTitle: gymClass.title,
    memberId: member.id,
    memberUid: actor.uid,
    memberName: member.name || actor.name || 'Member',
    status: 'waiting',
    createdAt: now.toISOString(),
  };
  await waitRef.set(waitDoc);

  return { status: 201, body: { ok: true, waitlistId: waitId, waitlist: { id: waitId, ...waitDoc } } };
}

const JoinTrainerSchema = z.object({
  inviteCode: z.string().trim().min(4).max(40),
  name: z.string().trim().min(2).max(80).optional(),
});

export async function handleJoinTrainerWithInvite(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    const verifyFn = deps?.verifyTokenOnly ?? verifyRequestTokenOnly;
    tokenUser = await verifyFn(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  if (!tokenUser.emailVerified) {
    return {
      status: 403,
      body: { error: 'Please verify your email address before joining a gym as a trainer.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const inviteRate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.claimCode,
    userId: tokenUser.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!inviteRate.allowed) {
    return buildRateLimitExceededResponse(inviteRate, 'Too many invite code attempts');
  }

  const parsed = JoinTrainerSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid trainer invite code is required.' } };
  }

  const normalizedCode = parsed.data.inviteCode.trim().toUpperCase();
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);

  const invitesSnap = await db
    .collectionGroup('trainerInvites')
    .where('code', '==', normalizedCode)
    .where('isActive', '==', true)
    .limit(1)
    .get();

  if (invitesSnap.empty) {
    return { status: 403, body: { error: 'Invalid, used, or revoked trainer invite code.' } };
  }

  const inviteDoc = invitesSnap.docs[0]!;
  const invite = inviteDoc.data() as TrainerInvite;

  if (
    invite.allowedEmail &&
    invite.allowedEmail.trim().toLowerCase() !== tokenUser.email.trim().toLowerCase()
  ) {
    return {
      status: 403,
      body: { error: 'This invite code was issued for a different trainer email address.' },
    };
  }

  const tenantSnap = await db.collection('tenants').doc(invite.tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Target gym workspace is inactive or suspended.' } };
  }

  try {
    await db.runTransaction(async (tx) => {
      const userRef = db.collection('users').doc(tokenUser.uid);
      const existingUserSnap = await tx.get(userRef);
      const existingUser = existingUserSnap.exists
        ? (existingUserSnap.data() as Partial<UserProfile>)
        : null;
      if (existingUser && existingUser.tenantId === invite.tenantId) {
        throw new Error('CONFLICT:User profile is already registered to this gym.');
      }

      const inviteRef = tenantSub(db, invite.tenantId, 'trainerInvites').doc(inviteDoc.id);
      const liveInviteSnap = await tx.get(inviteRef);
      const liveInvite = liveInviteSnap.data() as TrainerInvite | undefined;
      if (!liveInvite || !liveInvite.isActive) {
        throw new Error('FORBIDDEN:Invite code is no longer active.');
      }

      const staffRole =
        liveInvite.role === 'manager' || liveInvite.role === 'receptionist'
          ? liveInvite.role
          : 'trainer';

      const prevJoined = Array.isArray(existingUser?.joinedTenants)
        ? existingUser.joinedTenants
        : [];
      const prevActiveEntry: UserGymMembership | null =
        existingUser?.tenantId && existingUser.role
          ? {
              tenantId: existingUser.tenantId,
              gymName: existingUser.tenantId,
              gymSlug: existingUser.tenantId,
              role: existingUser.role,
              memberId: existingUser.memberId ?? null,
              joinedAt: isoNow,
            }
          : null;
      const newJoinedEntry: UserGymMembership = {
        tenantId: invite.tenantId,
        gymName: (tenantSnap.data() as Tenant).name,
        gymSlug: (tenantSnap.data() as Tenant).slug,
        role: staffRole,
        memberId: null,
        joinedAt: isoNow,
      };
      const mergedJoinedTenants: UserGymMembership[] = [
        newJoinedEntry,
        ...(prevActiveEntry && prevActiveEntry.tenantId !== invite.tenantId
          ? [prevActiveEntry]
          : []),
        ...prevJoined.filter(
          (item) =>
            item.tenantId !== invite.tenantId &&
            item.tenantId !== prevActiveEntry?.tenantId,
        ),
      ];

      tx.update(inviteRef, {
        isActive: false,
        usedByUid: tokenUser.uid,
        usedAt: isoNow,
      });

      tx.set(
        userRef,
        {
          uid: tokenUser.uid,
          name:
            parsed.data.name ||
            existingUser?.name ||
            tokenUser.email.split('@')[0] ||
            'Staff Member',
          email: tokenUser.email,
          role: existingUser?.role === 'super_admin' ? 'super_admin' : staffRole,
          tenantId: invite.tenantId,
          memberId: null,
          trainerInviteCode: normalizedCode,
          joinedTenants: mergedJoinedTenants,
          createdAt: existingUser?.createdAt ?? tsNow,
        },
        { merge: true },
      );
    });

    const staffRole =
      invite.role === 'manager' || invite.role === 'receptionist' ? invite.role : 'trainer';

    return {
      status: 200,
      body: {
        ok: true,
        role: staffRole,
        tenantId: invite.tenantId,
        gymName: (tenantSnap.data() as Tenant).name,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to join trainer team.';
    if (msg.startsWith('FORBIDDEN:')) {
      return { status: 403, body: { error: msg.replace('FORBIDDEN:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const GeofenceAttendanceSchema = z.object({
  action: z.enum([
    'auto_check_in',
    'auto_check_out',
    'confirm_checkout',
    'still_inside',
    'trigger_prompt',
  ]),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  accuracyM: z.number().finite().min(0).max(50_000).optional(),
  attendanceId: z.string().trim().min(2).max(128).optional(),
});

export async function handleGeofenceAttendance(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  if (actor.role !== 'member' || !actor.tenantId) {
    return { status: 403, body: { error: 'Member gym access required for location attendance.' } };
  }

  const parsed = GeofenceAttendanceSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid geofence attendance action.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();
  const todayIso = formatLocalDateIso(now);

  const [tenantSnap, member] = await Promise.all([
    db.collection('tenants').doc(tenantId).get(),
    resolveMemberForActor(db, actor, tenantId),
  ]);
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is currently paused or expired.' } };
  }
  if (!member) {
    return { status: 404, body: { error: 'Member profile not linked to your account.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  const attCol = tenantSub(db, tenantId, 'attendance');

  if (
    parsed.data.action === 'confirm_checkout' ||
    parsed.data.action === 'still_inside' ||
    parsed.data.action === 'trigger_prompt'
  ) {
    let targetDocId = parsed.data.attendanceId;
    if (!targetDocId) {
      const recentSnap = await attCol.where('memberId', '==', member.id).get();
      const sorted = [...recentSnap.docs].sort((a, b) =>
        String((b.data() as Attendance).checkInTime || '').localeCompare(
          String((a.data() as Attendance).checkInTime || ''),
        ),
      );
      targetDocId = sorted[0]?.id;
    }
    if (!targetDocId) {
      return { status: 404, body: { error: 'No recent attendance session found.' } };
    }
    const ref = attCol.doc(targetDocId);
    const snap = await ref.get();
    if (!snap.exists || (snap.data() as Attendance).memberId !== member.id) {
      return { status: 404, body: { error: 'Attendance session not found for your account.' } };
    }
    const existingSession = snap.data() as Attendance;

    let serverComputedDistM: number | undefined;
    if (typeof parsed.data.lat === 'number' || typeof parsed.data.lng === 'number') {
      if (
        typeof parsed.data.lat !== 'number' ||
        typeof parsed.data.lng !== 'number' ||
        typeof parsed.data.accuracyM !== 'number'
      ) {
        return {
          status: 400,
          body: { error: 'GPS coordinates (lat, lng) and accuracyM (<= 100m) must be provided together.' },
        };
      }
      if (parsed.data.accuracyM > 100) {
        return {
          status: 400,
          body: {
            error: `GPS accuracy (${Math.round(parsed.data.accuracyM)}m) exceeds the 100m verification threshold.`,
          },
        };
      }
      if (typeof tenant.lat === 'number' && typeof tenant.lng === 'number') {
        serverComputedDistM = calculateDistanceMeters(
          { lat: parsed.data.lat, lng: parsed.data.lng },
          { lat: tenant.lat, lng: tenant.lng },
        );
      }
    }

    if (parsed.data.action === 'trigger_prompt') {
      const radiusM = clampGeofenceRadius(tenant.geofenceRadiusMeters);
      const checkInIso = String(existingSession.checkInTime || isoNow);
      const durationMinutes = computeSessionDurationMinutes(checkInIso, isoNow);
      const exitDistM = serverComputedDistM ?? radiusM + 28;
      const promptMessage = buildCheckOutConfirmationMessage({
        memberName: member.name,
        gymName: tenant.name,
        distanceM: exitDistM,
        durationMinutes,
        template: tenant.checkOutPromptTemplate,
      });
      await ref.update({
        checkOutDistanceM: exitDistM,
        checkOutPromptMessage: promptMessage,
        checkOutConfirmationStatus: 'pending',
      });
      return {
        status: 200,
        body: {
          ok: true,
          attendanceId: targetDocId,
          confirmationStatus: 'pending',
          promptMessage,
          distanceM: exitDistM,
        },
      };
    }

    if (parsed.data.action === 'confirm_checkout') {
      const durationMinutes = computeSessionDurationMinutes(
        String(existingSession.checkInTime || isoNow),
        isoNow,
      );
      await ref.update({
        status: 'checked_out',
        checkOutTime: existingSession.checkOutTime ?? isoNow,
        checkedOutAt: existingSession.checkedOutAt ?? tsNow,
        durationMinutes: existingSession.durationMinutes ?? durationMinutes,
        checkOutConfirmationStatus: 'confirmed',
        ...(typeof parsed.data.lat === 'number' ? { checkOutLat: parsed.data.lat } : {}),
        ...(typeof parsed.data.lng === 'number' ? { checkOutLng: parsed.data.lng } : {}),
        ...(typeof serverComputedDistM === 'number' ? { checkOutDistanceM: serverComputedDistM } : {}),
      });
      return {
        status: 200,
        body: {
          ok: true,
          attendanceId: targetDocId,
          status: 'checked_out',
          confirmationStatus: 'confirmed',
          durationMinutes: existingSession.durationMinutes ?? durationMinutes,
          ...(typeof serverComputedDistM === 'number' ? { distanceM: serverComputedDistM } : {}),
        },
      };
    }

    if (
      existingSession.dateIso !== todayIso ||
      (existingSession.status !== 'checked_in' &&
        existingSession.checkOutConfirmationStatus !== 'pending')
    ) {
      return {
        status: 409,
        body: { error: 'Only today’s open or pending-checkout session can be kept inside.' },
      };
    }

    await ref.update({
      status: 'checked_in',
      checkOutTime: null,
      checkedOutAt: null,
      durationMinutes: null,
      checkOutPromptMessage: null,
      checkOutConfirmationStatus: 'still_inside',
    });
    return {
      status: 200,
      body: { ok: true, attendanceId: targetDocId, status: 'checked_in', confirmationStatus: 'still_inside' },
    };
  }

  if (
    typeof parsed.data.lat !== 'number' ||
    typeof parsed.data.lng !== 'number' ||
    typeof parsed.data.accuracyM !== 'number'
  ) {
    return {
      status: 400,
      body: {
        error: 'Live GPS coordinates (lat, lng) and GPS accuracy (accuracyM <= 100m) are required.',
      },
    };
  }
  if (parsed.data.accuracyM > 100) {
    return {
      status: 400,
      body: {
        error: `GPS accuracy (${Math.round(parsed.data.accuracyM)}m) exceeds the 100m verification threshold. Please wait for a clearer GPS fix.`,
      },
    };
  }

  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused' || validity.category === 'pending') {
    return {
      status: 403,
      body: { error: 'An active membership plan is required for location check-in.' },
    };
  }

  const memberAttSnap = await attCol.where('memberId', '==', member.id).get();
  const memberRecords = memberAttSnap.docs.map((d) => ({
    ...(d.data() as Attendance),
    id: d.id,
  }));
  const activeSession =
    memberRecords.find((r) => r.status !== 'checked_out' && (r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso))) ??
    null;
  const todaysCount = memberRecords.filter(
    (r) => r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso),
  ).length;

  const gymCoords =
    typeof tenant.lat === 'number' && typeof tenant.lng === 'number'
      ? { lat: tenant.lat, lng: tenant.lng }
      : null;

  const evaluation = evaluateGeofenceTransition({
    memberCoords: { lat: parsed.data.lat, lng: parsed.data.lng },
    gymCoords,
    radiusMeters: tenant.geofenceRadiusMeters,
    activeSession,
    todaysCompletedOrActiveCount: todaysCount,
    dailyCheckInLimit: tenant.dailyCheckInLimit,
  });

  if (evaluation.action === 'no_gym_location') {
    return {
      status: 400,
      body: { error: 'Gym owner has not pinned the club location yet.' },
    };
  }

  if (parsed.data.action === 'auto_check_in') {
    if (activeSession) {
      return {
        status: 200,
        body: {
          ok: true,
          alreadyCheckedIn: true,
          attendance: activeSession,
          distanceM: evaluation.distanceM,
        },
      };
    }
    if (evaluation.action === 'limit_reached') {
      return {
        status: 429,
        body: { error: `Daily check-in limit (${tenant.dailyCheckInLimit ?? 4}) reached.` },
      };
    }
    if (evaluation.action !== 'check_in') {
      return {
        status: 403,
        body: {
          error: `You are ${evaluation.distanceM}m away from ${tenant.name}. Move within ${evaluation.effectiveRadiusM}m to check in automatically.`,
          distanceM: evaluation.distanceM,
          radiusM: evaluation.effectiveRadiusM,
        },
      };
    }

    const checkInPromptMessage = buildCheckInNotificationMessage({
      memberName: member.name,
      gymName: tenant.name,
      distanceM: evaluation.distanceM ?? 0,
    });
    const attRef = attCol.doc();
    const record: Omit<Attendance, 'id'> = {
      tenantId,
      memberId: member.id,
      memberName: member.name,
      method: 'Geofence',
      status: 'checked_in',
      dateIso: todayIso,
      checkInTime: isoNow,
      checkedInAt: tsNow as unknown as string,
      checkInLat: parsed.data.lat,
      checkInLng: parsed.data.lng,
      checkInDistanceM: evaluation.distanceM ?? 0,
      checkInPromptMessage,
      createdAt: tsNow as unknown as string,
    };
    await attRef.set(record);

    return {
      status: 201,
      body: {
        ok: true,
        action: 'checked_in',
        attendance: { id: attRef.id, ...record },
        message: checkInPromptMessage,
        distanceM: evaluation.distanceM,
      },
    };
  }

  // auto_check_out
  const targetSession =
    (parsed.data.attendanceId
      ? memberRecords.find((r) => r.id === parsed.data.attendanceId)
      : null) ?? activeSession;

  if (!targetSession) {
    return { status: 404, body: { error: 'No open check-in session to check out from.' } };
  }
  if (evaluation.action !== 'check_out') {
    return {
      status: 200,
      body: {
        ok: false,
        stillInside: true,
        distanceM: evaluation.distanceM,
        exitThresholdM: evaluation.exitThresholdM,
      },
    };
  }

  const checkInIso = String(targetSession.checkInTime || isoNow);
  const durationMinutes = computeSessionDurationMinutes(checkInIso, isoNow);
  const checkOutPromptMessage = buildCheckOutConfirmationMessage({
    memberName: member.name,
    gymName: tenant.name,
    distanceM: evaluation.distanceM ?? 0,
    durationMinutes,
    template: tenant.checkOutPromptTemplate,
  });

  await attCol.doc(targetSession.id).update({
    status: 'checked_out',
    checkOutTime: isoNow,
    checkedOutAt: tsNow,
    durationMinutes,
    checkOutLat: parsed.data.lat,
    checkOutLng: parsed.data.lng,
    checkOutDistanceM: evaluation.distanceM ?? 0,
    checkOutPromptMessage,
    checkOutConfirmationStatus: 'pending',
  });

  return {
    status: 200,
    body: {
      ok: true,
      action: 'checked_out',
      attendanceId: targetSession.id,
      durationMinutes,
      distanceM: evaluation.distanceM,
      promptMessage: checkOutPromptMessage,
    },
  };
}

const BiometricCheckInSchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
  memberId: z.string().trim().min(2).max(128),
  deviceId: z.string().trim().min(2).max(80).default('TURNSTILE-01'),
});

export async function handleBiometricCheckIn(
  ctx: RouteContext & { biometricSecretHeader?: string | string[] },
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  const parsed = BiometricCheckInSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'memberId and deviceId are required.' } };
  }

  const expectedSecret = process.env.BIOMETRIC_BRIDGE_SECRET?.trim();
  const providedSecret = Array.isArray(ctx.biometricSecretHeader)
    ? ctx.biometricSecretHeader[0]
    : ctx.biometricSecretHeader;

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const bioRate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.biometricCheckin,
    ip: ctx.ip || `device_${parsed.data.deviceId}`,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!bioRate.allowed) {
    return buildRateLimitExceededResponse(bioRate, 'Too many biometric check-in requests');
  }

  let tenantId = parsed.data.tenantId;
  if (verifyConstantTimeSecret(providedSecret, expectedSecret)) {
    if (!tenantId) {
      return { status: 400, body: { error: 'tenantId is required for hardware bridge calls.' } };
    }
  } else {
    const { actor, error } = await resolveActor(ctx.authHeader, deps);
    if (error || !actor) return error!;
    if (!['super_admin', 'owner', 'manager', 'receptionist'].includes(actor.role)) {
      return { status: 403, body: { error: 'Front desk staff or bridge secret required.' } };
    }
    if (tenantId && actor.role !== 'super_admin' && tenantId !== actor.tenantId) {
      return { status: 403, body: { error: 'Cross-tenant biometric check-in is forbidden.' } };
    }
    tenantId = tenantId || actor.tenantId || undefined;
  }

  if (!tenantId) {
    return { status: 400, body: { error: 'Target gym tenantId is required.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'biometricBridge')) {
    return {
      status: 403,
      body: {
        error: 'Biometric turnstile sync is a Pro plan feature. Upgrade to enable hardware bridge check-ins.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'biometricBridge',
      },
    };
  }

  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();
  const todayIso = formatLocalDateIso(now);

  const memberSnap = await tenantSub(db, tenantId, 'members').doc(parsed.data.memberId).get();
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Member not found for biometric check-in.' } };
  }
  const member = memberSnap.data() as Member;
  const validity = computeMemberValidity(member.expiryDate, member.status, now);
  if (validity.isExpired || validity.category === 'paused') {
    return { status: 403, body: { error: `Access denied: ${member.name} plan is ${validity.category}.` } };
  }

  const attRef = tenantSub(db, tenantId, 'attendance').doc();
  const docData: Omit<Attendance, 'id'> = {
    tenantId,
    memberId: parsed.data.memberId,
    memberName: member.name,
    method: 'Biometric',
    status: 'checked_in',
    dateIso: todayIso,
    checkInTime: isoNow,
    checkedInAt: tsNow as unknown as string,
    deviceId: parsed.data.deviceId,
    createdAt: tsNow as unknown as string,
  };
  await attRef.set(docData);

  return {
    status: 201,
    body: { ok: true, gateAction: 'OPEN', attendance: { id: attRef.id, ...docData } },
  };
}

const FreezeMemberSchema = z.object({
  memberId: z.string().trim().min(2).max(128).optional(),
  days: z.number().int().min(1).max(90),
  reason: z.string().trim().min(2).max(300),
});

export async function handleMemberFreezeRequest(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Workspace authentication required.' } };
  }
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  const parsed = FreezeMemberSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid freeze days (1-90) and reason are required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is paused or expired.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  const maxFreezeDays = tenant.selfFreezeMaxDays ?? 30;
  const perms = resolveRolePermissions(tenant);

  let targetMemberId = parsed.data.memberId;
  if (actor.role === 'member') {
    if (!perms.member.canSelfFreeze) {
      return { status: 403, body: { error: 'Self-service membership freeze is disabled by your gym.' } };
    }
    const member = await resolveMemberForActor(db, actor, tenantId);
    if (!member) {
      return { status: 404, body: { error: 'Member profile not linked to your account.' } };
    }
    targetMemberId = member.id;
    if (parsed.data.days > maxFreezeDays) {
      return {
        status: 400,
        body: { error: `Self-service freeze is capped at ${maxFreezeDays} days by gym policy.` },
      };
    }
  } else if (actor.role === 'manager') {
    if (!perms.manager.canFreezeMembers) {
      return { status: 403, body: { error: 'Manager membership freeze permission is disabled.' } };
    }
  } else if (!['owner', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Permission denied to freeze memberships.' } };
  }

  if (!targetMemberId) {
    return { status: 400, body: { error: 'memberId is required.' } };
  }

  const memberRef = tenantSub(db, tenantId, 'members').doc(targetMemberId);
  const reqRef = tenantSub(db, tenantId, 'freezeRequests').doc();
  const freezeUntil = new Date(now.getTime() + parsed.data.days * 86400000).toISOString().slice(0, 10);
  const maxAnnualFreezes = tenant.maxAnnualFreezes ?? 3;
  const currentYearPrefix = `${now.getFullYear()}-`;

  let txOutcome: { previousExpiryDate: string; nextExpiry: string } | null = null;
  let freezeError: RouteResult | null = null;

  await db.runTransaction(async (tx) => {
    const freezeQuery = tenantSub(db, tenantId, 'freezeRequests').where('memberId', '==', targetMemberId);
    const [memberSnap, priorFreezeDocs] = await Promise.all([
      tx.get(memberRef),
      txGetQueryDocs(
        tx as unknown as Parameters<typeof txGetQueryDocs>[0],
        freezeQuery as unknown as Parameters<typeof txGetQueryDocs>[1],
      ),
    ]);
    if (!memberSnap.exists) {
      freezeError = { status: 404, body: { error: 'Member not found.' } };
      return;
    }
    const member = memberSnap.data() as Member;
    if (member.isDeleted) {
      freezeError = { status: 410, body: { error: 'Member profile has been deleted.' } };
      return;
    }
    if (member.status === 'paused') {
      freezeError = { status: 409, body: { error: 'Membership is already paused.' } };
      return;
    }
    if (member.status === 'pending' || member.status === 'expired') {
      freezeError = { status: 409, body: { error: 'Only active memberships can be frozen.' } };
      return;
    }
    const thisYearFreezes = priorFreezeDocs.filter((d) => {
      const created = d.data().createdAt as string | { toDate?: () => Date } | undefined;
      const iso =
        typeof created === 'string'
          ? created
          : typeof created === 'object' && created?.toDate
            ? created.toDate().toISOString()
            : '';
      return iso.startsWith(currentYearPrefix);
    }).length;
    if (actor.role === 'member' && thisYearFreezes >= maxAnnualFreezes) {
      freezeError = {
        status: 403,
        body: { error: `Annual freeze limit (${maxAnnualFreezes}/year) reached.` },
      };
      return;
    }

    const nextExpiry = shiftExpiryByFreezeDays(member.expiryDate, parsed.data.days, now);
    tx.set(reqRef, {
      tenantId,
      memberId: targetMemberId,
      memberName: member.name,
      days: parsed.data.days,
      reason: parsed.data.reason,
      previousExpiryDate: member.expiryDate,
      nextExpiryDate: nextExpiry,
      status: 'approved',
      createdAt: tsNow,
    });
    tx.update(memberRef, {
      status: 'paused',
      expiryDate: nextExpiry,
      freezeUntil,
      freezeDaysUsed: (member.freezeDaysUsed ?? 0) + parsed.data.days,
    });
    txOutcome = { previousExpiryDate: member.expiryDate, nextExpiry };
  });

  if (freezeError) return freezeError;
  if (!txOutcome) return { status: 500, body: { error: 'Could not freeze membership.' } };
  const { previousExpiryDate, nextExpiry } = txOutcome as {
    previousExpiryDate: string;
    nextExpiry: string;
  };

  return {
    status: 200,
    body: {
      ok: true,
      memberId: targetMemberId,
      previousExpiryDate,
      nextExpiryDate: nextExpiry,
      freezeUntil,
      approvedAt: isoNow,
    },
  };
}

const UnfreezeMemberSchema = z.object({
  memberId: z.string().trim().min(2).max(128).optional(),
});

export async function handleMemberUnfreezeRequest(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Workspace authentication required.' } };
  }
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  const parsed = UnfreezeMemberSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid unfreeze request payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const isoNow = now.toISOString();

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists || isTenantAccessBlocked(tenantSnap.data() as Tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is paused or expired.' } };
  }

  let targetMemberId = parsed.data.memberId;
  if (actor.role === 'member') {
    const member = await resolveMemberForActor(db, actor, tenantId);
    if (!member) {
      return { status: 404, body: { error: 'Member profile not linked to your account.' } };
    }
    targetMemberId = member.id;
  } else if (!['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Permission denied to unfreeze memberships.' } };
  }

  if (!targetMemberId) {
    return { status: 400, body: { error: 'memberId is required.' } };
  }

  const memberRef = tenantSub(db, tenantId, 'members').doc(targetMemberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Member not found.' } };
  }

  await memberRef.update({
    status: 'active',
    freezeUntil: null,
    frozenUntil: null,
  });

  return {
    status: 200,
    body: {
      ok: true,
      memberId: targetMemberId,
      status: 'active',
      resumedAt: isoNow,
    },
  };
}

const CreateStoreOrderSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().trim().min(1).max(128),
        name: z.string().trim().min(1).max(160),
        variantLabel: z.string().trim().max(80).nullable().optional(),
        qty: z.number().int().min(1).max(50),
        unitPriceInr: z.number().min(1).max(500_000),
      }),
    )
    .min(1)
    .max(25),
  paymentMethod: z.enum(['direct_upi', 'pay_at_desk']),
  utrReference: z.string().trim().max(32).nullable().optional(),
  notes: z.string().trim().max(240).nullable().optional(),
});

export async function handleCreateStoreOrder(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Gym member authentication required.' } };
  }
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  const parsed = CreateStoreOrderSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid store cart items and payment method are required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'posStore')) {
    return {
      status: 403,
      body: {
        error: 'Gym Store & POS checkout is a Pro plan feature. Upgrade your gym subscription to enable online orders.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'posStore',
      },
    };
  }

  const cleanUtr = parsed.data.utrReference?.trim() || null;
  if (parsed.data.paymentMethod === 'direct_upi') {
    if (!cleanUtr || !verifyUtrFormat(cleanUtr)) {
      return {
        status: 400,
        body: { error: 'Please enter a valid 12-digit numeric UTR reference for Direct UPI orders.' },
      };
    }
    const rate = await enforceRateLimit({
      policy: RATE_LIMIT_POLICIES.utrSubmit,
      userId: actor.uid,
      ip: ctx.ip,
      db,
      store: deps?.rateLimitStore,
      nowMs: now.getTime(),
    });
    if (!rate.allowed) {
      return buildRateLimitExceededResponse(rate, 'Too many UTR attempts');
    }
  }

  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);

  const member = await resolveMemberForActor(db, actor, tenantId);
  const memberId = member?.id || actor.memberId || actor.uid;
  const memberName = member?.name || actor.name || 'Member';
  const memberPhone = member?.phone ?? null;
  const orderCode = generateStoreOrderCode();
  const orderId = `ord_${crypto.randomBytes(6).toString('hex')}`;

  try {
    let createdOrder: StoreOrder | null = null;
    await db.runTransaction(async (tx) => {
      // 1. Validate stock for every requested item
      let computedSubtotal = 0;
      const verifiedItems: StoreOrder['items'] = [];

      for (const reqItem of parsed.data.items) {
        const itemRef = tenantSub(db, tenantId, 'storeItems').doc(reqItem.itemId);
        const itemSnap = await tx.get(itemRef);
        if (!itemSnap.exists) {
          throw new Error(`NOT_FOUND:${reqItem.name} is no longer available in the gym store.`);
        }
        const liveItem = itemSnap.data() as StoreItem;
        if (!liveItem.isActive) {
          throw new Error(`OUT_OF_STOCK:${liveItem.name} is currently unavailable.`);
        }
        if ((liveItem.stockQty ?? 0) < reqItem.qty) {
          throw new Error(
            `OUT_OF_STOCK:Only ${liveItem.stockQty ?? 0} left for ${liveItem.name}.`,
          );
        }
        const unitPrice = Number(liveItem.priceInr) || reqItem.unitPriceInr;
        computedSubtotal += unitPrice * reqItem.qty;
        verifiedItems.push({
          itemId: reqItem.itemId,
          name: liveItem.name,
          variantLabel: liveItem.variantLabel ?? reqItem.variantLabel ?? null,
          qty: reqItem.qty,
          unitPriceInr: unitPrice,
        });
      }

      // 2. If Direct UPI, atomically lock the 12-digit UTR in tenants/{tenantId}/utrLocks/{utr}
      if (parsed.data.paymentMethod === 'direct_upi' && cleanUtr) {
        const utrLockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);
        const utrLockSnap = await tx.get(utrLockRef);
        if (utrLockSnap.exists) {
          throw new Error(
            'DUPLICATE_UTR:This 12-digit UTR has already been submitted for another payment or store order.',
          );
        }
        tx.set(utrLockRef, {
          utr: cleanUtr,
          orderId,
          orderType: 'store_order',
          memberId,
          submittedByUid: actor.uid,
          submittedAt: tsNow,
        });
      }

      const paymentStatus =
        parsed.data.paymentMethod === 'direct_upi' ? 'pending_verification' : 'pay_at_desk';

      const orderDocData = {
        tenantId,
        orderCode,
        memberId,
        memberUid: actor.uid,
        memberName,
        memberPhone,
        items: verifiedItems,
        subtotalInr: computedSubtotal,
        paymentMethod: parsed.data.paymentMethod,
        paymentStatus: paymentStatus as StoreOrder['paymentStatus'],
        fulfillmentStatus: 'placed' as const,
        utrReference: cleanUtr,
        notes: parsed.data.notes ? sanitizePlainText(parsed.data.notes, 240) : null,
        createdAt: tsNow,
        updatedAt: tsNow,
      };

      const orderRef = tenantSub(db, tenantId, 'storeOrders').doc(orderId);
      tx.set(orderRef, orderDocData);

      createdOrder = {
        id: orderId,
        ...orderDocData,
        createdAt: isoNow,
        updatedAt: isoNow,
      };
    });

    return {
      status: 201,
      body: {
        ok: true,
        order: createdOrder,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to create store order.';
    if (msg.startsWith('DUPLICATE_UTR:')) {
      return { status: 409, body: { error: msg.replace('DUPLICATE_UTR:', '') } };
    }
    if (msg.startsWith('OUT_OF_STOCK:') || msg.startsWith('NOT_FOUND:')) {
      return {
        status: 400,
        body: { error: msg.replace(/^(OUT_OF_STOCK|NOT_FOUND):/, '') },
      };
    }
    return { status: 400, body: { error: msg } };
  }
}

const ReviewStoreOrderSchema = z.object({
  orderId: z.string().trim().min(2).max(128),
  action: z.enum(['approve_upi', 'reject_upi', 'mark_ready', 'complete_pickup', 'cancel']),
  rejectionReason: z.string().trim().max(240).optional(),
});

export async function handleOwnerReviewStoreOrder(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Staff authentication required.' } };
  }
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  if (!['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Only gym staff can review or fulfill store orders.' } };
  }

  const parsed = ReviewStoreOrderSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid orderId and action are required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'posStore')) {
    return {
      status: 403,
      body: {
        error: 'Gym Store & POS fulfillment is a Pro plan feature.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'posStore',
      },
    };
  }

  try {
    const txOutcome = await db.runTransaction(async (tx) => {
      const orderRef = tenantSub(db, tenantId, 'storeOrders').doc(parsed.data.orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error('NOT_FOUND:Store order not found.');
      }
      const order = orderSnap.data() as StoreOrder & { stockDeducted?: boolean };

      if (parsed.data.action === 'approve_upi' && order.paymentStatus === 'paid') {
        return {
          alreadyReviewed: true,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          amountInr: Number(order.subtotalInr) || 0,
          utr: order.utrReference ?? null,
          rejectionReason: null,
        };
      }
      if (parsed.data.action === 'reject_upi' && order.paymentStatus === 'rejected') {
        return {
          alreadyReviewed: true,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          amountInr: Number(order.subtotalInr) || 0,
          utr: order.utrReference ?? null,
          rejectionReason: order.rejectionReason ?? null,
        };
      }
      if (
        parsed.data.action === 'complete_pickup' &&
        order.fulfillmentStatus === 'completed' &&
        order.paymentStatus === 'paid'
      ) {
        return {
          alreadyReviewed: true,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          amountInr: Number(order.subtotalInr) || 0,
          utr: order.utrReference ?? null,
          rejectionReason: null,
        };
      }
      if (parsed.data.action === 'approve_upi' && order.paymentStatus === 'rejected') {
        throw new Error('CONFLICT:Rejected store orders cannot be approved.');
      }
      if (parsed.data.action === 'reject_upi' && order.paymentStatus === 'paid') {
        throw new Error('CONFLICT:Paid store orders cannot be marked rejected.');
      }

      let nextPaymentStatus = order.paymentStatus;
      let nextFulfillmentStatus = order.fulfillmentStatus;
      let shouldDeductStock = false;
      let cleanRejectionReason: string | null = null;

      switch (parsed.data.action) {
        case 'approve_upi':
          nextPaymentStatus = 'paid';
          nextFulfillmentStatus = 'ready_for_pickup';
          shouldDeductStock = !order.stockDeducted;
          break;
        case 'reject_upi':
          nextPaymentStatus = 'rejected';
          nextFulfillmentStatus = 'cancelled';
          cleanRejectionReason =
            sanitizePlainText(parsed.data.rejectionReason || '', 240) ||
            'UTR could not be matched in bank statement.';
          break;
        case 'mark_ready':
          nextFulfillmentStatus = 'ready_for_pickup';
          break;
        case 'complete_pickup':
          nextPaymentStatus = 'paid';
          nextFulfillmentStatus = 'completed';
          shouldDeductStock = !order.stockDeducted;
          break;
        case 'cancel':
          nextFulfillmentStatus = 'cancelled';
          break;
      }

      // All reads MUST precede writes in Firestore transactions
      const itemUpdates: Array<{
        ref: FirebaseFirestore.DocumentReference;
        nextQty: number;
      }> = [];
      if (shouldDeductStock) {
        for (const line of order.items) {
          const itemRef = tenantSub(db, tenantId, 'storeItems').doc(line.itemId);
          const itemSnap = await tx.get(itemRef);
          if (itemSnap.exists) {
            const liveItem = itemSnap.data() as StoreItem;
            itemUpdates.push({
              ref: itemRef,
              nextQty: Math.max(0, (liveItem.stockQty ?? 0) - line.qty),
            });
          }
        }
      }

      const utrRefStr = order.utrReference?.trim() || null;
      const shouldTouchLock =
        Boolean(utrRefStr) &&
        (parsed.data.action === 'approve_upi' || parsed.data.action === 'reject_upi');
      const lockRef = shouldTouchLock && utrRefStr
        ? tenantSub(db, tenantId, 'utrLocks').doc(utrRefStr)
        : null;
      const lockSnap = lockRef ? await tx.get(lockRef) : null;
      const prevLock = lockSnap?.exists ? (lockSnap.data() as Record<string, unknown>) : undefined;

      for (const upd of itemUpdates) {
        tx.update(upd.ref, {
          stockQty: upd.nextQty,
          updatedAt: tsNow,
        });
      }

      const verifiedAmount = Number(order.subtotalInr) || 0;
      const isMoneyVerification =
        parsed.data.action === 'approve_upi' ||
        parsed.data.action === 'reject_upi' ||
        parsed.data.action === 'complete_pickup';

      if (lockRef && utrRefStr) {
        tx.set(lockRef, {
          utr: utrRefStr,
          orderId: parsed.data.orderId,
          paymentId: parsed.data.orderId,
          orderType: 'store_order',
          tenantId,
          memberId: order.memberId,
          lockedByUid:
            (typeof prevLock?.lockedByUid === 'string' && prevLock.lockedByUid) ||
            order.memberUid,
          status: parsed.data.action === 'approve_upi' ? 'approved' : 'rejected',
          amount: verifiedAmount,
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedAt: isoNow,
          ...(cleanRejectionReason ? { rejectionReason: cleanRejectionReason } : {}),
          submittedAt: prevLock?.submittedAt ?? tsNow,
          createdAt: (typeof prevLock?.createdAt === 'string' && prevLock.createdAt) || isoNow,
        });
      }

      tx.update(orderRef, {
        paymentStatus: nextPaymentStatus,
        fulfillmentStatus: nextFulfillmentStatus,
        ...(shouldDeductStock ? { stockDeducted: true } : {}),
        ...(isMoneyVerification
          ? {
              verifiedBy: actor.uid,
              verifiedByEmail: actor.email,
              verifiedByName: actor.name ?? actor.email,
              verifiedAt: isoNow,
              verifiedAmount,
              rejectionReason: cleanRejectionReason,
            }
          : {}),
        updatedAt: tsNow,
      });

      return {
        alreadyReviewed: false,
        paymentStatus: nextPaymentStatus,
        fulfillmentStatus: nextFulfillmentStatus,
        amountInr: verifiedAmount,
        utr: utrRefStr,
        rejectionReason: cleanRejectionReason,
      };
    });

    if (!txOutcome.alreadyReviewed) {
      await writeAuditLog(
        {
          actorUid: actor.uid,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: `STORE_ORDER_${parsed.data.action.toUpperCase()}`,
          targetTenantId: tenantId,
          targetEntityId: parsed.data.orderId,
          details: {
            paymentStatus: txOutcome.paymentStatus,
            fulfillmentStatus: txOutcome.fulfillmentStatus,
            amountInr: txOutcome.amountInr,
            utr: txOutcome.utr,
            verifiedBy: actor.uid,
            verifiedByEmail: actor.email,
            verifiedAt: isoNow,
            ...(txOutcome.rejectionReason
              ? { rejectionReason: txOutcome.rejectionReason }
              : {}),
          },
          ip: ctx.ip ?? null,
        },
        { db, now },
      );
    }

    return {
      status: 200,
      body: {
        ok: true,
        orderId: parsed.data.orderId,
        ...txOutcome,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to update store order.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const MemberCancelStoreOrderSchema = z.object({
  orderId: z.string().trim().min(2).max(128),
});

export async function handleMemberCancelStoreOrder(
  ctx: RouteContext,
  deps?: OperationsRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor || !actor.tenantId) {
    return error ?? { status: 403, body: { error: 'Gym member authentication required.' } };
  }
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  const parsed = MemberCancelStoreOrderSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid orderId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'posStore')) {
    return {
      status: 403,
      body: {
        error: 'Gym Store & POS checkout is a Pro plan feature.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'posStore',
      },
    };
  }
  const member = await resolveMemberForActor(db, actor, tenantId);
  const memberId = member?.id || actor.memberId || null;

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const orderRef = tenantSub(db, tenantId, 'storeOrders').doc(parsed.data.orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error('NOT_FOUND:Store order not found.');
      }
      const order = orderSnap.data() as StoreOrder;
      const isOwnerOfOrder =
        order.memberUid === actor.uid ||
        (Boolean(memberId) && order.memberId === memberId);
      if (!isOwnerOfOrder && actor.role === 'member') {
        throw new Error('FORBIDDEN:You can only cancel your own store orders.');
      }

      if (order.fulfillmentStatus === 'cancelled') {
        return { alreadyCancelled: true, orderCode: order.orderCode };
      }
      if (order.fulfillmentStatus === 'completed' || order.paymentStatus === 'paid') {
        throw new Error('CONFLICT:Paid or picked-up orders cannot be self-cancelled.');
      }

      tx.update(orderRef, {
        fulfillmentStatus: 'cancelled',
        updatedAt: tsNow,
      });

      return { alreadyCancelled: false, orderCode: order.orderCode };
    });

    if (!outcome.alreadyCancelled) {
      await writeAuditLog(
        {
          actorUid: actor.uid,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: 'MEMBER_STORE_ORDER_CANCELLED',
          targetTenantId: tenantId,
          targetEntityId: parsed.data.orderId,
          details: { orderCode: outcome.orderCode, cancelledAt: isoNow },
          ip: ctx.ip ?? null,
        },
        { db, now },
      );
    }

    return {
      status: 200,
      body: { ok: true, orderId: parsed.data.orderId, fulfillmentStatus: 'cancelled', ...outcome },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to cancel store order.';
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


