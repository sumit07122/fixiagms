import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { dispatchVercelApiRequest } from './vercelRouter.js';
import {
  handleVerifyUpiUtr,
  handleUpiWebhook,
  handleCashfreeWebhook,
  handleCreateCashfreeOrder,
  type BillingRouteDeps,
} from './routes/billingRoutes.js';
import { anonymizeUserProfileForDpdp } from '../utils/privacyAndClaim.js';
import { computeGstTaxSplit } from '../utils/gstReports.js';
import { calculatePlatformMetrics } from '../utils/tenant.js';

function createMockDb(initial: Record<string, Record<string, Record<string, unknown>>>) {
  const store: Record<string, Record<string, Record<string, unknown>>> = JSON.parse(
    JSON.stringify(initial),
  );
  const makeDocRef = (col: string, id: string) => ({
    id,
    get: async () => {
      const data = store[col]?.[id];
      return {
        exists: Boolean(data),
        id,
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
      store[col] = store[col] || {};
      store[col][id] = opts?.merge ? { ...(store[col][id] || {}), ...data } : { ...data };
    },
    update: async (patch: Record<string, unknown>) => {
      if (!store[col]?.[id]) throw new Error(`Doc missing: ${col}/${id}`);
      store[col][id] = { ...store[col][id], ...patch };
    },
  });

  return {
    store,
    collection: (col: string) => ({
      doc: (id: string) => makeDocRef(col, id),
      where: (_field: string, _op: string, _val: unknown) => ({
        limit: () => ({
          get: async () => ({ empty: true, docs: [] }),
        }),
        get: async () => ({ empty: true, docs: [] }),
      }),
    }),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { get: () => Promise<unknown> }) => ref.get(),
        set: (ref: { set: (d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void> }, data: Record<string, unknown>, o?: { merge?: boolean }) =>
          ref.set(data, o),
        update: (ref: { update: (p: Record<string, unknown>) => Promise<void> }, patch: Record<string, unknown>) =>
          ref.update(patch),
      };
      return fn(tx);
    },
  };
}

describe('Audit Regression Fixes', () => {
  it('routes /api/webhooks/upi and /api/webhooks/cashfree in vercelRouter instead of 404', async () => {
    const rateLimitStore = {
      increment: async (_key: string, windowMs: number, nowMs: number) => ({
        count: 1,
        resetAtMs: nowMs + windowMs,
        backend: 'custom' as const,
      }),
    };

    const upiRes = await dispatchVercelApiRequest({
      method: 'POST',
      url: '/api/webhooks/upi',
      headers: { 'x-gateway-signature': 'invalid' },
      body: { orderId: 'ORD_1', status: 'PAID' },
      rateLimitStore,
    });
    assert.notEqual(upiRes.status, 404);
    assert.equal(upiRes.status, 401);

    const cfRes = await dispatchVercelApiRequest({
      method: 'POST',
      url: '/api/webhooks/cashfree',
      headers: { 'x-webhook-signature': 'invalid', 'x-webhook-timestamp': '1700000000' },
      body: { type: 'PAYMENT_SUCCESS_WEBHOOK' },
      rateLimitStore,
    });
    assert.notEqual(cfRes.status, 404);
    assert.equal(cfRes.status, 401);
  });

  it('returns 503 cleanly in vercelRouter if rateLimitStore throws', async () => {
    const res = await dispatchVercelApiRequest({
      method: 'GET',
      url: '/api/public/club?slug=test',
      rateLimitStore: {
        increment: async () => {
          throw new Error('Redis offline');
        },
      },
    });
    assert.equal(res.status, 503);
  });

  it('rejects expired UPI orders during UTR submission', async () => {
    const mock = createMockDb({
      saasPayments: {
        ORD_EXP: {
          tenantId: 't1',
          ownerUid: 'u1',
          status: 'pending_payment',
          amountInr: 999,
          expiresAt: '2026-01-01T00:00:00.000Z',
        },
      },
      tenants: { t1: { status: 'active' } },
    });
    const deps: BillingRouteDeps = {
      db: mock as unknown as Firestore,
      authenticate: async () => ({
        uid: 'u1',
        email: 'a@b.com',
        emailVerified: true,
        name: 'Owner',
        role: 'owner',
        tenantId: 't1',
      }),
      now: () => new Date('2026-02-01T00:00:00.000Z'),
    };
    const res = await handleVerifyUpiUtr(
      { authHeader: 'Bearer x', body: { orderId: 'ORD_EXP', utr: '123456789012' } },
      deps,
    );
    assert.equal(res.status, 409);
  });

  it('rejects empty string webhookAmount on UPI webhook instead of coercing to 0', async () => {
    const secret = 'test_secret';
    const rawBody = JSON.stringify({ orderId: 'ORD_1', status: 'PAID', amount: '' });
    const sig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const mock = createMockDb({
      saasPayments: {
        ORD_1: { tenantId: 't1', status: 'pending_payment', amountInr: 999 },
      },
    });
    const res = await handleUpiWebhook(
      { headers: { 'x-gateway-signature': sig }, rawBody },
      { db: mock as unknown as Firestore, upiWebhookSecret: secret },
    );
    assert.equal(res.status, 400);
  });

  it('blocks Cashfree checkout when platformConfig/billing.enableCashfree is false', async () => {
    const mock = createMockDb({
      platformConfig: { billing: { enableCashfree: false, upiVpa: 'fixia@upi', upiPayeeName: 'Fixia' } },
      tenants: { t1: { status: 'active', saasPlan: 'starter', onboardingFeePaid: true } },
    });
    const res = await handleCreateCashfreeOrder(
      { authHeader: 'Bearer x', body: { tenantId: 't1' } },
      {
        db: mock as unknown as Firestore,
        authenticate: async () => ({
          uid: 'u1',
          email: 'o@g.com',
          emailVerified: true,
          name: 'Owner',
          role: 'owner',
          tenantId: 't1',
        }),
      },
    );
    assert.equal(res.status, 503);
  });

  it('ignores non-SUCCESS Cashfree refund webhooks and only revokes paid orders on SUCCESS', async () => {
    const secret = 'cf_secret';
    const mock = createMockDb({
      saasPayments: {
        ORD_UNPAID: { tenantId: 't1', status: 'pending_payment', amountInr: 999, paymentType: 'monthly_renewal' },
      },
      tenants: {
        t1: { status: 'active', subscriptionStatus: 'active', onboardingFeePaid: true },
      },
    });
    const ts = '1700000000';
    const pendingBody = JSON.stringify({
      type: 'REFUND_STATUS_WEBHOOK',
      data: { refund: { order_id: 'ORD_UNPAID', refund_status: '' } },
    });
    const pendingSig = crypto.createHmac('sha256', secret).update(`${ts}${pendingBody}`).digest('base64');
    const r1 = await handleCashfreeWebhook(
      { headers: { 'x-webhook-timestamp': ts, 'x-webhook-signature': pendingSig }, rawBody: pendingBody },
      { db: mock as unknown as Firestore, cashfreeSecret: secret },
    );
    assert.equal(r1.status, 200);
    assert.equal((r1.body as { ignored?: boolean }).ignored, true);
    assert.equal(mock.store.tenants.t1.subscriptionStatus, 'active');
  });

  it('anonymizeUserProfileForDpdp resets privileged role to member', () => {
    const anon = anonymizeUserProfileForDpdp(
      'uid_owner_1',
      { role: 'owner', email: 'owner@gym.in', name: 'Owner' },
      '2026-12-08T00:00:00.000Z',
    );
    assert.equal(anon.role, 'member');
    assert.equal(anon.trainerInviteCode, null);
    assert.equal(anon.isDeleted, true);
  });

  it('computeGstTaxSplit honors taxSplitMode=igst and calculatePlatformMetrics honors customMonthlyRateInr', () => {
    const split = computeGstTaxSplit({ amount: 1180, taxRate: 18, taxSplitMode: 'igst' });
    assert.equal(split.igst, 180);
    assert.equal(split.cgst, 0);
    assert.equal(split.sgst, 0);

    const metrics = calculatePlatformMetrics([
      { status: 'active', saasPlan: 'starter', subscriptionStatus: 'active', customMonthlyRateInr: 1999 },
    ]);
    assert.equal(metrics.platformMrrInr, 1999);
  });
});
