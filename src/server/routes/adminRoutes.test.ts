import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleDeleteTenant, handleProvisionGym, handleExtendTenantSubscription } from './adminRoutes';
import { handleClaimOwnerInvite, handleGetPublicClub, handleRegisterGym, handleSubmitClubTrialLead } from './onboardingRoutes';

function createAdminMockDb() {
  const store: Record<string, Record<string, unknown>> = {};
  let autoId = 1;

  const matchesPrefix = (p: string, prefix: string) =>
    p.startsWith(prefix + '/') && !p.slice(prefix.length + 1).includes('/');

  const makeQuery = (prefix: string, filters: Array<{ f: string; v: unknown }> = [], lim?: number) => ({
    where: (f: string, _op: string, v: unknown) => makeQuery(prefix, [...filters, { f, v }], lim),
    limit: (n: number) => makeQuery(prefix, filters, n),
    get: async () => {
      let entries = Object.entries(store).filter(
        ([p, doc]) => matchesPrefix(p, prefix) && filters.every((fl) => doc[fl.f] === fl.v),
      );
      if (typeof lim === 'number') entries = entries.slice(0, lim);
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

  const makeColRef = (prefix: string): any => ({
    doc: (id?: string) => {
      const resolved = id || `doc_${autoId++}`;
      return makeDocRef(`${prefix}/${resolved}`, resolved);
    },
    where: (f: string, _op: string, v: unknown) => makeQuery(prefix, [{ f, v }]),
  });

  const makeDocRef = (docPath: string, id: string): any => ({
    id,
    path: docPath,
    collection: (sub: string) => makeColRef(`${docPath}/${sub}`),
    get: async () => ({
      exists: Boolean(store[docPath]),
      id,
      ref: makeDocRef(docPath, id),
      data: () => (store[docPath] ? { ...store[docPath] } : undefined),
    }),
    set: async (data: Record<string, unknown>) => {
      store[docPath] = { ...data };
    },
    update: async (updates: Record<string, unknown>) => {
      store[docPath] = { ...store[docPath], ...updates };
    },
    delete: async () => {
      delete store[docPath];
    },
  });

  const db: any = {
    collection: (name: string) => makeColRef(name),
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: { path: string }, data: Record<string, unknown>) =>
          ops.push(() => {
            store[ref.path] = { ...data };
          }),
        update: (ref: { path: string }, updates: Record<string, unknown>) =>
          ops.push(() => {
            store[ref.path] = { ...store[ref.path], ...updates };
          }),
        commit: async () => ops.forEach((fn) => fn()),
      };
    },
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
          store[ref.path] = { ...store[ref.path], ...updates };
        },
      };
      return fn(tx);
    },
  };

  return { db, store };
}

describe('adminRoutes + onboardingRoutes', () => {
  it('provisions a gym manually, claims ownership via claimCode, exposes public microsite & submits trial lead', async () => {
    const fixedNow = new Date('2026-12-05T09:00:00.000Z');
    const { db, store } = createAdminMockDb();

    const adminDeps = {
      db,
      now: () => fixedNow,
      authenticate: async () => ({
        uid: 'sa_1',
        email: 'krishna0202thakur@gmail.com',
        emailVerified: true,
        role: 'super_admin' as const,
        tenantId: null,
      }),
    };

    const provisionRes = await handleProvisionGym(
      {
        authHeader: 'Bearer sa',
        body: {
          gymName: 'Titans Indiranagar',
          city: 'Bengaluru',
          ownerName: 'Rohan Malhotra',
          ownerEmail: 'rohan@titans.in',
          currency: 'INR',
          saasPlan: 'all_in_one',
          lat: 12.9784,
          lng: 77.6408,
          geofenceRadiusMeters: 120,
          customMonthlyRateInr: 1499,
          branchCountAllowed: 3,
          initialMembers: [{ name: 'Vikram Rao', phone: '9876543210' }],
        },
      },
      adminDeps,
    );

    assert.equal(provisionRes.status, 201);
    const { tenantId, slug, claimCode } = provisionRes.body as {
      tenantId: string;
      slug: string;
      claimCode: string;
    };
    assert.equal(store[`tenants/${tenantId}`].geofenceRadiusMeters, 120);
    assert.equal(store[`tenants/${tenantId}`].branchCountAllowed, 3);
    assert.equal(store[`tenants/${tenantId}`].customMonthlyRateInr, 1499);

    // Claim owner invite with wrong email rejected
    const wrongEmail = await handleClaimOwnerInvite(
      { authHeader: 'Bearer tok', body: { claimCode } },
      {
        db,
        now: () => fixedNow,
        verifyTokenOnly: async () => ({
          uid: 'owner_uid_1',
          email: 'stranger@gmail.com',
          emailVerified: true,
        }),
      },
    );
    assert.equal(wrongEmail.status, 403);

    // Claim with matching owner email succeeds
    const validClaim = await handleClaimOwnerInvite(
      { authHeader: 'Bearer tok', body: { claimCode, ownerName: 'Rohan M' } },
      {
        db,
        now: () => fixedNow,
        verifyTokenOnly: async () => ({
          uid: 'owner_uid_1',
          email: 'rohan@titans.in',
          emailVerified: true,
        }),
      },
    );
    assert.equal(validClaim.status, 200);
    assert.equal(store['users/owner_uid_1'].role, 'owner');
    assert.equal(store[`tenants/${tenantId}`].ownerUid, 'owner_uid_1');

    // Extend active subscription by 30 days
    const extendRes = await handleExtendTenantSubscription(
      { authHeader: 'Bearer sa', body: { tenantId, action: 'extend_active', days: 30 } },
      adminDeps,
    );
    assert.equal(extendRes.status, 200);
    assert.equal(store[`tenants/${tenantId}`].subscriptionStatus, 'active');

    // Public microsite lookup & trial lead
    const pubRes = await handleGetPublicClub({ query: { slug } }, { db });
    assert.equal(pubRes.status, 200);
    assert.equal((pubRes.body as any).club.name, 'Titans Indiranagar');

    const leadRes = await handleSubmitClubTrialLead(
      {
        body: { slug, name: 'Ananya', phone: '9988776655' },
        ip: '127.0.0.1',
      },
      { db, now: () => fixedNow },
    );
    assert.equal(leadRes.status, 201);
  });

  it('registers a new gym cleanly, assigns 999/1499/2500 packages manually, and deletes a gym', async () => {
    const { db, store } = createAdminMockDb();
    const fixedNow = new Date('2026-12-08T10:00:00.000Z');
    const adminDeps = {
      db,
      now: () => fixedNow,
      authenticate: async () => ({
        uid: 'sa_1',
        email: 'krishna0202thakur@gmail.com',
        emailVerified: true,
        role: 'super_admin' as const,
        tenantId: null,
      }),
    };

    // 1. Self-serve new gym registration works cleanly on starter (999)
    const regRes = await handleRegisterGym(
      {
        authHeader: 'Bearer u1',
        body: { name: 'Apex Fitness', city: 'Pune', currency: 'INR', saasPlan: 'starter' },
      },
      {
        db,
        now: () => fixedNow,
        verifyTokenOnly: async () => ({
          uid: 'new_owner_1',
          email: 'owner@apex.in',
          emailVerified: true,
        }),
      },
    );
    assert.equal(regRes.status, 201);
    const createdTenantId = (regRes.body as any).tenant.id as string;
    assert.equal(store[`tenants/${createdTenantId}`].saasPlan, 'starter');
    assert.equal(store[`tenants/${createdTenantId}`].monthlyRateInr, 999);
    assert.equal(store['users/new_owner_1'].role, 'owner');
    assert.equal(store['users/new_owner_1'].tenantId, createdTenantId);

    // 2. Super Admin manually assigns Growth (1499) -> Pro Chain (2500)
    const assignGrowth = await handleExtendTenantSubscription(
      {
        authHeader: 'Bearer sa',
        body: {
          tenantId: createdTenantId,
          action: 'update_overrides',
          saasPlan: 'growth',
          subscriptionStatus: 'active',
          onboardingFeePaid: true,
        },
      },
      adminDeps,
    );
    assert.equal(assignGrowth.status, 200);
    assert.equal(store[`tenants/${createdTenantId}`].saasPlan, 'growth');
    assert.equal(store[`tenants/${createdTenantId}`].monthlyRateInr, 1499);
    assert.equal(store[`tenants/${createdTenantId}`].subscriptionStatus, 'active');

    const assignPro = await handleExtendTenantSubscription(
      {
        authHeader: 'Bearer sa',
        body: {
          tenantId: createdTenantId,
          action: 'update_overrides',
          saasPlan: 'pro',
        },
      },
      adminDeps,
    );
    assert.equal(assignPro.status, 200);
    assert.equal(store[`tenants/${createdTenantId}`].saasPlan, 'pro');
    assert.equal(store[`tenants/${createdTenantId}`].monthlyRateInr, 2500);

    // 3. Super Admin deletes the gym and unlinks user cleanly
    const delRes = await handleDeleteTenant(
      { authHeader: 'Bearer sa', body: { tenantId: createdTenantId } },
      adminDeps,
    );
    assert.equal(delRes.status, 200);
    assert.equal(store[`tenants/${createdTenantId}`], undefined);
    assert.equal(store['users/new_owner_1'].tenantId, null);
  });
});
