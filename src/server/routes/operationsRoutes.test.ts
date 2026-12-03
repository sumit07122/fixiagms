import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleMemberUpiCreateOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
  handleBookClass,
  handleCancelClassBooking,
  handleJoinTrainerWithInvite,
  type OperationsRouteDeps,
} from './operationsRoutes';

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

describe('operationsRoutes', () => {
  it('creates Member UPI order, prevents duplicate UTR replay within tenant, and keeps expiry untouched until Owner approves', async () => {
    const fixedNow = new Date('2026-12-03T10:00:00.000Z');
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Krypton Fitness',
          status: 'active',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
          currentPeriodEnd: '2027-01-15T00:00:00.000Z',
          gymUpiVpa: 'krypton@okaxis',
          gymPayeeName: 'Krypton Fitness Club',
          ownerUid: 'owner_1',
          taxLabel: 'GST',
          taxRate: 18,
        },
      },
      plans: {
        plan_qtr: {
          tenantId: 'gym_1',
          name: 'Quarterly Pro',
          durationDays: 90,
          price: 4500,
          currency: 'INR',
          isActive: true,
        },
      },
      members: {
        mem_1: {
          tenantId: 'gym_1',
          uid: 'member_uid_1',
          name: 'Aarav',
          email: 'aarav@gym.in',
          status: 'active',
          expiryDate: '2026-12-10',
        },
      },
      payments: {
        PAY_OLD: {
          tenantId: 'gym_1',
          memberId: 'mem_99',
          status: 'paid',
          gatewayPaymentId: '112233445566',
        },
      },
    });

    const memberDeps: OperationsRouteDeps = {
      db,
      now: () => fixedNow,
      authenticate: async () => ({
        uid: 'member_uid_1',
        email: 'aarav@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };

    const created = await handleMemberUpiCreateOrder(
      { authHeader: 'Bearer tok', body: { planId: 'plan_qtr' } },
      memberDeps,
    );
    assert.equal(created.status, 201);
    const createdBody = created.body as any;
    assert.equal(createdBody.amountInr, 4500);
    assert.equal(createdBody.vpa, 'krypton@okaxis');
    assert.equal(store.payments[createdBody.orderId].status, 'pending');

    // Duplicate UTR replay inside tenant returns 409
    const dupUtr = await handleMemberUpiVerifyUtr(
      {
        authHeader: 'Bearer tok',
        body: { orderId: createdBody.orderId, utr: '112233445566' },
      },
      memberDeps,
    );
    assert.equal(dupUtr.status, 409);

    // Valid unique UTR transitions to pending_verification and does NOT change member expiryDate yet
    const validUtr = await handleMemberUpiVerifyUtr(
      {
        authHeader: 'Bearer tok',
        body: { orderId: createdBody.orderId, utr: '778899001122' },
      },
      memberDeps,
    );
    assert.equal(validUtr.status, 200);
    assert.equal(store.payments[createdBody.orderId].status, 'pending_verification');
    assert.equal(store.members.mem_1.expiryDate, '2026-12-10');

    // Owner approves payment -> status becomes paid & member expiry extends +90 days from 2026-12-10
    const ownerApproved = await handleOwnerReviewMemberPayment(
      {
        authHeader: 'Bearer owner_tok',
        body: { paymentId: createdBody.orderId, decision: 'approve' },
      },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'owner_1',
          email: 'owner@krypton.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(ownerApproved.status, 200);
    assert.equal(store.payments[createdBody.orderId].status, 'paid');
    assert.equal(store.members.mem_1.expiryDate, '2027-03-10');
  });

  it('prevents overbooking and double-booking on classes, and frees capacity on cancel', async () => {
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Apex',
          status: 'active',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
          currentPeriodEnd: '2027-01-15T00:00:00.000Z',
        },
      },
      members: {
        mem_1: { tenantId: 'gym_1', uid: 'u_1', name: 'Kabir' },
        mem_2: { tenantId: 'gym_1', uid: 'u_2', name: 'Meera' },
      },
      classes: {
        cls_hiit: {
          tenantId: 'gym_1',
          title: 'Evening HIIT Burn',
          dateIso: '2026-12-05',
          startTime: '18:30',
          capacity: 1,
          bookedCount: 0,
          status: 'scheduled',
        },
      },
    });

    const user1Deps: OperationsRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'u_1',
        email: 'u1@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
      }),
    };

    const user2Deps: OperationsRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'u_2',
        email: 'u2@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
      }),
    };

    const firstBook = await handleBookClass(
      { authHeader: 'Bearer 1', body: { classId: 'cls_hiit' } },
      user1Deps,
    );
    assert.equal(firstBook.status, 201);
    assert.equal(store.classes.cls_hiit.bookedCount, 1);

    // Double-booking by same user returns 409
    const doubleBook = await handleBookClass(
      { authHeader: 'Bearer 1', body: { classId: 'cls_hiit' } },
      user1Deps,
    );
    assert.equal(doubleBook.status, 409);

    // Full class rejects user 2 with 409
    const fullBook = await handleBookClass(
      { authHeader: 'Bearer 2', body: { classId: 'cls_hiit' } },
      user2Deps,
    );
    assert.equal(fullBook.status, 409);

    // Cancelling frees spot
    const cancel = await handleCancelClassBooking(
      { authHeader: 'Bearer 1', body: { classId: 'cls_hiit' } },
      user1Deps,
    );
    assert.equal(cancel.status, 200);
    assert.equal(store.classes.cls_hiit.bookedCount, 0);

    // Now user 2 can book
    const rebook = await handleBookClass(
      { authHeader: 'Bearer 2', body: { classId: 'cls_hiit' } },
      user2Deps,
    );
    assert.equal(rebook.status, 201);
    assert.equal(store.classes.cls_hiit.bookedCount, 1);
  });

  it('rejects invalid/wrong-email TrainerInvite (403) and atomically consumes valid invite to assign trainer role', async () => {
    const { db, store } = createMockDb({
      tenants: {
        gym_1: {
          name: 'Apex',
          status: 'active',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
          currentPeriodEnd: '2027-01-15T00:00:00.000Z',
        },
      },
      trainerInvites: {
        inv_email: {
          tenantId: 'gym_1',
          code: 'TRAIN-VIP1',
          allowedEmail: 'coach.vip@apex.in',
          isActive: true,
        },
        inv_dead: {
          tenantId: 'gym_1',
          code: 'TRAIN-DEAD',
          isActive: false,
        },
      },
    });

    const wrongEmail = await handleJoinTrainerWithInvite(
      { authHeader: 'Bearer tok', body: { inviteCode: 'TRAIN-VIP1', name: 'Intruder' } },
      {
        db,
        verifyTokenOnly: async () => ({
          uid: 'new_uid_1',
          email: 'other@evil.com',
          emailVerified: true,
        }),
      },
    );
    assert.equal(wrongEmail.status, 403);

    const inactive = await handleJoinTrainerWithInvite(
      { authHeader: 'Bearer tok', body: { inviteCode: 'TRAIN-DEAD', name: 'Coach' } },
      {
        db,
        verifyTokenOnly: async () => ({
          uid: 'new_uid_1',
          email: 'coach.vip@apex.in',
          emailVerified: true,
        }),
      },
    );
    assert.equal(inactive.status, 403);

    const valid = await handleJoinTrainerWithInvite(
      { authHeader: 'Bearer tok', body: { inviteCode: 'train-vip1', name: 'Coach Vikram' } },
      {
        db,
        verifyTokenOnly: async () => ({
          uid: 'new_uid_1',
          email: 'coach.vip@apex.in',
          emailVerified: true,
        }),
      },
    );
    assert.equal(valid.status, 200);
    assert.equal(store.users.new_uid_1.role, 'trainer');
    assert.equal(store.users.new_uid_1.tenantId, 'gym_1');
    assert.equal(store.trainerInvites.inv_email.isActive, false);
    assert.equal(store.trainerInvites.inv_email.usedByUid, 'new_uid_1');
  });
});
