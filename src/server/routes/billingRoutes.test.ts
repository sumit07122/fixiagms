import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  handleBillingStatus,
  handleCreateUpiOrder,
  handleVerifyUpiUtr,
  handleUpiWebhook,
  handleCashfreeWebhook,
  handleSuperAdminReviewUtr,
  handlePublicContactSubmit,
  type BillingRouteDeps,
} from './billingRoutes';

interface MockDocData {
  [key: string]: unknown;
}

function createMockDb(initial: Record<string, Record<string, MockDocData>>) {
  const store: Record<string, Record<string, MockDocData>> = JSON.parse(JSON.stringify(initial));
  let autoId = 1;

  const makeQuery = (
    col: string,
    filters: Array<{ field: string; val: unknown }> = [],
    maxCount?: number,
  ) => ({
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(col, [...filters, { field, val }], maxCount),
    limit: (n: number) => makeQuery(col, filters, n),
    get: async () => {
      const colData = store[col] || {};
      let entries = Object.entries(colData).filter(([, doc]) =>
        filters.every((f) => doc[f.field] === f.val),
      );
      if (typeof maxCount === 'number') {
        entries = entries.slice(0, maxCount);
      }
      return {
        empty: entries.length === 0,
        docs: entries.map(([id, doc]) => ({
          id,
          exists: true,
          data: () => ({ ...doc }),
        })),
      };
    },
  });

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
    set: async (data: MockDocData) => {
      store[col] ??= {};
      store[col][id] = { ...data };
    },
    update: async (updates: MockDocData) => {
      if (!store[col]?.[id]) throw new Error(`Missing ${col}/${id}`);
      store[col][id] = { ...store[col][id], ...updates };
    },
  });

  const db = {
    collection: (col: string) => ({
      doc: (id?: string) => makeDocRef(col, id || `auto_${autoId++}`),
      where: (field: string, op: string, val: unknown) => makeQuery(col).where(field, op, val),
    }),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string }) => {
          const [col, id] = ref.path.split('/');
          const data = store[col]?.[id];
          return {
            exists: Boolean(data),
            id,
            data: () => (data ? { ...data } : undefined),
          };
        },
        update: (ref: { path: string }, updates: MockDocData) => {
          const [col, id] = ref.path.split('/');
          store[col][id] = { ...store[col][id], ...updates };
        },
        set: (ref: { path: string }, data: MockDocData) => {
          const [col, id] = ref.path.split('/');
          store[col] ??= {};
          store[col][id] = { ...data };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as any, store };
}

describe('billingRoutes', () => {
  it('computes ₹4999 onboarding or ₹999 renewal strictly on server and ignores client amount', async () => {
    const { db, store } = createMockDb({
      tenants: {
        gym_trial: {
          name: 'Iron Temple',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: false,
          subscriptionStatus: 'trialing',
          trialEndsAt: '2026-11-01T00:00:00.000Z',
        },
        gym_active: {
          name: 'Lift Club',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: true,
          subscriptionStatus: 'active',
          currentPeriodEnd: '2027-01-01T00:00:00.000Z',
        },
      },
      platformConfig: {
        billing: {
          upiVpa: 'fixiagms@nyes',
          upiPayeeName: 'Fixia GMS',
          enableManualUpi: true,
        },
      },
    });

    const deps: BillingRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@gym.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_trial',
      }),
    };

    const resTrial = await handleCreateUpiOrder(
      {
        authHeader: 'Bearer tok',
        body: { amountInr: 1 },
      },
      deps,
    );
    assert.equal(resTrial.status, 201);
    const trialBody = resTrial.body as any;
    assert.equal(trialBody.amountInr, 4999);
    assert.equal(trialBody.gstAmount, 0);
    assert.equal(trialBody.paymentType, 'onboarding_and_month_1');
    assert.equal(trialBody.vpa, 'fixiagms@nyes');
    assert.equal(store.saasPayments[trialBody.orderId].amountInr, 4999);

    const resRenew = await handleCreateUpiOrder(
      {
        authHeader: 'Bearer tok',
        body: { amountInr: 10 },
      },
      {
        ...deps,
        authenticate: async () => ({
          uid: 'owner_1',
          email: 'owner@gym.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_active',
        }),
      },
    );
    assert.equal(resRenew.status, 201);
    assert.equal((resRenew.body as any).amountInr, 999);
    assert.equal((resRenew.body as any).paymentType, 'monthly_renewal');
  });

  it('rejects SaaS checkout with 403 Forbidden for admin-suspended gyms', async () => {
    const { db } = createMockDb({
      tenants: {
        gym_suspended: {
          name: 'Banned Gym',
          status: 'suspended',
          ownerUid: 'owner_banned',
          onboardingFeePaid: true,
        },
      },
    });

    const res = await handleCreateUpiOrder(
      { authHeader: 'Bearer tok', body: {} },
      {
        db,
        authenticate: async () => ({
          uid: 'owner_banned',
          email: 'banned@gym.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_suspended',
        }),
      },
    );

    assert.equal(res.status, 403);
  });

  it('returns 409 Conflict when same 12-digit UTR is submitted across two orders and keeps status pending_verification', async () => {
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Apex Gym',
          status: 'active',
          ownerUid: 'owner_1',
        },
      },
      saasPayments: {
        ORD_1: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          amountInr: 4999,
          status: 'pending_verification',
          utr: '123456789012',
        },
        ORD_2: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          amountInr: 4999,
          status: 'pending_payment',
          utr: null,
        },
        ORD_3: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          amountInr: 4999,
          status: 'pending_payment',
          utr: null,
        },
      },
    });

    const deps: BillingRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@gym.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };

    const dup = await handleVerifyUpiUtr(
      { authHeader: 'Bearer tok', body: { orderId: 'ORD_2', utr: '123456789012' } },
      deps,
    );
    assert.equal(dup.status, 409);

    const ok = await handleVerifyUpiUtr(
      { authHeader: 'Bearer tok', body: { orderId: 'ORD_3', utr: '987654321098' } },
      deps,
    );
    assert.equal(ok.status, 200);
    assert.equal(store.saasPayments.ORD_3.status, 'pending_verification');
  });

  it('activates subscription on valid signed UPI micro-gateway webhook and rejects invalid signature', async () => {
    const secret = 'upi_micro_secret_123';
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Pulse Club',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: false,
          subscriptionStatus: 'trialing',
        },
      },
      saasPayments: {
        FXG_ORD_1: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'manual_upi',
          status: 'pending_verification',
        },
      },
    });

    const rawBody = JSON.stringify({
      orderId: 'FXG_ORD_1',
      status: 'SUCCESS',
      utr: '444455556666',
      amount: 4999,
    });
    const sig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    const bad = await handleUpiWebhook(
      { rawBody, headers: { 'x-gateway-signature': 'wrong' } },
      { db, upiWebhookSecret: secret },
    );
    assert.equal(bad.status, 401);

    const ok = await handleUpiWebhook(
      { rawBody, headers: { 'x-gateway-signature': sig } },
      { db, upiWebhookSecret: secret },
    );
    assert.equal(ok.status, 200);
    assert.equal(store.saasPayments.FXG_ORD_1.status, 'paid');
    assert.equal(store.tenants.gym_1.onboardingFeePaid, true);
  });

  it('rejects invalid Cashfree webhook HMAC (401) and amount mismatch (400), and activates on valid PAID webhook', async () => {
    const secret = 'cf_secret_abc';
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Titan Gym',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: false,
          subscriptionStatus: 'trialing',
        },
      },
      saasPayments: {
        CF_ORD_1: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'cashfree',
          status: 'pending_payment',
        },
      },
    });

    const badSig = await handleCashfreeWebhook(
      {
        rawBody: JSON.stringify({ data: { order: { order_id: 'CF_ORD_1', order_amount: 4999 } } }),
        headers: { 'x-webhook-timestamp': '1700000000', 'x-webhook-signature': 'bad' },
      },
      { db, cashfreeSecret: secret },
    );
    assert.equal(badSig.status, 401);

    const mismatchPayload = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: 'CF_ORD_1', order_amount: 10 },
        payment: { payment_status: 'SUCCESS', cf_payment_id: 'pay_1' },
      },
    });
    const ts = '1700000001';
    const mismatchSig = crypto
      .createHmac('sha256', secret)
      .update(`${ts}${mismatchPayload}`)
      .digest('base64');

    const mismatchRes = await handleCashfreeWebhook(
      {
        rawBody: mismatchPayload,
        headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': mismatchSig },
      },
      { db, cashfreeSecret: secret },
    );
    assert.equal(mismatchRes.status, 400);

    const validPayload = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: 'CF_ORD_1', order_amount: 4999 },
        payment: { payment_status: 'SUCCESS', cf_payment_id: 'cf_pay_777' },
      },
    });
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${ts}${validPayload}`)
      .digest('base64');

    const validRes = await handleCashfreeWebhook(
      {
        rawBody: validPayload,
        headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': validSig },
      },
      { db, cashfreeSecret: secret },
    );
    assert.equal(validRes.status, 200);
    assert.equal(store.saasPayments.CF_ORD_1.status, 'paid');
    assert.equal(store.tenants.gym_1.onboardingFeePaid, true);
    assert.equal(store.tenants.gym_1.subscriptionStatus, 'active');
  });

  it('enforces super_admin role for UTR approval/rejection', async () => {
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Apex',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: false,
        },
      },
      saasPayments: {
        ORD_MAN_1: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          paymentType: 'onboarding_and_month_1',
          amountInr: 4999,
          gateway: 'manual_upi',
          status: 'pending_verification',
          utr: '555566667777',
        },
      },
    });

    const denied = await handleSuperAdminReviewUtr(
      { authHeader: 'Bearer tok', body: { orderId: 'ORD_MAN_1', decision: 'approve' } },
      {
        db,
        authenticate: async () => ({
          uid: 'owner_1',
          email: 'owner@gym.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(denied.status, 403);

    const approved = await handleSuperAdminReviewUtr(
      { authHeader: 'Bearer tok', body: { orderId: 'ORD_MAN_1', decision: 'approve' } },
      {
        db,
        authenticate: async () => ({
          uid: 'sa_1',
          email: 'admin@fixia.in',
          emailVerified: true,
          role: 'super_admin',
          tenantId: null,
        }),
      },
    );
    assert.equal(approved.status, 200);
    assert.equal(store.saasPayments.ORD_MAN_1.status, 'paid');
    assert.equal(store.tenants.gym_1.onboardingFeePaid, true);
  });

  it('persists valid public contact inquiry and rejects malformed input', async () => {
    const { db, store } = createMockDb({});
    const bad = await handlePublicContactSubmit(
      { body: { name: 'A' }, ip: '127.0.0.1' },
      { db },
    );
    assert.equal(bad.status, 400);

    const ok = await handlePublicContactSubmit(
      {
        body: {
          name: 'Rohan Sharma',
          gymName: 'PowerHouse Fitness',
          city: 'Pune',
          phone: '+91 9876543210',
          email: 'rohan@powerhouse.in',
          message: 'Looking to migrate 220 members.',
        },
        ip: '127.0.0.1',
      },
      { db },
    );
    assert.equal(ok.status, 201);
    assert.equal(Object.keys(store.onboardingInquiries || {}).length, 1);
  });

  it('denies billing status to trainers/members and processes Cashfree refund webhooks', async () => {
    const secret = 'cf_secret_refund';
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Iron Temple',
          status: 'active',
          ownerUid: 'owner_1',
          onboardingFeePaid: true,
          subscriptionStatus: 'active',
        },
      },
      saasPayments: {
        CF_REF_1: {
          tenantId: 'gym_1',
          ownerUid: 'owner_1',
          paymentType: 'monthly_renewal',
          amountInr: 999,
          gateway: 'cashfree',
          status: 'paid',
        },
      },
    });

    const memberStatus = await handleBillingStatus(
      { authHeader: 'Bearer mem', query: { tenantId: 'gym_1' } },
      {
        db,
        authenticate: async () => ({
          uid: 'mem_u1',
          email: 'mem@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(memberStatus.status, 403);

    const ts = '1700000010';
    const failedRefundBody = JSON.stringify({
      type: 'REFUND_STATUS_WEBHOOK',
      data: {
        refund: { order_id: 'CF_REF_1', refund_status: 'FAILED', cf_refund_id: 'ref_fail' },
      },
    });
    const failedSig = crypto
      .createHmac('sha256', secret)
      .update(`${ts}${failedRefundBody}`)
      .digest('base64');
    const failedRes = await handleCashfreeWebhook(
      {
        rawBody: failedRefundBody,
        headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': failedSig },
      },
      { db, cashfreeSecret: secret },
    );
    assert.equal(failedRes.status, 200);
    assert.equal(store.saasPayments.CF_REF_1.status, 'paid');
    assert.equal(store.tenants.gym_1.subscriptionStatus, 'active');

    const refundBody = JSON.stringify({
      type: 'REFUND_STATUS_WEBHOOK',
      data: {
        refund: { order_id: 'CF_REF_1', refund_status: 'SUCCESS', cf_refund_id: 'ref_1' },
      },
    });
    const sig = crypto.createHmac('sha256', secret).update(`${ts}${refundBody}`).digest('base64');

    const refundRes = await handleCashfreeWebhook(
      {
        rawBody: refundBody,
        headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': sig },
      },
      { db, cashfreeSecret: secret },
    );
    assert.equal(refundRes.status, 200);
    assert.equal(store.saasPayments.CF_REF_1.status, 'refunded');
    assert.equal(store.tenants.gym_1.subscriptionStatus, 'expired');
  });
});
