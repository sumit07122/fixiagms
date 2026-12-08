import {
  DPDP_CONSENT_VERSION,
  MEMBER_CLAIM_POLICY,
  type DpdpConsentRecord,
  type Member,
  type Payment,
  type StoreOrder,
  type UserProfile,
} from '../types/schema.js';

export const DELETED_MEMBER_LABEL = 'Deleted member';
export const DELETED_USER_EMAIL_DOMAIN = 'anonymized.fixia.invalid';
export const PENDING_DPDP_CONSENT_STORAGE_KEY = 'fixia_pending_dpdp_consent';

export function normalizeSixDigitClaimCode(raw: string): string {
  return String(raw || '').replace(/\D+/g, '').slice(0, MEMBER_CLAIM_POLICY.codeLength);
}

export function isValidSixDigitClaimCode(raw: string): boolean {
  return /^\d{6}$/.test(normalizeSixDigitClaimCode(raw));
}

export interface MemberClaimAttemptInput {
  nowMs: number;
  expiresAtMs: number;
  failedAttempts: number;
  lockedUntilMs?: number | null;
  usedAt?: string | null;
  codeMatches: boolean;
}

export type MemberClaimAttemptOutcome =
  | {
      status: 'valid';
      nextFailedAttempts: number;
      nextLockedUntilMs: null;
      attemptsRemaining: number;
    }
  | {
      status: 'already_used';
      message: string;
    }
  | {
      status: 'locked';
      lockedUntilMs: number;
      lockoutMinutesRemaining: number;
      message: string;
    }
  | {
      status: 'expired';
      message: string;
    }
  | {
      status: 'invalid_code';
      nextFailedAttempts: number;
      attemptsRemaining: number;
      triggeredLockout: boolean;
      nextLockedUntilMs: number | null;
      message: string;
    };

/**
 * Pure state-machine evaluator for 6-digit member claim codes:
 * - Expires after 10 minutes
 * - Allows up to 5 failed attempts
 * - Locks for 1 hour (60 minutes) upon reaching 5 failed attempts
 */
export function evaluateMemberClaimAttempt(
  input: MemberClaimAttemptInput,
): MemberClaimAttemptOutcome {
  const { nowMs, expiresAtMs, codeMatches, usedAt } = input;
  const failedAttempts = Math.max(0, Math.floor(Number(input.failedAttempts) || 0));
  const lockedUntilMs =
    typeof input.lockedUntilMs === 'number' && Number.isFinite(input.lockedUntilMs)
      ? input.lockedUntilMs
      : null;

  if (usedAt) {
    return {
      status: 'already_used',
      message: 'This 6-digit claim code has already been redeemed.',
    };
  }

  // Lockout takes priority even if the user later enters the right code before the 1-hour lock expires.
  if (lockedUntilMs !== null && lockedUntilMs > nowMs) {
    const remainingMin = Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 60000));
    return {
      status: 'locked',
      lockedUntilMs,
      lockoutMinutesRemaining: remainingMin,
      message: `Too many failed claim attempts. Member claim is locked for ${remainingMin} more minute${remainingMin === 1 ? '' : 's'}.`,
    };
  }

  if (nowMs > expiresAtMs) {
    return {
      status: 'expired',
      message: `This 6-digit claim code expired after ${MEMBER_CLAIM_POLICY.expiryMinutes} minutes. Ask your gym front desk for a fresh code.`,
    };
  }

  if (codeMatches) {
    return {
      status: 'valid',
      nextFailedAttempts: 0,
      nextLockedUntilMs: null,
      attemptsRemaining: MEMBER_CLAIM_POLICY.maxAttempts,
    };
  }

  const nextFailedAttempts = failedAttempts + 1;
  const attemptsRemaining = Math.max(0, MEMBER_CLAIM_POLICY.maxAttempts - nextFailedAttempts);
  const triggeredLockout = nextFailedAttempts >= MEMBER_CLAIM_POLICY.maxAttempts;
  const nextLockedUntilMs = triggeredLockout
    ? nowMs + MEMBER_CLAIM_POLICY.lockoutMinutes * 60 * 1000
    : null;

  return {
    status: 'invalid_code',
    nextFailedAttempts,
    attemptsRemaining,
    triggeredLockout,
    nextLockedUntilMs,
    message: triggeredLockout
      ? `Incorrect claim code. Maximum ${MEMBER_CLAIM_POLICY.maxAttempts} failed attempts reached — locked for ${MEMBER_CLAIM_POLICY.lockoutMinutes} minutes.`
      : `Incorrect 6-digit claim code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining before a 1-hour lock.`,
  };
}

export function validateDpdpSignupConsent(input: {
  accepted: boolean;
  locationConsent?: boolean;
  healthDataConsent?: boolean;
}): string | null {
  if (!input.accepted) {
    return 'Please accept the DPDP data consent for optional location check-in and health/body metrics before creating your account.';
  }
  if (input.locationConsent === false || input.healthDataConsent === false) {
    return 'Both optional location data and health/body metrics consent acknowledgements are required to create an account.';
  }
  return null;
}

export function buildDpdpConsentRecord(nowIso: string = new Date().toISOString()): DpdpConsentRecord {
  return {
    dpdpConsentAcceptedAt: nowIso,
    dpdpConsentLocation: true,
    dpdpConsentHealthData: true,
    dpdpConsentVersion: DPDP_CONSENT_VERSION,
  };
}

export function anonymizeMemberRecordForDpdp(
  member: Partial<Member>,
  deletedAtIso: string,
): Record<string, unknown> {
  return {
    ...member,
    name: DELETED_MEMBER_LABEL,
    email: '',
    phone: null,
    address: null,
    emergencyContact: null,
    uid: null,
    claimedLookupKey: null,
    locationConsentEnabled: false,
    leaderboardOptIn: false,
    status: 'expired',
    isDeleted: true,
    deletedAt: deletedAtIso,
  };
}

/**
 * Preserves all statutory GST invoice / payment fields verbatim while removing member PII.
 */
export function anonymizePaymentRecordForDpdp(
  payment: Partial<Payment>,
): Record<string, unknown> {
  return {
    ...payment,
    memberName: DELETED_MEMBER_LABEL,
  };
}

export function anonymizeStoreOrderForDpdp(
  order: Partial<StoreOrder>,
): Record<string, unknown> {
  return {
    ...order,
    memberName: DELETED_MEMBER_LABEL,
    memberPhone: null,
  };
}

export function anonymizeUserProfileForDpdp(
  uid: string,
  profile: Partial<UserProfile> | null,
  deletedAtIso: string,
): Record<string, unknown> {
  return {
    uid,
    name: DELETED_MEMBER_LABEL,
    email: `deleted+${uid.slice(0, 12)}@${DELETED_USER_EMAIL_DOMAIN}`,
    role: 'member',
    tenantId: null,
    branchId: null,
    memberId: null,
    trainerInviteCode: null,
    joinedTenants: [],
    dpdpConsentAcceptedAt: profile?.dpdpConsentAcceptedAt ?? null,
    dpdpConsentLocation: false,
    dpdpConsentHealthData: false,
    dpdpConsentVersion: profile?.dpdpConsentVersion ?? null,
    isDeleted: true,
    deletedAt: deletedAtIso,
    createdAt: profile?.createdAt ?? deletedAtIso,
  };
}
