import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { isCloudSqlConfigured } from '../../db/index.js';
import { insertAuditLog } from '../../db/erpRepositories.js';
import {
  SAAS_FLAT_PRICING_INR,
  SAAS_PLAN_PRICING_INR,
  type OwnerClaimInvite,
  type Plan,
  type Tenant,
  type UserProfile,
} from '../../types/schema.js';
import { buildSampleSeedPlans, slugifyGymName } from '../../utils/tenant.js';
import { sanitizePlainText } from '../../utils/securityHelpers.js';
import { writeAuditLog } from '../auditLog.js';
import { getAdminDb, verifyRequestTokenOnly } from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from '../rateLimit.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface OnboardingRouteDeps {
  db?: Firestore;
  verifyTokenOnly?: (
    authHeader: string | string[] | undefined,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  rateLimitStore?: DistributedRateLimitStore;
  now?: () => Date;
}

const ClaimOwnerSchema = z.object({
  claimCode: z.string().trim().min(4).max(40),
  ownerName: z.string().trim().min(1).max(120).optional(),
});

export async function handleClaimOwnerInvite(
  ctx: RouteContext,
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    const verifyFn = deps?.verifyTokenOnly ?? verifyRequestTokenOnly;
    tokenUser = await verifyFn(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();

  const claimRate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.claimCode,
    userId: tokenUser.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!claimRate.allowed) {
    return buildRateLimitExceededResponse(claimRate, 'Too many claim attempts');
  }

  const parsed = ClaimOwnerSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid claim code is required.' } };
  }

  const cleanCode = parsed.data.claimCode.trim().toUpperCase();
  const tsNow = Timestamp.fromDate(now);

  const inviteSnap = await db
    .collection('ownerClaimInvites')
    .where('code', '==', cleanCode)
    .where('status', '==', 'pending')
    .limit(1)
    .get();

  if (inviteSnap.empty) {
    return { status: 404, body: { error: 'This owner claim link is invalid or already claimed.' } };
  }

  const inviteDoc = inviteSnap.docs[0]!;
  const invite = inviteDoc.data() as OwnerClaimInvite;

  if (
    invite.ownerEmail &&
    invite.ownerEmail.trim().toLowerCase() !== tokenUser.email.trim().toLowerCase()
  ) {
    return {
      status: 403,
      body: {
        error: `Please sign in with ${invite.ownerEmail} to claim ownership of ${invite.tenantName}.`,
      },
    };
  }

  const tenantRef = db.collection('tenants').doc(invite.tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    return { status: 404, body: { error: 'Provisioned gym workspace not found.' } };
  }
  const tenant = tenantSnap.data() as Tenant;

  await db.runTransaction(async (tx) => {
    const userRef = db.collection('users').doc(tokenUser.uid);
    const [liveInviteSnap, existingUserSnap] = await Promise.all([
      tx.get(inviteDoc.ref),
      tx.get(userRef),
    ]);
    const liveInvite = liveInviteSnap.data() as OwnerClaimInvite | undefined;
    if (!liveInvite || liveInvite.status !== 'pending') {
      throw new Error('CONFLICT:Owner invite has already been claimed.');
    }

    const existingUser = existingUserSnap.exists
      ? (existingUserSnap.data() as Partial<UserProfile>)
      : null;
    const prevJoined = Array.isArray(existingUser?.joinedTenants) ? existingUser.joinedTenants : [];
    const newEntry = {
      tenantId: invite.tenantId,
      gymName: tenant.name,
      gymSlug: tenant.slug,
      role: 'owner' as const,
      memberId: null,
      joinedAt: now.toISOString(),
    };
    const mergedJoinedTenants = [
      newEntry,
      ...prevJoined.filter((j) => j.tenantId !== invite.tenantId),
    ];

    tx.set(
      userRef,
      {
        uid: tokenUser.uid,
        name:
          parsed.data.ownerName ||
          invite.ownerName ||
          existingUser?.name ||
          tokenUser.email.split('@')[0] ||
          'Gym Owner',
        email: tokenUser.email,
        role: existingUser?.role === 'super_admin' ? 'super_admin' : 'owner',
        tenantId: invite.tenantId,
        memberId: null,
        joinedTenants: mergedJoinedTenants,
        createdAt: existingUser?.createdAt ?? tsNow,
      },
      { merge: true },
    );

    tx.update(tenantRef, { ownerUid: tokenUser.uid });
    if (tenant.slug) {
      tx.update(db.collection('tenantSlugs').doc(tenant.slug), { ownerUid: tokenUser.uid });
    }
    tx.update(inviteDoc.ref, {
      status: 'claimed',
      claimedByUid: tokenUser.uid,
      claimedAt: now.toISOString(),
    });
  });

  await writeAuditLog(
    {
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: 'owner',
      action: 'CLAIM_OWNER_INVITE',
      targetTenantId: invite.tenantId,
      targetEntityId: inviteDoc.id,
      details: { claimCode: cleanCode },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  if (isCloudSqlConfigured()) {
    await insertAuditLog({
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: 'owner',
      action: 'CLAIM_OWNER_INVITE',
      targetTenantId: invite.tenantId,
      targetEntityId: inviteDoc.id,
      details: { claimCode: cleanCode },
    }).catch(() => {});
  }

  return {
    status: 200,
    body: {
      ok: true,
      tenantId: invite.tenantId,
      tenantName: invite.tenantName,
      role: 'owner',
    },
  };
}

const PublicClubQuerySchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,80}$/, 'Valid gym slug is required.'),
});

export async function handleGetPublicClub(
  ctx: { query?: Record<string, string | string[] | undefined> },
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const rawSlug = ctx.query?.slug;
  const parsed = PublicClubQuerySchema.safeParse({
    slug: Array.isArray(rawSlug) ? rawSlug[0] : rawSlug,
  });
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid gym slug is required.' } };
  }
  const { slug } = parsed.data;

  try {
    const db = deps?.db ?? getAdminDb();
    const slugSnap = await db.collection('tenantSlugs').doc(slug).get();
    if (!slugSnap.exists) {
      return { status: 404, body: { error: 'Fitness club page not found.' } };
    }

    const { tenantId } = slugSnap.data() as { tenantId: string };
    const tenantSnap = await db.collection('tenants').doc(tenantId).get();
    if (!tenantSnap.exists) {
      return { status: 404, body: { error: 'Fitness club not found.' } };
    }
    const tenant = tenantSnap.data() as Tenant;
    if (tenant.status === 'suspended') {
      return { status: 404, body: { error: 'Club page is currently unavailable.' } };
    }

    const plansSnap = await db
      .collection('tenants')
      .doc(tenantId)
      .collection('plans')
      .where('isActive', '==', true)
      .get();
    const plans = plansSnap.docs.map((d) => {
      const p = d.data() as Plan;
      return {
        id: d.id,
        name: p.name,
        durationDays: p.durationDays,
        price: p.price,
        currency: p.currency,
        description: p.description,
      };
    });

    return {
      status: 200,
      body: {
        club: {
          id: tenantId,
          name: tenant.name,
          slug: tenant.slug,
          city: tenant.city,
          currency: tenant.currency,
          primaryColor: tenant.primaryColor,
          address: tenant.address ?? null,
          formattedAddress: tenant.formattedAddress ?? null,
          placeId: tenant.placeId ?? null,
          lat: tenant.lat ?? null,
          lng: tenant.lng ?? null,
          phone: tenant.phone ?? null,
          operatingHours: tenant.operatingHours ?? '5:30 AM – 10:30 PM (Mon–Sat)',
          noticeBoard: tenant.noticeBoard ?? null,
          plans,
        },
      },
    };
  } catch (err) {
    return {
      status: 503,
      body: { error: err instanceof Error ? err.message : 'Unable to fetch club profile.' },
    };
  }
}

const PublicTrialLeadSchema = z.object({
  slug: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  interestPlanId: z.string().trim().max(128).optional(),
  interestPlanName: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(400).optional(),
});

export async function handleSubmitClubTrialLead(
  ctx: { authHeader?: string | string[]; inspectSessionId?: string | string[]; body: unknown; ip?: string },
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const clientIp = ctx.ip || 'unknown';

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.leadCapture,
    ip: clientIp,
    db,
    store: deps?.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many trial requests submitted');
  }

  const parsed = PublicTrialLeadSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message || 'Invalid trial inquiry.' } };
  }

  const slug = parsed.data.slug.toLowerCase();
  const slugSnap = await db.collection('tenantSlugs').doc(slug).get();
  if (!slugSnap.exists) {
    return { status: 404, body: { error: 'Gym club not found.' } };
  }
  const { tenantId } = slugSnap.data() as { tenantId: string };

  const leadRef = db.collection('tenants').doc(tenantId).collection('leads').doc();
  await leadRef.set({
    tenantId,
    name: sanitizePlainText(parsed.data.name, 120),
    phone: sanitizePlainText(parsed.data.phone, 30),
    email: parsed.data.email ? parsed.data.email.trim().toLowerCase() : null,
    source: 'Microsite',
    status: 'New Inquiry',
    interestPlanId: parsed.data.interestPlanId ? sanitizePlainText(parsed.data.interestPlanId, 128) : null,
    interestPlanName: parsed.data.interestPlanName ? sanitizePlainText(parsed.data.interestPlanName, 100) : null,
    followUpDate: now.toISOString().slice(0, 10),
    notes: parsed.data.notes
      ? sanitizePlainText(parsed.data.notes, 400)
      : 'Requested free day pass via public club page.',
    convertedMemberId: null,
    createdAt: Timestamp.fromDate(now),
  });

  return {
    status: 201,
    body: { ok: true, leadId: leadRef.id, message: 'Free trial pass request received!' },
  };
}

const RegisterGymSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  currency: z.enum(['INR', 'USD', 'AED', 'GBP', 'EUR']).default('INR'),
  saasPlan: z.enum(['starter', 'growth', 'pro', 'all_in_one']).default('starter'),
  ownerName: z.string().trim().min(1).max(120).optional(),
});

export async function handleRegisterGym(
  ctx: RouteContext,
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    const verifyFn = deps?.verifyTokenOnly ?? verifyRequestTokenOnly;
    tokenUser = await verifyFn(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  if (!tokenUser.emailVerified) {
    return { status: 403, body: { error: 'Please verify your email address before creating a gym.' } };
  }

  const parsed = RegisterGymSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid gym details.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const cleanName = sanitizePlainText(parsed.data.name, 120);
  const cleanCity = sanitizePlainText(parsed.data.city, 80);
  const baseSlug = slugifyGymName(cleanName) || 'gym-club';
  const trialEndDate = new Date(
    now.getTime() + SAAS_FLAT_PRICING_INR.trialDays * 24 * 60 * 60 * 1000,
  );
  const monthlyRate = SAAS_PLAN_PRICING_INR[parsed.data.saasPlan] ?? 999;
  const displayName = sanitizePlainText(
    parsed.data.ownerName || tokenUser.email.split('@')[0] || 'Gym Owner',
    120,
  );
  const tsNow = Timestamp.fromDate(now);

  const txOutcome = await db.runTransaction(async (tx) => {
    const baseSlugRef = db.collection('tenantSlugs').doc(baseSlug);
    const userRef = db.collection('users').doc(tokenUser.uid);
    const [baseSlugSnap, userSnap] = await Promise.all([
      tx.get(baseSlugRef),
      tx.get(userRef),
    ]);

    let finalSlug = baseSlug;
    if (baseSlugSnap.exists) {
      finalSlug = `${baseSlug.slice(0, 72)}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const tenantId = finalSlug;

    const existingUser = userSnap.exists ? (userSnap.data() as Partial<UserProfile>) : null;
    const prevJoined = Array.isArray(existingUser?.joinedTenants)
      ? existingUser.joinedTenants
      : [];
    const newEntry = {
      tenantId,
      gymName: cleanName,
      gymSlug: finalSlug,
      role: 'owner' as const,
      memberId: null,
      joinedAt: now.toISOString(),
    };
    const mergedJoinedTenants = [
      newEntry,
      ...prevJoined.filter((j) => j.tenantId !== tenantId),
    ];

    const firestoreTenantDoc: Record<string, unknown> = {
      name: cleanName,
      slug: finalSlug,
      city: cleanCity,
      currency: parsed.data.currency,
      saasPlan: parsed.data.saasPlan,
      status: 'active',
      subscriptionStatus: 'trialing',
      onboardingFeePaid: false,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyRateInr: monthlyRate,
      trialEndsAt: Timestamp.fromDate(trialEndDate),
      ownerUid: tokenUser.uid,
      primaryColor: '#82cb15',
      createdAt: tsNow,
    };

    const tenantPayload: Omit<Tenant, 'id'> = {
      name: cleanName,
      slug: finalSlug,
      city: cleanCity,
      currency: parsed.data.currency,
      saasPlan: parsed.data.saasPlan,
      status: 'active',
      subscriptionStatus: 'trialing',
      onboardingFeePaid: false,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyRateInr: monthlyRate,
      trialEndsAt: trialEndDate.toISOString(),
      ownerUid: tokenUser.uid,
      primaryColor: '#82cb15',
      createdAt: now.toISOString(),
    };

    tx.set(db.collection('tenants').doc(tenantId), firestoreTenantDoc);
    tx.set(db.collection('tenantSlugs').doc(finalSlug), {
      tenantId,
      slug: finalSlug,
      name: cleanName,
      ownerUid: tokenUser.uid,
      createdAt: tsNow,
    });
    tx.set(
      userRef,
      {
        uid: tokenUser.uid,
        name: displayName,
        email: tokenUser.email,
        role: existingUser?.role === 'super_admin' ? 'super_admin' : 'owner',
        tenantId,
        memberId: null,
        joinedTenants: mergedJoinedTenants,
        createdAt: existingUser?.createdAt ?? tsNow,
      },
      { merge: true },
    );

    for (const plan of buildSampleSeedPlans(tenantId, parsed.data.currency)) {
      tx.set(db.collection('tenants').doc(tenantId).collection('plans').doc(plan.id), {
        tenantId: plan.tenantId,
        name: plan.name,
        durationDays: plan.durationDays,
        price: plan.price,
        currency: plan.currency,
        description: plan.description,
        isActive: plan.isActive,
        createdAt: tsNow,
      });
    }

    return { tenantId, tenantPayload };
  });

  return {
    status: 201,
    body: {
      ok: true,
      tenant: { id: txOutcome.tenantId, ...txOutcome.tenantPayload },
    },
  };
}

const SwitchWorkspaceSchema = z.object({
  tenantId: z.string().trim().min(2).max(128),
});

export async function handleSwitchWorkspace(
  ctx: RouteContext,
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    tokenUser = await (deps?.verifyTokenOnly ?? verifyRequestTokenOnly)(ctx.authHeader);
  } catch (err) {
    return {
      status: 401,
      body: { error: err instanceof Error ? err.message : 'Authentication required.' },
    };
  }

  const parsed = SwitchWorkspaceSchema.safeParse(ctx.body ?? {});
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid target tenantId is required.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const targetTenantId = parsed.data.tenantId;
  const userRef = db.collection('users').doc(tokenUser.uid);

  const outcome = await db.runTransaction(async (tx) => {
    const targetTenantRef = db.collection('tenants').doc(targetTenantId);
    const [userSnap, targetTenantSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(targetTenantRef),
    ]);
    if (!userSnap.exists) {
      return { status: 404 as const, error: 'User profile not found.' };
    }
    if (!targetTenantSnap.exists) {
      return { status: 404 as const, error: 'Target gym workspace no longer exists.' };
    }
    const user = userSnap.data() as Partial<UserProfile>;
    const joined = Array.isArray(user.joinedTenants) ? user.joinedTenants : [];
    const targetEntry = joined.find((j) => j.tenantId === targetTenantId);

    if (!targetEntry && user.role !== 'super_admin' && user.tenantId !== targetTenantId) {
      return { status: 403 as const, error: 'You do not belong to that gym workspace.' };
    }

    const nextRole =
      user.role === 'super_admin'
        ? 'super_admin'
        : targetEntry?.role || user.role || 'member';
    const nextMemberId =
      targetEntry?.memberId ?? (user.tenantId === targetTenantId ? user.memberId ?? null : null);

    const existingCurrentJoined = user.tenantId
      ? joined.find((j) => j.tenantId === user.tenantId)
      : undefined;
    const currentEntry =
      user.tenantId && user.tenantId !== targetTenantId
        ? [
            existingCurrentJoined ?? {
              tenantId: user.tenantId,
              gymName: user.tenantId,
              gymSlug: user.tenantId,
              role: user.role || 'member',
              memberId: user.memberId ?? null,
              joinedAt: new Date().toISOString(),
            },
          ]
        : [];

    const merged = [
      ...(targetEntry ? [targetEntry] : []),
      ...currentEntry,
      ...joined.filter((j) => j.tenantId !== targetTenantId && j.tenantId !== user.tenantId),
    ];

    tx.update(userRef, {
      tenantId: targetTenantId,
      role: nextRole,
      memberId: nextMemberId,
      joinedTenants: merged,
    });

    return {
      status: 200 as const,
      tenantId: targetTenantId,
      role: nextRole,
      memberId: nextMemberId,
    };
  });

  if (outcome.status !== 200) {
    return { status: outcome.status, body: { error: outcome.error } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      tenantId: outcome.tenantId,
      role: outcome.role,
      memberId: outcome.memberId,
    },
  };
}

