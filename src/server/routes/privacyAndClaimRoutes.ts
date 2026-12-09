import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { isCloudSqlConfigured } from '../../db/index.js';
import { insertAuditLog } from '../../db/erpRepositories.js';
import {
  DPDP_CONSENT_VERSION,
  MEMBER_CLAIM_POLICY,
  type Member,
  type MemberClaimCodeDoc,
  type Payment,
  type StoreOrder,
  type Tenant,
  type UserGymMembership,
  type UserProfile,
} from '../../types/schema.js';
import { buildMemberPhoneLookupKey } from '../../utils/gymOperations.js';
import {
  anonymizeMemberRecordForDpdp,
  anonymizePaymentRecordForDpdp,
  anonymizeStoreOrderForDpdp,
  anonymizeUserProfileForDpdp,
  buildDpdpConsentRecord,
  DELETED_MEMBER_LABEL,
  evaluateMemberClaimAttempt,
  normalizeSixDigitClaimCode,
} from '../../utils/privacyAndClaim.js';
import { sanitizePlainText } from '../../utils/securityHelpers.js';
import { isTenantAccessBlocked, normalizeGymCodeInput } from '../../utils/tenant.js';
import { writeAuditLog } from '../auditLog.js';
import {
  authenticateRequest,
  getAdminDb,
  verifyRequestTokenOnly,
  type AuthenticatedUser,
} from '../firebaseAdmin.js';
import { assertNotInspectReadOnly } from '../inspectGuard.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from '../rateLimit.js';
import type { RouteContext, RouteResult } from './billingRoutes.js';

export interface PrivacyAndClaimDeps {
  db?: Firestore;
  verifyActor?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  verifyTokenOnly?: (
    authHeader: string | string[] | undefined,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  rateLimitStore?: DistributedRateLimitStore;
  now?: () => Date;
  generateSixDigitCode?: () => string;
}

const GenerateClaimCodeSchema = z.object({
  tenantId: z.string().trim().min(2).max(128).optional(),
  memberId: z.string().trim().min(1).max(128),
});

const RedeemClaimCodeSchema = z.object({
  gymCode: z.string().trim().min(2).max(128),
  claimCode: z.string().trim().min(6).max(16),
  memberId: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  dpdpConsentAccepted: z.boolean().optional(),
  dpdpConsentAcceptedAt: z.string().trim().max(64).optional(),
});

const DeleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
  reason: z.string().trim().max(240).optional(),
});

function hashSixDigitCode(code: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

function verifySixDigitCodeHash(code: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  const computed = hashSixDigitCode(code, salt);
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function serializeTimestampLike(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      return fn().toISOString();
    }
  }
  return null;
}

function parseIsoMs(value: unknown): number | null {
  const iso = serializeTimestampLike(value);
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function defaultGenerateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

async function resolveTenantByGymCode(
  db: Firestore,
  rawGymCode: string,
): Promise<{ tenantId: string; tenant: Tenant } | null> {
  const cleanCode = normalizeGymCodeInput(rawGymCode);
  if (!cleanCode) return null;

  const lowerSlug = cleanCode.toLowerCase();
  let resolvedTenantId: string | null = null;
  if (/^[a-z0-9-]{2,80}$/.test(lowerSlug)) {
    const slugSnap = await db.collection('tenantSlugs').doc(lowerSlug).get();
    if (slugSnap.exists) {
      const slugData = slugSnap.data() as { tenantId?: string };
      if (slugData?.tenantId) {
        resolvedTenantId = String(slugData.tenantId);
      }
    }
  }

  const candidateTenantId = resolvedTenantId || cleanCode;
  const tenantSnap = await db.collection('tenants').doc(candidateTenantId).get();
  if (!tenantSnap.exists) return null;
  return {
    tenantId: tenantSnap.id,
    tenant: { id: tenantSnap.id, ...(tenantSnap.data() as Omit<Tenant, 'id'>) },
  };
}

/**
 * POST /api/owner/members/claim-code
 * Staff (owner / manager / receptionist / super_admin) generates a 6-digit claim code
 * expiring in 10 minutes for a member profile.
 */
export async function handleGenerateMemberClaimCode(
  ctx: RouteContext,
  deps?: PrivacyAndClaimDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  let actor: AuthenticatedUser;
  try {
    actor = await (deps?.verifyActor ?? authenticateRequest)(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  if (!['owner', 'manager', 'receptionist', 'super_admin'].includes(actor.role)) {
    return { status: 403, body: { error: 'Only gym staff can issue member claim codes.' } };
  }

  const parsed = GenerateClaimCodeSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Valid memberId is required.' },
    };
  }

  const targetTenantId =
    actor.role === 'super_admin' && parsed.data.tenantId
      ? parsed.data.tenantId
      : actor.tenantId;

  if (!targetTenantId) {
    return { status: 400, body: { error: 'Tenant context is required.' } };
  }
  if (
    actor.role !== 'super_admin' &&
    parsed.data.tenantId &&
    parsed.data.tenantId !== actor.tenantId
  ) {
    return { status: 403, body: { error: 'Cannot issue claim codes for another gym.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const nowMs = now.getTime();
  const expiresAtIso = new Date(
    nowMs + MEMBER_CLAIM_POLICY.expiryMinutes * 60 * 1000,
  ).toISOString();

  const memberRef = db
    .collection('tenants')
    .doc(targetTenantId)
    .collection('members')
    .doc(parsed.data.memberId);
  const memberSnap = await memberRef.get();
  if (!memberSnap.exists) {
    return { status: 404, body: { error: 'Member profile not found in this gym.' } };
  }
  const member = memberSnap.data() as Member;
  if (member.isDeleted) {
    return { status: 409, body: { error: 'Cannot issue a claim code for a deleted member.' } };
  }

  const rawCode = normalizeSixDigitClaimCode(
    (deps?.generateSixDigitCode ?? defaultGenerateSixDigitCode)(),
  );
  if (!/^\d{6}$/.test(rawCode)) {
    return { status: 500, body: { error: 'Failed to generate a valid 6-digit claim code.' } };
  }

  const codeSalt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashSixDigitCode(rawCode, codeSalt);

  const claimDocRef = db
    .collection('tenants')
    .doc(targetTenantId)
    .collection('memberClaimCodes')
    .doc(parsed.data.memberId);

  const payload = {
    memberId: parsed.data.memberId,
    tenantId: targetTenantId,
    memberName: member.name || 'Member',
    codeSalt,
    codeHash,
    createdByUid: actor.uid,
    createdAt: Timestamp.fromDate(now),
    expiresAt: expiresAtIso,
    failedAttempts: 0,
    lockedUntil: null,
    usedAt: null,
    usedByUid: null,
  };

  await claimDocRef.set(payload);

  await writeAuditLog(
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'MEMBER_CLAIM_CODE_ISSUED',
      targetTenantId,
      targetEntityId: parsed.data.memberId,
      details: {
        memberId: parsed.data.memberId,
        expiresAt: expiresAtIso,
        expiryMinutes: MEMBER_CLAIM_POLICY.expiryMinutes,
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  if (isCloudSqlConfigured()) {
    await insertAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'MEMBER_CLAIM_CODE_ISSUED',
      targetTenantId,
      targetEntityId: parsed.data.memberId,
      details: { expiresAt: expiresAtIso },
    }).catch(() => {});
  }

  return {
    status: 201,
    body: {
      ok: true,
      memberId: parsed.data.memberId,
      memberName: member.name || 'Member',
      claimCode: rawCode,
      expiresAt: expiresAtIso,
      expiryMinutes: MEMBER_CLAIM_POLICY.expiryMinutes,
      maxAttempts: MEMBER_CLAIM_POLICY.maxAttempts,
      lockoutMinutes: MEMBER_CLAIM_POLICY.lockoutMinutes,
    },
  };
}

/**
 * POST /api/onboarding/claim-member
 * Authenticated email-verified member redeems a 6-digit claim code.
 * Enforces: 10-minute expiry, max 5 failed attempts, 1-hour lock after 5 failures.
 */
export async function handleRedeemMemberClaimCode(
  ctx: RouteContext,
  deps?: PrivacyAndClaimDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    tokenUser = await (deps?.verifyTokenOnly ?? verifyRequestTokenOnly)(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  if (!tokenUser.emailVerified) {
    return {
      status: 403,
      body: { error: 'Please verify your email address before claiming a member profile.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const rate = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.claimCode,
    userId: tokenUser.uid,
    ip: ctx.ip,
    db,
    store: deps?.rateLimitStore,
    nowMs,
  });
  if (!rate.allowed) {
    return buildRateLimitExceededResponse(rate, 'Too many claim attempts');
  }

  const parsed = RedeemClaimCodeSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Gym code and 6-digit claim code are required.' },
    };
  }

  const normalizedCode = normalizeSixDigitClaimCode(parsed.data.claimCode);
  if (!/^\d{6}$/.test(normalizedCode)) {
    return { status: 400, body: { error: 'Enter the exact 6-digit numeric claim code.' } };
  }

  const resolved = await resolveTenantByGymCode(db, parsed.data.gymCode);
  if (!resolved) {
    return {
      status: 404,
      body: { error: 'Gym workspace not found. Check the Gym Code shared by your front desk.' },
    };
  }
  const { tenantId, tenant } = resolved;
  const blocked = isTenantAccessBlocked(tenant, now);
  if (blocked.blocked) {
    return {
      status: 403,
      body: { error: 'This gym workspace is currently paused or subscription-expired.' },
    };
  }

  const claimCollection = db.collection('tenants').doc(tenantId).collection('memberClaimCodes');
  const actorLockId = `_actor_${tokenUser.uid}`;
  const actorLockRef = claimCollection.doc(actorLockId);

  // Pre-locate candidate claim doc(s) when memberId is not explicitly supplied
  let candidateMemberId = parsed.data.memberId ?? null;
  if (!candidateMemberId) {
    const allClaimSnap = await claimCollection.get();
    const realClaimDocs = allClaimSnap.docs.filter((d) => !d.id.startsWith('_actor_'));

    // 1. Prefer exact hash match (even if expired or locked, so we return the exact status)
    const hashMatched = realClaimDocs.find((d) => {
      const data = d.data() as Partial<MemberClaimCodeDoc>;
      return (
        typeof data.codeSalt === 'string' &&
        typeof data.codeHash === 'string' &&
        verifySixDigitCodeHash(normalizedCode, data.codeSalt, data.codeHash)
      );
    });
    if (hashMatched) {
      candidateMemberId = hashMatched.id;
    } else if (realClaimDocs.length === 1) {
      candidateMemberId = realClaimDocs[0]!.id;
    } else if (tokenUser.email) {
      const emailSnap = await db
        .collection('tenants')
        .doc(tenantId)
        .collection('members')
        .where('email', '==', tokenUser.email.trim().toLowerCase())
        .limit(1)
        .get();
      if (!emailSnap.empty) {
        candidateMemberId = emailSnap.docs[0]!.id;
      }
    }
  }

  type TxOutcome =
    | { ok: true; memberId: string; memberName: string }
    | {
        ok: false;
        status: number;
        error: string;
        code: string;
        attemptsRemaining?: number;
        lockedUntil?: string | null;
      };

  const txResult: TxOutcome = await db.runTransaction(async (tx) => {
    const actorLockSnap = await tx.get(actorLockRef);
    const actorLockData = actorLockSnap.exists
      ? (actorLockSnap.data() as { failedAttempts?: number; lockedUntil?: string | null })
      : null;

    const actorLockedUntilMs = parseIsoMs(actorLockData?.lockedUntil);
    if (actorLockedUntilMs !== null && actorLockedUntilMs > nowMs) {
      const remainingMin = Math.max(1, Math.ceil((actorLockedUntilMs - nowMs) / 60000));
      return {
        ok: false,
        status: 423,
        code: 'CLAIM_LOCKED',
        lockedUntil: new Date(actorLockedUntilMs).toISOString(),
        error: `Too many failed claim attempts. Try again in ${remainingMin} minute${remainingMin === 1 ? '' : 's'}.`,
      };
    }

    if (!candidateMemberId) {
      // No active claim code matched — record failed attempt against actor lock
      const actorEval = evaluateMemberClaimAttempt({
        nowMs,
        expiresAtMs: nowMs + 60_000,
        failedAttempts: actorLockData?.failedAttempts ?? 0,
        lockedUntilMs: actorLockedUntilMs,
        codeMatches: false,
      });
      if (actorEval.status === 'invalid_code') {
        tx.set(actorLockRef, {
          actorUid: tokenUser.uid,
          tenantId,
          failedAttempts: actorEval.nextFailedAttempts,
          lockedUntil: actorEval.nextLockedUntilMs
            ? new Date(actorEval.nextLockedUntilMs).toISOString()
            : null,
          updatedAt: nowIso,
        });
        return {
          ok: false,
          status: actorEval.triggeredLockout ? 423 : 400,
          code: actorEval.triggeredLockout ? 'CLAIM_LOCKED' : 'INVALID_CLAIM_CODE',
          attemptsRemaining: actorEval.attemptsRemaining,
          lockedUntil: actorEval.nextLockedUntilMs
            ? new Date(actorEval.nextLockedUntilMs).toISOString()
            : null,
          error: actorEval.message,
        };
      }
      return {
        ok: false,
        status: 404,
        code: 'CLAIM_NOT_FOUND',
        error: 'Invalid or expired 6-digit claim code.',
      };
    }

    const claimRef = claimCollection.doc(candidateMemberId);
    const claimSnap = await tx.get(claimRef);
    if (!claimSnap.exists) {
      const actorEval = evaluateMemberClaimAttempt({
        nowMs,
        expiresAtMs: nowMs + 60_000,
        failedAttempts: actorLockData?.failedAttempts ?? 0,
        lockedUntilMs: actorLockedUntilMs,
        codeMatches: false,
      });
      if (actorEval.status === 'invalid_code') {
        tx.set(actorLockRef, {
          actorUid: tokenUser.uid,
          tenantId,
          failedAttempts: actorEval.nextFailedAttempts,
          lockedUntil: actorEval.nextLockedUntilMs
            ? new Date(actorEval.nextLockedUntilMs).toISOString()
            : null,
          updatedAt: nowIso,
        });
        return {
          ok: false,
          status: actorEval.triggeredLockout ? 423 : 400,
          code: actorEval.triggeredLockout ? 'CLAIM_LOCKED' : 'INVALID_CLAIM_CODE',
          attemptsRemaining: actorEval.attemptsRemaining,
          lockedUntil: actorEval.nextLockedUntilMs
            ? new Date(actorEval.nextLockedUntilMs).toISOString()
            : null,
          error: actorEval.message,
        };
      }
      return {
        ok: false,
        status: 404,
        code: 'CLAIM_NOT_FOUND',
        error: 'No active 6-digit claim code was found for this member.',
      };
    }

    const claimData = claimSnap.data() as MemberClaimCodeDoc;
    const expiresAtMs = parseIsoMs(claimData.expiresAt) ?? 0;
    const lockedUntilMs = parseIsoMs(claimData.lockedUntil);
    const codeMatches = verifySixDigitCodeHash(
      normalizedCode,
      claimData.codeSalt,
      claimData.codeHash,
    );

    const evaluation = evaluateMemberClaimAttempt({
      nowMs,
      expiresAtMs,
      failedAttempts: claimData.failedAttempts ?? 0,
      lockedUntilMs,
      usedAt: claimData.usedAt ?? null,
      codeMatches,
    });

    if (evaluation.status === 'already_used') {
      return { ok: false, status: 409, code: 'CLAIM_ALREADY_USED', error: evaluation.message };
    }

    if (evaluation.status === 'locked') {
      return {
        ok: false,
        status: 423,
        code: 'CLAIM_LOCKED',
        lockedUntil: new Date(evaluation.lockedUntilMs).toISOString(),
        error: evaluation.message,
      };
    }

    if (evaluation.status === 'expired') {
      return { ok: false, status: 410, code: 'CLAIM_EXPIRED', error: evaluation.message };
    }

    if (evaluation.status === 'invalid_code') {
      const nextActorFailures = (actorLockData?.failedAttempts ?? 0) + 1;
      const actorTriggeredLock = nextActorFailures >= MEMBER_CLAIM_POLICY.maxAttempts;
      const actorLockedUntilIso = actorTriggeredLock
        ? new Date(nowMs + MEMBER_CLAIM_POLICY.lockoutMinutes * 60 * 1000).toISOString()
        : null;
      tx.set(actorLockRef, {
        actorUid: tokenUser.uid,
        tenantId,
        failedAttempts: nextActorFailures,
        lockedUntil: actorLockedUntilIso,
        updatedAt: nowIso,
      });

      const actorAttemptsRemaining = Math.max(0, MEMBER_CLAIM_POLICY.maxAttempts - nextActorFailures);
      return {
        ok: false,
        status: actorTriggeredLock ? 423 : 400,
        code: actorTriggeredLock ? 'CLAIM_LOCKED' : 'INVALID_CLAIM_CODE',
        attemptsRemaining: actorAttemptsRemaining,
        lockedUntil: actorLockedUntilIso,
        error: evaluation.message,
      };
    }

    // Valid code -> atomically link member profile and user profile
    const memberRef = db.collection('tenants').doc(tenantId).collection('members').doc(candidateMemberId);
    const memberSnap = await tx.get(memberRef);
    if (!memberSnap.exists) {
      return { ok: false, status: 404, code: 'MEMBER_NOT_FOUND', error: 'Member profile no longer exists.' };
    }
    const memberData = memberSnap.data() as Member;
    if (memberData.isDeleted) {
      return { ok: false, status: 410, code: 'MEMBER_DELETED', error: 'This member profile has been deleted.' };
    }
    if (memberData.uid && memberData.uid !== tokenUser.uid) {
      return {
        ok: false,
        status: 409,
        code: 'MEMBER_ALREADY_LINKED',
        error: 'This member profile is already linked to another account.',
      };
    }

    const userRef = db.collection('users').doc(tokenUser.uid);
    const userSnap = await tx.get(userRef);
    const existingUser = userSnap.exists ? (userSnap.data() as Partial<UserProfile>) : null;
    const existingJoined = Array.isArray(existingUser?.joinedTenants)
      ? existingUser.joinedTenants
      : [];

    const newMembership: UserGymMembership = {
      tenantId,
      gymName: tenant.name,
      gymSlug: tenant.slug,
      role: 'member',
      memberId: candidateMemberId,
      joinedAt: nowIso,
    };
    const mergedJoined: UserGymMembership[] = [
      newMembership,
      ...existingJoined.filter((entry) => entry.tenantId !== tenantId),
    ];

    const consentRecord =
      parsed.data.dpdpConsentAccepted || existingUser?.dpdpConsentAcceptedAt
        ? buildDpdpConsentRecord(
            parsed.data.dpdpConsentAcceptedAt ||
              existingUser?.dpdpConsentAcceptedAt ||
              nowIso,
          )
        : null;

    const memberUpdate: Record<string, unknown> = {
      uid: tokenUser.uid,
      ...(consentRecord
        ? {
            dpdpConsentAcceptedAt: consentRecord.dpdpConsentAcceptedAt,
            dpdpConsentLocation: consentRecord.dpdpConsentLocation,
            dpdpConsentHealthData: consentRecord.dpdpConsentHealthData,
          }
        : {}),
    };
    tx.update(memberRef, memberUpdate);

    const displayName = sanitizePlainText(
      parsed.data.name || existingUser?.name || memberData.name || tokenUser.email.split('@')[0] || 'Member',
      120,
    );

    const hasHigherRole =
      existingUser?.role &&
      ['super_admin', 'owner', 'manager', 'receptionist', 'trainer'].includes(existingUser.role);
    tx.set(
      userRef,
      {
        uid: tokenUser.uid,
        name: displayName,
        email: tokenUser.email,
        role: hasHigherRole ? existingUser.role : 'member',
        tenantId: hasHigherRole && existingUser.tenantId ? existingUser.tenantId : tenantId,
        memberId: hasHigherRole && existingUser.tenantId && existingUser.tenantId !== tenantId
          ? (existingUser.memberId ?? null)
          : candidateMemberId,
        joinedTenants: mergedJoined,
        ...(consentRecord ?? {}),
        createdAt: existingUser?.createdAt ?? Timestamp.fromDate(now),
      },
      { merge: true },
    );

    tx.update(claimRef, {
      usedAt: nowIso,
      usedByUid: tokenUser.uid,
      failedAttempts: 0,
      lockedUntil: null,
    });

    if (actorLockSnap.exists) {
      tx.set(actorLockRef, {
        actorUid: tokenUser.uid,
        tenantId,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: nowIso,
      });
    }

    return { ok: true, memberId: candidateMemberId, memberName: memberData.name || displayName };
  });

  if (!txResult.ok) {
    return {
      status: txResult.status,
      body: {
        error: txResult.error,
        code: txResult.code,
        ...(typeof txResult.attemptsRemaining === 'number'
          ? { attemptsRemaining: txResult.attemptsRemaining }
          : {}),
        ...(txResult.lockedUntil ? { lockedUntil: txResult.lockedUntil } : {}),
      },
    };
  }

  await writeAuditLog(
    {
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: 'member',
      action: 'MEMBER_CLAIM_REDEEMED',
      targetTenantId: tenantId,
      targetEntityId: txResult.memberId,
      details: { memberId: txResult.memberId },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 200,
    body: {
      ok: true,
      tenantId,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      memberId: txResult.memberId,
      memberName: txResult.memberName,
    },
  };
}

/**
 * GET /api/privacy/export
 * Authenticated user exports their DPDP personal data bundle as structured JSON.
 */
export async function handleExportMyData(
  ctx: RouteContext,
  deps?: PrivacyAndClaimDeps,
): Promise<RouteResult> {
  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    tokenUser = await (deps?.verifyTokenOnly ?? verifyRequestTokenOnly)(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const nowIso = now.toISOString();

  const userSnap = await db.collection('users').doc(tokenUser.uid).get();
  const userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  const tenantIds = new Set<string>();
  if (userProfile?.tenantId) tenantIds.add(userProfile.tenantId);
  if (Array.isArray(userProfile?.joinedTenants)) {
    for (const entry of userProfile.joinedTenants) {
      if (entry?.tenantId) tenantIds.add(entry.tenantId);
    }
  }

  const members: Array<Record<string, unknown>> = [];
  const attendance: Array<Record<string, unknown>> = [];
  const bodyMetrics: Array<Record<string, unknown>> = [];
  const workouts: Array<Record<string, unknown>> = [];
  const dailyHabits: Array<Record<string, unknown>> = [];
  const classBookings: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  const storeOrders: Array<Record<string, unknown>> = [];

  for (const tid of tenantIds) {
    const tenantRef = db.collection('tenants').doc(tid);
    const memberSnap = await tenantRef
      .collection('members')
      .where('uid', '==', tokenUser.uid)
      .get();

    const memberIds = new Set<string>();
    for (const doc of memberSnap.docs) {
      memberIds.add(doc.id);
      members.push({ id: doc.id, tenantId: tid, ...doc.data() });
    }
    if (
      userProfile?.tenantId === tid &&
      userProfile?.memberId &&
      !memberIds.has(userProfile.memberId)
    ) {
      const directSnap = await tenantRef.collection('members').doc(userProfile.memberId).get();
      if (directSnap.exists) {
        const directData = directSnap.data() as Partial<Member>;
        if (!directData.uid || directData.uid === tokenUser.uid) {
          memberIds.add(directSnap.id);
          members.push({ id: directSnap.id, tenantId: tid, ...directData });
        }
      }
    }

    for (const mid of memberIds) {
      const [attSnap, bmSnap, wkSnap, habSnap, bkSnap, paySnap, ordSnap] = await Promise.all([
        tenantRef.collection('attendance').where('memberId', '==', mid).get(),
        tenantRef.collection('bodyMetrics').where('memberId', '==', mid).get(),
        tenantRef.collection('workouts').where('memberId', '==', mid).get(),
        tenantRef.collection('dailyHabits').where('memberId', '==', mid).get(),
        tenantRef.collection('classBookings').where('memberId', '==', mid).get(),
        tenantRef.collection('payments').where('memberId', '==', mid).get(),
        tenantRef.collection('storeOrders').where('memberId', '==', mid).get(),
      ]);

      attSnap.docs.forEach((d) => attendance.push({ id: d.id, tenantId: tid, ...d.data() }));
      bmSnap.docs.forEach((d) => bodyMetrics.push({ id: d.id, tenantId: tid, ...d.data() }));
      wkSnap.docs.forEach((d) => workouts.push({ id: d.id, tenantId: tid, ...d.data() }));
      habSnap.docs.forEach((d) => dailyHabits.push({ id: d.id, tenantId: tid, ...d.data() }));
      bkSnap.docs.forEach((d) => classBookings.push({ id: d.id, tenantId: tid, ...d.data() }));
      paySnap.docs.forEach((d) => payments.push({ id: d.id, tenantId: tid, ...d.data() }));
      ordSnap.docs.forEach((d) => storeOrders.push({ id: d.id, tenantId: tid, ...d.data() }));
    }
  }

  await writeAuditLog(
    {
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: userProfile?.role ?? 'member',
      action: 'DPDP_DATA_EXPORTED',
      targetTenantId: userProfile?.tenantId ?? null,
      targetEntityId: tokenUser.uid,
      details: {
        tenantsIncluded: Array.from(tenantIds),
        membersCount: members.length,
        paymentsCount: payments.length,
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  return {
    status: 200,
    body: {
      ok: true,
      exportedAt: nowIso,
      dpdpVersion: DPDP_CONSENT_VERSION,
      account: {
        uid: tokenUser.uid,
        email: tokenUser.email,
        name: userProfile?.name ?? null,
        role: userProfile?.role ?? null,
        dpdpConsentAcceptedAt: userProfile?.dpdpConsentAcceptedAt ?? null,
        dpdpConsentLocation: Boolean(userProfile?.dpdpConsentLocation),
        dpdpConsentHealthData: Boolean(userProfile?.dpdpConsentHealthData),
        dpdpConsentVersion: userProfile?.dpdpConsentVersion ?? null,
        createdAt: serializeTimestampLike(userProfile?.createdAt),
      },
      memberships: userProfile?.joinedTenants ?? [],
      records: {
        members,
        attendance,
        bodyMetrics,
        workouts,
        dailyHabits,
        classBookings,
        payments,
        storeOrders,
      },
      retentionNotice:
        'Under Indian GST and accounting statutes, historical tax invoices and payment ledger entries are retained even after account deletion, with personal identifiers replaced by "Deleted member".',
    },
  };
}

/**
 * POST /api/privacy/delete-account
 * Anonymizes personal data across user & member documents while retaining statutory
 * GST invoices and payment records labelled as "Deleted member".
 */
export async function handleDeleteMyAccount(
  ctx: RouteContext,
  deps?: PrivacyAndClaimDeps,
): Promise<RouteResult> {
  const inspectBlocked = assertNotInspectReadOnly(ctx);
  if (inspectBlocked) return inspectBlocked;

  let tokenUser: { uid: string; email: string; emailVerified: boolean };
  try {
    tokenUser = await (deps?.verifyTokenOnly ?? verifyRequestTokenOnly)(ctx.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return { status, body: { error: err instanceof Error ? err.message : 'Unauthorized.' } };
  }

  const parsed = DeleteAccountSchema.safeParse(ctx.body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: 'Type DELETE to confirm permanent account anonymization and deletion.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const deletedAtIso = now.toISOString();

  const userRef = db.collection('users').doc(tokenUser.uid);
  const userSnap = await userRef.get();
  const userProfile = userSnap.exists ? (userSnap.data() as UserProfile) : null;

  if (userProfile?.role === 'super_admin') {
    return {
      status: 403,
      body: {
        error: 'Super Admin accounts cannot be self-deleted here. Offboard via Firebase Admin SDK.',
      },
    };
  }

  const tenantIds = new Set<string>();
  if (userProfile?.tenantId) tenantIds.add(userProfile.tenantId);
  if (Array.isArray(userProfile?.joinedTenants)) {
    for (const entry of userProfile.joinedTenants) {
      if (entry?.tenantId) tenantIds.add(entry.tenantId);
    }
  }

  let anonymizedMembersCount = 0;
  let retainedPaymentsCount = 0;
  let retainedOrdersCount = 0;

  for (const tid of tenantIds) {
    const tenantRef = db.collection('tenants').doc(tid);
    const memberSnap = await tenantRef
      .collection('members')
      .where('uid', '==', tokenUser.uid)
      .get();

    const matchedMembers = new Map<string, Partial<Member>>();
    for (const doc of memberSnap.docs) {
      matchedMembers.set(doc.id, doc.data() as Partial<Member>);
    }
    if (
      userProfile?.tenantId === tid &&
      userProfile?.memberId &&
      !matchedMembers.has(userProfile.memberId)
    ) {
      const directSnap = await tenantRef.collection('members').doc(userProfile.memberId).get();
      if (directSnap.exists) {
        const directData = directSnap.data() as Partial<Member>;
        if (!directData.uid || directData.uid === tokenUser.uid) {
          matchedMembers.set(directSnap.id, directData);
        }
      }
    }

    for (const [mid, memberData] of matchedMembers.entries()) {
      const anonymizedMember = anonymizeMemberRecordForDpdp(memberData, deletedAtIso);
      await tenantRef.collection('members').doc(mid).set(anonymizedMember, { merge: true });
      anonymizedMembersCount += 1;

      // Remove phone lookup index so deleted phone PII is not searchable
      const lookupKeys = new Set<string>();
      if (memberData.claimedLookupKey) lookupKeys.add(memberData.claimedLookupKey);
      const computedKey = buildMemberPhoneLookupKey(memberData.phone ?? undefined);
      if (computedKey) lookupKeys.add(computedKey);
      for (const lookupKey of lookupKeys) {
        await tenantRef.collection('memberLookups').doc(lookupKey).delete().catch(() => {});
      }

      // Remove any pending claim code for this member
      await tenantRef.collection('memberClaimCodes').doc(mid).delete().catch(() => {});

      // Erase or anonymize member activity & health subcollections per DPDP
      const [attSnap, workoutsSnap, ptSnap, metricsSnap, nutritionSnap] = await Promise.all([
        tenantRef.collection('attendance').where('memberId', '==', mid).get(),
        tenantRef.collection('workouts').where('memberId', '==', mid).get(),
        tenantRef.collection('ptSessions').where('memberId', '==', mid).get(),
        tenantRef.collection('bodyMetrics').where('memberId', '==', mid).get(),
        tenantRef.collection('nutritionLogs').where('memberId', '==', mid).get(),
      ]);
      for (const d of attSnap.docs) {
        await d.ref.update({ memberName: 'Deleted Member' }).catch(() => {});
      }
      for (const d of [...workoutsSnap.docs, ...ptSnap.docs, ...metricsSnap.docs, ...nutritionSnap.docs]) {
        await d.ref.delete().catch(() => {});
      }

      // Retain statutory GST invoices & payment records verbatim, replacing only memberName
      const paySnap = await tenantRef
        .collection('payments')
        .where('memberId', '==', mid)
        .get();
      for (const payDoc of paySnap.docs) {
        const anonymizedPayment = anonymizePaymentRecordForDpdp(payDoc.data() as Partial<Payment>);
        await payDoc.ref.update({ memberName: anonymizedPayment.memberName });
        retainedPaymentsCount += 1;
      }

      // Retain store orders financial records, replacing personal name/phone
      const ordSnap = await tenantRef
        .collection('storeOrders')
        .where('memberId', '==', mid)
        .get();
      for (const ordDoc of ordSnap.docs) {
        const anonymizedOrder = anonymizeStoreOrderForDpdp(ordDoc.data() as Partial<StoreOrder>);
        await ordDoc.ref.update({
          memberName: anonymizedOrder.memberName,
          memberPhone: anonymizedOrder.memberPhone,
        });
        retainedOrdersCount += 1;
      }
    }
  }

  // Anonymize the top-level user profile document
  const anonymizedUser = anonymizeUserProfileForDpdp(tokenUser.uid, userProfile, deletedAtIso);
  await userRef.set(anonymizedUser, { merge: false });

  await writeAuditLog(
    {
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: userProfile?.role ?? 'member',
      action: 'ACCOUNT_DELETED_ANONYMIZED',
      targetTenantId: userProfile?.tenantId ?? null,
      targetEntityId: tokenUser.uid,
      details: {
        deletedAt: deletedAtIso,
        anonymizedMembersCount,
        retainedPaymentsCount,
        retainedOrdersCount,
        reason: parsed.data.reason ? sanitizePlainText(parsed.data.reason, 240) : null,
      },
      ip: ctx.ip ?? null,
    },
    { db, now },
  );

  if (isCloudSqlConfigured()) {
    await insertAuditLog({
      actorUid: tokenUser.uid,
      actorEmail: tokenUser.email,
      actorRole: userProfile?.role ?? 'member',
      action: 'ACCOUNT_DELETED_ANONYMIZED',
      targetTenantId: userProfile?.tenantId ?? null,
      targetEntityId: tokenUser.uid,
      details: { anonymizedMembersCount, retainedPaymentsCount, retainedOrdersCount },
    }).catch(() => {});
  }

  return {
    status: 200,
    body: {
      ok: true,
      deletedAt: deletedAtIso,
      anonymizedLabel: DELETED_MEMBER_LABEL,
      anonymizedMembersCount,
      retainedPaymentsCount,
      retainedOrdersCount,
      retentionNotice:
        'Your personal details have been anonymized. Statutory GST invoices and payment records remain archived under "Deleted member".',
    },
  };
}
