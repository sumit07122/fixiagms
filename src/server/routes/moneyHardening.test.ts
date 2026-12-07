import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleSuperAdminReviewUtr,
  handleVerifyUpiUtr,
  type BillingRouteDeps,
} from './billingRoutes';
import {
  handleMemberCancelStoreOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
  handleOwnerReviewStoreOrder,
  type OperationsRouteDeps,
} from './operationsRoutes';
import { handleRecordManualPayment, type AuthorityRouteDeps } from './authorityRoutes';
import type { DistributedRateLimitStore } from '../rateLimit';

function createMemoryRateLimitStore(): DistributedRateLimitStore {
  const counts = new Map<string, number>();
  return {
    increment: async (key, windowMs, nowMs) => {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return { count: next, resetAtMs: nowMs + windowMs, backend: 'custom' };
    },
  };
}

function createMoneyMockDb(initialPaths: Record<string, Record<string, unknown>>) {
  const store: Record<string, Record<string, unknown>> = JSON.parse(JSON.stringify(initialPaths));
  let autoId = 1;

  const matchesPrefix = (p: string, prefix: string) =>
    p.startsWith(prefix + '/') && !p.slice(prefix.length + 1).includes('/');

  const makeQuery = (
    prefix: string,
    filters: Array<{ field: string; val: unknown }> = [],
    lim?: number,
  ) => ({
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(prefix, [...filters, { field, val }], lim),
    limit: (n: number) => makeQuery(prefix, filters, n),
    get: async () => {
      let entries = Object.entries(store).filter(
        ([p, doc]) => matchesPrefix(p, prefix) && filters.every((f) => doc[f.field] === f.val),
      );
      if (typeof lim === 'number') entries = entries.slice(0, lim);
      return {
        empty: entries.length === 0,
        docs: entries.map(([p, doc]) => ({
          id: p.split('/').pop()!,
          exists: true,
          data: () => ({ ...doc }),
        })),
      };
    },
  });

  const makeColRef = (prefix: string): any => ({
    doc: (id?: string) => {
      const resolved = id || `auto_${autoId++}`;
      return makeDocRef(`${prefix}/${resolved}`, resolved);
    },
    where: (field: string, _op: string, val: unknown) => makeQuery(prefix, [{ field, val }]),
    limit: (n: number) => makeQuery(prefix, [], n),
    get: () => makeQuery(prefix).get(),
  });

  const makeDocRef = (docPath: string, id: string): any => ({
    id,
    path: docPath,
    collection: (sub: string) => makeColRef(`${docPath}/${sub}`),
    get: async () => ({
      exists: Boolean(store[docPath]),
      id,
      data: () => (store[docPath] ? { ...store[docPath] } : undefined),
    }),
    set: async (data: Record<string, unknown>) => {
      store[docPath] = { ...data };
    },
    update: async (updates: Record<string, unknown>) => {
      if (!store[docPath]) throw new Error(`Missing ${docPath}`);
      store[docPath] = { ...store[docPath], ...updates };
    },
  });

  const db: any = {
    collection: (name: string) => makeColRef(name),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string; id: string }) => ({
          exists: Boolean(store[ref.path]),
          id: ref.id,
          data: () => (store[ref.path] ? { ...store[ref.path] } : undefined),
        }),
        set: (ref: { path: string }, data: Record<string, unknown>) => {
          store[ref.path] = { ...data };
        },
        update: (ref: { path: string }, updates: Record<string, unknown>) => {
          if (!store[ref.path]) throw new Error(`Missing ${ref.path}`);
          store[ref.path] = { ...store[ref.path], ...updates };
        },
      };
      return fn(tx);
    },
  };

  return { db, store };
}

function listAuditLogs(store: Record<string, Record<string, unknown>>) {
  return Object.entries(store)
    .filter(([p]) => p.startsWith('auditLogs/'))
    .map(([, doc]) => doc);
}

describe('Stage 4 Money Hardening', () => {
  it('SaaS UTR: single tx lock+status, idempotent approve/reject, duplicate UTR blocked, approver+time+amount+reason recorded', async () => {
    const fixedNow = new Date('2026-12-06T10:30:00.000Z');
    const rateLimitStore = createMemoryRateLimitStore();
    const { db, store } = createMoneyMockDb({
      'tenants/gym_1': {
        id: 'gym_1',
        name: 'IronForge Athletic Club',
        ownerUid: 'owner_1',
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
      },
      'saasPayments/FIXUPI_1001': {
        orderId: 'FIXUPI_1001',
        tenantId: 'gym_1',
        tenantName: 'IronForge Athletic Club',
        ownerUid: 'owner_1',
        ownerEmail: 'owner@ironforge.in',
        paymentType: 'onboarding_and_month_1',
        amountInr: 4999,
        gateway: 'manual_upi',
        status: 'pending_payment',
        utr: null,
        createdAt: '2026-12-06T09:00:00.000Z',
      },
      'saasPayments/FIXUPI_1002': {
        orderId: 'FIXUPI_1002',
        tenantId: 'gym_1',
        tenantName: 'IronForge Athletic Club',
        ownerUid: 'owner_1',
        ownerEmail: 'owner@ironforge.in',
        paymentType: 'monthly_renewal',
        amountInr: 999,
        gateway: 'manual_upi',
        status: 'pending_payment',
        utr: null,
        createdAt: '2026-12-06T09:05:00.000Z',
      },
    });

    const ownerDeps: BillingRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@ironforge.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };
    const saDeps: BillingRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'sa_1',
        email: 'krishna0202thakur@gmail.com',
        name: 'Krishna Thakur',
        emailVerified: true,
        role: 'super_admin',
        tenantId: null,
      }),
    };

    // 1. Submit UTR writes utrLocks/saas_432198765432 + updates saasPayments in one tx
    const submitRes = await handleVerifyUpiUtr(
      { authHeader: 'Bearer o', body: { orderId: 'FIXUPI_1001', utr: '432198765432' } },
      ownerDeps,
    );
    assert.equal(submitRes.status, 200);
    assert.equal(store['utrLocks/saas_432198765432'].status, 'pending_verification');
    assert.equal(store['utrLocks/saas_432198765432'].orderId, 'FIXUPI_1001');

    // 2. Duplicate UTR on another order returns 409 CONFLICT
    const dupRes = await handleVerifyUpiUtr(
      { authHeader: 'Bearer o', body: { orderId: 'FIXUPI_1002', utr: '432198765432' } },
      ownerDeps,
    );
    assert.equal(dupRes.status, 409);

    // 3. Super Admin reject records approver, time, amount, rejectionReason & updates lock
    const reject1 = await handleSuperAdminReviewUtr(
      {
        authHeader: 'Bearer sa',
        body: {
          orderId: 'FIXUPI_1001',
          decision: 'reject',
          rejectionReason: 'Amount mismatch in bank app',
        },
      },
      saDeps,
    );
    assert.equal(reject1.status, 200);
    assert.equal((reject1.body as any).alreadyRejected, false);
    assert.equal(store['saasPayments/FIXUPI_1001'].status, 'rejected');
    assert.equal(store['saasPayments/FIXUPI_1001'].verifiedByEmail, 'krishna0202thakur@gmail.com');
    assert.equal(store['saasPayments/FIXUPI_1001'].verifiedAmount, 4999);
    assert.equal(store['saasPayments/FIXUPI_1001'].verifiedAt, fixedNow.toISOString());
    assert.equal(store['saasPayments/FIXUPI_1001'].rejectionReason, 'Amount mismatch in bank app');
    assert.equal(store['utrLocks/saas_432198765432'].status, 'rejected');

    // 4. Repeat reject is idempotent (does not duplicate audit logs)
    const reject2 = await handleSuperAdminReviewUtr(
      {
        authHeader: 'Bearer sa',
        body: {
          orderId: 'FIXUPI_1001',
          decision: 'reject',
          rejectionReason: 'Should not overwrite',
        },
      },
      saDeps,
    );
    assert.equal(reject2.status, 200);
    assert.equal((reject2.body as any).alreadyRejected, true);
    assert.equal(listAuditLogs(store).length, 1);

    // 5. Submit fresh UTR on second order, approve twice -> idempotent single period extension & single approve audit log
    const submit2 = await handleVerifyUpiUtr(
      { authHeader: 'Bearer o', body: { orderId: 'FIXUPI_1002', utr: '998877665544' } },
      ownerDeps,
    );
    assert.equal(submit2.status, 200);

    const approve1 = await handleSuperAdminReviewUtr(
      { authHeader: 'Bearer sa', body: { orderId: 'FIXUPI_1002', decision: 'approve' } },
      saDeps,
    );
    assert.equal(approve1.status, 200);
    assert.equal((approve1.body as any).alreadyPaid, false);
    const periodAfterFirst = store['tenants/gym_1'].currentPeriodEnd;
    assert.equal(store['saasPayments/FIXUPI_1002'].verifiedByEmail, 'krishna0202thakur@gmail.com');
    assert.equal(store['saasPayments/FIXUPI_1002'].verifiedAmount, 999);
    assert.equal(store['utrLocks/saas_998877665544'].status, 'approved');

    const approve2 = await handleSuperAdminReviewUtr(
      { authHeader: 'Bearer sa', body: { orderId: 'FIXUPI_1002', decision: 'approve' } },
      saDeps,
    );
    assert.equal(approve2.status, 200);
    assert.equal((approve2.body as any).alreadyPaid, true);
    assert.deepEqual(store['tenants/gym_1'].currentPeriodEnd, periodAfterFirst);
    assert.equal(listAuditLogs(store).length, 2);

    // Rejecting an already-paid order returns 409 CONFLICT
    const rejectAfterPay = await handleSuperAdminReviewUtr(
      {
        authHeader: 'Bearer sa',
        body: { orderId: 'FIXUPI_1002', decision: 'reject', rejectionReason: 'Too late' },
      },
      saDeps,
    );
    assert.equal(rejectAfterPay.status, 409);
  });

  it('Member UPI: atomic utrLocks, idempotent approve/reject, rejectionReason + approver trail, conflict guards', async () => {
    const fixedNow = new Date('2026-12-06T11:00:00.000Z');
    const rateLimitStore = createMemoryRateLimitStore();
    const { db, store } = createMoneyMockDb({
      'tenants/gym_1': {
        id: 'gym_1',
        name: 'IronForge',
        ownerUid: 'owner_1',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
      },
      'tenants/gym_1/plans/plan_m': {
        tenantId: 'gym_1',
        name: 'Monthly Gold',
        durationDays: 30,
        price: 2500,
        isActive: true,
      },
      'tenants/gym_1/members/mem_1': {
        tenantId: 'gym_1',
        uid: 'u_mem_1',
        name: 'Neha Kapoor',
        status: 'active',
        expiryDate: '2026-12-10',
      },
      'tenants/gym_1/payments/MEMUPI_1': {
        tenantId: 'gym_1',
        memberId: 'mem_1',
        memberName: 'Neha Kapoor',
        planId: 'plan_m',
        planName: 'Monthly Gold',
        amount: 2500,
        currency: 'INR',
        method: 'UPI',
        status: 'pending',
        gateway: 'direct_upi',
        gatewayOrderId: 'MEMUPI_1',
      },
      'tenants/gym_1/payments/MEMUPI_2': {
        tenantId: 'gym_1',
        memberId: 'mem_1',
        memberName: 'Neha Kapoor',
        planId: 'plan_m',
        planName: 'Monthly Gold',
        amount: 2500,
        currency: 'INR',
        method: 'UPI',
        status: 'pending',
        gateway: 'direct_upi',
        gatewayOrderId: 'MEMUPI_2',
      },
    });

    const memberDeps: OperationsRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'u_mem_1',
        email: 'neha@ironforge.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };
    const ownerDeps: OperationsRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@ironforge.in',
        name: 'Vikram Owner',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };

    // Submit UTR 112233445566 -> creates tenant utrLock
    const sub1 = await handleMemberUpiVerifyUtr(
      { authHeader: 'Bearer m', body: { orderId: 'MEMUPI_1', utr: '112233445566' } },
      memberDeps,
    );
    assert.equal(sub1.status, 200);
    assert.equal(store['tenants/gym_1/utrLocks/112233445566'].status, 'pending_verification');

    // Duplicate UTR blocked on second payment
    const subDup = await handleMemberUpiVerifyUtr(
      { authHeader: 'Bearer m', body: { orderId: 'MEMUPI_2', utr: '112233445566' } },
      memberDeps,
    );
    assert.equal(subDup.status, 409);

    // Owner approves MEMUPI_1 twice -> extends expiry ONCE (2026-12-10 + 30d = 2027-01-09) & single audit log
    const app1 = await handleOwnerReviewMemberPayment(
      { authHeader: 'Bearer o', body: { paymentId: 'MEMUPI_1', decision: 'approve' } },
      ownerDeps,
    );
    assert.equal(app1.status, 200);
    assert.equal((app1.body as any).alreadyPaid, false);
    assert.equal(store['tenants/gym_1/members/mem_1'].expiryDate, '2027-01-09');
    assert.equal(store['tenants/gym_1/utrLocks/112233445566'].status, 'approved');
    assert.equal(store['tenants/gym_1/payments/MEMUPI_1'].verifiedByEmail, 'owner@ironforge.in');
    assert.equal(store['tenants/gym_1/payments/MEMUPI_1'].verifiedAmount, 2500);

    const app2 = await handleOwnerReviewMemberPayment(
      { authHeader: 'Bearer o', body: { paymentId: 'MEMUPI_1', decision: 'approve' } },
      ownerDeps,
    );
    assert.equal(app2.status, 200);
    assert.equal((app2.body as any).alreadyPaid, true);
    assert.equal(store['tenants/gym_1/members/mem_1'].expiryDate, '2027-01-09');
    assert.equal(listAuditLogs(store).length, 1);

    // Submit UTR for MEMUPI_2, reject twice -> idempotent rejectionReason + audit log
    await handleMemberUpiVerifyUtr(
      { authHeader: 'Bearer m', body: { orderId: 'MEMUPI_2', utr: '223344556677' } },
      memberDeps,
    );
    const rej1 = await handleOwnerReviewMemberPayment(
      {
        authHeader: 'Bearer o',
        body: {
          paymentId: 'MEMUPI_2',
          decision: 'reject',
          rejectionReason: 'UTR not credited yet',
        },
      },
      ownerDeps,
    );
    assert.equal(rej1.status, 200);
    assert.equal((rej1.body as any).alreadyRejected, false);
    assert.equal(store['tenants/gym_1/payments/MEMUPI_2'].rejectionReason, 'UTR not credited yet');
    assert.equal(store['tenants/gym_1/utrLocks/223344556677'].status, 'rejected');

    const rej2 = await handleOwnerReviewMemberPayment(
      {
        authHeader: 'Bearer o',
        body: { paymentId: 'MEMUPI_2', decision: 'reject', rejectionReason: 'Duplicate' },
      },
      ownerDeps,
    );
    assert.equal(rej2.status, 200);
    assert.equal((rej2.body as any).alreadyRejected, true);
    assert.equal(listAuditLogs(store).length, 2);
  });

  it('Manual counter payment & Gym Store order hardening: server invoice, atomic UTR lock, idempotent stock deduction, safe member cancel', async () => {
    const fixedNow = new Date('2026-12-06T12:15:00.000Z');
    const rateLimitStore = createMemoryRateLimitStore();
    const { db, store } = createMoneyMockDb({
      'tenants/gym_1': {
        id: 'gym_1',
        name: 'IronForge',
        ownerUid: 'owner_1',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currency: 'INR',
        taxLabel: 'GST',
        taxRate: 18,
      },
      'tenants/gym_1/storeItems/whey_1': {
        id: 'whey_1',
        tenantId: 'gym_1',
        name: 'Gold Whey 2kg',
        priceInr: 4499,
        stockQty: 5,
        isActive: true,
      },
      'tenants/gym_1/storeOrders/ord_upi': {
        id: 'ord_upi',
        tenantId: 'gym_1',
        orderCode: 'ORD-UPI1',
        memberId: 'mem_1',
        memberUid: 'u_mem_1',
        memberName: 'Rohan',
        items: [{ itemId: 'whey_1', name: 'Gold Whey 2kg', qty: 2, unitPriceInr: 4499 }],
        subtotalInr: 8998,
        paymentMethod: 'direct_upi',
        utrReference: '556677889900',
        paymentStatus: 'pending_verification',
        fulfillmentStatus: 'placed',
      },
      'tenants/gym_1/storeOrders/ord_desk': {
        id: 'ord_desk',
        tenantId: 'gym_1',
        orderCode: 'ORD-DESK1',
        memberId: 'mem_1',
        memberUid: 'u_mem_1',
        memberName: 'Rohan',
        items: [{ itemId: 'whey_1', name: 'Gold Whey 2kg', qty: 1, unitPriceInr: 4499 }],
        subtotalInr: 4499,
        paymentMethod: 'pay_at_desk',
        paymentStatus: 'pay_at_desk',
        fulfillmentStatus: 'placed',
      },
    });

    const ownerAuthDeps: AuthorityRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@ironforge.in',
        name: 'Owner',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };
    const ownerOpsDeps: OperationsRouteDeps = { ...ownerAuthDeps };
    const memberOpsDeps: OperationsRouteDeps = {
      db,
      now: () => fixedNow,
      rateLimitStore,
      authenticate: async () => ({
        uid: 'u_mem_1',
        email: 'rohan@ironforge.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };

    // 1. Server manual payment records FXG-20261206-0001 + locks optional UTR + writes audit log
    const manual1 = await handleRecordManualPayment(
      {
        authHeader: 'Bearer o',
        ip: '203.0.113.10',
        body: {
          memberId: 'walk-in',
          memberName: 'Siddharth',
          planName: 'Personal Training Pack',
          amount: 3200,
          method: 'UPI',
          utrReference: '667788990011',
        },
      },
      ownerAuthDeps,
    );
    assert.equal(manual1.status, 201);
    const p = (manual1.body as any).payment;
    assert.equal(p.invoiceNo, 'FXG-20261206-0001');
    assert.equal(p.verifiedByEmail, 'owner@ironforge.in');
    assert.equal(p.verifiedAmount, 3200);
    assert.equal(store['tenants/gym_1/utrLocks/667788990011'].status, 'approved');

    // Duplicate UTR in manual payment -> 409 CONFLICT
    const manualDup = await handleRecordManualPayment(
      {
        authHeader: 'Bearer o',
        ip: '203.0.113.10',
        body: {
          memberId: 'walk-in',
          memberName: 'Another',
          planName: 'PT',
          amount: 3200,
          method: 'UPI',
          utrReference: '667788990011',
        },
      },
      ownerAuthDeps,
    );
    assert.equal(manualDup.status, 409);

    // 2. Store order approve_upi twice -> deducts stock ONCE (5 -> 3) & records approver + utrLock approved
    const storeApp1 = await handleOwnerReviewStoreOrder(
      { authHeader: 'Bearer o', body: { orderId: 'ord_upi', action: 'approve_upi' } },
      ownerOpsDeps,
    );
    assert.equal(storeApp1.status, 200);
    assert.equal(store['tenants/gym_1/storeItems/whey_1'].stockQty, 3);
    assert.equal(store['tenants/gym_1/storeOrders/ord_upi'].verifiedByEmail, 'owner@ironforge.in');
    assert.equal(store['tenants/gym_1/utrLocks/556677889900'].status, 'approved');

    const storeApp2 = await handleOwnerReviewStoreOrder(
      { authHeader: 'Bearer o', body: { orderId: 'ord_upi', action: 'approve_upi' } },
      ownerOpsDeps,
    );
    assert.equal(storeApp2.status, 200);
    assert.equal((storeApp2.body as any).alreadyReviewed, true);
    assert.equal(store['tenants/gym_1/storeItems/whey_1'].stockQty, 3);

    // 3. Member cannot cancel already-paid store order (409), CAN cancel unpaid pay_at_desk order
    const cancelPaid = await handleMemberCancelStoreOrder(
      { authHeader: 'Bearer m', body: { orderId: 'ord_upi' } },
      memberOpsDeps,
    );
    assert.equal(cancelPaid.status, 409);

    const cancelDesk = await handleMemberCancelStoreOrder(
      { authHeader: 'Bearer m', body: { orderId: 'ord_desk' } },
      memberOpsDeps,
    );
    assert.equal(cancelDesk.status, 200);
    assert.equal(store['tenants/gym_1/storeOrders/ord_desk'].fulfillmentStatus, 'cancelled');
  });
});
