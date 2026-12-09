import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  STARTER_PLAN_LIMITS,
  type Attendance,
  type Branch,
  type Member,
  type Payment,
  type Plan,
  type RolePermissionMatrix,
  type StaffMemberRecord,
  type Tenant,
  type UserProfile,
  type WorkoutPlan,
} from '../../types/schema.js';
import { buildPaymentTaxSnapshot } from '../../utils/billing.js';
import {
  buildCheckInNotificationMessage,
  calculateDistanceMeters,
  clampGeofenceRadius,
  computeSessionDurationMinutes,
  evaluateGeofenceTransition,
} from '../../utils/geofenceAttendance.js';
import {
  buildMemberPhoneLookupKey,
  calculateRenewalExpiryDate,
  computeMemberValidity,
  formatLocalDateIso,
  normalizeEmail,
} from '../../utils/gymOperations.js';
import { sanitizePlainText } from '../../utils/securityHelpers.js';
import {
  canAddActiveMember,
  canCreateAiWorkoutPlan,
  hasProFeatureAccess,
  isTenantAccessBlocked,
  resolveRolePermissions,
} from '../../utils/tenant.js';
import { writeAuditLog } from '../auditLog.js';
import { authenticateRequest, getAdminDb, type AuthenticatedUser } from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import { verifyUtrFormat } from '../payments/upiGateway.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from '../rateLimit.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface AuthorityRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  rateLimitStore?: DistributedRateLimitStore;
  now?: () => Date;
}

const MAX_ACCEPTABLE_GPS_ACCURACY_M = 100;

function tenantSub(db: Firestore, tenantId: string, subcollection: string) {
  return db.collection('tenants').doc(tenantId).collection(subcollection);
}

async function txGetQueryDocs(
  tx: { get: (q: unknown) => Promise<{ docs?: Array<{ id: string; data: () => unknown }> }> },
  q: { get: () => Promise<{ docs: Array<{ id: string; data: () => unknown }> }> },
) {
  try {
    const snap = await tx.get(q);
    if (Array.isArray(snap?.docs)) return snap.docs;
  } catch {
    // Fallback for in-memory test mocks whose tx.get only handles DocumentReference
  }
  return (await q.get()).docs;
}

async function resolveActor(
  authHeader: string | string[] | undefined,
  deps?: AuthorityRouteDeps,
): Promise<{ actor?: AuthenticatedUser; error?: RouteResult }> {
  try {
    const authFn = deps?.authenticate ?? authenticateRequest;
    const actor = await authFn(authHeader);
    return { actor };
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return {
      error: {
        status,
        body: { error: err instanceof Error ? err.message : 'Authentication required.' },
      },
    };
  }
}

async function resolveMemberForActor(
  db: Firestore,
  actor: AuthenticatedUser,
  tenantId: string,
): Promise<(Member & { id: string }) | null> {
  const membersCol = tenantSub(db, tenantId, 'members');
  if (actor.memberId) {
    const snap = await membersCol.doc(actor.memberId).get();
    if (snap.exists) {
      return { ...(snap.data() as Member), id: snap.id };
    }
  }
  const byUidSnap = await membersCol.where('uid', '==', actor.uid).limit(1).get();
  if (!byUidSnap.empty) {
    const doc = byUidSnap.docs[0]!;
    return { ...(doc.data() as Member), id: doc.id };
  }
  return null;
}

/**
 * Generates an atomic sequential daily invoice number inside a Firestore transaction:
 * FXG-YYYYMMDD-0001, FXG-YYYYMMDD-0002, ...
 */
async function nextSequentialInvoiceNumber(
  tx: FirebaseFirestore.Transaction,
  db: Firestore,
  tenantId: string,
  now: Date,
): Promise<string> {
  const yyyymmdd = formatLocalDateIso(now).replace(/-/g, '');
  const counterRef = tenantSub(db, tenantId, 'invoiceCounters').doc(yyyymmdd);
  const counterSnap = await tx.get(counterRef);
  const currentSeq = counterSnap.exists
    ? Number((counterSnap.data() as { seq?: number })?.seq ?? 0)
    : 0;
  const nextSeq = currentSeq + 1;
  tx.set(counterRef, {
    tenantId,
    dateKey: yyyymmdd,
    seq: nextSeq,
    updatedAt: Timestamp.fromDate(now),
  });
  return `FXG-${yyyymmdd}-${String(nextSeq).padStart(4, '0')}`;
}

const CheckInSchema = z.object({
  memberId: z.string().trim().min(2).max(128).optional(),
  method: z.enum(['Manual', 'Pass', 'Geofence', 'Biometric']).default('Manual'),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  accuracyM: z.number().finite().min(0).max(50_000).optional(),
  notes: z.string().trim().max(240).optional(),
});

export async function handleManualOrPassCheckIn(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many check-in requests');
  }

  const parsed = CheckInSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid check-in request payload.' },
    };
  }

  const tenantId = actor.tenantId;
  if (!tenantId) {
    return { status: 403, body: { error: 'Workspace membership required for check-in.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  let targetMember: (Member & { id: string }) | null = null;
  if (actor.role === 'member') {
    targetMember = await resolveMemberForActor(db, actor, tenantId);
  } else if (['owner', 'manager', 'receptionist', 'trainer', 'super_admin'].includes(actor.role)) {
    if (!parsed.data.memberId) {
      return { status: 400, body: { error: 'memberId is required for front-desk check-in.' } };
    }
    const mSnap = await tenantSub(db, tenantId, 'members').doc(parsed.data.memberId).get();
    if (mSnap.exists) {
      targetMember = { ...(mSnap.data() as Member), id: mSnap.id };
    }
  } else {
    return { status: 403, body: { error: 'Permission denied for check-in.' } };
  }

  if (!targetMember) {
    return { status: 404, body: { error: 'Member profile not found in this gym.' } };
  }

  const validity = computeMemberValidity(targetMember.expiryDate, targetMember.status, now);
  if (validity.isExpired || validity.category === 'paused' || validity.category === 'pending') {
    return {
      status: 403,
      body: { error: `Check-in blocked: membership status is ${validity.category}.` },
    };
  }

  const todayIso = formatLocalDateIso(now);
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);
  const attCol = tenantSub(db, tenantId, 'attendance');

  let checkInDistanceM: number | undefined;
  let method: Attendance['method'] =
    actor.role === 'member'
      ? tenant.featureFlags?.geofenceAttendance === false && parsed.data.method === 'Pass'
        ? 'Pass'
        : 'Geofence'
      : parsed.data.method === 'Biometric'
        ? 'Biometric'
        : parsed.data.method === 'Geofence'
          ? 'Geofence'
          : 'Manual';

  const requiresGpsCoords =
    method === 'Geofence' ||
    (actor.role === 'member' && tenant.featureFlags?.geofenceAttendance !== false) ||
    typeof parsed.data.lat === 'number' ||
    typeof parsed.data.lng === 'number';

  if (requiresGpsCoords) {
    if (
      typeof parsed.data.lat !== 'number' ||
      typeof parsed.data.lng !== 'number' ||
      typeof parsed.data.accuracyM !== 'number'
    ) {
      return {
        status: 400,
        body: {
          error:
            'Live GPS coordinates (lat, lng) and accuracyM (<= 100m) are required for geofence check-in.',
        },
      };
    }
    if (parsed.data.accuracyM > MAX_ACCEPTABLE_GPS_ACCURACY_M) {
      return {
        status: 400,
        body: {
          error: `GPS accuracy (${Math.round(parsed.data.accuracyM)}m) exceeds the ${MAX_ACCEPTABLE_GPS_ACCURACY_M}m verification threshold. Move to an open area and try again.`,
        },
      };
    }

    const gymCoords =
      typeof tenant.lat === 'number' && typeof tenant.lng === 'number'
        ? { lat: tenant.lat, lng: tenant.lng }
        : null;
    // Server strictly ignores any client-sent distance and computes Haversine distance here
    const evaluation = evaluateGeofenceTransition({
      memberCoords: { lat: parsed.data.lat, lng: parsed.data.lng },
      gymCoords,
      radiusMeters: tenant.geofenceRadiusMeters,
      activeSession: null,
      todaysCompletedOrActiveCount: 0,
      dailyCheckInLimit: tenant.dailyCheckInLimit ?? 4,
    });
    if (evaluation.action === 'no_gym_location') {
      return { status: 400, body: { error: 'Gym location has not been configured yet.' } };
    }
    if (evaluation.action !== 'check_in') {
      return {
        status: 403,
        body: {
          error: `You are ${evaluation.distanceM}m away from ${tenant.name}. Move within ${evaluation.effectiveRadiusM}m to check in.`,
          distanceM: evaluation.distanceM,
          radiusM: evaluation.effectiveRadiusM,
        },
      };
    }
    checkInDistanceM = evaluation.distanceM ?? 0;
    method = 'Geofence';
  }

  const maxDaily = tenant.dailyCheckInLimit ?? 4;
  const attRef = attCol.doc();
  const record: Omit<Attendance, 'id'> = {
    tenantId,
    memberId: targetMember.id,
    memberName: targetMember.name,
    method,
    status: 'checked_in',
    dateIso: todayIso,
    checkInTime: isoNow,
    checkedInAt: tsNow as unknown as string,
    ...(typeof parsed.data.lat === 'number' ? { checkInLat: parsed.data.lat } : {}),
    ...(typeof parsed.data.lng === 'number' ? { checkInLng: parsed.data.lng } : {}),
    ...(typeof checkInDistanceM === 'number' ? { checkInDistanceM } : {}),
    ...(method === 'Geofence'
      ? {
          checkInPromptMessage: buildCheckInNotificationMessage({
            memberName: targetMember.name,
            gymName: tenant.name,
            distanceM: checkInDistanceM ?? 0,
          }),
        }
      : {}),
    createdAt: tsNow as unknown as string,
  };

  const txCheckIn = await db.runTransaction(async (tx) => {
    const docs = await txGetQueryDocs(
      tx as unknown as Parameters<typeof txGetQueryDocs>[0],
      attCol.where('memberId', '==', targetMember.id) as unknown as Parameters<typeof txGetQueryDocs>[1],
    );
    const records = docs.map((d) => ({ ...(d.data() as Attendance), id: d.id }));
    const activeSession =
      records.find(
        (r) =>
          r.status !== 'checked_out' &&
          (r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso)),
      ) ?? null;

    if (activeSession) {
      return { alreadyCheckedIn: true as const, attendance: activeSession };
    }

    const todaysCount = records.filter(
      (r) => r.dateIso === todayIso || String(r.checkInTime || '').startsWith(todayIso),
    ).length;
    if (todaysCount >= maxDaily) {
      return { limitReached: true as const };
    }

    tx.set(attRef, record);
    return { alreadyCheckedIn: false as const, limitReached: false as const };
  });

  if (txCheckIn.alreadyCheckedIn) {
    return {
      status: 200,
      body: {
        ok: true,
        alreadyCheckedIn: true,
        attendance: txCheckIn.attendance,
      },
    };
  }
  if (txCheckIn.limitReached) {
    return {
      status: 429,
      body: { error: `Daily check-in limit (${maxDaily}) reached for today.` },
    };
  }

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ATTENDANCE_CHECK_IN',
      targetTenantId: tenantId,
      targetEntityId: attRef.id,
      details: {
        memberId: targetMember.id,
        method,
        ...(typeof checkInDistanceM === 'number' ? { distanceM: checkInDistanceM } : {}),
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 201,
    body: {
      ok: true,
      attendance: { id: attRef.id, ...record },
      ...(typeof checkInDistanceM === 'number' ? { distanceM: checkInDistanceM } : {}),
    },
  };
}

const CheckOutSchema = z.object({
  attendanceId: z.string().trim().min(2).max(128).optional(),
  memberId: z.string().trim().min(2).max(128).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
  accuracyM: z.number().finite().min(0).max(50_000).optional(),
});

export async function handleAttendanceCheckOut(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  if (!actor.tenantId) {
    return { status: 403, body: { error: 'Workspace membership required.' } };
  }

  const parsed = CheckOutSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid check-out payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const tenantId = actor.tenantId;
  const now = (deps?.now ?? (() => new Date()))();
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);
  const attCol = tenantSub(db, tenantId, 'attendance');

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  let targetMemberId = parsed.data.memberId;
  if (actor.role === 'member') {
    const member = await resolveMemberForActor(db, actor, tenantId);
    if (!member) {
      return { status: 404, body: { error: 'Linked member profile not found.' } };
    }
    targetMemberId = member.id;
  } else if (!['owner', 'manager', 'receptionist', 'trainer', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Permission denied for check-out.' } };
  }

  const gpsCheckOutRequired =
    (actor.role === 'member' && tenant.featureFlags?.geofenceAttendance !== false) ||
    typeof parsed.data.lat === 'number' ||
    typeof parsed.data.lng === 'number';

  let checkOutDistanceM: number | undefined;
  if (gpsCheckOutRequired) {
    if (
      typeof parsed.data.lat !== 'number' ||
      typeof parsed.data.lng !== 'number' ||
      typeof parsed.data.accuracyM !== 'number'
    ) {
      return {
        status: 400,
        body: {
          error: 'Live GPS coordinates (lat, lng) and accuracyM (<= 100m) are required for GPS check-out.',
        },
      };
    }
    if (parsed.data.accuracyM > MAX_ACCEPTABLE_GPS_ACCURACY_M) {
      return {
        status: 400,
        body: {
          error: `GPS accuracy (${Math.round(parsed.data.accuracyM)}m) exceeds the ${MAX_ACCEPTABLE_GPS_ACCURACY_M}m verification threshold. Please try again with a clearer GPS signal or ask reception to check you out.`,
        },
      };
    }
    if (typeof tenant.lat === 'number' && typeof tenant.lng === 'number') {
      // Server strictly ignores any client-sent distance and computes Haversine distance
      checkOutDistanceM = calculateDistanceMeters(
        { lat: parsed.data.lat, lng: parsed.data.lng },
        { lat: tenant.lat, lng: tenant.lng },
      );
    }
  }

  let targetDocId = parsed.data.attendanceId;
  let session: (Attendance & { id: string }) | null = null;

  if (targetDocId) {
    const snap = await attCol.doc(targetDocId).get();
    if (!snap.exists) {
      return { status: 404, body: { error: 'Attendance session not found.' } };
    }
    const data = snap.data() as Attendance;
    if (actor.role === 'member' && data.memberId !== targetMemberId) {
      return { status: 403, body: { error: 'You cannot check out another member session.' } };
    }
    session = { ...data, id: snap.id };
  } else if (targetMemberId) {
    const snap = await attCol.where('memberId', '==', targetMemberId).get();
    const openSessions = snap.docs
      .map((d) => ({ ...(d.data() as Attendance), id: d.id }))
      .filter((r) => r.status !== 'checked_out')
      .sort((a, b) => String(b.checkInTime || '').localeCompare(String(a.checkInTime || '')));
    session = openSessions[0] ?? null;
    targetDocId = session?.id;
  }

  if (!session || !targetDocId) {
    return { status: 404, body: { error: 'No active check-in session found to check out.' } };
  }

  if (session.status === 'checked_out') {
    return {
      status: 200,
      body: { ok: true, alreadyCheckedOut: true, attendanceId: targetDocId },
    };
  }

  const durationMinutes = computeSessionDurationMinutes(String(session.checkInTime || isoNow), isoNow);
  await attCol.doc(targetDocId).update({
    status: 'checked_out',
    checkOutTime: isoNow,
    checkedOutAt: tsNow,
    durationMinutes,
    checkOutConfirmationStatus: 'confirmed',
    ...(typeof parsed.data.lat === 'number' ? { checkOutLat: parsed.data.lat } : {}),
    ...(typeof parsed.data.lng === 'number' ? { checkOutLng: parsed.data.lng } : {}),
    ...(typeof checkOutDistanceM === 'number' ? { checkOutDistanceM } : {}),
  });

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ATTENDANCE_CHECK_OUT',
      targetTenantId: tenantId,
      targetEntityId: targetDocId,
      details: {
        memberId: session.memberId,
        durationMinutes,
        ...(typeof checkOutDistanceM === 'number' ? { distanceM: checkOutDistanceM } : {}),
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 200,
    body: {
      ok: true,
      attendanceId: targetDocId,
      status: 'checked_out',
      durationMinutes,
      ...(typeof checkOutDistanceM === 'number' ? { distanceM: checkOutDistanceM } : {}),
    },
  };
}

const EnrollMemberSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  phone: z.string().trim().min(7).max(30),
  planId: z.string().trim().min(1).max(128),
  paymentMethod: z.enum(['Cash', 'UPI', 'Card', 'Wallet', 'bank_transfer']).default('Cash'),
  utrReference: z.string().trim().max(32).optional().nullable(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'startDate must be YYYY-MM-DD')
    .optional(),
  notes: z.string().trim().max(400).optional(),
  consentAccepted: z.boolean().optional(),
});

export async function handleEnrollMember(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (
    !['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role) ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym staff can enroll members.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many enrollment requests');
  }

  const parsed = EnrollMemberSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid member enrollment payload.' },
    };
  }

  const cleanUtr = parsed.data.utrReference?.trim() || null;
  if (cleanUtr && !verifyUtrFormat(cleanUtr)) {
    return { status: 400, body: { error: 'UTR reference must be an exact 12-digit numeric code.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  // Server-authoritative Starter plan active member cap (75 active/expiring members)
  if (tenant.saasPlan === 'starter') {
    const membersSnap = await tenantSub(db, tenantId, 'members').get();
    const existingMembers = membersSnap.docs.map((d) => d.data() as Pick<Member, 'status' | 'expiryDate'>);
    const capacityCheck = canAddActiveMember(tenant, existingMembers, now);
    if (!capacityCheck.allowed) {
      return {
        status: 403,
        body: {
          error:
            capacityCheck.reason ||
            `Starter plan limit reached (${STARTER_PLAN_LIMITS.maxActiveMembers} active members). Upgrade to Pro for unlimited members.`,
          code: 'PLAN_LIMIT_REACHED',
          activeCount: capacityCheck.activeCount,
          limit: capacityCheck.limit,
        },
      };
    }
  }

  const planSnap = await tenantSub(db, tenantId, 'plans').doc(parsed.data.planId).get();
  if (!planSnap.exists) {
    return { status: 404, body: { error: 'Selected membership plan not found.' } };
  }
  const plan = planSnap.data() as Plan;
  if (plan.isActive === false) {
    return { status: 400, body: { error: 'Selected membership plan is inactive.' } };
  }

  const tsNow = Timestamp.fromDate(now);
  const isoNow = now.toISOString();
  const startDate = parsed.data.startDate ?? formatLocalDateIso(now);
  const expiryDate = calculateRenewalExpiryDate(startDate, Number(plan.durationDays) || 30, now);
  const taxSnapshot = buildPaymentTaxSnapshot(Number(plan.price) || 0, tenant);
  const memberId = `mem_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const paymentId = `pay_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const cleanName = sanitizePlainText(parsed.data.name, 120);
  const cleanPhone = sanitizePlainText(parsed.data.phone, 30);
  const cleanEmail = parsed.data.email ? normalizeEmail(parsed.data.email) : null;
  const phoneKey = buildMemberPhoneLookupKey(cleanPhone);

  try {
    const outcome = await db.runTransaction(async (tx) => {
      if (tenant.saasPlan === 'starter') {
        const docs = await txGetQueryDocs(
          tx as unknown as Parameters<typeof txGetQueryDocs>[0],
          tenantSub(db, tenantId, 'members') as unknown as Parameters<typeof txGetQueryDocs>[1],
        );
        const existingMembers = docs.map(
          (d) => d.data() as Pick<Member, 'status' | 'expiryDate'>,
        );
        const capacityCheck = canAddActiveMember(tenant, existingMembers, now);
        if (!capacityCheck.allowed) {
          throw new Error(
            `FORBIDDEN:${
              capacityCheck.reason ||
              `Starter plan limit reached (${STARTER_PLAN_LIMITS.maxActiveMembers} active members). Upgrade to Pro for unlimited members.`
            }`,
          );
        }
      }
      if (cleanUtr) {
        const lockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists) {
          throw new Error('CONFLICT:This 12-digit UTR has already been used inside this gym.');
        }
        tx.set(lockRef, {
          tenantId,
          paymentId,
          utr: cleanUtr,
          lockedAt: tsNow,
        });
      }

      const invoiceNo = await nextSequentialInvoiceNumber(tx, db, tenantId, now);

      const memberDoc: Omit<Member, 'id'> = {
        tenantId,
        uid: null,
        name: cleanName,
        email: cleanEmail ?? '',
        phone: cleanPhone,
        planId: planSnap.id,
        planName: plan.name,
        status: 'active',
        startDate,
        expiryDate,
        createdAt: tsNow as unknown as string,
      };

      const paymentDoc: Omit<Payment, 'id'> = {
        tenantId,
        memberId,
        memberName: cleanName,
        planId: planSnap.id,
        planName: plan.name,
        amount: Number(plan.price) || 0,
        currency: tenant.currency || 'INR',
        method: parsed.data.paymentMethod,
        status: 'paid',
        paidAt: formatLocalDateIso(now),
        invoiceNo,
        taxLabel: taxSnapshot.taxLabel,
        taxNumber: taxSnapshot.taxNumber,
        taxRate: taxSnapshot.taxRate,
        subtotal: taxSnapshot.subtotal,
        taxAmount: taxSnapshot.taxAmount,
        gatewayPaymentId: cleanUtr,
        createdAt: tsNow as unknown as string,
      };

      tx.set(tenantSub(db, tenantId, 'members').doc(memberId), {
        ...memberDoc,
        ...(parsed.data.notes ? { notes: sanitizePlainText(parsed.data.notes, 400) } : {}),
        ...(parsed.data.consentAccepted ? { consentAcceptedAt: isoNow } : {}),
      });
      tx.set(tenantSub(db, tenantId, 'payments').doc(paymentId), paymentDoc);
      if (phoneKey) {
        tx.set(tenantSub(db, tenantId, 'memberLookups').doc(phoneKey), {
          tenantId,
          memberId,
          createdAt: tsNow,
        });
      }

      return { invoiceNo, memberDoc, paymentDoc };
    });

    await writeAuditLog(
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'MEMBER_ENROLL',
        targetTenantId: tenantId,
        targetEntityId: memberId,
        details: {
          planId: planSnap.id,
          amount: plan.price,
          invoiceNo: outcome.invoiceNo,
          paymentMethod: parsed.data.paymentMethod,
        },
        ip: ctx.ip ?? null,
      },
      { db, now },
    );

    return {
      status: 201,
      body: {
        ok: true,
        memberId,
        paymentId,
        invoiceNo: outcome.invoiceNo,
        expiryDate,
        amount: plan.price,
        taxAmount: taxSnapshot.taxAmount,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to enroll member.';
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const RenewMemberSchema = z.object({
  memberId: z.string().trim().min(2).max(128),
  planId: z.string().trim().min(1).max(128),
  paymentMethod: z.enum(['Cash', 'UPI', 'Card', 'Wallet', 'bank_transfer']).default('Cash'),
  utrReference: z.string().trim().max(32).optional().nullable(),
  notes: z.string().trim().max(400).optional(),
});

export async function handleRenewMember(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (
    !['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role) ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym staff can renew member plans.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many renewal requests');
  }

  const parsed = RenewMemberSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid membership renewal payload.' },
    };
  }

  const cleanUtr = parsed.data.utrReference?.trim() || null;
  if (cleanUtr && !verifyUtrFormat(cleanUtr)) {
    return { status: 400, body: { error: 'UTR reference must be an exact 12-digit numeric code.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  const planSnap = await tenantSub(db, tenantId, 'plans').doc(parsed.data.planId).get();
  if (!planSnap.exists) {
    return { status: 404, body: { error: 'Selected membership plan not found.' } };
  }
  const plan = planSnap.data() as Plan;
  if (plan.isActive === false) {
    return { status: 400, body: { error: 'Selected membership plan is inactive.' } };
  }
  const taxSnapshot = buildPaymentTaxSnapshot(Number(plan.price) || 0, tenant);
  const paymentId = `pay_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const tsNow = Timestamp.fromDate(now);
  const todayIso = formatLocalDateIso(now);

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const memberRef = tenantSub(db, tenantId, 'members').doc(parsed.data.memberId);
      const memberSnap = await tx.get(memberRef);
      if (!memberSnap.exists) {
        throw new Error('NOT_FOUND:Member record not found.');
      }
      const member = memberSnap.data() as Member;
      if (member.isDeleted) {
        throw new Error('FORBIDDEN:Deleted member profiles cannot be renewed.');
      }

      if (cleanUtr) {
        const lockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists) {
          throw new Error('CONFLICT:This 12-digit UTR has already been used inside this gym.');
        }
        tx.set(lockRef, {
          tenantId,
          paymentId,
          utr: cleanUtr,
          lockedAt: tsNow,
        });
      }

      const invoiceNo = await nextSequentialInvoiceNumber(tx, db, tenantId, now);
      const nextExpiry = calculateRenewalExpiryDate(
        member.expiryDate || todayIso,
        Number(plan.durationDays) || 30,
        now,
      );

      tx.update(memberRef, {
        status: 'active',
        planId: planSnap.id,
        planName: plan.name,
        expiryDate: nextExpiry,
      });

      const paymentDoc: Omit<Payment, 'id'> = {
        tenantId,
        memberId: parsed.data.memberId,
        memberName: member.name,
        planId: planSnap.id,
        planName: plan.name,
        amount: Number(plan.price) || 0,
        currency: tenant.currency || 'INR',
        method: parsed.data.paymentMethod,
        status: 'paid',
        paidAt: todayIso,
        invoiceNo,
        taxLabel: taxSnapshot.taxLabel,
        taxNumber: taxSnapshot.taxNumber,
        taxRate: taxSnapshot.taxRate,
        subtotal: taxSnapshot.subtotal,
        taxAmount: taxSnapshot.taxAmount,
        gatewayPaymentId: cleanUtr,
        createdAt: tsNow as unknown as string,
      };

      tx.set(tenantSub(db, tenantId, 'payments').doc(paymentId), paymentDoc);
      return { invoiceNo, nextExpiry, memberName: member.name };
    });

    await writeAuditLog(
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'MEMBER_RENEW',
        targetTenantId: tenantId,
        targetEntityId: parsed.data.memberId,
        details: {
          planId: planSnap.id,
          amount: plan.price,
          invoiceNo: outcome.invoiceNo,
          nextExpiry: outcome.nextExpiry,
        },
        ip: ctx.ip ?? null,
      },
      { db, now },
    );

    return {
      status: 200,
      body: {
        ok: true,
        memberId: parsed.data.memberId,
        paymentId,
        invoiceNo: outcome.invoiceNo,
        nextExpiry: outcome.nextExpiry,
        amount: plan.price,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to renew membership.';
    if (msg.startsWith('NOT_FOUND:')) {
      return { status: 404, body: { error: msg.replace('NOT_FOUND:', '') } };
    }
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const StaffRolePayloadSchema = z.object({
  targetUid: z.string().trim().min(2).max(128),
  role: z.string().trim().min(2).max(40),
});

const ALLOWED_ASSIGNABLE_STAFF_ROLES = new Set(['manager', 'receptionist', 'trainer']);

export async function handleUpdateStaffRole(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (actor.role !== 'owner' && actor.role !== 'super_admin') {
    return { status: 403, body: { error: 'Only gym owners can update staff roles.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.authAdjacent,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many role change attempts');
  }

  const parsed = StaffRolePayloadSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid targetUid and role are required.' } };
  }

  const nextRole = parsed.data.role.toLowerCase();
  if (nextRole === 'super_admin') {
    return {
      status: 403,
      body: { error: 'The super_admin role cannot be granted via API routes.' },
    };
  }

  if (!ALLOWED_ASSIGNABLE_STAFF_ROLES.has(nextRole)) {
    return {
      status: 400,
      body: { error: 'Allowed staff roles are manager, receptionist, or trainer.' },
    };
  }

  if (parsed.data.targetUid === actor.uid) {
    return { status: 403, body: { error: 'You cannot modify your own account role.' } };
  }

  const targetRef = db.collection('users').doc(parsed.data.targetUid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) {
    return { status: 404, body: { error: 'Target staff user profile not found.' } };
  }

  const targetUser = targetSnap.data() as Partial<UserProfile>;
  if (targetUser.role === 'super_admin' || targetUser.role === 'owner') {
    return {
      status: 403,
      body: { error: 'Cannot change role of a gym owner or platform administrator.' },
    };
  }

  if (actor.role !== 'super_admin' && targetUser.tenantId !== actor.tenantId) {
    return {
      status: 403,
      body: { error: 'You can only manage staff assigned to your own gym workspace.' },
    };
  }

  const previousRole = targetUser.role ?? 'unknown';
  await targetRef.update({
    role: nextRole,
    updatedAt: Timestamp.fromDate(now),
  });

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STAFF_ROLE_UPDATED',
      targetTenantId: targetUser.tenantId ?? actor.tenantId ?? null,
      targetEntityId: parsed.data.targetUid,
      details: { previousRole, nextRole },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 200,
    body: {
      ok: true,
      targetUid: parsed.data.targetUid,
      previousRole,
      role: nextRole,
    },
  };
}

const RecordManualPaymentSchema = z.object({
  memberId: z.string().trim().max(128).optional().nullable(),
  memberName: z.string().trim().min(1).max(120),
  planId: z.string().trim().max(128).optional().nullable(),
  planName: z.string().trim().min(1).max(100),
  amount: z.number().finite().min(0).max(10_000_000),
  method: z.enum(['Cash', 'UPI', 'Card', 'Wallet', 'bank_transfer']).default('Cash'),
  utrReference: z.string().trim().max(32).optional().nullable(),
  paidAt: z.string().trim().max(40).optional(),
});

export async function handleRecordManualPayment(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (
    !['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role) ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym staff can record manual counter payments.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many payment recording requests');
  }

  const parsed = RecordManualPaymentSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid manual payment payload.' },
    };
  }

  const cleanUtr = parsed.data.utrReference?.trim() || null;
  if (cleanUtr && !verifyUtrFormat(cleanUtr)) {
    return {
      status: 400,
      body: { error: 'UTR reference must be an exact 12-digit numeric code.' },
    };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  const safeMemberId =
    parsed.data.memberId && /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.data.memberId)
      ? parsed.data.memberId
      : 'walk-in';
  const cleanMemberName = sanitizePlainText(parsed.data.memberName, 120);
  const cleanPlanName = sanitizePlainText(parsed.data.planName, 100);
  const cleanAmount = Math.round(parsed.data.amount * 100) / 100;
  const isoNow = now.toISOString();
  const tsNow = Timestamp.fromDate(now);
  const paidAtIso = parsed.data.paidAt ? new Date(parsed.data.paidAt).toISOString() : isoNow;
  const taxSnapshot = buildPaymentTaxSnapshot(cleanAmount, tenant);
  const paymentId = `pay_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  try {
    const txResult = await db.runTransaction(async (tx) => {
      let lockRef: FirebaseFirestore.DocumentReference | null = null;
      let existingLockData: Record<string, unknown> | undefined;

      if (cleanUtr) {
        lockRef = tenantSub(db, tenantId, 'utrLocks').doc(cleanUtr);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists) {
          existingLockData = lockSnap.data() as Record<string, unknown>;
          const lockedPayId =
            typeof existingLockData.paymentId === 'string' ? existingLockData.paymentId : null;
          if (lockedPayId) {
            const otherSnap = await tx.get(tenantSub(db, tenantId, 'payments').doc(lockedPayId));
            const otherStatus = (otherSnap.data() as Payment | undefined)?.status;
            if (otherSnap.exists && otherStatus !== 'rejected') {
              throw new Error('CONFLICT:This 12-digit UTR has already been used inside this gym.');
            }
          } else {
            throw new Error('CONFLICT:This 12-digit UTR has already been used inside this gym.');
          }
        }
      }

      const invoiceNo = await nextSequentialInvoiceNumber(tx, db, tenantId, now);

      if (lockRef && cleanUtr) {
        tx.set(lockRef, {
          tenantId,
          paymentId,
          utr: cleanUtr,
          lockedByUid: actor.uid,
          status: 'approved',
          amount: cleanAmount,
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedAt: isoNow,
          lockedAt: tsNow,
          createdAt: isoNow,
        });
      }

      const paymentDoc: Omit<Payment, 'id'> = {
        tenantId,
        memberId: safeMemberId,
        memberName: cleanMemberName,
        planId: parsed.data.planId || null,
        planName: cleanPlanName,
        amount: cleanAmount,
        currency: tenant.currency || 'INR',
        method: parsed.data.method,
        status: 'paid',
        paidAt: paidAtIso,
        invoiceNo,
        taxLabel: taxSnapshot.taxLabel,
        taxNumber: taxSnapshot.taxNumber,
        taxRate: taxSnapshot.taxRate,
        subtotal: taxSnapshot.subtotal,
        taxAmount: taxSnapshot.taxAmount,
        gatewayPaymentId: cleanUtr,
        verifiedBy: actor.uid,
        verifiedByEmail: actor.email,
        verifiedByName: actor.name ?? actor.email,
        verifiedAt: isoNow,
        verifiedAmount: cleanAmount,
        createdAt: tsNow as unknown as string,
      };

      tx.set(tenantSub(db, tenantId, 'payments').doc(paymentId), paymentDoc);
      return { invoiceNo, paymentDoc };
    });

    await writeAuditLog(
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'MANUAL_PAYMENT_RECORDED',
        targetTenantId: tenantId,
        targetEntityId: paymentId,
        details: {
          memberId: safeMemberId,
          memberName: cleanMemberName,
          amount: cleanAmount,
          method: parsed.data.method,
          invoiceNo: txResult.invoiceNo,
          utr: cleanUtr,
          verifiedBy: actor.uid,
          verifiedByEmail: actor.email,
          verifiedAt: isoNow,
        },
        ip: ctx.ip ?? null,
      },
      { db, now },
    );

    return {
      status: 201,
      body: {
        ok: true,
        payment: {
          id: paymentId,
          ...txResult.paymentDoc,
          createdAt: isoNow,
        },
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to record manual payment.';
    if (msg.startsWith('CONFLICT:')) {
      return { status: 409, body: { error: msg.replace('CONFLICT:', '') } };
    }
    return { status: 400, body: { error: msg } };
  }
}

const AttendanceSettingsSchema = z.object({
  geofenceAttendance: z.boolean(),
  geofenceRadiusMeters: z.number().finite().min(50).max(500).optional(),
  geofenceAutoPrompt: z.boolean().optional(),
});

export async function handleUpdateAttendanceSettings(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (
    !['owner', 'manager', 'super_admin'].includes(actor.role) ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Only gym owners or managers can update attendance settings.' } };
  }

  const parsed = AttendanceSettingsSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid attendance settings payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantRef = db.collection('tenants').doc(actor.tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  const nextFlags = {
    ...(tenant.featureFlags ?? {}),
    geofenceAttendance: parsed.data.geofenceAttendance,
  };
  const updates: Record<string, unknown> = {
    featureFlags: nextFlags,
  };
  if (parsed.data.geofenceRadiusMeters !== undefined) {
    updates.geofenceRadiusMeters = clampGeofenceRadius(parsed.data.geofenceRadiusMeters);
  }
  if (parsed.data.geofenceAutoPrompt !== undefined) {
    updates.geofenceAutoPrompt = parsed.data.geofenceAutoPrompt;
  }

  await tenantRef.update(updates);

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ATTENDANCE_SETTINGS_UPDATED',
      targetTenantId: actor.tenantId,
      targetEntityId: actor.tenantId,
      details: {
        geofenceAttendance: parsed.data.geofenceAttendance,
        ...(updates.geofenceRadiusMeters !== undefined
          ? { geofenceRadiusMeters: updates.geofenceRadiusMeters }
          : {}),
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 200,
    body: {
      ok: true,
      geofenceAttendance: parsed.data.geofenceAttendance,
      geofenceRadiusMeters:
        (updates.geofenceRadiusMeters as number | undefined) ?? tenant.geofenceRadiusMeters ?? 100,
    },
  };
}

const ImportCsvMemberRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().max(254).optional().default(''),
  phone: z.string().trim().min(4).max(30),
  planId: z.string().trim().max(128).optional().nullable(),
  planName: z.string().trim().max(100).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['active', 'expiring', 'expired', 'paused', 'pending']).optional(),
});

const ImportMembersCsvSchema = z.object({
  rows: z.array(ImportCsvMemberRowSchema).min(1).max(500),
});

export async function handleImportMembersCsv(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym owners or managers can import members.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many CSV import requests');
  }

  const parsed = ImportMembersCsvSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Valid CSV member rows are required.' },
    };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  const [membersSnap, plansSnap] = await Promise.all([
    tenantSub(db, tenantId, 'members').get(),
    tenantSub(db, tenantId, 'plans').get(),
  ]);
  const existingMembers = membersSnap.docs.map((d) => d.data() as Pick<Member, 'status' | 'expiryDate'>);
  const plans = plansSnap.docs.map((d) => ({ ...(d.data() as Plan), id: d.id }));
  const todayIso = formatLocalDateIso(now);
  const defaultPlan = plans[0] ?? null;

  const incomingPreviewMembers: Array<Pick<Member, 'status' | 'expiryDate'>> = parsed.data.rows.map((row) => {
    const startDate = row.startDate || todayIso;
    const expiryDate =
      row.expiryDate || calculateRenewalExpiryDate(startDate, defaultPlan?.durationDays || 30, now);
    const status = row.status || 'active';
    return { status, expiryDate };
  });

  if (tenant.saasPlan === 'starter') {
    const baseCapacity = canAddActiveMember(tenant, existingMembers, now);
    if (!baseCapacity.allowed) {
      return {
        status: 403,
        body: {
          error: baseCapacity.reason,
          code: 'PLAN_LIMIT_REACHED',
          activeCount: baseCapacity.activeCount,
          limit: baseCapacity.limit,
        },
      };
    }
    const combinedCapacity = canAddActiveMember(
      tenant,
      [...existingMembers, ...incomingPreviewMembers],
      now,
    );
    const maxMembers = STARTER_PLAN_LIMITS.maxActiveMembers;
    if (combinedCapacity.activeCount > maxMembers) {
      return {
        status: 403,
        body: {
          error: `Starter plan allows up to ${maxMembers} active members (${baseCapacity.activeCount}/${maxMembers} currently used). Reduce CSV rows or upgrade to Pro for unlimited members.`,
          code: 'PLAN_LIMIT_REACHED',
          activeCount: baseCapacity.activeCount,
          limit: maxMembers,
        },
      };
    }
  }

  const tsNow = Timestamp.fromDate(now);
  const importedIds: string[] = [];
  const operations: Array<{
    memberId: string;
    memberData: Record<string, unknown>;
    phoneKey: string | null;
  }> = [];

  for (const row of parsed.data.rows) {
    const matchedPlan =
      (row.planId ? plans.find((p) => p.id === row.planId) : undefined) ||
      (row.planName
        ? plans.find((p) => p.name.toLowerCase() === row.planName?.toLowerCase())
        : undefined) ||
      defaultPlan;
    const startDate = row.startDate || todayIso;
    const expiryDate =
      row.expiryDate ||
      calculateRenewalExpiryDate(startDate, Number(matchedPlan?.durationDays) || 30, now);
    const cleanName = sanitizePlainText(row.name, 120);
    const cleanPhone = sanitizePlainText(row.phone, 30);
    const cleanEmail = row.email ? normalizeEmail(row.email) : '';
    const memberId = `mem_${now.getTime().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const phoneKey = buildMemberPhoneLookupKey(cleanPhone);

    importedIds.push(memberId);
    operations.push({
      memberId,
      memberData: {
        tenantId,
        uid: null,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        planId: matchedPlan?.id ?? null,
        planName: row.planName ? sanitizePlainText(row.planName, 100) : matchedPlan?.name || 'Imported Plan',
        status: row.status || 'active',
        startDate,
        expiryDate,
        createdAt: tsNow,
      },
      phoneKey,
    });
  }

  for (let i = 0; i < operations.length; i += 200) {
    const slice = operations.slice(i, i + 200);
    const batch = db.batch();
    for (const op of slice) {
      batch.set(tenantSub(db, tenantId, 'members').doc(op.memberId), op.memberData);
      if (op.phoneKey) {
        batch.set(tenantSub(db, tenantId, 'memberLookups').doc(op.phoneKey), {
          tenantId,
          memberId: op.memberId,
          createdAt: tsNow,
        });
      }
    }
    await batch.commit();
  }

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'MEMBER_CSV_IMPORT',
      targetTenantId: tenantId,
      targetEntityId: tenantId,
      details: { importedCount: importedIds.length },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 201,
    body: {
      ok: true,
      importedCount: importedIds.length,
      memberIds: importedIds,
    },
  };
}

const CreateBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().max(240).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
});

export async function handleCreateBranch(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym owners or managers can add branches.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many branch creation requests');
  }

  const parsed = CreateBranchSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message || 'Valid branch name and city required.' } };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'multiBranch')) {
    return {
      status: 403,
      body: {
        error: 'Multi-Branch Management is a Pro plan feature. Upgrade to add additional locations.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'multiBranch',
      },
    };
  }

  const allowedBranches = tenant.branchCountAllowed ?? 1;
  const tsNow = Timestamp.fromDate(now);
  const branchId = `br_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;

  const branchResult = await db.runTransaction(async (tx) => {
    const branchDocs = await txGetQueryDocs(
      tx as unknown as Parameters<typeof txGetQueryDocs>[0],
      tenantSub(db, tenantId, 'branches') as unknown as Parameters<typeof txGetQueryDocs>[1],
    );
    if (branchDocs.length >= allowedBranches) {
      return {
        limitReached: true as const,
        count: branchDocs.length,
      };
    }
    const branchData: Omit<Branch, 'id'> = {
      tenantId,
      name: sanitizePlainText(parsed.data.name, 120),
      city: sanitizePlainText(parsed.data.city, 80),
      address: parsed.data.address ? sanitizePlainText(parsed.data.address, 240) : null,
      phone: parsed.data.phone ? sanitizePlainText(parsed.data.phone, 30) : null,
      isDefault: branchDocs.length === 0,
      isActive: true,
      createdAt: tsNow as unknown as string,
    };
    tx.set(tenantSub(db, tenantId, 'branches').doc(branchId), branchData);
    return { limitReached: false as const, branchData };
  });

  if (branchResult.limitReached) {
    return {
      status: 403,
      body: {
        error: `Branch limit reached (${branchResult.count}/${allowedBranches}). Contact Fixia Support to expand branch quota.`,
        code: 'BRANCH_LIMIT_REACHED',
      },
    };
  }
  const branchData = branchResult.branchData;

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BRANCH_CREATED',
      targetTenantId: tenantId,
      targetEntityId: branchId,
      details: { name: branchData.name, city: branchData.city },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 201,
    body: {
      ok: true,
      branch: {
        ...branchData,
        id: branchId,
        createdAt: now.toISOString(),
      },
    },
  };
}

const DeleteBranchSchema = z.object({
  branchId: z.string().trim().min(2).max(128),
});

export async function handleDeleteBranch(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym owners or managers can delete branches.' } };
  }

  const parsed = DeleteBranchSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid branchId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'multiBranch')) {
    return {
      status: 403,
      body: {
        error: 'Multi-Branch Management is a Pro plan feature.',
        code: 'PRO_FEATURE_REQUIRED',
        feature: 'multiBranch',
      },
    };
  }

  const branchRef = tenantSub(db, tenantId, 'branches').doc(parsed.data.branchId);
  const branchSnap = await branchRef.get();
  if (!branchSnap.exists) {
    return { status: 404, body: { error: 'Branch not found.' } };
  }

  await branchRef.delete();

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'BRANCH_DELETED',
      targetTenantId: tenantId,
      targetEntityId: parsed.data.branchId,
      details: { branchId: parsed.data.branchId },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return { status: 200, body: { ok: true, branchId: parsed.data.branchId } };
}

const AssignWorkoutPlanSchema = z.object({
  memberId: z.string().trim().min(2).max(128),
  memberName: z.string().trim().max(120).optional(),
  planTitle: z.string().trim().min(2).max(160),
  goal: z.string().trim().min(1).max(80),
  daysPerWeek: z.number().int().min(1).max(7),
  dailyCalories: z.number().min(500).max(10000),
  macros: z.object({
    proteinG: z.number().min(0).max(1000),
    carbsG: z.number().min(0).max(2000),
    fatsG: z.number().min(0).max(500),
  }),
  workoutDays: z.array(z.unknown()).max(14),
  dietMeals: z.array(z.unknown()).max(12),
  coachTips: z.array(z.string().max(400)).max(15),
});

export async function handleAssignWorkoutPlan(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'trainer', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Only gym coaches or owners can assign workout plans.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = actor.tenantId;

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.sensitiveMutation,
    userId: actor.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many workout assignment requests');
  }

  const parsed = AssignWorkoutPlanSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Valid workout plan payload is required.' },
    };
  }

  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }
  if (!hasProFeatureAccess(tenant, 'aiCoach')) {
    return {
      status: 403,
      body: {
        error: 'AI Coach plan assignment is currently disabled for this gym.',
        code: 'FEATURE_DISABLED',
        feature: 'aiCoach',
      },
    };
  }

  const [memberSnap, workoutsSnap] = await Promise.all([
    tenantSub(db, tenantId, 'members').doc(parsed.data.memberId).get(),
    tenantSub(db, tenantId, 'workouts').get(),
  ]);
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Target member record not found.' } };
  }
  const member = memberSnap.data() as Member;
  const existingWorkouts = workoutsSnap.docs.map((d) => ({
    ...(d.data() as WorkoutPlan),
    id: d.id,
  }));

  const limitCheck = canCreateAiWorkoutPlan(tenant, existingWorkouts, now);
  if (!limitCheck.allowed) {
    return {
      status: 403,
      body: {
        error:
          limitCheck.reason ||
          `Starter plan limit reached (${STARTER_PLAN_LIMITS.maxMonthlyAiPlans} AI Coach plans/month).`,
        code: 'PLAN_LIMIT_REACHED',
        usedThisMonth: limitCheck.usedThisMonth,
        limit: limitCheck.limit,
      },
    };
  }

  const tsNow = Timestamp.fromDate(now);
  const workoutId = `wk_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const batch = db.batch();

  for (const prev of existingWorkouts) {
    if (prev.memberId === parsed.data.memberId && prev.isActive) {
      batch.update(tenantSub(db, tenantId, 'workouts').doc(prev.id), { isActive: false });
    }
  }

  const workoutDoc: Omit<WorkoutPlan, 'id'> = {
    tenantId,
    memberId: parsed.data.memberId,
    ...(member.uid ? { memberUid: member.uid } : {}),
    memberName: sanitizePlainText(parsed.data.memberName || member.name, 120),
    planTitle: sanitizePlainText(parsed.data.planTitle, 160),
    goal: sanitizePlainText(parsed.data.goal, 80),
    daysPerWeek: parsed.data.daysPerWeek,
    dailyCalories: parsed.data.dailyCalories,
    macros: parsed.data.macros,
    workoutDays: parsed.data.workoutDays as WorkoutPlan['workoutDays'],
    dietMeals: parsed.data.dietMeals as WorkoutPlan['dietMeals'],
    coachTips: parsed.data.coachTips,
    assignedByUid: actor.uid,
    isActive: true,
    createdAt: tsNow as unknown as string,
  };

  batch.set(tenantSub(db, tenantId, 'workouts').doc(workoutId), workoutDoc);
  await batch.commit();

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'WORKOUT_PLAN_ASSIGNED',
      targetTenantId: tenantId,
      targetEntityId: workoutId,
      details: { memberId: parsed.data.memberId, planTitle: workoutDoc.planTitle },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 201,
    body: {
      ok: true,
      workout: {
        ...workoutDoc,
        id: workoutId,
        createdAt: now.toISOString(),
      },
    },
  };
}

export async function handleGetStaffRoster(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;

  if (
    !['owner', 'manager', 'super_admin'].includes(actor.role) ||
    !actor.tenantId
  ) {
    return { status: 403, body: { error: 'Owner or manager access required to view staff.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (actor.role !== 'super_admin' && isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or expired.' } };
  }
  if (actor.role === 'manager' && !resolveRolePermissions(tenant).manager.canManageStaff) {
    return { status: 403, body: { error: 'Manager staff management permission is disabled.' } };
  }

  const usersSnap = await db
    .collection('users')
    .where('tenantId', '==', actor.tenantId)
    .get();

  const staffRoles = new Set(['owner', 'manager', 'receptionist', 'trainer']);
  const roster: StaffMemberRecord[] = usersSnap.docs
    .map<StaffMemberRecord | null>((docSnap) => {
      const data = docSnap.data() as Partial<UserProfile> & {
        status?: 'active' | 'suspended';
        ptSplitPct?: number;
      };
      if (!data.role || !staffRoles.has(data.role)) return null;
      return {
        uid: docSnap.id,
        name: data.name || data.email || 'Team Member',
        email: data.email || '',
        role: data.role as StaffMemberRecord['role'],
        status: data.status === 'suspended' ? 'suspended' : 'active',
        branchId: data.branchId ?? null,
        ptSplitPct:
          typeof data.ptSplitPct === 'number'
            ? data.ptSplitPct
            : tenant.defaultPtSplitPct ?? 60,
        joinedAt: typeof data.createdAt === 'string' ? data.createdAt : null,
      };
    })
    .filter((item): item is StaffMemberRecord => item !== null);

  return { status: 200, body: { ok: true, staff: roster } };
}

const ManageStaffSchema = z.object({
  targetUid: z.string().trim().min(2).max(128),
  role: z.enum(['manager', 'receptionist', 'trainer']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  ptSplitPct: z.number().finite().min(0).max(100).optional(),
  branchId: z.string().trim().max(128).nullable().optional(),
});

export async function handleManageStaffMember(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Owner or authorized manager access required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (actor.role !== 'super_admin' && isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or expired.' } };
  }
  if (actor.role === 'manager' && !resolveRolePermissions(tenant).manager.canManageStaff) {
    return { status: 403, body: { error: 'Manager staff management permission is disabled.' } };
  }

  const parsed = ManageStaffSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid staff update payload.' } };
  }
  if (parsed.data.targetUid === actor.uid) {
    return { status: 403, body: { error: 'You cannot alter your own staff role or status.' } };
  }

  const targetRef = db.collection('users').doc(parsed.data.targetUid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) {
    return { status: 404, body: { error: 'Staff profile not found.' } };
  }
  const targetUser = targetSnap.data() as Partial<UserProfile>;
  if (targetUser.role === 'super_admin' || targetUser.role === 'owner') {
    return { status: 403, body: { error: 'Owner and platform administrator roles are protected.' } };
  }
  if (actor.role !== 'super_admin' && targetUser.tenantId !== actor.tenantId) {
    return { status: 403, body: { error: 'Staff member belongs to another gym.' } };
  }

  const updates: Record<string, unknown> = {
    updatedAt: Timestamp.fromDate(now),
  };
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.ptSplitPct !== undefined) updates.ptSplitPct = Math.round(parsed.data.ptSplitPct);
  if (parsed.data.branchId !== undefined) updates.branchId = parsed.data.branchId;

  await targetRef.update(updates);

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'STAFF_MEMBER_MANAGED',
      targetTenantId: actor.tenantId,
      targetEntityId: parsed.data.targetUid,
      details: updates,
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return { status: 200, body: { ok: true, targetUid: parsed.data.targetUid, updates } };
}

const RoleCapabilitiesSchema = z.object({
  manager: z
    .object({
      canViewFinancePnl: z.boolean(),
      canManageExpenses: z.boolean(),
      canApprovePayments: z.boolean(),
      canManageStaff: z.boolean(),
      canEditErpSettings: z.boolean(),
      canManageStore: z.boolean(),
      canExportData: z.boolean(),
      canFreezeMembers: z.boolean(),
    })
    .optional(),
  receptionist: z
    .object({
      canCheckInMembers: z.boolean(),
      canEnrollMembers: z.boolean(),
      canRecordCashPayments: z.boolean(),
      canApproveMemberUpi: z.boolean(),
      canFreezeMembers: z.boolean(),
      canManageLeads: z.boolean(),
      canProcessPosSales: z.boolean(),
      canViewMemberPhones: z.boolean(),
    })
    .optional(),
  trainer: z
    .object({
      canViewMemberPhones: z.boolean(),
      canAssignWorkouts: z.boolean(),
      canCreateClasses: z.boolean(),
      canLogBodyMetrics: z.boolean(),
      canViewOwnPayouts: z.boolean(),
      canBookPtSessions: z.boolean(),
    })
    .optional(),
  member: z
    .object({
      canSelfFreeze: z.boolean(),
      canJoinWaitlist: z.boolean(),
      canBrowseStore: z.boolean(),
      canReferFriends: z.boolean(),
      canViewLeaderboard: z.boolean(),
      canSelfCheckInGeofence: z.boolean(),
    })
    .optional(),
});

const ErpSettingsSchema = z.object({
  qrMode: z.enum(['static', 'dynamic_60s']).optional(),
  qrGraceDays: z.number().int().min(0).max(30).optional(),
  requireWaiverOnCheckIn: z.boolean().optional(),
  blockOverdueInstallmentCheckIn: z.boolean().optional(),
  taxSplitMode: z.enum(['cgst_sgst', 'igst']).optional(),
  invoicePrefix: z.string().trim().min(1).max(16).optional(),
  invoiceNextSeq: z.number().int().min(1).max(9999999).optional(),
  receiptPrintFormat: z.enum(['a4', 'thermal_80mm']).optional(),
  installmentGraceDays: z.number().int().min(0).max(30).optional(),
  inactiveAtRiskDays: z.number().int().min(3).max(60).optional(),
  maxAnnualFreezes: z.number().int().min(0).max(12).optional(),
  waitlistAutoPromote: z.boolean().optional(),
  referralBonusDays: z.number().int().min(0).max(60).optional(),
  lowStockThreshold: z.number().int().min(1).max(100).optional(),
  walletEnabled: z.boolean().optional(),
  maxWalletBalanceInr: z.number().min(0).max(500000).optional(),
  whatsappLanguage: z.enum(['en', 'hinglish']).optional(),
  whatsappTemplates: z.record(z.string(), z.string().max(600)).optional(),
  biometricSecretToken: z.string().trim().max(120).nullable().optional(),
  operatingHours: z.string().trim().max(120).nullable().optional(),
  noticeBoard: z.string().trim().max(600).nullable().optional(),
  dailyCheckInLimit: z.number().int().min(1).max(20).optional(),
  classCancelCutoffMinutes: z.number().int().min(0).max(1440).optional(),
  selfFreezeMaxDays: z.number().int().min(0).max(90).optional(),
  defaultPtSplitPct: z.number().int().min(0).max(100).optional(),
  hideTrainerPhone: z.boolean().optional(),
  geofenceAttendance: z.boolean().optional(),
  geofenceRadiusMeters: z.number().finite().min(50).max(500).optional(),
  geofenceAutoPrompt: z.boolean().optional(),
  autoCheckInEnabled: z.boolean().optional(),
  autoCheckOutEnabled: z.boolean().optional(),
  autoCheckOutAfterMinutes: z.number().int().min(15).max(720).optional(),
  autoReminderEnabled: z.boolean().optional(),
  autoReminderDaysBefore: z.array(z.number().int().min(0).max(30)).max(6).optional(),
  autoSendWelcomeOnEnroll: z.boolean().optional(),
  rolePermissions: RoleCapabilitiesSchema.optional(),
});

export async function handleUpdateErpSettings(
  ctx: RouteContext,
  deps?: AuthorityRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await resolveActor(ctx.authHeader, deps);
  if (error || !actor) return error!;
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  if (!['owner', 'manager', 'super_admin'].includes(actor.role) || !actor.tenantId) {
    return { status: 403, body: { error: 'Owner or authorized manager access required.' } };
  }

  const parsed = ErpSettingsSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid ERP settings payload.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantRef = db.collection('tenants').doc(actor.tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;
  if (isTenantAccessBlocked(tenant, now).blocked) {
    return { status: 403, body: { error: 'Gym workspace is suspended or billing-expired.' } };
  }

  if (actor.role === 'manager') {
    const perms = resolveRolePermissions(tenant);
    if (!perms.manager.canEditErpSettings) {
      return { status: 403, body: { error: 'Manager permission to edit ERP settings is disabled.' } };
    }
    if (parsed.data.rolePermissions !== undefined) {
      return { status: 403, body: { error: 'Only gym owners can modify the Role Permissions Matrix.' } };
    }
  }

  const updates: Record<string, unknown> = {};
  const scalarFields: Array<keyof typeof parsed.data> = [
    'qrMode',
    'qrGraceDays',
    'requireWaiverOnCheckIn',
    'blockOverdueInstallmentCheckIn',
    'taxSplitMode',
    'invoicePrefix',
    'invoiceNextSeq',
    'receiptPrintFormat',
    'installmentGraceDays',
    'inactiveAtRiskDays',
    'maxAnnualFreezes',
    'waitlistAutoPromote',
    'referralBonusDays',
    'lowStockThreshold',
    'walletEnabled',
    'maxWalletBalanceInr',
    'whatsappLanguage',
    'whatsappTemplates',
    'biometricSecretToken',
    'operatingHours',
    'noticeBoard',
    'dailyCheckInLimit',
    'classCancelCutoffMinutes',
    'selfFreezeMaxDays',
    'defaultPtSplitPct',
    'hideTrainerPhone',
    'geofenceAutoPrompt',
    'autoCheckInEnabled',
    'autoCheckOutEnabled',
    'autoCheckOutAfterMinutes',
    'autoReminderEnabled',
    'autoReminderDaysBefore',
    'autoSendWelcomeOnEnroll',
  ];

  for (const key of scalarFields) {
    if (parsed.data[key] !== undefined) {
      updates[key] = parsed.data[key];
    }
  }

  if (parsed.data.geofenceAttendance !== undefined) {
    updates.featureFlags = {
      ...(tenant.featureFlags ?? {}),
      geofenceAttendance: parsed.data.geofenceAttendance,
    };
  }
  if (parsed.data.geofenceRadiusMeters !== undefined) {
    updates.geofenceRadiusMeters = clampGeofenceRadius(parsed.data.geofenceRadiusMeters);
  }
  if (parsed.data.rolePermissions !== undefined) {
    const current = resolveRolePermissions(tenant);
    updates.rolePermissions = {
      manager: { ...current.manager, ...(parsed.data.rolePermissions.manager ?? {}) },
      receptionist: { ...current.receptionist, ...(parsed.data.rolePermissions.receptionist ?? {}) },
      trainer: { ...current.trainer, ...(parsed.data.rolePermissions.trainer ?? {}) },
      member: { ...current.member, ...(parsed.data.rolePermissions.member ?? {}) },
    } satisfies RolePermissionMatrix;
  }

  if (Object.keys(updates).length > 0) {
    await tenantRef.update(updates);
  }

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ERP_SETTINGS_UPDATED',
      targetTenantId: actor.tenantId,
      targetEntityId: actor.tenantId,
      details: { updatedKeys: Object.keys(updates) },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return { status: 200, body: { ok: true, updatedKeys: Object.keys(updates) } };
}
