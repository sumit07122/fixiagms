import {
  SAAS_FLAT_PRICING_INR,
  SAAS_PLAN_PRICING_INR,
  SCHEMA_LIMITS,
  STARTER_PLAN_LIMITS,
  SUPER_ADMIN_BOOTSTRAP_EMAILS,
  type Attendance,
  type CurrencyCode,
  type Member,
  type Payment,
  type RolePermissionMatrix,
  type SaasPaymentType,
  type Tenant,
  type UserRole,
  type WhatsAppTemplatesConfig,
  type WorkoutPlan,
} from '../types/schema.js';
import {
  computeCurrentMonthRevenue,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  getTodaysAttendance,
  normalizeEmail,
} from './gymOperations.js';

export function slugifyGymName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SCHEMA_LIMITS.slugMaxLength);

  if (cleaned.length >= SCHEMA_LIMITS.slugMinLength) {
    return cleaned;
  }
  return `gym-${cleaned || 'club'}`;
}

export function normalizeGymCodeInput(raw: string): string {
  return raw.trim().replace(/\s+/g, '-');
}

export function isValidFirestoreId(value: string): boolean {
  return (
    value.length >= 1 &&
    value.length <= SCHEMA_LIMITS.idMaxLength &&
    SCHEMA_LIMITS.idPattern.test(value)
  );
}

export function isBootstrappedSuperAdminEmail(email?: string | null): boolean {
  const normalized = normalizeEmail(email);
  return Boolean(normalized && SUPER_ADMIN_BOOTSTRAP_EMAILS.includes(normalized));
}

export function isTenantSuspended(tenant?: Pick<Tenant, 'status'> | null): boolean {
  return tenant?.status === 'suspended';
}

export function computeSubscriptionCheckoutAmount(
  tenant:
    | Partial<
        Pick<
          Tenant,
          'onboardingFeePaid' | 'onboardingFeeInr' | 'monthlyRateInr' | 'saasPlan' | 'customMonthlyRateInr'
        >
      >
    | null
    | undefined,
): {
  amountInr: number;
  paymentType: SaasPaymentType;
} {
  const onboardingPaid = Boolean(tenant?.onboardingFeePaid);
  if (!onboardingPaid) {
    const onboardingFee =
      typeof tenant?.onboardingFeeInr === 'number' && tenant.onboardingFeeInr > 0
        ? Math.round(tenant.onboardingFeeInr)
        : SAAS_FLAT_PRICING_INR.onboardingFeeInr;
    return {
      amountInr: onboardingFee,
      paymentType: 'onboarding_and_month_1',
    };
  }

  const planRate = tenant?.saasPlan ? SAAS_PLAN_PRICING_INR[tenant.saasPlan] : undefined;
  const monthlyRate =
    typeof tenant?.customMonthlyRateInr === 'number' && tenant.customMonthlyRateInr >= 0
      ? Math.round(tenant.customMonthlyRateInr)
      : typeof tenant?.monthlyRateInr === 'number' && tenant.monthlyRateInr > 0
        ? Math.round(tenant.monthlyRateInr)
        : planRate ?? SAAS_FLAT_PRICING_INR.monthlyFeeInr;
  return {
    amountInr: monthlyRate,
    paymentType: 'monthly_renewal',
  };
}

export function isTenantBillingExpired(
  tenant: Partial<Tenant> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!tenant) return false;
  if (tenant.subscriptionStatus === 'expired') return true;

  if (tenant.subscriptionStatus === 'trialing') {
    const trialEnd = extractTimestampDate(tenant.trialEndsAt);
    return trialEnd ? now.getTime() > trialEnd.getTime() : false;
  }

  if (tenant.onboardingFeePaid) {
    const periodEnd = extractTimestampDate(tenant.currentPeriodEnd);
    return periodEnd ? now.getTime() > periodEnd.getTime() : false;
  }

  // Legacy tenant docs without new billing fields stay accessible
  return false;
}

export type ProFeatureKey =
  | 'aiCoach'
  | 'erpFinance'
  | 'posStore'
  | 'multiBranch'
  | 'biometricBridge';

export const PRO_ONLY_FEATURES: readonly ProFeatureKey[] = [
  'erpFinance',
  'posStore',
  'multiBranch',
  'biometricBridge',
] as const;

export function hasProFeatureAccess(
  tenant: Partial<Tenant> | null | undefined,
  feature: ProFeatureKey,
): boolean {
  if (!tenant) return true;
  if (tenant.featureFlags?.[feature] === false) {
    return false;
  }
  if (feature !== 'aiCoach' && tenant.saasPlan === 'starter') {
    return false;
  }
  return true;
}

export function getTenantWorkspaceMode(
  tenant: Partial<Tenant> | null | undefined,
  now: Date = new Date(),
): 'active' | 'trial_readonly' | 'subscription_blocked' | 'suspended' {
  const access = isTenantAccessBlocked(tenant, now);
  if (!access.blocked) return 'active';
  if (access.reason === 'trial_expired') return 'trial_readonly';
  if (access.reason === 'admin_suspended') return 'suspended';
  return 'subscription_blocked';
}

export function isTrialExpiredReadOnly(
  tenant: Partial<Tenant> | null | undefined,
  now: Date = new Date(),
): boolean {
  return getTenantWorkspaceMode(tenant, now) === 'trial_readonly';
}

export function isTenantAccessBlocked(
  tenant: Partial<Tenant> | null | undefined,
  now: Date = new Date(),
): {
  blocked: boolean;
  reason: 'admin_suspended' | 'trial_expired' | 'subscription_expired' | null;
} {
  if (!tenant) {
    return { blocked: false, reason: null };
  }
  if (tenant.status === 'suspended') {
    return { blocked: true, reason: 'admin_suspended' };
  }
  if (isTenantBillingExpired(tenant, now)) {
    return {
      blocked: true,
      reason: tenant.onboardingFeePaid ? 'subscription_expired' : 'trial_expired',
    };
  }
  return { blocked: false, reason: null };
}

export function calculateSubscriptionPeriodEnd(
  existingEnd: unknown,
  daysToAdd: number = 30,
  now: Date = new Date(),
): Date {
  const existingDate = extractTimestampDate(existingEnd as string | null | undefined);
  const baseMs =
    existingDate && existingDate.getTime() > now.getTime()
      ? existingDate.getTime()
      : now.getTime();
  return new Date(baseMs + Math.max(1, Math.round(daysToAdd)) * 24 * 60 * 60 * 1000);
}

export function calculatePtSplitAmounts(
  sessionFee: number,
  trainerSplitPct: number = 60,
): { trainerShare: number; gymShare: number } {
  const safeFee = Number.isFinite(sessionFee) && sessionFee > 0 ? Math.round(sessionFee) : 0;
  const safePct = Number.isFinite(trainerSplitPct)
    ? Math.max(0, Math.min(100, trainerSplitPct))
    : 60;
  const trainerShare = Math.round((safeFee * safePct) / 100);
  return {
    trainerShare,
    gymShare: Math.max(0, safeFee - trainerShare),
  };
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'INR',
): string {
  if (!Number.isFinite(amount)) {
    return currency === 'INR' ? '₹0' : '0';
  }
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function calculatePlatformMetrics(
  tenants: Array<
    Pick<Tenant, 'status' | 'saasPlan'> &
      Partial<
        Pick<
          Tenant,
          | 'subscriptionStatus'
          | 'onboardingFeePaid'
          | 'monthlyRateInr'
          | 'customMonthlyRateInr'
          | 'trialEndsAt'
          | 'currentPeriodEnd'
        >
      >
  >,
  now: Date = new Date(),
): {
  totalGyms: number;
  activeSubscriptions: number;
  suspendedGyms: number;
  proGyms: number;
  platformMrrInr: number;
} {
  let activeSubscriptions = 0;
  let suspendedGyms = 0;
  let proGyms = 0;
  let platformMrrInr = 0;

  for (const tenant of tenants) {
    const access = isTenantAccessBlocked(tenant, now);
    if (tenant.status === 'active' && !access.blocked) {
      activeSubscriptions += 1;
      const rate =
        typeof tenant.customMonthlyRateInr === 'number' && tenant.customMonthlyRateInr >= 0
          ? tenant.customMonthlyRateInr
          : typeof tenant.monthlyRateInr === 'number' && tenant.monthlyRateInr > 0
            ? tenant.monthlyRateInr
            : SAAS_PLAN_PRICING_INR[tenant.saasPlan] ?? SAAS_FLAT_PRICING_INR.monthlyFeeInr;
      platformMrrInr += rate;
    } else {
      suspendedGyms += 1;
    }
    if (tenant.saasPlan === 'pro' || tenant.saasPlan === 'all_in_one') {
      proGyms += 1;
    }
  }

  return {
    totalGyms: tenants.length,
    activeSubscriptions,
    suspendedGyms,
    proGyms,
    platformMrrInr,
  };
}

export function countActiveMembers(
  members: Pick<Member, 'status' | 'expiryDate'>[],
  now: Date = new Date(),
): number {
  let activeMembers = 0;
  for (const member of members) {
    const validity = computeMemberValidity(member.expiryDate, member.status, now);
    if (
      !validity.isExpired &&
      validity.category !== 'paused' &&
      validity.category !== 'pending'
    ) {
      activeMembers += 1;
    }
  }
  return activeMembers;
}

export function canAddActiveMember(
  tenant: Partial<Tenant> | null | undefined,
  members: Pick<Member, 'status' | 'expiryDate'>[],
  now: Date = new Date(),
): {
  allowed: boolean;
  activeCount: number;
  limit: number | null;
  reason?: string;
} {
  const activeCount = countActiveMembers(members, now);
  const access = isTenantAccessBlocked(tenant, now);
  if (access.blocked) {
    return {
      allowed: false,
      activeCount,
      limit: tenant?.saasPlan === 'starter' ? STARTER_PLAN_LIMITS.maxActiveMembers : null,
      reason:
        access.reason === 'admin_suspended'
          ? 'Subscription is paused. Contact Fixia Support to reactivate your gym before enrolling members.'
          : 'Your gym plan or trial has expired. Renew your Fixia GMS subscription to enroll members.',
    };
  }
  if (tenant?.saasPlan === 'starter') {
    const limit = STARTER_PLAN_LIMITS.maxActiveMembers;
    if (activeCount >= limit) {
      return {
        allowed: false,
        activeCount,
        limit,
        reason: `Starter plan limit reached (${activeCount}/${limit} active members). Upgrade to All-Inclusive Fixia GMS for unlimited members.`,
      };
    }
    return { allowed: true, activeCount, limit };
  }
  return { allowed: true, activeCount, limit: null };
}

export function countMonthlyAiPlans(
  workouts: Array<Pick<WorkoutPlan, 'createdAt'>>,
  now: Date = new Date(),
): number {
  const monthPrefix = formatLocalDateIso(now).slice(0, 7);
  let count = 0;
  for (const workout of workouts) {
    const dt = extractTimestampDate(workout.createdAt);
    if (dt && formatLocalDateIso(dt).slice(0, 7) === monthPrefix) {
      count += 1;
    }
  }
  return count;
}

export function canCreateAiWorkoutPlan(
  tenant: Partial<Tenant> | null | undefined,
  workouts: Array<Pick<WorkoutPlan, 'createdAt'>>,
  now: Date = new Date(),
): {
  allowed: boolean;
  usedThisMonth: number;
  limit: number | null;
  reason?: string;
} {
  const usedThisMonth = countMonthlyAiPlans(workouts, now);
  const access = isTenantAccessBlocked(tenant, now);
  if (access.blocked) {
    return {
      allowed: false,
      usedThisMonth,
      limit: tenant?.saasPlan === 'starter' ? STARTER_PLAN_LIMITS.maxMonthlyAiPlans : null,
      reason:
        access.reason === 'admin_suspended'
          ? 'Subscription is paused. Contact Fixia Support to reactivate AI Coach access.'
          : 'Your gym plan or trial has expired. Renew your Fixia GMS subscription to continue using AI Coach.',
    };
  }
  if (tenant?.saasPlan === 'starter') {
    const limit = STARTER_PLAN_LIMITS.maxMonthlyAiPlans;
    if (usedThisMonth >= limit) {
      return {
        allowed: false,
        usedThisMonth,
        limit,
        reason: `Starter plan limit reached (${usedThisMonth}/${limit} AI Coach plans this month). Upgrade for unlimited AI workout & diet plans.`,
      };
    }
    return { allowed: true, usedThisMonth, limit };
  }
  return { allowed: true, usedThisMonth, limit: null };
}

export function calculateOwnerKpis(params: {
  members: Pick<Member, 'status' | 'expiryDate'>[];
  payments: Array<Pick<Payment, 'status' | 'amount' | 'paidAt'> & { createdAt?: Payment['createdAt'] }>;
  attendance: Pick<Attendance, 'checkedInAt' | 'checkInTime'>[];
  now?: Date;
}): {
  activeMembers: number;
  monthlyRevenue: number;
  todaysCheckIns: number;
  expiringSoon: number;
} {
  const now = params.now ?? new Date();

  let activeMembers = 0;
  let expiringSoon = 0;
  for (const member of params.members) {
    const validity = computeMemberValidity(member.expiryDate, member.status, now);
    if (
      !validity.isExpired &&
      validity.category !== 'paused' &&
      validity.category !== 'pending'
    ) {
      activeMembers += 1;
    }
    if (validity.isExpiringSoon) {
      expiringSoon += 1;
    }
  }

  const monthlyRevenue = computeCurrentMonthRevenue(params.payments, now);
  const todaysCheckIns = getTodaysAttendance(params.attendance as Attendance[], now).length;

  return {
    activeMembers,
    monthlyRevenue,
    todaysCheckIns,
    expiringSoon,
  };
}

export function isDesktopRole(role: UserRole): boolean {
  return (
    role === 'super_admin' ||
    role === 'owner' ||
    role === 'manager' ||
    role === 'receptionist'
  );
}

export function isMobileRole(role: UserRole): boolean {
  return role === 'trainer' || role === 'member';
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return '/super-admin/overview';
    case 'owner':
    case 'manager':
      return '/owner/dashboard';
    case 'receptionist':
      return '/owner/attendance';
    case 'trainer':
      return '/trainer/sessions';
    case 'member':
      return '/member/pass';
  }
}

export function buildSampleSeedPlans(
  tenantId: string,
  currency: CurrencyCode,
): Array<{
  id: string;
  tenantId: string;
  name: string;
  durationDays: number;
  price: number;
  currency: CurrencyCode;
  description: string;
  isActive: boolean;
}> {
  const monthlyPrice = currency === 'INR' ? 2499 : 49;
  const quarterlyPrice = currency === 'INR' ? 6499 : 129;

  return [
    {
      id: 'monthly',
      tenantId,
      name: 'Monthly Membership',
      durationDays: 30,
      price: monthlyPrice,
      currency,
      description: 'Full gym floor access, locker usage, and QR + Smart Check-In for 30 days.',
      isActive: true,
    },
    {
      id: 'quarterly',
      tenantId,
      name: 'Quarterly Membership',
      durationDays: 90,
      price: quarterlyPrice,
      currency,
      description: '90-day unrestricted gym access with 1 complimentary fitness assessment.',
      isActive: true,
    },
  ];
}

export function validateNewGymInput(input: {
  name: string;
  city: string;
  currency: CurrencyCode;
}): string | null {
  const name = input.name.trim();
  const city = input.city.trim();

  if (name.length < SCHEMA_LIMITS.tenantNameMinLength || name.length > SCHEMA_LIMITS.tenantNameMaxLength) {
    return `Gym name must be between ${SCHEMA_LIMITS.tenantNameMinLength} and ${SCHEMA_LIMITS.tenantNameMaxLength} characters.`;
  }
  if (city.length < SCHEMA_LIMITS.cityMinLength || city.length > SCHEMA_LIMITS.cityMaxLength) {
    return `City must be between ${SCHEMA_LIMITS.cityMinLength} and ${SCHEMA_LIMITS.cityMaxLength} characters.`;
  }
  return null;
}

export const DEFAULT_ROLE_PERMISSION_MATRIX: RolePermissionMatrix = {
  manager: {
    canViewFinancePnl: true,
    canManageExpenses: true,
    canApprovePayments: true,
    canManageStaff: false,
    canEditErpSettings: false,
    canManageStore: true,
    canExportData: true,
    canFreezeMembers: true,
  },
  receptionist: {
    canCheckInMembers: true,
    canEnrollMembers: true,
    canRecordCashPayments: true,
    canApproveMemberUpi: false,
    canFreezeMembers: false,
    canManageLeads: true,
    canProcessPosSales: true,
    canViewMemberPhones: true,
  },
  trainer: {
    canViewMemberPhones: true,
    canAssignWorkouts: true,
    canCreateClasses: true,
    canLogBodyMetrics: true,
    canViewOwnPayouts: true,
    canBookPtSessions: true,
  },
  member: {
    canSelfFreeze: true,
    canJoinWaitlist: true,
    canBrowseStore: true,
    canReferFriends: true,
    canViewLeaderboard: true,
    canSelfCheckInGeofence: true,
  },
};

export function resolveRolePermissions(
  tenant: Partial<Tenant> | null | undefined,
): RolePermissionMatrix {
  const custom = tenant?.rolePermissions;
  const baseTrainerViewPhone = tenant?.hideTrainerPhone ? false : DEFAULT_ROLE_PERMISSION_MATRIX.trainer.canViewMemberPhones;
  return {
    manager: {
      ...DEFAULT_ROLE_PERMISSION_MATRIX.manager,
      ...(custom?.manager ?? {}),
    },
    receptionist: {
      ...DEFAULT_ROLE_PERMISSION_MATRIX.receptionist,
      ...(custom?.receptionist ?? {}),
    },
    trainer: {
      ...DEFAULT_ROLE_PERMISSION_MATRIX.trainer,
      canViewMemberPhones: custom?.trainer?.canViewMemberPhones ?? baseTrainerViewPhone,
      ...(custom?.trainer ?? {}),
    },
    member: {
      ...DEFAULT_ROLE_PERMISSION_MATRIX.member,
      ...(custom?.member ?? {}),
    },
  };
}

export const DEFAULT_WHATSAPP_TEMPLATES_EN: Required<WhatsAppTemplatesConfig> = {
  welcome:
    'Welcome to {gym}, {name}! Your {plan} pass is active until {expiry}. Show your digital QR pass at the front desk to check in.',
  renewal7d:
    'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew seamlessly via UPI inside your Fixia Member app!',
  renewal3d:
    'Reminder {name}: Only 3 days left on your {plan} pass at {gym} (ends {expiry}). Reply here or pay via UPI to avoid interruption.',
  expired:
    'Hi {name}, your {gym} pass expired on {expiry}. We miss seeing you on the floor — tap your Fixia app to renew in 30 seconds!',
  receipt:
    'Payment confirmed for {name}! Invoice {invoiceNo} ({amount}) at {gym}. Valid until {expiry}. Keep crushing it!',
  installmentDue:
    'Hi {name}, your next installment of {amount} at {gym} is due on {dueDate}. Pay at desk or via your club UPI.',
  freeze:
    'Hi {name}, your {gym} membership is paused until {frozenUntil}. Your expiry date has been extended automatically.',
  inactiveNudge:
    'Hey {name}, we missed you at {gym} this week! Reply if you want your trainer to adjust your workout split.',
};

export const DEFAULT_WHATSAPP_TEMPLATES_HINGLISH: Required<WhatsAppTemplatesConfig> = {
  welcome:
    'Welcome to {gym}, {name}! Aapka {plan} pass {expiry} tak active hai. Entry ke liye desk par apna QR pass scan karein.',
  renewal7d:
    'Hi {name}, {gym} mein aapka {plan} plan {expiry} ko expire ho raha hai. Fixia Member app se seedhe UPI par renew karein!',
  renewal3d:
    'Reminder {name}: Aapke {gym} pass mein sirf 3 din bache hain ({expiry} tak). Continuity banaye rakhne ke liye aaj hi renew karein.',
  expired:
    'Hi {name}, aapka {gym} pass {expiry} ko expire ho gaya hai. Wapas floor par aane ke liye app se 30 second mein renew karein!',
  receipt:
    'Shukriya {name}! {gym} par aapka payment ({amount}, Invoice {invoiceNo}) receive ho gaya hai. Valid till {expiry}.',
  installmentDue:
    'Hi {name}, {gym} mein aapki agali installment ({amount}) {dueDate} ko due hai. Desk par ya UPI se clear karein.',
  freeze:
    'Hi {name}, aapki {gym} membership {frozenUntil} tak freeze kar di gayi hai. Expiry date automatically extend ho gayi hai.',
  inactiveNudge:
    'Hey {name}, iss hafte aap {gym} nahi aaye! Koi help ya naya workout split chahiye toh batayein.',
};
