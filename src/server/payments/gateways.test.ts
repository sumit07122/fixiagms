import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { extractTimestampDate } from '../../utils/gymOperations';
import {
  generateUpiPayload,
  generateUpiQrCode,
  verifyUtrFormat,
  verifyUpiWebhookSignature,
} from './upiGateway';
import { activateTenantSubscription } from './activateSubscription';

interface MockDocData {
  [key: string]: unknown;
}

function createMockFirestore(initialCollections: Record<string, Record<string, MockDocData>>) {
  const store: Record<string, Record<string, MockDocData>> = JSON.parse(
    JSON.stringify(initialCollections),
  );

  const makeDocRef = (col: string, id: string) => ({
    id,
    path: `${col}/${id}`,
    get: async () => {
      const data = store[col]?.[id];
      return {
        exists: Boolean(data),
        id,
        data: () => (data ? { ...data } : undefined),
      };
    },
  });

  const db = {
    collection: (col: string) => ({
      doc: (id: string) => makeDocRef(col, id),
    }),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (docRef: { path: string }) => {
          const [col, id] = docRef.path.split('/');
          const data = store[col]?.[id];
          return {
            exists: Boolean(data),
            id,
            data: () => (data ? { ...data } : undefined),
          };
        },
        update: (docRef: { path: string }, updates: MockDocData) => {
          const [col, id] = docRef.path.split('/');
          if (!store[col]?.[id]) {
            throw new Error(`Document missing: ${docRef.path}`);
          }
          store[col][id] = { ...store[col][id], ...updates };
        },
        set: (docRef: { path: string }, data: MockDocData) => {
          const [col, id] = docRef.path.split('/');
          store[col] ??= {};
          store[col][id] = { ...data };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as any, store };
}

describe('upiGateway', () => {
  it('generates valid NPCI UPI links and deep links for ₹4,999 onboarding and ₹999 monthly', () => {
    const onboarding = generateUpiPayload({
      vpa: 'fixiagms@nyes',
      payeeName: 'Fixia GMS',
      amount: 4999,
      orderId: 'ORD-ONB-1001',
      note: 'Fixia GMS Onboarding + Month 1',
    });

    assert.ok(onboarding.upiLink.startsWith('upi://pay?'));
    assert.ok(onboarding.upiLink.includes('pa=fixiagms%40nyes'));
    assert.ok(onboarding.upiLink.includes('am=4999.00'));
    assert.ok(onboarding.upiLink.includes('cu=INR'));
    assert.ok(onboarding.upiLink.includes('tr=ORD-ONB-1001'));
    assert.ok(onboarding.deepLinks.gpay.startsWith('tez://upi/pay?'));
    assert.ok(onboarding.deepLinks.phonepe.startsWith('phonepe://pay?'));
    assert.ok(onboarding.deepLinks.paytm.startsWith('paytmmp://pay?'));
    assert.ok(onboarding.deepLinks.bhim.startsWith('bhim://upi/pay?'));

    const monthly = generateUpiPayload({
      vpa: 'fixiagms@nyes',
      payeeName: 'Fixia GMS',
      amount: 999,
      orderId: 'ORD-REN-1002',
    });
    assert.ok(monthly.upiLink.includes('am=999.00'));
  });

  it('generates a PNG data URL QR code from UPI URI', async () => {
    const payload = generateUpiPayload({
      vpa: 'fixiagms@nyes',
      payeeName: 'Fixia GMS',
      amount: 999,
      orderId: 'ORD-QR-1',
    });
    const qrDataUrl = await generateUpiQrCode(payload.upiLink);
    assert.ok(qrDataUrl.startsWith('data:image/png;base64,'));
  });

  it('validates 12-digit numeric UTRs strictly', () => {
    assert.equal(verifyUtrFormat('432198765432'), true);
    assert.equal(verifyUtrFormat(' 432198765432 '), true);
    assert.equal(verifyUtrFormat('43219876543'), false);
    assert.equal(verifyUtrFormat('4321987654321'), false);
    assert.equal(verifyUtrFormat('43219876543A'), false);
  });

  it('verifies x-gateway-signature hex HMAC-SHA256 webhooks safely', () => {
    const rawBody = JSON.stringify({ orderId: 'ORD-1', status: 'SUCCESS', utr: '432198765432' });
    const secret = 'upi_secret_test_123';
    const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(verifyUpiWebhookSignature(rawBody, validSig, secret), true);
    assert.equal(verifyUpiWebhookSignature(rawBody, '0'.repeat(64), secret), false);
    assert.equal(verifyUpiWebhookSignature(rawBody, validSig, ''), false);
  });
});

describe('activateTenantSubscription', () => {
  it('activates onboarding_and_month_1 payment, sets onboardingFeePaid=true, and sets 30-day window', async () => {
    const fixedNow = new Date('2026-12-03T10:00:00.000Z');
    const { db, store } = createMockFirestore({
      tenants: {
        gym_1: {
          name: 'Apex Barbell',
          status: 'active',
          saasPlan: 'all_in_one',
          subscriptionStatus: 'trialing',
          onboardingFeePaid: false,
          currentPeriodEnd: null,
        },
      },
      saasPayments: {
        ORD_1: {
          tenantId: 'gym_1',
          tenantName: 'Apex Barbell',
          ownerUid: 'owner_1',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'manual_upi',
          status: 'pending_verification',
          utr: '432198765432',
        },
      },
    });

    const result = await activateTenantSubscription({
      db,
      orderId: 'ORD_1',
      gatewayPaymentRef: '432198765432',
      verifiedBy: 'super_admin_1',
      now: fixedNow,
    });

    assert.equal(result.alreadyPaid, false);
    assert.equal(result.tenantId, 'gym_1');
    assert.equal(store.saasPayments.ORD_1.status, 'paid');
    assert.equal(store.saasPayments.ORD_1.verifiedBy, 'super_admin_1');
    assert.equal(store.tenants.gym_1.onboardingFeePaid, true);
    assert.equal(store.tenants.gym_1.subscriptionStatus, 'active');
    assert.equal(
      extractTimestampDate(store.tenants.gym_1.currentPeriodEnd as any)?.toISOString(),
      '2027-01-02T10:00:00.000Z',
    );
  });

  it('returns alreadyPaid=true idempotently if order is already paid without extending again', async () => {
    const { db, store } = createMockFirestore({
      tenants: {
        gym_1: {
          name: 'Apex Barbell',
          status: 'active',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
          currentPeriodEnd: '2027-01-02T10:00:00.000Z',
        },
      },
      saasPayments: {
        ORD_1: {
          tenantId: 'gym_1',
          paymentType: 'monthly_renewal',
          amountInr: 999,
          gateway: 'cashfree',
          status: 'paid',
        },
      },
    });

    const result = await activateTenantSubscription({
      db,
      orderId: 'ORD_1',
      gatewayPaymentRef: 'cf_pay_99',
      verifiedBy: 'webhook:cashfree',
    });

    assert.equal(result.alreadyPaid, true);
    assert.equal(store.tenants.gym_1.currentPeriodEnd, '2027-01-02T10:00:00.000Z');
  });

  it('stacks +30 days onto an active future currentPeriodEnd during monthly_renewal', async () => {
    const fixedNow = new Date('2026-12-10T10:00:00.000Z');
    const { db, store } = createMockFirestore({
      tenants: {
        gym_1: {
          name: 'Apex Barbell',
          status: 'active',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
          currentPeriodEnd: '2027-01-02T10:00:00.000Z',
        },
      },
      saasPayments: {
        ORD_2: {
          tenantId: 'gym_1',
          paymentType: 'monthly_renewal',
          amountInr: 999,
          gateway: 'cashfree',
          status: 'pending_payment',
        },
      },
    });

    const result = await activateTenantSubscription({
      db,
      orderId: 'ORD_2',
      gatewayPaymentRef: 'cf_pay_100',
      verifiedBy: 'webhook:cashfree',
      now: fixedNow,
    });

    assert.equal(result.alreadyPaid, false);
    assert.equal(
      extractTimestampDate(store.tenants.gym_1.currentPeriodEnd as any)?.toISOString(),
      '2027-02-01T10:00:00.000Z',
    );
  });

  it('stacks +30 days onto remaining trialEndsAt when onboarding early, and blocks rejected orders', async () => {
    const fixedNow = new Date('2026-12-03T10:00:00.000Z');
    const { db, store } = createMockFirestore({
      tenants: {
        gym_early: {
          name: 'Early Bird Gym',
          status: 'active',
          subscriptionStatus: 'trialing',
          onboardingFeePaid: false,
          trialEndsAt: '2026-12-13T10:00:00.000Z',
        },
      },
      saasPayments: {
        ORD_EARLY: {
          tenantId: 'gym_early',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'manual_upi',
          status: 'pending_verification',
        },
        ORD_REJ: {
          tenantId: 'gym_early',
          paymentType: 'monthly_renewal',
          amountInr: 999,
          gateway: 'manual_upi',
          status: 'rejected',
        },
      },
    });

    const res = await activateTenantSubscription({
      db,
      orderId: 'ORD_EARLY',
      gatewayPaymentRef: '123456789012',
      verifiedBy: 'sa_1',
      now: fixedNow,
    });
    assert.equal(res.alreadyPaid, false);
    assert.equal(
      extractTimestampDate(store.tenants.gym_early.currentPeriodEnd as any)?.toISOString(),
      '2027-01-12T10:00:00.000Z',
    );

    await assert.rejects(
      () =>
        activateTenantSubscription({
          db,
          orderId: 'ORD_REJ',
          gatewayPaymentRef: '123456789013',
          verifiedBy: 'sa_1',
          now: fixedNow,
        }),
      /rejected/i,
    );
  });

  it('refuses activation if tenant.status is manually suspended by Super Admin', async () => {
    const { db, store } = createMockFirestore({
      tenants: {
        gym_banned: {
          name: 'Blocked Gym',
          status: 'suspended',
          subscriptionStatus: 'expired',
          onboardingFeePaid: true,
          currentPeriodEnd: '2026-11-01T00:00:00.000Z',
        },
      },
      saasPayments: {
        ORD_BAD: {
          tenantId: 'gym_banned',
          paymentType: 'monthly_renewal',
          amountInr: 999,
          gateway: 'manual_upi',
          status: 'pending_verification',
        },
      },
    });

    await assert.rejects(
      () =>
        activateTenantSubscription({
          db,
          orderId: 'ORD_BAD',
          gatewayPaymentRef: '432198765432',
          verifiedBy: 'webhook:upi',
        }),
      /suspended/i,
    );
    assert.equal(store.saasPayments.ORD_BAD.status, 'pending_verification');
  });
});
