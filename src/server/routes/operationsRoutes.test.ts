import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleMemberUpiCreateOrder,
  handleMemberUpiVerifyUtr,
  handleOwnerReviewMemberPayment,
  handleBookClass,
  handleCancelClassBooking,
  handleJoinClassWaitlist,
  handleJoinTrainerWithInvite,
  handleGeofenceAttendance,
  handleMemberFreezeRequest,
  handleMemberUnfreezeRequest,
  handleCreateStoreOrder,
  handleOwnerReviewStoreOrder,
  type OperationsRouteDeps,
} from './operationsRoutes';

interface MockDocData {
  [key: string]: unknown;
}

function createNestedMockDb(initialPaths: Record<string, MockDocData>) {
  const store: Record<string, MockDocData> = JSON.parse(JSON.stringify(initialPaths));

  const matchesPathPrefix = (docPath: string, prefix: string) => {
    if (!docPath.startsWith(prefix + '/')) return false;
    return !docPath.slice(prefix.length + 1).includes('/');
  };

  const makeQuery = (
    prefix: string,
    isGroup: boolean,
    filters: Array<{ field: string; val: unknown }> = [],
    maxCount?: number,
  ) => ({
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(prefix, isGroup, [...filters, { field, val }], maxCount),
    limit: (n: number) => makeQuery(prefix, isGroup, filters, n),
    get: async () => {
      let entries = Object.entries(store).filter(([p, data]) => {
        const pathMatch = isGroup
          ? p.includes(`/${prefix}/`)
          : matchesPathPrefix(p, prefix);
        return pathMatch && filters.every((f) => data[f.field] === f.val);
      });
      if (typeof maxCount === 'number') {
        entries = entries.slice(0, maxCount);
      }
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

  let autoCounter = 1;
  const makeColRef = (prefix: string) => ({
    doc: (id?: string) => {
      const resolvedId = id || `auto_${autoCounter++}`;
      return makeDocRef(`${prefix}/${resolvedId}`, resolvedId);
    },
    where: (field: string, _op: string, val: unknown) =>
      makeQuery(prefix, false, [{ field, val }]),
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
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: MockDocData) => {
      store[docPath] = { ...data };
    },
    update: async (updates: MockDocData) => {
      if (!store[docPath]) throw new Error(`Missing ${docPath}`);
      store[docPath] = { ...store[docPath], ...updates };
    },
  });

  const db = {
    collection: (col: string) => makeColRef(col),
    collectionGroup: (sub: string) => makeQuery(sub, true),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: { path: string }, data: MockDocData) => {
          ops.push(() => {
            store[ref.path] = { ...data };
          });
        },
        update: (ref: { path: string }, updates: MockDocData) => {
          ops.push(() => {
            store[ref.path] = { ...store[ref.path], ...updates };
          });
        },
        commit: async () => {
          ops.forEach((fn) => fn());
        },
      };
    },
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
        set: (ref: { path: string }, data: MockDocData) => {
          store[ref.path] = { ...data };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as any, store };
}

describe('operationsRoutes', () => {
  it('creates Member UPI order under tenants/{tid}/payments, blocks duplicate UTR, and extends expiry on Owner approve', async () => {
    const fixedNow = new Date('2026-12-03T10:00:00.000Z');
    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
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
      'tenants/gym_1/plans/plan_qtr': {
        tenantId: 'gym_1',
        name: 'Quarterly Pro',
        durationDays: 90,
        price: 4500,
        currency: 'INR',
        isActive: true,
      },
      'tenants/gym_1/members/mem_1': {
        tenantId: 'gym_1',
        uid: 'member_uid_1',
        name: 'Aarav',
        email: 'aarav@gym.in',
        status: 'active',
        expiryDate: '2026-12-10',
      },
      'tenants/gym_1/payments/PAY_OLD': {
        tenantId: 'gym_1',
        memberId: 'mem_99',
        status: 'paid',
        gatewayPaymentId: '112233445566',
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
    assert.equal(store[`tenants/gym_1/payments/${createdBody.orderId}`].status, 'pending');

    const dupUtr = await handleMemberUpiVerifyUtr(
      {
        authHeader: 'Bearer tok',
        body: { orderId: createdBody.orderId, utr: '112233445566' },
      },
      memberDeps,
    );
    assert.equal(dupUtr.status, 409);

    const validUtr = await handleMemberUpiVerifyUtr(
      {
        authHeader: 'Bearer tok',
        body: { orderId: createdBody.orderId, utr: '778899001122' },
      },
      memberDeps,
    );
    assert.equal(validUtr.status, 200);
    assert.equal(
      store[`tenants/gym_1/payments/${createdBody.orderId}`].status,
      'pending_verification',
    );
    assert.equal(store['tenants/gym_1/members/mem_1'].expiryDate, '2026-12-10');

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
    assert.equal(store[`tenants/gym_1/payments/${createdBody.orderId}`].status, 'paid');
    assert.equal(store['tenants/gym_1/members/mem_1'].expiryDate, '2027-03-10');
  });

  it('prevents overbooking and double-booking on classes under tenants/{tid}/classes', async () => {
    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
        name: 'Apex',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-01-15T00:00:00.000Z',
      },
      'tenants/gym_1/members/mem_1': { tenantId: 'gym_1', uid: 'u_1', name: 'Kabir', status: 'active', expiryDate: '2027-02-01' },
      'tenants/gym_1/members/mem_2': { tenantId: 'gym_1', uid: 'u_2', name: 'Meera', status: 'active', expiryDate: '2027-02-01' },
      'tenants/gym_1/members/mem_exp': { tenantId: 'gym_1', uid: 'u_exp', name: 'Expired', status: 'expired', expiryDate: '2025-01-01' },
      'tenants/gym_1/classes/cls_hiit': {
        tenantId: 'gym_1',
        title: 'Evening HIIT Burn',
        dateIso: '2026-12-05',
        startTime: '18:30',
        capacity: 1,
        bookedCount: 0,
        status: 'scheduled',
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
    assert.equal(store['tenants/gym_1/classes/cls_hiit'].bookedCount, 1);

    const doubleBook = await handleBookClass(
      { authHeader: 'Bearer 1', body: { classId: 'cls_hiit' } },
      user1Deps,
    );
    assert.equal(doubleBook.status, 409);

    const fullBook = await handleBookClass(
      { authHeader: 'Bearer 2', body: { classId: 'cls_hiit' } },
      user2Deps,
    );
    assert.equal(fullBook.status, 409);

    const expiredBook = await handleBookClass(
      { authHeader: 'Bearer exp', body: { classId: 'cls_hiit' } },
      {
        db,
        authenticate: async () => ({
          uid: 'u_exp',
          email: 'exp@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(expiredBook.status, 403);

    const cancel = await handleCancelClassBooking(
      { authHeader: 'Bearer 1', body: { classId: 'cls_hiit' } },
      user1Deps,
    );
    assert.equal(cancel.status, 200);
    assert.equal(store['tenants/gym_1/classes/cls_hiit'].bookedCount, 0);

    const rebook = await handleBookClass(
      { authHeader: 'Bearer 2', body: { classId: 'cls_hiit' } },
      user2Deps,
    );
    assert.equal(rebook.status, 201);
    assert.equal(store['tenants/gym_1/classes/cls_hiit'].bookedCount, 1);
  });

  it('validates TrainerInvite via collectionGroup and atomically assigns trainer role', async () => {
    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
        name: 'Apex',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-01-15T00:00:00.000Z',
      },
      'tenants/gym_1/trainerInvites/inv_email': {
        tenantId: 'gym_1',
        code: 'TRAIN-VIP1',
        allowedEmail: 'coach.vip@apex.in',
        isActive: true,
      },
      'tenants/gym_1/trainerInvites/inv_dead': {
        tenantId: 'gym_1',
        code: 'TRAIN-DEAD',
        isActive: false,
      },
    });

    const unverified = await handleJoinTrainerWithInvite(
      { authHeader: 'Bearer tok', body: { inviteCode: 'TRAIN-VIP1', name: 'Unverified' } },
      {
        db,
        verifyTokenOnly: async () => ({
          uid: 'new_uid_unv',
          email: 'coach.vip@apex.in',
          emailVerified: false,
        }),
      },
    );
    assert.equal(unverified.status, 403);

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
    assert.equal(store['users/new_uid_1'].role, 'trainer');
    assert.equal(store['users/new_uid_1'].tenantId, 'gym_1');
    assert.equal(store['tenants/gym_1/trainerInvites/inv_email'].isActive, false);
    assert.equal(store['tenants/gym_1/trainerInvites/inv_email'].usedByUid, 'new_uid_1');
  });

  it('auto-records geofence check-in on gym entry and prompts checkout confirmation on exit', async () => {
    const checkInNow = new Date('2026-12-05T07:00:00.000Z');
    const checkOutNow = new Date('2026-12-05T07:45:00.000Z');
    let clock = checkInNow;

    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
        name: 'IronForge Koramangala',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-01-15T00:00:00.000Z',
        lat: 12.9352,
        lng: 77.6245,
        geofenceRadiusMeters: 100,
      },
      'tenants/gym_1/members/mem_1': {
        tenantId: 'gym_1',
        uid: 'member_uid_1',
        name: 'Aarav Sharma',
        status: 'active',
        expiryDate: '2027-02-01',
      },
    });

    const deps: OperationsRouteDeps = {
      db,
      now: () => clock,
      authenticate: async () => ({
        uid: 'member_uid_1',
        email: 'aarav@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };

    // Missing GPS accuracy -> rejected 400
    const missingAcc = await handleGeofenceAttendance(
      { authHeader: 'Bearer m', body: { action: 'auto_check_in', lat: 12.9353, lng: 77.6246 } },
      deps,
    );
    assert.equal(missingAcc.status, 400);

    // Poor GPS accuracy (> 100m) -> rejected 400
    const badAcc = await handleGeofenceAttendance(
      {
        authHeader: 'Bearer m',
        body: { action: 'auto_check_in', lat: 12.9353, lng: 77.6246, accuracyM: 135 },
      },
      deps,
    );
    assert.equal(badAcc.status, 400);

    // Outside radius with spoofed client distanceMeters: 5 -> server ignores client distance & rejects 403
    const farAttempt = await handleGeofenceAttendance(
      {
        authHeader: 'Bearer m',
        body: {
          action: 'auto_check_in',
          lat: 12.95,
          lng: 77.64,
          accuracyM: 18,
          distanceMeters: 5,
        } as any,
      },
      deps,
    );
    assert.equal(farAttempt.status, 403);

    // Inside gym radius with valid accuracy -> auto check-in succeeds with server Haversine distance
    const insideAttempt = await handleGeofenceAttendance(
      {
        authHeader: 'Bearer m',
        body: { action: 'auto_check_in', lat: 12.9353, lng: 77.6246, accuracyM: 18 },
      },
      deps,
    );
    assert.equal(insideAttempt.status, 201);
    const attId = (insideAttempt.body as any).attendance.id;
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].method, 'Geofence');
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].status, 'checked_in');
    assert.match((insideAttempt.body as any).message, /Welcome Aarav/);

    // Move 45 min later far outside gym (>135m hysteresis) -> auto check-out + pending prompt
    clock = checkOutNow;
    const leaveAttempt = await handleGeofenceAttendance(
      {
        authHeader: 'Bearer m',
        body: {
          action: 'auto_check_out',
          lat: 12.9385,
          lng: 77.6285,
          accuracyM: 20,
          attendanceId: attId,
        },
      },
      deps,
    );
    assert.equal(leaveAttempt.status, 200);
    assert.equal((leaveAttempt.body as any).action, 'checked_out');
    assert.equal((leaveAttempt.body as any).durationMinutes, 45);
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].status, 'checked_out');
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].checkOutConfirmationStatus, 'pending');
    assert.match((leaveAttempt.body as any).promptMessage, /IronForge Koramangala/);

    // Member taps "Still Inside Gym" -> reverts check-out cleanly
    const stillInside = await handleGeofenceAttendance(
      { authHeader: 'Bearer m', body: { action: 'still_inside', attendanceId: attId } },
      deps,
    );
    assert.equal(stillInside.status, 200);
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].status, 'checked_in');
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].checkOutConfirmationStatus, 'still_inside');
  });

  it('promotes waitlisted member FIFO on class cancel and extends expiry on membership freeze', async () => {
    const fixedNow = new Date('2026-12-05T08:00:00.000Z');
    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
        name: 'Apex',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-01-15T00:00:00.000Z',
        selfFreezeMaxDays: 14,
      },
      'tenants/gym_1/members/mem_1': { tenantId: 'gym_1', uid: 'u_1', name: 'Kabir', status: 'active', expiryDate: '2026-12-31' },
      'tenants/gym_1/members/mem_2': { tenantId: 'gym_1', uid: 'u_2', name: 'Meera', status: 'active', expiryDate: '2026-12-31' },
      'tenants/gym_1/classes/cls_1': {
        tenantId: 'gym_1',
        title: 'Kettlebell Power',
        dateIso: '2026-12-06',
        startTime: '07:00',
        capacity: 1,
        bookedCount: 1,
        status: 'scheduled',
      },
      'tenants/gym_1/classBookings/cls_1_u_1': {
        tenantId: 'gym_1',
        classId: 'cls_1',
        classTitle: 'Kettlebell Power',
        dateIso: '2026-12-06',
        startTime: '07:00',
        memberId: 'mem_1',
        memberUid: 'u_1',
        memberName: 'Kabir',
        status: 'booked',
      },
    });

    const u2Wait = await handleJoinClassWaitlist(
      { authHeader: 'Bearer 2', body: { classId: 'cls_1' } },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'u_2',
          email: 'u2@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
          memberId: 'mem_2',
        }),
      },
    );
    assert.equal(u2Wait.status, 201);

    const cancelRes = await handleCancelClassBooking(
      { authHeader: 'Bearer 1', body: { classId: 'cls_1' } },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'u_1',
          email: 'u1@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
          memberId: 'mem_1',
        }),
      },
    );
    assert.equal(cancelRes.status, 200);
    assert.equal((cancelRes.body as any).promotedMemberName, 'Meera');
    assert.equal(store['tenants/gym_1/classBookings/cls_1_u_2'].status, 'booked');
    assert.equal(store['tenants/gym_1/classes/cls_1'].bookedCount, 1);

    const freezeRes = await handleMemberFreezeRequest(
      { authHeader: 'Bearer 1', body: { days: 10, reason: 'Business travel' } },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'u_1',
          email: 'u1@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
          memberId: 'mem_1',
        }),
      },
    );
    assert.equal(freezeRes.status, 200);
    assert.equal(store['tenants/gym_1/members/mem_1'].status, 'paused');
    assert.equal(store['tenants/gym_1/members/mem_1'].expiryDate, '2027-01-10');

    // Member resumes early via handleMemberUnfreezeRequest
    const unfreezeRes = await handleMemberUnfreezeRequest(
      { authHeader: 'Bearer 1', body: {} },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'u_1',
          email: 'u1@gym.in',
          emailVerified: true,
          role: 'member',
          tenantId: 'gym_1',
          memberId: 'mem_1',
        }),
      },
    );
    assert.equal(unfreezeRes.status, 200);
    assert.equal(store['tenants/gym_1/members/mem_1'].status, 'active');
    assert.equal(store['tenants/gym_1/members/mem_1'].freezeUntil, null);
  });

  it('validates store order stock, locks 12-digit UPI UTR in utrLocks, and deducts stock on owner approval', async () => {
    const fixedNow = new Date('2026-12-05T11:00:00.000Z');
    const { db, store } = createNestedMockDb({
      'tenants/gym_1': {
        name: 'IronForge',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-01-15T00:00:00.000Z',
        ownerUid: 'owner_1',
        taxRate: 18,
      },
      'tenants/gym_1/members/mem_1': {
        tenantId: 'gym_1',
        uid: 'u_1',
        name: 'Aarav',
        email: 'aarav@gym.in',
        status: 'active',
        expiryDate: '2027-02-01',
      },
      'tenants/gym_1/storeItems/prod_whey': {
        tenantId: 'gym_1',
        name: 'Gold Whey Isolate 2kg',
        priceInr: 5499,
        stockQty: 3,
        isActive: true,
        categorySlug: 'supplements',
      },
    });

    const memberDeps: OperationsRouteDeps = {
      db,
      now: () => fixedNow,
      authenticate: async () => ({
        uid: 'u_1',
        email: 'aarav@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };

    // Place valid UPI store order
    const orderRes = await handleCreateStoreOrder(
      {
        authHeader: 'Bearer m',
        body: {
          items: [
            {
              itemId: 'prod_whey',
              name: 'Gold Whey Isolate 2kg',
              qty: 2,
              unitPriceInr: 5499,
            },
          ],
          paymentMethod: 'direct_upi',
          utrReference: '998877665544',
          notes: 'Leave at reception desk',
        },
      },
      memberDeps,
    );
    assert.equal(orderRes.status, 201);
    const createdOrder = (orderRes.body as any).order;
    assert.equal(createdOrder.paymentStatus, 'pending_verification');
    assert.equal(createdOrder.fulfillmentStatus, 'placed');
    assert.equal(createdOrder.subtotalInr, 10998);
    assert.equal(Boolean(store['tenants/gym_1/utrLocks/998877665544']), true);

    // Reusing the same 12-digit UTR must fail with 409 CONFLICT
    const dupUtrOrder = await handleCreateStoreOrder(
      {
        authHeader: 'Bearer m',
        body: {
          items: [
            {
              itemId: 'prod_whey',
              name: 'Gold Whey Isolate 2kg',
              qty: 1,
              unitPriceInr: 5499,
            },
          ],
          paymentMethod: 'direct_upi',
          utrReference: '998877665544',
        },
      },
      memberDeps,
    );
    assert.equal(dupUtrOrder.status, 409);

    // Owner approves UPI payment -> stock is atomically deducted from 3 to 1
    const approveRes = await handleOwnerReviewStoreOrder(
      {
        authHeader: 'Bearer owner',
        body: { orderId: createdOrder.id, action: 'approve_upi' },
      },
      {
        db,
        now: () => fixedNow,
        authenticate: async () => ({
          uid: 'owner_1',
          email: 'owner@gym.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(approveRes.status, 200);
    assert.equal(store[`tenants/gym_1/storeOrders/${createdOrder.id}`].paymentStatus, 'paid');
    assert.equal(store[`tenants/gym_1/storeOrders/${createdOrder.id}`].fulfillmentStatus, 'ready_for_pickup');
    assert.equal(store[`tenants/gym_1/storeOrders/${createdOrder.id}`].stockDeducted, true);
    assert.equal(store['tenants/gym_1/storeItems/prod_whey'].stockQty, 1);
  });
});


