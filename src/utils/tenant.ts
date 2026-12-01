import {
  SAAS_PLAN_PRICING_INR,
  SCHEMA_LIMITS,
  STARTER_PLAN_LIMITS,
  SUPER_ADMIN_BOOTSTRAP_EMAILS,
  type Attendance,
  type CurrencyCode,
  type Member,
  type Payment,
  type Tenant,
  type UserRole,
  type WorkoutPlan,
} from '../types/schema';
import {
  computeCurrentMonthRevenue,
  computeMemberValidity,
  extractTimestampDate,
  formatLocalDateIso,
  getTodaysAttendance,
  normalizeEmail,
} from './gymOperations';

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

export function calculatePlatformMetrics(tenants: Pick<Tenant, 'status' | 'saasPlan'>[]): {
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
    if (tenant.status === 'active') {
      activeSubscriptions += 1;
      platformMrrInr += SAAS_PLAN_PRICING_INR[tenant.saasPlan] ?? 0;
    } else {
      suspendedGyms += 1;
    }
    if (tenant.saasPlan === 'pro') {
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
  tenant: Pick<Tenant, 'status' | 'saasPlan'> | null | undefined,
  members: Pick<Member, 'status' | 'expiryDate'>[],
  now: Date = new Date(),
): {
  allowed: boolean;
  activeCount: number;
  limit: number | null;
  reason?: string;
} {
  const activeCount = countActiveMembers(members, now);
  if (isTenantSuspended(tenant)) {
    return {
      allowed: false,
      activeCount,
      limit: tenant?.saasPlan === 'starter' ? STARTER_PLAN_LIMITS.maxActiveMembers : null,
      reason: 'Subscription is paused. Contact FIXIA Support to reactivate your gym before enrolling members.',
    };
  }
  if (tenant?.saasPlan === 'starter') {
    const limit = STARTER_PLAN_LIMITS.maxActiveMembers;
    if (activeCount >= limit) {
      return {
        allowed: false,
        activeCount,
        limit,
        reason: `Starter plan limit reached (${activeCount}/${limit} active members). Upgrade to Pro for unlimited members.`,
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
  tenant: Pick<Tenant, 'status' | 'saasPlan'> | null | undefined,
  workouts: Array<Pick<WorkoutPlan, 'createdAt'>>,
  now: Date = new Date(),
): {
  allowed: boolean;
  usedThisMonth: number;
  limit: number | null;
  reason?: string;
} {
  const usedThisMonth = countMonthlyAiPlans(workouts, now);
  if (isTenantSuspended(tenant)) {
    return {
      allowed: false,
      usedThisMonth,
      limit: tenant?.saasPlan === 'starter' ? STARTER_PLAN_LIMITS.maxMonthlyAiPlans : null,
      reason: 'Subscription is paused. Contact FIXIA Support to reactivate AI Coach access.',
    };
  }
  if (tenant?.saasPlan === 'starter') {
    const limit = STARTER_PLAN_LIMITS.maxMonthlyAiPlans;
    if (usedThisMonth >= limit) {
      return {
        allowed: false,
        usedThisMonth,
        limit,
        reason: `Starter plan limit reached (${usedThisMonth}/${limit} AI Coach plans this month). Upgrade to Pro for unlimited AI workout & diet plans.`,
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
  return role === 'super_admin' || role === 'owner';
}

export function isMobileRole(role: UserRole): boolean {
  return role === 'trainer' || role === 'member';
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return '/super-admin/overview';
    case 'owner':
      return '/owner/dashboard';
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
      description: 'Full gym floor access, locker usage, and QR check-in for 30 days.',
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
