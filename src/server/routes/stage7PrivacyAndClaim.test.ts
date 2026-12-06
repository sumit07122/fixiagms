import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  handleDeleteMyAccount,
  handleExportMyData,
  handleGenerateMemberClaimCode,
  handleRedeemMemberClaimCode,
} from './privacyAndClaimRoutes.js';
import type { DistributedRateLimitStore } from '../rateLimit.js';

interface MockDocData {
  [key: string]: unknown;
}

function createStage7MockDb(initialPaths: Record<string, MockDocData>) {
  const store: Record<string, MockDocData> = JSON.parse(JSON.stringify(initialPaths));

  const matchesPathPrefix = (docPath: string, prefix: string) => {
    if (!docPath.startsWith(prefix + '/')) return false;
    return !docPath.slice(prefix.length + 1).includes('/');
  };

  const makeQuery = (
    prefix: string,
    filters: Array<{ field: string; val: unknown }> = [],
    maxCount?: number,
  ) => ({
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(prefix, [...filters, { field, val }], maxCount),
    orderBy: () => makeQuery(prefix, filters, maxCount),
    limit: (n: number) => makeQuery(prefix, filters, n),
    get: async () => {
      let entries = Object.entries(store).filter(([p, data]) => {
        return matchesPathPrefix(p, prefix) && filters.every((f) => data[f.field] === f.val);
      });
      if (typeof maxCount === 'number') {
        entries = entries.slice(0, maxCount);
      }
      return {
        empty: entries.length === 0,
        docs: entries.map(([p, doc]) => ({
          id: p.split('/').pop()!,
          exists: true,
          ref: makeDocRef(p, p.split('/').pop()!),
          data: () => ({ ...doc }),
        })),
      };
    },
  });

  let autoCounter = 1;
  const makeColRef = (prefix: string): any => ({
    doc: (id?: string) => {
      const resolvedId = id || `auto_${autoCounter++}`;
      return makeDocRef(`${prefix}/${resolvedId}`, resolvedId);
    },
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(prefix, [{ field, val }]),
    orderBy: () => makeQuery(prefix, []),
    limit: (n: number) => makeQuery(prefix, [], n),
    get: async () => makeQuery(prefix, []).get(),
  });

  const makeDocRef = (docPath: string, id: string): any => ({
    id,
    path: docPath,
    collection: (sub: string) => makeColRef(`${docPath}/${sub}`),
    get: async () => {
      const data = store[docPath];
      return {
        exists: Boolean(data),
        id,
        ref: makeDocRef(docPath, id),
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: MockDocData, opts?: { merge?: boolean }) => {
      store[docPath] = opts?.merge && store[docPath] ? { ...store[docPath], ...data } : { ...data };
    },
    update: async (updates: MockDocData) => {
      if (!store[docPath]) throw new Error(`Missing ${docPath}`);
      store[docPath] = { ...store[docPath], ...updates };
    },
    delete: async () => {
      delete store[docPath];
    },
  });

  const db = {
    collection: (col: string) => makeColRef(col),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string; id: string }) => {
          const data = store[ref.path];
          return {
            exists: Boolean(data),
            id: ref.id,
            data: () => (data ? { ...data } : undefined),
          };
        },
        update: (ref: { path: string }, updates: MockDocData) => {
          store[ref.path] = { ...store[ref.path], ...updates };
        },
        set: (ref: { path: string }, data: MockDocData, opts?: { merge?: boolean }) => {
          store[ref.path] =
            opts?.merge && store[ref.path] ? { ...store[ref.path], ...data } : { ...data };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as any, store };
}

const unlimitedRateStore: DistributedRateLimitStore = {
  increment: async () => ({ count: 1, resetAtMs: Date.now() + 60_000, backend: 'custom' }),
};

describe('Stage 7 — 6-digit member claim code lockout & expiry', () => {
  const baseTime = new Date('2026-12-06T10:00:00.000Z');

  it('issues a hashed 6-digit code expiring in 10 minutes and redeems it atomically', async () => {
    const { db, store } = createStage7MockDb({
      'tenantSlugs/ironforge': { tenantId: 'ironforge' },
      'tenants/ironforge': {
        name: 'IronForge Athletic Club',
        slug: 'ironforge',
        status: 'active',
      },
      'tenants/ironforge/members/mem_rohan': {
        tenantId: 'ironforge',
        name: 'Rohan Kulkarni',
        email: 'rohan@example.com',
        phone: '+91 9876543210',
        status: 'active',
        expiryDate: '2027-02-01',
        uid: null,
      },
    });

    const issued = await handleGenerateMemberClaimCode(
      {
        authHeader: 'Bearer owner-tok',
        body: { memberId: 'mem_rohan' },
        ip: '127.0.0.1',
      },
      {
        db,
        now: () => baseTime,
        generateSixDigitCode: () => '482910',
        verifyActor: async () => ({
          uid: 'owner_1',
          email: 'owner@ironforge.in',
          role: 'owner',
          tenantId: 'ironforge',
          name: 'Aarav',
          emailVerified: true,
        }),
      },
    );

    assert.equal(issued.status, 201);
    const issuedBody = issued.body as { claimCode: string; expiryMinutes: number };
    assert.equal(issuedBody.claimCode, '482910');
    assert.equal(issuedBody.expiryMinutes, 10);

    // Ensure raw code is NOT persisted in Firestore
    const storedClaim = store['tenants/ironforge/memberClaimCodes/mem_rohan'];
    assert.ok(storedClaim);
    assert.equal(storedClaim.codeHash !== '482910', true);
    assert.equal(JSON.stringify(storedClaim).includes('482910'), false);

    // Redeem 4 minutes later
    const redeemTime = new Date(baseTime.getTime() + 4 * 60 * 1000);
    const redeemed = await handleRedeemMemberClaimCode(
      {
        authHeader: 'Bearer member-tok',
        body: {
          gymCode: 'ironforge',
          claimCode: '482910',
          dpdpConsentAccepted: true,
          dpdpConsentAcceptedAt: redeemTime.toISOString(),
        },
        ip: '127.0.0.1',
      },
      {
        db,
        now: () => redeemTime,
        rateLimitStore: unlimitedRateStore,
        verifyTokenOnly: async () => ({
          uid: 'uid_rohan',
          email: 'rohan@example.com',
          emailVerified: true,
        }),
      },
    );

    assert.equal(redeemed.status, 200);
    assert.equal(store['tenants/ironforge/members/mem_rohan']?.uid, 'uid_rohan');
    assert.equal(store['users/uid_rohan']?.memberId, 'mem_rohan');
    assert.equal(store['users/uid_rohan']?.dpdpConsentLocation, true);
    assert.equal(store['users/uid_rohan']?.dpdpConsentHealthData, true);
    assert.ok(store['tenants/ironforge/memberClaimCodes/mem_rohan']?.usedAt);
  });

  it('rejects a 6-digit claim code after 10 minutes with HTTP 410', async () => {
    const { db } = createStage7MockDb({
      'tenantSlugs/ironforge': { tenantId: 'ironforge' },
      'tenants/ironforge': { name: 'IronForge', slug: 'ironforge', status: 'active' },
      'tenants/ironforge/members/mem_1': {
        tenantId: 'ironforge',
        name: 'Meera',
        email: 'meera@example.com',
        status: 'active',
        expiryDate: '2027-01-01',
      },
    });

    await handleGenerateMemberClaimCode(
      { authHeader: 'Bearer tok', body: { memberId: 'mem_1' } },
      {
        db,
        now: () => baseTime,
        generateSixDigitCode: () => '123456',
        verifyActor: async () => ({
          uid: 'owner_1',
          email: 'owner@ironforge.in',
          role: 'owner',
          tenantId: 'ironforge',
          name: 'Owner',
          emailVerified: true,
        }),
      },
    );

    const expiredTime = new Date(baseTime.getTime() + 10 * 60 * 1000 + 1000);
    const res = await handleRedeemMemberClaimCode(
      {
        authHeader: 'Bearer tok',
        body: { gymCode: 'ironforge', claimCode: '123456' },
        ip: '127.0.0.1',
      },
      {
        db,
        now: () => expiredTime,
        rateLimitStore: unlimitedRateStore,
        verifyTokenOnly: async () => ({
          uid: 'uid_meera',
          email: 'meera@example.com',
          emailVerified: true,
        }),
      },
    );

    assert.equal(res.status, 410);
    assert.equal((res.body as { code?: string }).code, 'CLAIM_EXPIRED');
  });

  it('locks for 1 hour after 5 failed attempts and blocks even the right code during the lock', async () => {
    const { db } = createStage7MockDb({
      'tenantSlugs/ironforge': { tenantId: 'ironforge' },
      'tenants/ironforge': { name: 'IronForge', slug: 'ironforge', status: 'active' },
      'tenants/ironforge/members/mem_1': {
        tenantId: 'ironforge',
        name: 'Vikram',
        email: 'vikram@example.com',
        status: 'active',
        expiryDate: '2027-01-01',
      },
    });

    await handleGenerateMemberClaimCode(
      { authHeader: 'Bearer tok', body: { memberId: 'mem_1' } },
      {
        db,
        now: () => baseTime,
        generateSixDigitCode: () => '909090',
        verifyActor: async () => ({
          uid: 'owner_1',
          email: 'owner@ironforge.in',
          role: 'owner',
          tenantId: 'ironforge',
          name: 'Owner',
          emailVerified: true,
        }),
      },
    );

    // 4 wrong attempts -> 400
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await handleRedeemMemberClaimCode(
        {
          authHeader: 'Bearer tok',
          body: { gymCode: 'ironforge', claimCode: '00000' + attempt },
          ip: '127.0.0.1',
        },
        {
          db,
          now: () => new Date(baseTime.getTime() + attempt * 1000),
          rateLimitStore: unlimitedRateStore,
          verifyTokenOnly: async () => ({
            uid: 'uid_vikram',
            email: 'vikram@example.com',
            emailVerified: true,
          }),
        },
      );
      assert.equal(res.status, 400);
      assert.equal((res.body as { attemptsRemaining?: number }).attemptsRemaining, 5 - attempt);
    }

    // 5th wrong attempt -> 423 locked for 1 hour
    const fifth = await handleRedeemMemberClaimCode(
      {
        authHeader: 'Bearer tok',
        body: { gymCode: 'ironforge', claimCode: '111111' },
        ip: '127.0.0.1',
      },
      {
        db,
        now: () => new Date(baseTime.getTime() + 5000),
        rateLimitStore: unlimitedRateStore,
        verifyTokenOnly: async () => ({
          uid: 'uid_vikram',
          email: 'vikram@example.com',
          emailVerified: true,
        }),
      },
    );
    assert.equal(fifth.status, 423);
    assert.equal((fifth.body as { code?: string }).code, 'CLAIM_LOCKED');

    // 6th attempt 2 minutes later WITH THE RIGHT CODE -> still 423 locked!
    const sixth = await handleRedeemMemberClaimCode(
      {
        authHeader: 'Bearer tok',
        body: { gymCode: 'ironforge', claimCode: '909090' },
        ip: '127.0.0.1',
      },
      {
        db,
        now: () => new Date(baseTime.getTime() + 2 * 60 * 1000),
        rateLimitStore: unlimitedRateStore,
        verifyTokenOnly: async () => ({
          uid: 'uid_vikram',
          email: 'vikram@example.com',
          emailVerified: true,
        }),
      },
    );
    assert.equal(sixth.status, 423);
    assert.equal((sixth.body as { code?: string }).code, 'CLAIM_LOCKED');
  });
});

describe('Stage 7 — DPDP JSON export, account deletion anonymization & inspect guard', () => {
  const now = new Date('2026-12-06T12:00:00.000Z');

  it('exports personal records as JSON and anonymizes personal fields while retaining GST invoices', async () => {
    const { db, store } = createStage7MockDb({
      'users/uid_rohan': {
        uid: 'uid_rohan',
        name: 'Rohan Kulkarni',
        email: 'rohan@example.com',
        role: 'member',
        tenantId: 'ironforge',
        memberId: 'mem_rohan',
        joinedTenants: [{ tenantId: 'ironforge', role: 'member', memberId: 'mem_rohan' }],
        dpdpConsentAcceptedAt: '2026-11-01T09:00:00.000Z',
        dpdpConsentLocation: true,
        dpdpConsentHealthData: true,
        dpdpConsentVersion: '2026-dpdp-v1',
        createdAt: '2026-11-01T09:00:00.000Z',
      },
      'tenants/ironforge/members/mem_rohan': {
        tenantId: 'ironforge',
        uid: 'uid_rohan',
        name: 'Rohan Kulkarni',
        email: 'rohan@example.com',
        phone: '+91 9876543210',
        address: 'Indiranagar, Bengaluru',
        emergencyContact: '9876500000',
        claimedLookupKey: '9876543210',
        status: 'active',
        expiryDate: '2027-02-01',
      },
      'tenants/ironforge/memberLookups/9876543210': {
        memberId: 'mem_rohan',
        phone: '+91 9876543210',
      },
      'tenants/ironforge/memberClaimCodes/mem_rohan': {
        memberId: 'mem_rohan',
        codeHash: 'abc',
      },
      'tenants/ironforge/attendance/att_1': {
        tenantId: 'ironforge',
        memberId: 'mem_rohan',
        memberName: 'Rohan Kulkarni',
        method: 'Pass',
      },
      'tenants/ironforge/bodyMetrics/bm_1': {
        tenantId: 'ironforge',
        memberId: 'mem_rohan',
        weightKg: 76.5,
      },
      'tenants/ironforge/payments/pay_1': {
        tenantId: 'ironforge',
        memberId: 'mem_rohan',
        memberName: 'Rohan Kulkarni',
        amount: 3540,
        subtotal: 3000,
        taxAmount: 540,
        taxLabel: 'GST',
        taxNumber: '29AABCI1234F1Z5',
        taxRate: 18,
        invoiceNo: 'INV-2026-0099',
        gatewayPaymentId: 'UTR998877665544',
        status: 'paid',
      },
      'tenants/ironforge/storeOrders/ord_1': {
        tenantId: 'ironforge',
        memberId: 'mem_rohan',
        memberName: 'Rohan Kulkarni',
        memberPhone: '+91 9876543210',
        orderCode: 'ORD-5511',
        subtotalInr: 2299,
      },
    });

    const verifyTokenOnly = async () => ({
      uid: 'uid_rohan',
      email: 'rohan@example.com',
      emailVerified: true,
    });

    // 1. Export JSON
    const exported = await handleExportMyData(
      { authHeader: 'Bearer tok', body: {}, ip: '127.0.0.1' },
      { db, now: () => now, verifyTokenOnly },
    );
    assert.equal(exported.status, 200);
    const expBody = exported.body as {
      account: { dpdpConsentAcceptedAt: string; dpdpConsentLocation: boolean };
      records: { members: unknown[]; attendance: unknown[]; bodyMetrics: unknown[]; payments: unknown[] };
    };
    assert.equal(expBody.account.dpdpConsentAcceptedAt, '2026-11-01T09:00:00.000Z');
    assert.equal(expBody.account.dpdpConsentLocation, true);
    assert.equal(expBody.records.members.length, 1);
    assert.equal(expBody.records.attendance.length, 1);
    assert.equal(expBody.records.bodyMetrics.length, 1);
    assert.equal(expBody.records.payments.length, 1);

    // 2. Delete account -> anonymize PII, retain GST invoices under "Deleted member"
    const deleted = await handleDeleteMyAccount(
      { authHeader: 'Bearer tok', body: { confirmation: 'DELETE' }, ip: '127.0.0.1' },
      { db, now: () => now, verifyTokenOnly },
    );
    assert.equal(deleted.status, 200);
    const delBody = deleted.body as {
      anonymizedMembersCount: number;
      retainedPaymentsCount: number;
      retainedOrdersCount: number;
    };
    assert.equal(delBody.anonymizedMembersCount, 1);
    assert.equal(delBody.retainedPaymentsCount, 1);
    assert.equal(delBody.retainedOrdersCount, 1);

    // Verify member PII wiped
    const anonMember = store['tenants/ironforge/members/mem_rohan'];
    assert.equal(anonMember?.name, 'Deleted member');
    assert.equal(anonMember?.email, '');
    assert.equal(anonMember?.phone, null);
    assert.equal(anonMember?.address, null);
    assert.equal(anonMember?.uid, null);
    assert.equal(anonMember?.isDeleted, true);

    // Phone lookup & active claim code removed
    assert.equal(store['tenants/ironforge/memberLookups/9876543210'], undefined);
    assert.equal(store['tenants/ironforge/memberClaimCodes/mem_rohan'], undefined);

    // GST invoice & payment preserved verbatim except memberName
    const retainedPay = store['tenants/ironforge/payments/pay_1'];
    assert.ok(retainedPay);
    assert.equal(retainedPay.memberName, 'Deleted member');
    assert.equal(retainedPay.invoiceNo, 'INV-2026-0099');
    assert.equal(retainedPay.amount, 3540);
    assert.equal(retainedPay.subtotal, 3000);
    assert.equal(retainedPay.taxAmount, 540);
    assert.equal(retainedPay.taxNumber, '29AABCI1234F1Z5');
    assert.equal(retainedPay.gatewayPaymentId, 'UTR998877665544');

    // Store order retained under Deleted member with phone cleared
    const retainedOrder = store['tenants/ironforge/storeOrders/ord_1'];
    assert.equal(retainedOrder?.memberName, 'Deleted member');
    assert.equal(retainedOrder?.memberPhone, null);
    assert.equal(retainedOrder?.subtotalInr, 2299);

    // User profile anonymized
    assert.equal(store['users/uid_rohan']?.name, 'Deleted member');
    assert.equal(store['users/uid_rohan']?.isDeleted, true);
    assert.equal(store['users/uid_rohan']?.tenantId, null);

    // Audit log written
    const auditEntries = Object.entries(store).filter(([k]) => k.startsWith('auditLogs/'));
    assert.ok(auditEntries.some(([, v]) => v.action === 'ACCOUNT_DELETED_ANONYMIZED'));
  });

  it('blocks claim code generation and account deletion in Super Admin Inspect read-only mode', async () => {
    const { db } = createStage7MockDb({});
    const claimBlocked = await handleGenerateMemberClaimCode(
      {
        authHeader: 'Bearer tok',
        inspectSessionId: 'insp_active_1',
        body: { memberId: 'mem_1' },
      },
      { db },
    );
    assert.equal(claimBlocked.status, 403);
    assert.equal((claimBlocked.body as { code?: string }).code, 'INSPECT_READ_ONLY');

    const deleteBlocked = await handleDeleteMyAccount(
      {
        authHeader: 'Bearer tok',
        inspectSessionId: 'insp_active_1',
        body: { confirmation: 'DELETE' },
      },
      { db },
    );
    assert.equal(deleteBlocked.status, 403);
    assert.equal((deleteBlocked.body as { code?: string }).code, 'INSPECT_READ_ONLY');
  });
});
