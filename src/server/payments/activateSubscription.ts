import type { Firestore } from 'firebase-admin/firestore';
import type { SaasPayment, Tenant } from '../../types/schema';
import { calculateSubscriptionPeriodEnd } from '../../utils/tenant';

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

    const nextPeriodEnd = calculateSubscriptionPeriodEnd(
      tenant.currentPeriodEnd ?? null,
      30,
      effectiveNow,
    );
    const nextEndIso = nextPeriodEnd.toISOString();
    const onboardingFeePaid =
      Boolean(tenant.onboardingFeePaid) || payment.paymentType === 'onboarding_and_month_1';

    tx.update(paymentRef, {
      status: 'paid',
      gatewayPaymentRef: params.gatewayPaymentRef,
      verifiedBy: params.verifiedBy,
      verifiedAt: isoNow,
      paidAt: isoNow,
    });

    tx.update(tenantRef, {
      saasPlan: 'all_in_one',
      subscriptionStatus: 'active',
      onboardingFeePaid,
      currentPeriodEnd: nextEndIso,
      lastPaymentAt: isoNow,
    });

    return {
      alreadyPaid: false,
      tenantId: payment.tenantId,
      currentPeriodEnd: nextEndIso,
    };
  });
}
