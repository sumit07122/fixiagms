import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleAttendanceCheckOut,
  handleEnrollMember,
  handleGetStaffRoster,
  handleManageStaffMember,
  handleManualOrPassCheckIn,
  handleRenewMember,
  handleUpdateAttendanceSettings,
  handleUpdateErpSettings,
  handleUpdateStaffRole,
  type AuthorityRouteDeps,
} from './authorityRoutes';
import { handleGetAuditLogs } from './adminRoutes';
import { DEFAULT_ROLE_PERMISSION_MATRIX } from '../../utils/tenant';

function createAuthorityMockDb(initialPaths: Record<string, Record<string, unknown>>) {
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

describe('authorityRoutes', () => {
  it('enforces Starter 75-active-member cap, generates sequential daily invoices, locks UTRs, and writes Firestore audit logs', async () => {
    const fixedNow = new Date('2026-12-06T09:00:00.000Z');
    const initial: Record<string, Record<string, unknown>> = {
      'tenants/gym_starter': {
        name: 'Iron Core',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        saasPlan: 'starter',
        currency: 'INR',
        taxLabel: 'GST',
        taxRate: 18,
      },
      'tenants/gym_starter/plans/plan_m': {
        tenantId: 'gym_starter',
        name: 'Monthly Gold',
        durationDays: 30,
        price: 2000,
        isActive: true,
      },
    };
    // Seed 74 active members so 75th succeeds and 76th is blocked
    for (let i = 1; i <= 74; i++) {
      initial[`tenants/gym_starter/members/seed_${i}`] = {
        tenantId: 'gym_starter',
        name: `Member ${i}`,
        status: 'active',
        expiryDate: '2027-01-31',
      };
    }

    const { db, store } = createAuthorityMockDb(initial);
    const ownerDeps: AuthorityRouteDeps = {
      db,
      now: () => fixedNow,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@ironcore.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_starter',
      }),
    };

    // 75th member succeeds with sequential invoice FXG-20261206-0001
    const enroll75 = await handleEnrollMember(
      {
        authHeader: 'Bearer tok',
        ip: '198.51.100.5',
        body: {
          name: 'Priya Verma',
          phone: '9876543210',
          planId: 'plan_m',
          paymentMethod: 'UPI',
          utrReference: '123456789012',
          consentAccepted: true,
        },
      },
      ownerDeps,
    );
    assert.equal(enroll75.status, 201);
    const body75 = enroll75.body as any;
    assert.equal(body75.invoiceNo, 'FXG-20261206-0001');
    assert.equal(Boolean(store['tenants/gym_starter/utrLocks/123456789012']), true);

    // 76th active member is blocked by Starter 75-member limit
    const enroll76 = await handleEnrollMember(
      {
        authHeader: 'Bearer tok',
        ip: '198.51.100.5',
        body: {
          name: 'Overflow Member',
          phone: '9876500000',
          planId: 'plan_m',
          paymentMethod: 'Cash',
        },
      },
      ownerDeps,
    );
    assert.equal(enroll76.status, 403);
    assert.match((enroll76.body as any).error, /75 active members/);

    // Renewing member 75 increments sequential invoice to FXG-20261206-0002
    const renewRes = await handleRenewMember(
      {
        authHeader: 'Bearer tok',
        ip: '198.51.100.5',
        body: {
          memberId: body75.memberId,
          planId: 'plan_m',
          paymentMethod: 'Cash',
        },
      },
      ownerDeps,
    );
    assert.equal(renewRes.status, 200);
    assert.equal((renewRes.body as any).invoiceNo, 'FXG-20261206-0002');

    // Audit log query returns Firestore audit entries for Super Admin
    const auditRes = await handleGetAuditLogs(
      { authHeader: 'Bearer sa', query: { tenantId: 'gym_starter' } },
      {
        db,
        authenticate: async () => ({
          uid: 'sa_1',
          email: 'krishna0202thakur@gmail.com',
          emailVerified: true,
          role: 'super_admin',
          tenantId: null,
        }),
      },
    );
    assert.equal(auditRes.status, 200);
    const logs = (auditRes.body as any).logs as Array<{ action: string }>;
    assert.ok(logs.some((l) => l.action === 'MEMBER_ENROLL'));
    assert.ok(logs.some((l) => l.action === 'MEMBER_RENEW'));
  });

  it('rejects GPS accuracy > 100m, supports front-desk manual check-in & server duration check-out', async () => {
    const tIn = new Date('2026-12-06T07:00:00.000Z');
    const tOut = new Date('2026-12-06T08:15:00.000Z');
    let clock = tIn;

    const { db, store } = createAuthorityMockDb({
      'tenants/gym_1': {
        name: 'Pulse Club',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        lat: 12.9352,
        lng: 77.6245,
        geofenceRadiusMeters: 100,
      },
      'tenants/gym_1/members/mem_1': {
        tenantId: 'gym_1',
        uid: 'u_mem_1',
        name: 'Aarav',
        status: 'active',
        expiryDate: '2027-02-01',
      },
    });

    const memberDeps: AuthorityRouteDeps = {
      db,
      now: () => clock,
      authenticate: async () => ({
        uid: 'u_mem_1',
        email: 'aarav@gym.in',
        emailVerified: true,
        role: 'member',
        tenantId: 'gym_1',
        memberId: 'mem_1',
      }),
    };

    // Poor GPS accuracy (> 100m) rejected with 400 even if coordinates are at gym center
    const badAccuracy = await handleManualOrPassCheckIn(
      {
        authHeader: 'Bearer m',
        body: { method: 'Geofence', lat: 12.9352, lng: 77.6245, accuracyM: 145 },
      },
      memberDeps,
    );
    assert.equal(badAccuracy.status, 400);
    assert.match((badAccuracy.body as any).error, /accuracy/i);

    // Client sends forged distanceMeters: 2 while lat/lng are ~2km away -> server ignores client distance and rejects 403
    const forgedDistance = await handleManualOrPassCheckIn(
      {
        authHeader: 'Bearer m',
        body: {
          method: 'Geofence',
          lat: 12.9552,
          lng: 77.6445,
          accuracyM: 15,
          distanceMeters: 2,
          checkInDistanceM: 2,
        } as any,
      },
      memberDeps,
    );
    assert.equal(forgedDistance.status, 403);
    assert.match((forgedDistance.body as any).error, /away from Pulse Club/);

    // Valid member GPS check-in computes Haversine on server (~15m)
    const validGpsIn = await handleManualOrPassCheckIn(
      {
        authHeader: 'Bearer m',
        body: {
          method: 'Geofence',
          lat: 12.9353,
          lng: 77.6246,
          accuracyM: 18,
          distanceMeters: 999,
        } as any,
      },
      memberDeps,
    );
    assert.equal(validGpsIn.status, 201);
    const gpsAttId = (validGpsIn.body as any).attendance.id;
    assert.ok((validGpsIn.body as any).distanceM < 50);
    assert.notEqual((validGpsIn.body as any).distanceM, 999);

    // Member self check-out rejects accuracy > 100m, then succeeds with server Haversine computation
    clock = tOut;
    const badOutAcc = await handleAttendanceCheckOut(
      {
        authHeader: 'Bearer m',
        body: { attendanceId: gpsAttId, lat: 12.9353, lng: 77.6246, accuracyM: 180 },
      },
      memberDeps,
    );
    assert.equal(badOutAcc.status, 400);

    const goodOut = await handleAttendanceCheckOut(
      {
        authHeader: 'Bearer m',
        body: { attendanceId: gpsAttId, lat: 12.9353, lng: 77.6246, accuracyM: 20, distanceMeters: 1 } as any,
      },
      memberDeps,
    );
    assert.equal(goodOut.status, 200);
    assert.equal((goodOut.body as any).durationMinutes, 75);
    assert.ok((goodOut.body as any).distanceM > 5);

    // Owner toggles optional GPS attendance off -> member Pass check-in works without GPS
    const toggleRes = await handleUpdateAttendanceSettings(
      {
        authHeader: 'Bearer o',
        body: { geofenceAttendance: false, geofenceRadiusMeters: 120 },
      },
      {
        db,
        now: () => clock,
        authenticate: async () => ({
          uid: 'owner_1',
          email: 'owner@pulse.in',
          emailVerified: true,
          role: 'owner',
          tenantId: 'gym_1',
        }),
      },
    );
    assert.equal(toggleRes.status, 200);
    assert.equal((store['tenants/gym_1'].featureFlags as any).geofenceAttendance, false);

    const passIn = await handleManualOrPassCheckIn(
      { authHeader: 'Bearer m', body: { method: 'Pass' } },
      memberDeps,
    );
    assert.equal(passIn.status, 201);
    const passAttId = (passIn.body as any).attendance.id;
    assert.equal(store[`tenants/gym_1/attendance/${passAttId}`].method, 'Pass');

    const passOut = await handleAttendanceCheckOut(
      { authHeader: 'Bearer m', body: { attendanceId: passAttId } },
      memberDeps,
    );
    assert.equal(passOut.status, 200);

    // Re-enable GPS and test front-desk Manual check-in & check-out
    (store['tenants/gym_1'].featureFlags as any).geofenceAttendance = true;

    const staffDeps: AuthorityRouteDeps = {
      db,
      now: () => clock,
      authenticate: async () => ({
        uid: 'rec_1',
        email: 'desk@pulse.in',
        emailVerified: true,
        role: 'receptionist',
        tenantId: 'gym_1',
      }),
    };
    const manualIn = await handleManualOrPassCheckIn(
      { authHeader: 'Bearer desk', body: { memberId: 'mem_1', method: 'Manual' } },
      staffDeps,
    );
    assert.equal(manualIn.status, 201);
    const attId = (manualIn.body as any).attendance.id;
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].method, 'Manual');

    // 75 minutes later, check-out calculates duration on server
    clock = new Date(tOut.getTime() + 75 * 60_000);
    const outRes = await handleAttendanceCheckOut(
      { authHeader: 'Bearer desk', body: { attendanceId: attId } },
      staffDeps,
    );
    assert.equal(outRes.status, 200);
    assert.equal((outRes.body as any).durationMinutes, 75);
    assert.equal(store[`tenants/gym_1/attendance/${attId}`].status, 'checked_out');
  });

  it('strictly blocks super_admin grant, self-role edits, and cross-tenant staff role changes', async () => {
    const { db, store } = createAuthorityMockDb({
      'users/staff_same': {
        uid: 'staff_same',
        email: 'trainer@gym1.in',
        role: 'trainer',
        tenantId: 'gym_1',
      },
      'users/staff_other': {
        uid: 'staff_other',
        email: 'trainer@gym2.in',
        role: 'trainer',
        tenantId: 'gym_2',
      },
    });

    const ownerDeps: AuthorityRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@gym1.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };

    // Attempt to grant super_admin -> 403
    const saAttempt = await handleUpdateStaffRole(
      { authHeader: 'Bearer o', body: { targetUid: 'staff_same', role: 'super_admin' } },
      ownerDeps,
    );
    assert.equal(saAttempt.status, 403);
    assert.equal(store['users/staff_same'].role, 'trainer');

    // Cross-tenant staff modification -> 403
    const crossTenant = await handleUpdateStaffRole(
      { authHeader: 'Bearer o', body: { targetUid: 'staff_other', role: 'manager' } },
      ownerDeps,
    );
    assert.equal(crossTenant.status, 403);
    assert.equal(store['users/staff_other'].role, 'trainer');

    // Self role modification -> 403
    const selfEdit = await handleUpdateStaffRole(
      { authHeader: 'Bearer o', body: { targetUid: 'owner_1', role: 'manager' } },
      ownerDeps,
    );
    assert.equal(selfEdit.status, 403);

    // Valid same-tenant promotion trainer -> manager -> 200
    const ok = await handleUpdateStaffRole(
      { authHeader: 'Bearer o', body: { targetUid: 'staff_same', role: 'manager' } },
      ownerDeps,
    );
    assert.equal(ok.status, 200);
    assert.equal(store['users/staff_same'].role, 'manager');
  });

  it('manages team roster, enforces manager RBAC guards, and saves club ERP settings', async () => {
    const { db, store } = createAuthorityMockDb({
      'tenants/gym_1': {
        name: 'IronForge Club',
        ownerUid: 'owner_1',
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        defaultPtSplitPct: 60,
        rolePermissions: {
          manager: {
            canManageMembers: true,
            canCollectPayments: true,
            canApproveUpiPayments: true,
            canManageClasses: true,
            canManageStore: true,
            canViewExpenses: true,
            canManageStaff: false,
            canExportReports: true,
            canEditErpSettings: true,
          },
        },
      },
      'users/owner_1': {
        uid: 'owner_1',
        name: 'Arjun',
        email: 'owner@gym1.in',
        role: 'owner',
        tenantId: 'gym_1',
      },
      'users/mgr_1': {
        uid: 'mgr_1',
        name: 'Meera',
        email: 'mgr@gym1.in',
        role: 'manager',
        tenantId: 'gym_1',
      },
      'users/trn_1': {
        uid: 'trn_1',
        name: 'Vikram',
        email: 'vikram@gym1.in',
        role: 'trainer',
        tenantId: 'gym_1',
        ptSplitPct: 60,
      },
    });

    const ownerDeps: AuthorityRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'owner_1',
        email: 'owner@gym1.in',
        emailVerified: true,
        role: 'owner',
        tenantId: 'gym_1',
      }),
    };

    const managerDeps: AuthorityRouteDeps = {
      db,
      authenticate: async () => ({
        uid: 'mgr_1',
        email: 'mgr@gym1.in',
        emailVerified: true,
        role: 'manager',
        tenantId: 'gym_1',
      }),
    };

    // Manager with canManageStaff: false cannot view or mutate roster
    const blockedRoster = await handleGetStaffRoster({ authHeader: 'Bearer m' }, managerDeps);
    assert.equal(blockedRoster.status, 403);

    // Owner fetches roster -> sees all 3 club staff
    const rosterRes = await handleGetStaffRoster({ authHeader: 'Bearer o' }, ownerDeps);
    assert.equal(rosterRes.status, 200);
    assert.equal((rosterRes.body as any).staff.length, 3);

    // Owner updates trainer PT split & role -> 200
    const manageRes = await handleManageStaffMember(
      {
        authHeader: 'Bearer o',
        body: { targetUid: 'trn_1', role: 'manager', ptSplitPct: 70, status: 'active' },
      },
      ownerDeps,
    );
    assert.equal(manageRes.status, 200);
    assert.equal(store['users/trn_1'].role, 'manager');
    assert.equal(store['users/trn_1'].ptSplitPct, 70);

    // Manager can update operational ERP settings (e.g. qrMode)
    const mgrErpOk = await handleUpdateErpSettings(
      {
        authHeader: 'Bearer m',
        body: { qrMode: 'dynamic_60s', receiptPrintFormat: 'thermal_80mm' },
      },
      managerDeps,
    );
    assert.equal(mgrErpOk.status, 200);
    assert.equal(store['tenants/gym_1'].qrMode, 'dynamic_60s');
    assert.equal(store['tenants/gym_1'].receiptPrintFormat, 'thermal_80mm');

    // Manager CANNOT mutate rolePermissions matrix -> 403
    const updatedMatrix = {
      ...DEFAULT_ROLE_PERMISSION_MATRIX,
      manager: {
        ...DEFAULT_ROLE_PERMISSION_MATRIX.manager,
        canManageStaff: true,
      },
    };
    const mgrPermBlocked = await handleUpdateErpSettings(
      {
        authHeader: 'Bearer m',
        body: {
          rolePermissions: updatedMatrix,
        },
      },
      managerDeps,
    );
    assert.equal(mgrPermBlocked.status, 403);

    // Owner CAN mutate rolePermissions matrix -> 200
    const ownerPermOk = await handleUpdateErpSettings(
      {
        authHeader: 'Bearer o',
        body: {
          rolePermissions: updatedMatrix,
        },
      },
      ownerDeps,
    );
    assert.equal(ownerPermOk.status, 200);
    assert.equal((store['tenants/gym_1'].rolePermissions as any).manager.canManageStaff, true);
  });
});
