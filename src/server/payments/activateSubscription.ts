import { Timestamp, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import type { SaasPayment, Tenant } from '../../types/schema.js';
import { calculateSubscriptionPeriodEnd } from '../../utils/tenant.js';
import { verifyUtrFormat } from './upiGateway.js';

export interface ActivateSubscriptionParams {
  db: Firestore;
  orderId: string;
  gatewayPaymentRef: string;
  verifiedBy: string;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  now?: Date;
}

export interface ActivateSubscriptionResult {
  alreadyPaid: boolean;
  tenantId: string;
  amountInr: number;
  verifiedAt?: string | null;
  currentPeriodEnd?: string;
}

export async function activateTenantSubscription(
  params: ActivateSubscriptionParams,
): Promise<ActivateSubscriptionResult> {
  const effectiveNow = params.now ?? new Date();
  const isoNow = effectiveNow.toISOString();
  const tsNow = Timestamp.fromDate(effectiveNow);

  return params.db.runTransaction(async (tx) => {
    const paymentRef = params.db.collection('saasPayments').doc(params.orderId);
    const paymentSnap = await tx.get(paymentRef);

    if (!paymentSnap.exists) {
      throw new Error(`SaaS payment order "${params.orderId}" not found.`);
    }

    const payment = paymentSnap.data() as SaasPayment;
    if (payment.status === 'paid') {
      return {
        alreadyPaid: true,
        tenantId: payment.tenantId,
        amountInr: Number(payment.amountInr) || 0,
        verifiedAt: payment.verifiedAt ?? null,
      };
    }
    if (payment.status === 'rejected' || payment.status === 'refunded') {
      throw new Error(
        `SaaS payment order "${params.orderId}" has status "${payment.status}" and cannot be activated.`,
      );
    }

    const tenantRef = params.db.collection('tenants').doc(payment.tenantId);
    const tenantSnap = await tx.get(tenantRef);

    if (!tenantSnap.exists) {
      throw new Error(`Tenant "${payment.tenantId}" not found.`);
    }

    const tenant = tenantSnap.data() as Tenant;
    if (tenant.status === 'suspended') {
      throw new Error(
        `Tenant "${payment.tenantId}" is suspended by administrator and cannot be activated.`,
      );
    }

    // Enforce & finalize UTR lock inside the exact same transaction for manual UPI orders
    const candidateUtr = (payment.utr || params.gatewayPaymentRef || '').trim();
    const shouldLockUtr = payment.gateway === 'manual_upi' && verifyUtrFormat(candidateUtr);
    let lockRef: DocumentReference | null = null;
    let existingLockData: Record<string, unknown> | undefined;

    if (shouldLockUtr) {
      lockRef = params.db.collection('utrLocks').doc(`saas_${candidateUtr}`);
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists) {
        existingLockData = lockSnap.data() as Record<string, unknown>;
        const lockedOrderId =
          typeof existingLockData.orderId === 'string'
            ? existingLockData.orderId
            : typeof existingLockData.paymentId === 'string'
              ? existingLockData.paymentId
              : null;
        if (lockedOrderId && lockedOrderId !== params.orderId) {
          const otherSnap = await tx.get(params.db.collection('saasPayments').doc(lockedOrderId));
          const otherStatus = (otherSnap.data() as SaasPayment | undefined)?.status;
          if (otherSnap.exists && otherStatus !== 'rejected') {
            throw new Error(
              `This 12-digit UTR (${candidateUtr}) has already been used for another payment.`,
            );
          }
        }
      }
    }

    // Stack +30 days onto max(now, currentPeriodEnd ?? remaining trialEndsAt on initial activation)
    const baseWindowEnd =
      tenant.currentPeriodEnd ??
      (payment.paymentType === 'onboarding_and_month_1' ? tenant.trialEndsAt : null) ??
      null;
    const nextPeriodEnd = calculateSubscriptionPeriodEnd(baseWindowEnd, 30, effectiveNow);
    const nextEndIso = nextPeriodEnd.toISOString();
    const nextEndTs = Timestamp.fromDate(nextPeriodEnd);
    const onboardingFeePaid =
      Boolean(tenant.onboardingFeePaid) || payment.paymentType === 'onboarding_and_month_1';
    const verifiedAmount = Number(payment.amountInr) || 0;

    if (lockRef) {
      tx.set(lockRef, {
        orderId: params.orderId,
        paymentId: params.orderId,
        utr: candidateUtr,
        tenantId: payment.tenantId,
        lockedByUid:
          (typeof existingLockData?.lockedByUid === 'string' && existingLockData.lockedByUid) ||
          payment.submittedByUid ||
          params.verifiedBy,
        status: 'approved',
        amountInr: verifiedAmount,
        verifiedBy: params.verifiedBy,
        verifiedByEmail: params.verifiedByEmail ?? null,
        verifiedAt: isoNow,
        lockedAt: tsNow,
        createdAt:
          (typeof existingLockData?.createdAt === 'string' && existingLockData.createdAt) || isoNow,
      });
    }

    tx.update(paymentRef, {
      status: 'paid',
      gatewayPaymentId: params.gatewayPaymentRef,
      ...(shouldLockUtr ? { utr: candidateUtr } : {}),
      verifiedBy: params.verifiedBy,
      verifiedByEmail: params.verifiedByEmail ?? null,
      verifiedByName: params.verifiedByName ?? null,
      verifiedAt: isoNow,
      verifiedAmount,
      rejectionReason: null,
      paidAt: tsNow,
    });

    tx.update(tenantRef, {
      saasPlan: tenant.saasPlan || 'all_in_one',
      subscriptionStatus: 'active',
      onboardingFeePaid,
      currentPeriodEnd: nextEndTs,
      lastPaymentAt: tsNow,
    });

    return {
      alreadyPaid: false,
      tenantId: payment.tenantId,
      amountInr: verifiedAmount,
      verifiedAt: isoNow,
      currentPeriodEnd: nextEndIso,
    };
  });
}
