import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { SaasPayment, Tenant } from '../../types/schema.js';
import { calculateSubscriptionPeriodEnd } from '../../utils/tenant.js';

export interface ActivateSubscriptionParams {
  db: Firestore;
  orderId: string;
  gatewayPaymentRef: string;
  verifiedBy: string;
  now?: Date;
}

export interface ActivateSubscriptionResult {
  alreadyPaid: boolean;
  tenantId: string;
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

    tx.update(paymentRef, {
      status: 'paid',
      gatewayPaymentId: params.gatewayPaymentRef,
      verifiedBy: params.verifiedBy,
      verifiedAt: isoNow,
      paidAt: tsNow,
    });

    tx.update(tenantRef, {
      saasPlan: 'all_in_one',
      subscriptionStatus: 'active',
      onboardingFeePaid,
      currentPeriodEnd: nextEndTs,
      lastPaymentAt: tsNow,
    });

    return {
      alreadyPaid: false,
      tenantId: payment.tenantId,
      currentPeriodEnd: nextEndIso,
    };
  });
}
