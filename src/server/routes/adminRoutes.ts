import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { isCloudSqlConfigured, sanitizeSqlError } from '../../db/index.js';
import { insertAuditLog, listAuditLogs } from '../../db/erpRepositories.js';
import {
  INSPECT_MODE_DURATION_MINUTES,
  SAAS_PLAN_PRICING_INR,
  type CurrencyCode,
  type InspectSession,
  type SaasPlan,
  type Tenant,
  type TenantFeatureFlags,
} from '../../types/schema.js';
import { buildMemberPhoneLookupKey, normalizeEmail } from '../../utils/gymOperations.js';
import {
  buildSampleSeedPlans,
  calculateSubscriptionPeriodEnd,
  slugifyGymName,
} from '../../utils/tenant.js';
import { listFirestoreAuditLogs, writeAuditLog } from '../auditLog.js';
import { authenticateRequest, getAdminDb, type AuthenticatedUser } from '../firebaseAdmin.js';
import { assertNotInspectReadOnly, extractInspectSessionId } from '../inspectGuard.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface AdminRouteDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  now?: () => Date;
}

async function requireSuperAdmin(
  authHeader: string | string[] | undefined,
  deps?: AdminRouteDeps,
): Promise<{ actor?: AuthenticatedUser; error?: RouteResult }> {
  try {
    const fn = deps?.authenticate ?? authenticateRequest;
    const actor = await fn(authHeader);
    if (actor.role !== 'super_admin') {
      return { error: { status: 403, body: { error: 'Super Admin privileges required.' } } };
    }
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

async function safeAuditLog(
  input: Parameters<typeof insertAuditLog>[0],
  options?: { db?: Firestore; now?: Date; ip?: string | null },
) {
  await writeAuditLog(
    {
      ...input,
      ip: options?.ip ?? null,
    },
    { db: options?.db, now: options?.now },
  );
  if (!isCloudSqlConfigured()) return;
  try {
    await insertAuditLog(input);
  } catch (err) {
    console.warn('Non-blocking SQL audit log skipped:', err instanceof Error ? err.message : err);
  }
}

const ProvisionGymSchema = z.object({
  gymName: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  ownerName: z.string().trim().min(1).max(120),
  ownerEmail: z.string().trim().email().max(254),
  phone: z.string().trim().max(30).optional(),
  currency: z.enum(['INR', 'USD', 'AED', 'GBP', 'EUR']).default('INR'),
  saasPlan: z.enum(['all_in_one', 'starter', 'growth', 'pro']).default('growth'),
  trialDays: z.number().int().min(0).max(90).default(14),
  markOnboardingPaid: z.boolean().default(false),
  customMonthlyRateInr: z.number().min(0).max(500000).nullable().optional(),
  branchCountAllowed: z.number().int().min(1).max(100).default(1),
  address: z.string().trim().max(240).optional(),
  formattedAddress: z.string().trim().max(240).optional(),
  placeId: z.string().trim().max(128).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  geofenceRadiusMeters: z.number().int().min(50).max(500).default(100),
  inquiryId: z.string().trim().max(128).optional(),
  initialMembers: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        email: z.string().trim().max(254).optional(),
        phone: z.string().trim().max(30).optional(),
        planName: z.string().trim().max(100).optional(),
        expiryDate: z.string().trim().max(20).optional(),
      }),
    )
    .max(200)
    .optional(),
});

export async function handleProvisionGym(
  ctx: RouteContext,
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = ProvisionGymSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid gym provisioning payload.' },
    };
  }

  const input = parsed.data;
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tsNow = Timestamp.fromDate(now);

  const baseSlug = slugifyGymName(input.gymName);
  const slugSuffix = crypto.randomBytes(2).toString('hex');
  const existingSlugSnap = await db.collection('tenantSlugs').doc(baseSlug).get();
  const finalSlug = existingSlugSnap.exists ? `${baseSlug.slice(0, 72)}-${slugSuffix}` : baseSlug;

  const tenantId = `gym_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const claimCode = `CLAIM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const claimId = claimCode;

  const trialEndsAt = Timestamp.fromDate(
    new Date(now.getTime() + Math.max(1, input.trialDays || 14) * 86400000),
  );
  const periodEnd = Timestamp.fromDate(calculateSubscriptionPeriodEnd(null, 30, now));

  const batch = db.batch();
  const tenantRef = db.collection('tenants').doc(tenantId);

  batch.set(tenantRef, {
    name: input.gymName,
    slug: finalSlug,
    city: input.city,
    currency: input.currency as CurrencyCode,
    saasPlan: input.saasPlan as SaasPlan,
    status: 'active',
    subscriptionStatus: input.markOnboardingPaid ? 'active' : 'trialing',
    onboardingFeePaid: input.markOnboardingPaid,
    onboardingFeeInr: 4999,
    monthlyRateInr: input.customMonthlyRateInr ?? 999,
    customMonthlyRateInr: input.customMonthlyRateInr ?? null,
    branchCountAllowed: input.branchCountAllowed,
    trialEndsAt: input.markOnboardingPaid ? null : trialEndsAt,
    currentPeriodEnd: input.markOnboardingPaid ? periodEnd : null,
    ownerUid: actor.uid,
    primaryColor: '#82cb15',
    address: input.address || input.formattedAddress || null,
    formattedAddress: input.formattedAddress || input.address || null,
    placeId: input.placeId || null,
    lat: typeof input.lat === 'number' ? input.lat : null,
    lng: typeof input.lng === 'number' ? input.lng : null,
    locationUpdatedAt: typeof input.lat === 'number' ? now.toISOString() : null,
    geofenceRadiusMeters: input.geofenceRadiusMeters,
    geofenceAutoPrompt: true,
    phone: input.phone || null,
    featureFlags: {
      geofenceAttendance: true,
      aiCoach: true,
      erpFinance: true,
      posStore: true,
      publicMicrosite: true,
      multiBranch: input.branchCountAllowed > 1,
    },
    createdAt: tsNow,
  });

  batch.set(db.collection('tenantSlugs').doc(finalSlug), {
    tenantId,
    slug: finalSlug,
    name: input.gymName,
    ownerUid: actor.uid,
    createdAt: tsNow,
  });

  for (const plan of buildSampleSeedPlans(tenantId, input.currency as CurrencyCode)) {
    batch.set(tenantRef.collection('plans').doc(plan.id), {
      ...plan,
      createdAt: tsNow,
    });
  }

  batch.set(db.collection('ownerClaimInvites').doc(claimId), {
    id: claimId,
    code: claimCode,
    tenantId,
    tenantName: input.gymName,
    ownerEmail: normalizeEmail(input.ownerEmail),
    ownerName: input.ownerName,
    status: 'pending',
    claimedByUid: null,
    claimedAt: null,
    createdByUid: actor.uid,
    createdAt: tsNow,
  });

  if (input.inquiryId) {
    batch.update(db.collection('onboardingInquiries').doc(input.inquiryId), {
      status: 'onboarded',
      convertedTenantId: tenantId,
    });
  }

  if (input.initialMembers && input.initialMembers.length > 0) {
    for (const row of input.initialMembers) {
      const mRef = tenantRef.collection('members').doc();
      const expiry = row.expiryDate || new Date(now.getTime() + 30 * 86400000).toISOString().slice(0, 10);
      batch.set(mRef, {
        tenantId,
        uid: null,
        name: row.name,
        email: normalizeEmail(row.email),
        phone: row.phone || null,
        planId: 'monthly',
        planName: row.planName || 'Monthly Membership',
        status: 'active',
        startDate: now.toISOString().slice(0, 10),
        expiryDate: expiry,
        createdAt: tsNow,
      });
      const lookupKey = buildMemberPhoneLookupKey(row.phone);
      if (lookupKey) {
        batch.set(tenantRef.collection('memberLookups').doc(lookupKey), {
          tenantId,
          memberId: mRef.id,
          createdAt: tsNow,
        });
      }
    }
  }

  await batch.commit();

  await safeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PROVISION_GYM',
      targetTenantId: tenantId,
      targetEntityId: claimId,
      details: { gymName: input.gymName, slug: finalSlug, ownerEmail: input.ownerEmail },
    },
    { db, now, ip: ctx.ip ?? null },
  );

  return {
    status: 201,
    body: {
      ok: true,
      tenantId,
      slug: finalSlug,
      claimCode,
      claimUrl: `/onboarding?claim=${claimCode}`,
    },
  };
}

const ExtendTenantSchema = z.object({
  tenantId: z.string().trim().min(2).max(128),
  action: z.enum(['extend_trial', 'extend_active', 'mark_offline_paid', 'update_overrides']),
  days: z.number().int().min(1).max(365).optional(),
  saasPlan: z.enum(['all_in_one', 'starter', 'growth', 'pro']).optional(),
  subscriptionStatus: z.enum(['trialing', 'active', 'expired']).optional(),
  onboardingFeePaid: z.boolean().optional(),
  monthlyRateInr: z.number().min(0).max(500000).optional(),
  customMonthlyRateInr: z.number().min(0).max(500000).nullable().optional(),
  branchCountAllowed: z.number().int().min(1).max(100).optional(),
  featureFlags: z.record(z.string(), z.boolean()).optional(),
});

export async function handleExtendTenantSubscription(
  ctx: RouteContext,
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = ExtendTenantSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid tenant override payload.' } };
  }

  const {
    tenantId,
    action,
    days,
    saasPlan,
    subscriptionStatus,
    onboardingFeePaid,
    monthlyRateInr,
    customMonthlyRateInr,
    branchCountAllowed,
    featureFlags,
  } = parsed.data;
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantRef = db.collection('tenants').doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym tenant not found.' } };
  }

  const current = tenantSnap.data() as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if (action === 'extend_trial') {
    const nextEnd = calculateSubscriptionPeriodEnd(current.trialEndsAt, days ?? 7, now);
    updates.subscriptionStatus = 'trialing';
    updates.status = 'active';
    updates.trialEndsAt = Timestamp.fromDate(nextEnd);
  } else if (action === 'extend_active' || action === 'mark_offline_paid') {
    const nextEnd = calculateSubscriptionPeriodEnd(current.currentPeriodEnd, days ?? 30, now);
    updates.status = 'active';
    updates.subscriptionStatus = 'active';
    updates.onboardingFeePaid = true;
    updates.currentPeriodEnd = Timestamp.fromDate(nextEnd);
    updates.lastPaymentAt = Timestamp.fromDate(now);
  } else if (action === 'update_overrides') {
    if (saasPlan !== undefined) {
      updates.saasPlan = saasPlan;
      if (monthlyRateInr === undefined && customMonthlyRateInr === undefined) {
        updates.monthlyRateInr = SAAS_PLAN_PRICING_INR[saasPlan];
      }
    }
    if (subscriptionStatus !== undefined) {
      updates.subscriptionStatus = subscriptionStatus;
      if (subscriptionStatus === 'active') {
        updates.status = 'active';
      }
    }
    if (onboardingFeePaid !== undefined) {
      updates.onboardingFeePaid = onboardingFeePaid;
    }
    if (monthlyRateInr !== undefined) {
      updates.monthlyRateInr = monthlyRateInr;
    }
    if (customMonthlyRateInr !== undefined) {
      updates.customMonthlyRateInr = customMonthlyRateInr;
      if (customMonthlyRateInr !== null) {
        updates.monthlyRateInr = customMonthlyRateInr;
      }
    }
    if (branchCountAllowed !== undefined) {
      updates.branchCountAllowed = branchCountAllowed;
    }
    if (featureFlags !== undefined) {
      updates.featureFlags = featureFlags as TenantFeatureFlags;
    }
  }

  await tenantRef.update(updates);

  await safeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `TENANT_${action.toUpperCase()}`,
      targetTenantId: tenantId,
      details: { days, customMonthlyRateInr, branchCountAllowed },
    },
    { db, now, ip: ctx.ip ?? null },
  );

  return { status: 200, body: { ok: true, tenantId, action } };
}

const GetAuditLogsQuerySchema = z.object({
  tenantId: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export async function handleGetAuditLogs(
  ctx: RouteContext & { query?: Record<string, string | string[] | undefined> },
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const { error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error) return error;

  const rawTenantId = Array.isArray(ctx.query?.tenantId)
    ? ctx.query?.tenantId[0]
    : ctx.query?.tenantId;
  const rawLimit = Array.isArray(ctx.query?.limit) ? ctx.query?.limit[0] : ctx.query?.limit;

  const parsedQuery = GetAuditLogsQuerySchema.safeParse({
    tenantId: rawTenantId?.trim() || undefined,
    limit: rawLimit?.trim() || undefined,
  });
  if (!parsedQuery.success) {
    return { status: 400, body: { error: 'Invalid audit log filter query parameters.' } };
  }

  const db = deps?.db ?? getAdminDb();
  try {
    const firestoreLogs = await listFirestoreAuditLogs({
      db,
      tenantId: parsedQuery.data.tenantId,
      limit: parsedQuery.data.limit ?? 60,
    });
    if (firestoreLogs.length > 0 || !isCloudSqlConfigured()) {
      return { status: 200, body: { logs: firestoreLogs } };
    }
    const sqlLogs = await listAuditLogs(parsedQuery.data.tenantId, parsedQuery.data.limit ?? 60);
    return { status: 200, body: { logs: sqlLogs } };
  } catch (err) {
    if (isCloudSqlConfigured()) {
      const mapped = sanitizeSqlError(err);
      return { status: mapped.status, body: { error: mapped.message } };
    }
    return { status: 200, body: { logs: [] } };
  }
}

const StartInspectSessionSchema = z.object({
  tenantId: z.string().trim().min(2).max(128),
});

export async function handleStartInspectSession(
  ctx: RouteContext,
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = StartInspectSessionSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid target tenantId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = parsed.data.tenantId;
  const tenantSnap = await db.collection('tenants').doc(tenantId).get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym tenant not found.' } };
  }

  const tenant = tenantSnap.data() as Tenant;
  const sessionId = `insp_${now.getTime().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const startedAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + INSPECT_MODE_DURATION_MINUTES * 60 * 1000,
  ).toISOString();

  const sessionDoc: Omit<InspectSession, 'id'> = {
    tenantId,
    tenantName: tenant.name,
    actorUid: actor.uid,
    actorEmail: actor.email,
    mode: 'read_assist_only',
    durationMinutes: INSPECT_MODE_DURATION_MINUTES,
    startedAt,
    expiresAt,
    status: 'active',
  };

  await db.collection('inspectSessions').doc(sessionId).set(sessionDoc);

  await safeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'INSPECT_SESSION_STARTED',
      targetTenantId: tenantId,
      targetEntityId: sessionId,
      details: {
        tenantName: tenant.name,
        mode: 'read_assist_only',
        durationMinutes: INSPECT_MODE_DURATION_MINUTES,
        expiresAt,
      },
    },
    { db, now, ip: ctx.ip ?? null },
  );

  return {
    status: 201,
    body: {
      ok: true,
      sessionId,
      ...sessionDoc,
    },
  };
}

const StopInspectSessionSchema = z.object({
  sessionId: z.string().trim().min(2).max(128).optional(),
  tenantId: z.string().trim().min(2).max(128).optional(),
  reason: z.enum(['manual', 'expired']).default('manual'),
});

export async function handleStopInspectSession(
  ctx: RouteContext,
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const { actor, error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = StopInspectSessionSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid inspect session stop payload.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const stoppedAt = now.toISOString();
  const sessionId =
    parsed.data.sessionId || extractInspectSessionId(ctx) || null;
  let targetTenantId = parsed.data.tenantId ?? null;

  if (sessionId) {
    const sessionRef = db.collection('inspectSessions').doc(sessionId);
    const snap = await sessionRef.get();
    if (snap.exists) {
      const existing = snap.data() as InspectSession;
      targetTenantId = targetTenantId ?? existing.tenantId;
      await sessionRef.update({
        status: parsed.data.reason === 'expired' ? 'expired' : 'stopped',
        stoppedAt,
        stopReason: parsed.data.reason,
      });
    }
  }

  await safeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'INSPECT_SESSION_STOPPED',
      targetTenantId,
      targetEntityId: sessionId ?? targetTenantId,
      details: {
        sessionId,
        reason: parsed.data.reason,
        stoppedAt,
      },
    },
    { db, now, ip: ctx.ip ?? null },
  );

  return {
    status: 200,
    body: {
      ok: true,
      sessionId,
      tenantId: targetTenantId,
      reason: parsed.data.reason,
      stoppedAt,
    },
  };
}

const DeleteTenantSchema = z.object({
  tenantId: z.string().trim().min(2).max(128),
});

export async function handleDeleteTenant(
  ctx: RouteContext,
  deps?: AdminRouteDeps,
): Promise<RouteResult> {
  const inspectErr = assertNotInspectReadOnly(ctx);
  if (inspectErr) return inspectErr;

  const { actor, error } = await requireSuperAdmin(ctx.authHeader, deps);
  if (error || !actor) return error!;

  const parsed = DeleteTenantSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid tenantId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const tenantId = parsed.data.tenantId;
  const tenantRef = db.collection('tenants').doc(tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Gym tenant not found.' } };
  }

  const tenantData = tenantSnap.data() as Partial<Tenant>;
  if (typeof db.recursiveDelete === 'function') {
    await db.recursiveDelete(tenantRef);
  } else {
    await tenantRef.delete();
  }

  if (tenantData.slug) {
    await db.collection('tenantSlugs').doc(tenantData.slug).delete().catch(() => {});
  }

  const invitesSnap = await db
    .collection('ownerClaimInvites')
    .where('tenantId', '==', tenantId)
    .get()
    .catch(() => null);
  if (invitesSnap && !invitesSnap.empty) {
    for (const d of invitesSnap.docs) {
      await db.collection('ownerClaimInvites').doc(d.id).delete().catch(() => {});
    }
  }

  const staffCodesSnap = await db
    .collection('staffInviteCodes')
    .where('tenantId', '==', tenantId)
    .get()
    .catch(() => null);
  if (staffCodesSnap && !staffCodesSnap.empty) {
    for (const d of staffCodesSnap.docs) {
      await db.collection('staffInviteCodes').doc(d.id).delete().catch(() => {});
    }
  }

  const usersSnap = await db
    .collection('users')
    .where('tenantId', '==', tenantId)
    .get()
    .catch(() => null);
  if (usersSnap && !usersSnap.empty) {
    for (const u of usersSnap.docs) {
      const uData = u.data() as {
        role?: string;
        joinedTenants?: Array<{ tenantId?: string }>;
      };
      const filteredJoined = Array.isArray(uData.joinedTenants)
        ? uData.joinedTenants.filter((j) => j?.tenantId !== tenantId)
        : [];
      await db
        .collection('users')
        .doc(u.id)
        .update({
          tenantId: null,
          memberId: null,
          role: uData.role === 'super_admin' ? 'super_admin' : 'member',
          joinedTenants: filteredJoined,
        })
        .catch(() => {});
    }
  }

  await safeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'TENANT_DELETED',
      targetTenantId: tenantId,
      targetEntityId: tenantId,
      details: { gymName: tenantData.name || tenantId, slug: tenantData.slug || null },
    },
    { db, now, ip: ctx.ip ?? null },
  );

  return {
    status: 200,
    body: {
      ok: true,
      deletedTenantId: tenantId,
      deletedGymName: tenantData.name || tenantId,
    },
  };
}


