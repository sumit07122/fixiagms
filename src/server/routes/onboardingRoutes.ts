import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { isCloudSqlConfigured } from '../../db/index.js';
import { insertAuditLog } from '../../db/erpRepositories.js';
import type { OwnerClaimInvite, Plan, Tenant } from '../../types/schema.js';
import { SlidingWindowRateLimiter } from '../../utils/securityHelpers.js';
import { getAdminDb, verifyRequestTokenOnly } from '../firebaseAdmin.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface OnboardingRouteDeps {
  db?: Firestore;
  verifyTokenOnly?: (
    authHeader: string | string[] | undefined,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  now?: () => Date;
}

const micrositeLeadLimiter = new SlidingWindowRateLimiter(15, 60 * 60 * 1000);

const ClaimOwnerSchema = z.object({
  claimCode: z.string().trim().min(4).max(40),
  ownerName: z.string().trim().min(1).max(120).optional(),
});

export async function handleClaimOwnerInvite(
  ctx: RouteContext,
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    const verifyFn = deps?.verifyTokenOnly ?? verifyRequestTokenOnly;
    tokenUser = await verifyFn(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  const parsed = ClaimOwnerSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Valid claim code is required.' } };
  }

  const cleanCode = parsed.data.claimCode.trim().toUpperCase();
  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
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
    const liveInviteSnap = await tx.get(inviteDoc.ref);
    const liveInvite = liveInviteSnap.data() as OwnerClaimInvite | undefined;
    if (!liveInvite || liveInvite.status !== 'pending') {
      throw new Error('CONFLICT:Owner invite has already been claimed.');
    }

    tx.set(userRef, {
      uid: tokenUser.uid,
      name: parsed.data.ownerName || invite.ownerName || tokenUser.email.split('@')[0] || 'Gym Owner',
      email: tokenUser.email,
      role: 'owner',
      tenantId: invite.tenantId,
      createdAt: tsNow,
    });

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

export async function handleGetPublicClub(
  ctx: { query?: Record<string, string | string[] | undefined> },
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const rawSlug = ctx.query?.slug;
  const slug = typeof rawSlug === 'string' ? rawSlug.trim().toLowerCase() : '';
  if (!slug || !/^[a-z0-9-]{2,80}$/.test(slug)) {
    return { status: 400, body: { error: 'Valid gym slug is required.' } };
  }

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
  ctx: { authHeader?: string | string[]; body: unknown; ip?: string },
  deps?: OnboardingRouteDeps,
): Promise<RouteResult> {
  const clientIp = ctx.ip || 'unknown';
  const rate = micrositeLeadLimiter.check(clientIp);
  if (!rate.allowed) {
    return { status: 429, body: { error: 'Too many trial requests submitted. Please try later.' } };
  }

  const parsed = PublicTrialLeadSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message || 'Invalid trial inquiry.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const slug = parsed.data.slug.toLowerCase();
  const slugSnap = await db.collection('tenantSlugs').doc(slug).get();
  if (!slugSnap.exists) {
    return { status: 404, body: { error: 'Gym club not found.' } };
  }
  const { tenantId } = slugSnap.data() as { tenantId: string };
  const now = (deps?.now ?? (() => new Date()))();

  const leadRef = db.collection('tenants').doc(tenantId).collection('leads').doc();
  await leadRef.set({
    tenantId,
    name: parsed.data.name,
    phone: parsed.data.phone,
    email: parsed.data.email || null,
    source: 'Microsite',
    status: 'New Inquiry',
    interestPlanId: parsed.data.interestPlanId || null,
    interestPlanName: parsed.data.interestPlanName || null,
    followUpDate: now.toISOString().slice(0, 10),
    notes: parsed.data.notes || 'Requested free day pass via public club page.',
    convertedMemberId: null,
    createdAt: Timestamp.fromDate(now),
  });

  return {
    status: 201,
    body: { ok: true, leadId: leadRef.id, message: 'Free trial pass request received!' },
  };
}
