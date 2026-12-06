import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleEnrollMember,
  handleImportMembersCsv,
  handleCreateBranch,
  handleAssignWorkoutPlan,
} from './authorityRoutes';
import {
  handleStartInspectSession,
  handleStopInspectSession,
  handleGetAuditLogs,
} from './adminRoutes';
import { handleCreateUpiOrder } from './billingRoutes';
import { handleErpExpenses } from './erpRoutes';
import {
  handleBiometricCheckIn,
  handleCreateStoreOrder,
} from './operationsRoutes';
import { handleGenerateAiPlan } from '../aiHandler';
import type { GeneratedWorkoutPlan } from '../../types/schema';

interface MockDocData {
  [key: string]: unknown;
}

function createStage6MockDb(initialPaths: Record<string, MockDocData>) {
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
    orderBy: () => makeQuery(prefix, isGroup, filters, maxCount),
    select: () => makeQuery(prefix, isGroup, filters, maxCount),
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
      makeQuery(prefix, false, [{ field, val }]),
    orderBy: () => makeQuery(prefix, false, []),
    select: () => makeQuery(prefix, false, []),
    limit: (n: number) => makeQuery(prefix, false, [], n),
    get: async () => makeQuery(prefix, false, []).get(),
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
    set: async (data: MockDocData) => {
      store[docPath] = { ...data };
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

function buildStarterMembers(count: number): Record<string, MockDocData> {
  const out: Record<string, MockDocData> = {};
  for (let i = 1; i <= count; i++) {
    out[`tenants/gym_starter/members/m_${i}`] = {
      tenantId: 'gym_starter',
      name: `Member ${i}`,
      phone: `98765${String(i).padStart(5, '0')}`,
      status: 'active',
      expiryDate: '2027-03-01',
    };
  }
  return out;
}

describe('Stage 6: Plan Limits, Trial Read-Only Mode, & 30-Min Inspect Mode', () => {
  it('enforces Starter 75 active member cap on /api/owner/members/enroll and CSV import', async () => {
    const fixedNow = new Date('2026-12-10T10:00:00.000Z');
    const { db } = createStage6MockDb({
      'tenants/gym_starter': {
        name: 'Starter Gym',
        status: 'active',
        saasPlan: 'starter',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
        ownerUid: 'owner_1',
        currency: 'INR',
      },
      'tenants/gym_starter/plans/monthly': {
        tenantId: 'gym_starter',
        name: 'Monthly',
        durationDays: 30,
        price: 1999,
        currency: 'INR',
        isActive: true,
      },
      ...buildStarterMembers(74),
    });

    const ownerAuth = async () => ({
      uid: 'owner_1',
      email: 'owner@starter.in',
      emailVerified: true,
      role: 'owner' as const,
      tenantId: 'gym_starter',
    });

    // CSV import of 2 active members when 74 exist -> 76 > 75 -> 403
    const csvOverCap = await handleImportMembersCsv(
      {
        authHeader: 'Bearer tok',
        body: {
          rows: [
            { name: 'Riya', phone: '9876500001' },
            { name: 'Kabir', phone: '9876500002' },
          ],
        },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(csvOverCap.status, 403);
    assert.equal((csvOverCap.body as any).code, 'PLAN_LIMIT_REACHED');

    // 75th member succeeds via enroll
    const enroll75 = await handleEnrollMember(
      {
        authHeader: 'Bearer tok',
        body: {
          name: 'Aarav',
          phone: '9988776655',
          planId: 'monthly',
          paymentMethod: 'Cash',
        },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(enroll75.status, 201);

    // 76th member rejected with 403 PLAN_LIMIT_REACHED
    const enroll76 = await handleEnrollMember(
      {
        authHeader: 'Bearer tok',
        body: {
          name: 'Vikram',
          phone: '9988776656',
          planId: 'monthly',
          paymentMethod: 'Cash',
        },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(enroll76.status, 403);
    assert.equal((enroll76.body as any).code, 'PLAN_LIMIT_REACHED');
  });

  it('enforces Starter 2 AI plans/month cap on generate-plan and workout assign', async () => {
    const fixedNow = new Date('2026-12-10T10:00:00.000Z');
    const { db } = createStage6MockDb({
      'tenants/gym_starter': {
        name: 'Starter Gym',
        status: 'active',
        saasPlan: 'starter',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
        ownerUid: 'owner_1',
      },
      'tenants/gym_starter/members/mem_1': {
        tenantId: 'gym_starter',
        name: 'Meera',
        status: 'active',
        expiryDate: '2027-02-01',
      },
      'tenants/gym_starter/workouts/wk_1': {
        tenantId: 'gym_starter',
        memberId: 'mem_1',
        createdAt: '2026-12-02T09:00:00.000Z',
        isActive: false,
      },
      'tenants/gym_starter/workouts/wk_2': {
        tenantId: 'gym_starter',
        memberId: 'mem_1',
        createdAt: '2026-12-05T09:00:00.000Z',
        isActive: true,
      },
    });

    const trainerAuth = async () => ({
      uid: 'tr_1',
      email: 'coach@starter.in',
      emailVerified: true,
      role: 'trainer' as const,
      tenantId: 'gym_starter',
    });

    const mockPlan: GeneratedWorkoutPlan = {
      planTitle: 'Starter Split',
      dailyCalories: 2100,
      macros: { proteinG: 150, carbsG: 200, fatsG: 70 },
      workoutDays: [],
      dietMeals: [],
      coachTips: ['Stay consistent'],
    };

    const aiOverCap = await handleGenerateAiPlan(
      {
        authHeader: 'Bearer tok',
        body: {
          memberName: 'Meera',
          age: 26,
          gender: 'Female',
          heightCm: 165,
          weightKg: 60,
          goal: 'Fat Loss',
          experienceLevel: 'Intermediate',
          daysPerWeek: 4,
          dietaryPref: 'Veg',
        },
      },
      {
        db,
        authenticate: trainerAuth,
        now: () => fixedNow,
        generatePlanFn: async () => mockPlan,
      },
    );
    assert.equal(aiOverCap.status, 403);
    assert.match((aiOverCap.body as any).error, /2/);

    const assignOverCap = await handleAssignWorkoutPlan(
      {
        authHeader: 'Bearer tok',
        body: {
          memberId: 'mem_1',
          planTitle: 'Push Pull Legs',
          goal: 'Strength',
          daysPerWeek: 4,
          dailyCalories: 2300,
          macros: { proteinG: 160, carbsG: 230, fatsG: 70 },
          workoutDays: [],
          dietMeals: [],
          coachTips: ['Hydrate'],
        },
      },
      { db, authenticate: trainerAuth, now: () => fixedNow },
    );
    assert.equal(assignOverCap.status, 403);
    assert.equal((assignOverCap.body as any).code, 'PLAN_LIMIT_REACHED');
  });

  it('blocks Pro-only modules (ERP, POS Store, Multi-Branch, Biometric) on Starter plan with 403', async () => {
    const fixedNow = new Date('2026-12-10T10:00:00.000Z');
    const { db } = createStage6MockDb({
      'tenants/gym_starter': {
        name: 'Starter Gym',
        status: 'active',
        saasPlan: 'starter',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
        ownerUid: 'owner_1',
      },
      'tenants/gym_starter/members/mem_1': {
        tenantId: 'gym_starter',
        uid: 'mem_uid_1',
        name: 'Aarav',
        status: 'active',
        expiryDate: '2027-02-01',
      },
      'tenants/gym_starter/storeItems/item_1': {
        tenantId: 'gym_starter',
        name: 'Whey 1kg',
        priceInr: 2500,
        stockQty: 5,
        isActive: true,
      },
    });

    const ownerAuth = async () => ({
      uid: 'owner_1',
      email: 'owner@starter.in',
      emailVerified: true,
      role: 'owner' as const,
      tenantId: 'gym_starter',
    });

    const memberAuth = async () => ({
      uid: 'mem_uid_1',
      email: 'aarav@starter.in',
      emailVerified: true,
      role: 'member' as const,
      tenantId: 'gym_starter',
      memberId: 'mem_1',
    });

    const erpRes = await handleErpExpenses(
      {
        authHeader: 'Bearer tok',
        body: {
          action: 'create',
          title: 'Rent',
          category: 'rent',
          amountInr: 25000,
          expenseDate: '2026-12-01',
        },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(erpRes.status, 403);
    assert.equal((erpRes.body as any).code, 'PRO_FEATURE_REQUIRED');

    const storeRes = await handleCreateStoreOrder(
      {
        authHeader: 'Bearer tok',
        body: {
          items: [{ itemId: 'item_1', name: 'Whey 1kg', qty: 1, unitPriceInr: 2500 }],
          paymentMethod: 'pay_at_desk',
        },
      },
      { db, authenticate: memberAuth, now: () => fixedNow },
    );
    assert.equal(storeRes.status, 403);
    assert.equal((storeRes.body as any).code, 'PRO_FEATURE_REQUIRED');

    const branchRes = await handleCreateBranch(
      {
        authHeader: 'Bearer tok',
        body: { name: 'Branch 2', city: 'Bengaluru' },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(branchRes.status, 403);
    assert.equal((branchRes.body as any).code, 'PRO_FEATURE_REQUIRED');

    const bioRes = await handleBiometricCheckIn(
      {
        authHeader: 'Bearer tok',
        body: { memberId: 'mem_1', deviceId: 'turnstile-1' },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(bioRes.status, 403);
    assert.equal((bioRes.body as any).code, 'PRO_FEATURE_REQUIRED');
  });

  it('keeps expired 14-day trial read-only for operational mutations while allowing SaaS upgrade checkout', async () => {
    const fixedNow = new Date('2026-12-20T10:00:00.000Z');
    const { db } = createStage6MockDb({
      'tenants/gym_trial_exp': {
        name: 'Expired Trial Gym',
        status: 'active',
        saasPlan: 'pro',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        trialEndsAt: '2026-12-18T10:00:00.000Z',
        ownerUid: 'owner_1',
        currency: 'INR',
      },
      'tenants/gym_trial_exp/plans/monthly': {
        tenantId: 'gym_trial_exp',
        name: 'Monthly',
        durationDays: 30,
        price: 1999,
        currency: 'INR',
        isActive: true,
      },
    });

    const ownerAuth = async () => ({
      uid: 'owner_1',
      email: 'owner@trial.in',
      emailVerified: true,
      role: 'owner' as const,
      tenantId: 'gym_trial_exp',
    });

    // Operational mutation blocked in expired trial
    const enrollBlocked = await handleEnrollMember(
      {
        authHeader: 'Bearer tok',
        body: { name: 'Rohan', phone: '9876543210', planId: 'monthly', paymentMethod: 'Cash' },
      },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(enrollBlocked.status, 403);

    // Billing upgrade route stays active during trial_readonly
    const billingAllowed = await handleCreateUpiOrder(
      { authHeader: 'Bearer tok', body: {} },
      { db, authenticate: ownerAuth, now: () => fixedNow },
    );
    assert.equal(billingAllowed.status, 201);
    assert.equal((billingAllowed.body as any).amountInr, 4999);
  });

  it('creates 30-min inspect sessions with start/stop audit logs and blocks mutations carrying X-Inspect-Session-Id', async () => {
    const startClock = new Date('2026-12-10T10:00:00.000Z');
    const stopClock = new Date('2026-12-10T10:12:00.000Z');
    const { db, store } = createStage6MockDb({
      'tenants/gym_1': {
        name: 'IronForge Koramangala',
        status: 'active',
        saasPlan: 'pro',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
        ownerUid: 'owner_1',
        currency: 'INR',
      },
      'tenants/gym_1/plans/monthly': {
        tenantId: 'gym_1',
        name: 'Monthly',
        durationDays: 30,
        price: 1999,
        currency: 'INR',
        isActive: true,
      },
    });

    const saAuth = async () => ({
      uid: 'sa_1',
      email: 'krishna0202thakur@gmail.com',
      emailVerified: true,
      role: 'super_admin' as const,
      tenantId: 'gym_1',
    });

    // Start 30-min inspect session
    const startRes = await handleStartInspectSession(
      { authHeader: 'Bearer sa', body: { tenantId: 'gym_1' } },
      { db, authenticate: saAuth, now: () => startClock },
    );
    assert.equal(startRes.status, 201);
    const sessionId = (startRes.body as any).sessionId as string;
    assert.equal((startRes.body as any).durationMinutes, 30);
    assert.equal((startRes.body as any).mode, 'read_assist_only');
    assert.equal(store[`inspectSessions/${sessionId}`].status, 'active');

    // Mutating routes carrying X-Inspect-Session-Id must reject with 403 INSPECT_READ_ONLY
    const enrollDuringInspect = await handleEnrollMember(
      {
        authHeader: 'Bearer sa',
        inspectSessionId: sessionId,
        body: { name: 'Test', phone: '9988776655', planId: 'monthly', paymentMethod: 'Cash' },
      },
      { db, authenticate: saAuth, now: () => startClock },
    );
    assert.equal(enrollDuringInspect.status, 403);
    assert.equal((enrollDuringInspect.body as any).code, 'INSPECT_READ_ONLY');

    const checkoutDuringInspect = await handleCreateUpiOrder(
      { authHeader: 'Bearer sa', inspectSessionId: sessionId, body: { tenantId: 'gym_1' } },
      { db, authenticate: saAuth, now: () => startClock },
    );
    assert.equal(checkoutDuringInspect.status, 403);
    assert.equal((checkoutDuringInspect.body as any).code, 'INSPECT_READ_ONLY');

    // Stop inspect session and verify audit logs recorded start & stop
    const stopRes = await handleStopInspectSession(
      { authHeader: 'Bearer sa', body: { sessionId, reason: 'manual' } },
      { db, authenticate: saAuth, now: () => stopClock },
    );
    assert.equal(stopRes.status, 200);
    assert.equal(store[`inspectSessions/${sessionId}`].status, 'stopped');

    const logsRes = await handleGetAuditLogs(
      { authHeader: 'Bearer sa', query: { tenantId: 'gym_1', limit: '20' } },
      { db, authenticate: saAuth },
    );
    assert.equal(logsRes.status, 200);
    const actions = ((logsRes.body as any).logs as Array<{ action: string }>).map((l) => l.action);
    assert.equal(actions.includes('INSPECT_SESSION_STARTED'), true);
    assert.equal(actions.includes('INSPECT_SESSION_STOPPED'), true);
  });
});
