import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildSampleSeedPlans,
  calculateOwnerKpis,
  calculatePlatformMetrics,
  calculatePtSplitAmounts,
  calculateSubscriptionPeriodEnd,
  canAddActiveMember,
  canCreateAiWorkoutPlan,
  computeSubscriptionCheckoutAmount,
  countMonthlyAiPlans,
  formatCurrency,
  getDefaultRouteForRole,
  getTenantWorkspaceMode,
  hasProFeatureAccess,
  isBootstrappedSuperAdminEmail,
  isDesktopRole,
  isMobileRole,
  isTenantAccessBlocked,
  isTenantBillingExpired,
  isTenantSuspended,
  isTrialExpiredReadOnly,
  isValidFirestoreId,
  resolveRolePermissions,
  DEFAULT_ROLE_PERMISSION_MATRIX,
  slugifyGymName,
  validateNewGymInput,
} from './tenant.ts';

test('slugifyGymName creates clean blueprint-compliant lowercase slugs', () => {
  assert.equal(slugifyGymName('IronForge Fitness — Bengaluru!'), 'ironforge-fitness-bengaluru');
  assert.equal(slugifyGymName('   '), 'gym-club');
  assert.equal(slugifyGymName('A'), 'gym-a');
});

test('formatCurrency formats INR and international currencies cleanly', () => {
  assert.equal(formatCurrency(125000, 'INR'), '₹1,25,000');
  assert.equal(formatCurrency(2999, 'INR'), '₹2,999');
  assert.equal(formatCurrency(129, 'USD'), '$129');
});

test('calculatePlatformMetrics sums only active gyms into Platform MRR', () => {
  const metrics = calculatePlatformMetrics([
    { status: 'active', saasPlan: 'starter' },
    { status: 'active', saasPlan: 'pro' },
    { status: 'suspended', saasPlan: 'pro' },
  ]);

  assert.equal(metrics.totalGyms, 3);
  assert.equal(metrics.activeSubscriptions, 2);
  assert.equal(metrics.suspendedGyms, 1);
  assert.equal(metrics.proGyms, 2);
  assert.equal(metrics.platformMrrInr, 999 + 2499);
});

test('calculateOwnerKpis computes active members, paid revenue, today check-ins, and expiring soon', () => {
  const now = new Date('2026-12-01T10:00:00.000Z');
  const kpis = calculateOwnerKpis({
    now,
    members: [
      { status: 'active', expiryDate: '2026-12-25' },
      { status: 'active', expiryDate: '2026-12-05' },
      { status: 'expired', expiryDate: '2026-11-10' },
      { status: 'pending', expiryDate: '2026-12-30' },
    ],
    payments: [
      { status: 'paid', amount: 2499 },
      { status: 'paid', amount: 6499 },
      { status: 'pending', amount: 3000 },
    ],
    attendance: [
      { checkedInAt: '2026-12-01T06:30:00.000Z' },
      { checkedInAt: '2026-12-01T08:15:00.000Z' },
      { checkedInAt: '2026-11-30T18:00:00.000Z' },
    ],
  });

  assert.equal(kpis.activeMembers, 2);
  assert.equal(kpis.monthlyRevenue, 8998);
  assert.equal(kpis.todaysCheckIns, 2);
  assert.equal(kpis.expiringSoon, 1);
});

test('role routing and shell classification map cleanly across all 4 roles', () => {
  assert.equal(isDesktopRole('super_admin'), true);
  assert.equal(isDesktopRole('owner'), true);
  assert.equal(isMobileRole('trainer'), true);
  assert.equal(isMobileRole('member'), true);
  assert.equal(getDefaultRouteForRole('super_admin'), '/super-admin/overview');
  assert.equal(getDefaultRouteForRole('owner'), '/owner/dashboard');
  assert.equal(getDefaultRouteForRole('trainer'), '/trainer/sessions');
  assert.equal(getDefaultRouteForRole('member'), '/member/pass');
});

test('buildSampleSeedPlans generates Monthly and Quarterly plans scoped to tenantId', () => {
  const plans = buildSampleSeedPlans('gym_abc123', 'INR');
  assert.equal(plans.length, 2);
  assert.equal(plans[0].id, 'monthly');
  assert.equal(plans[0].tenantId, 'gym_abc123');
  assert.equal(plans[1].id, 'quarterly');
  assert.equal(plans[1].durationDays, 90);
});

test('validation helpers enforce blueprint bounds and safe IDs', () => {
  assert.equal(isValidFirestoreId('ironforge-01_a'), true);
  assert.equal(isValidFirestoreId('../evil'), false);
  assert.equal(validateNewGymInput({ name: 'A', city: 'Mumbai', currency: 'INR' }) !== null, true);
  assert.equal(validateNewGymInput({ name: 'Pulse Athletic', city: 'Mumbai', currency: 'INR' }), null);
});

test('canAddActiveMember enforces 75 active member cap on Starter and unlimited on Pro', () => {
  const now = new Date('2026-12-01T10:00:00.000Z');
  const makeMembers = (activeCount: number, expiredCount: number, pendingCount: number) => [
    ...Array.from({ length: activeCount }, () => ({
      status: 'active' as const,
      expiryDate: '2026-12-25',
    })),
    ...Array.from({ length: expiredCount }, () => ({
      status: 'expired' as const,
      expiryDate: '2026-11-01',
    })),
    ...Array.from({ length: pendingCount }, () => ({
      status: 'pending' as const,
      expiryDate: '2026-12-25',
    })),
  ];

  // 74 active + 10 expired + 5 pending -> still allowed on Starter
  const starterAllowed = canAddActiveMember(
    { status: 'active', saasPlan: 'starter' },
    makeMembers(74, 10, 5),
    now,
  );
  assert.equal(starterAllowed.allowed, true);
  assert.equal(starterAllowed.activeCount, 74);
  assert.equal(starterAllowed.limit, 75);

  // 75 active -> blocked on Starter
  const starterBlocked = canAddActiveMember(
    { status: 'active', saasPlan: 'starter' },
    makeMembers(75, 2, 1),
    now,
  );
  assert.equal(starterBlocked.allowed, false);
  assert.match(starterBlocked.reason ?? '', /75\/75/);

  // 75 active on Pro -> unlimited
  const proAllowed = canAddActiveMember(
    { status: 'active', saasPlan: 'pro' },
    makeMembers(75, 0, 0),
    now,
  );
  assert.equal(proAllowed.allowed, true);
  assert.equal(proAllowed.limit, null);

  // Suspended tenant always blocked
  const suspended = canAddActiveMember(
    { status: 'suspended', saasPlan: 'pro' },
    makeMembers(5, 0, 0),
    now,
  );
  assert.equal(suspended.allowed, false);
  assert.equal(isTenantSuspended({ status: 'suspended' }), true);
});

test('canCreateAiWorkoutPlan enforces 2 plans/month on Starter and unlimited on Pro', () => {
  const now = new Date(2026, 11, 15, 10, 0, 0); // Dec 2026 local
  const dec1 = new Date(2026, 11, 1, 9, 0, 0).toISOString();
  const dec5 = new Date(2026, 11, 5, 9, 0, 0).toISOString();
  const nov28 = new Date(2026, 10, 28, 9, 0, 0).toISOString();

  assert.equal(
    countMonthlyAiPlans([{ createdAt: dec1 }, { createdAt: nov28 }], now),
    1,
  );

  const starterOk = canCreateAiWorkoutPlan(
    { status: 'active', saasPlan: 'starter' },
    [{ createdAt: dec1 }, { createdAt: nov28 }],
    now,
  );
  assert.equal(starterOk.allowed, true);
  assert.equal(starterOk.usedThisMonth, 1);
  assert.equal(starterOk.limit, 2);

  const starterBlocked = canCreateAiWorkoutPlan(
    { status: 'active', saasPlan: 'starter' },
    [{ createdAt: dec1 }, { createdAt: dec5 }, { createdAt: nov28 }],
    now,
  );
  assert.equal(starterBlocked.allowed, false);
  assert.match(starterBlocked.reason ?? '', /2\/2/);

  const proAllowed = canCreateAiWorkoutPlan(
    { status: 'active', saasPlan: 'pro' },
    [{ createdAt: dec1 }, { createdAt: dec5 }],
    now,
  );
  assert.equal(proAllowed.allowed, true);
});

test('isBootstrappedSuperAdminEmail identifies configured super admin emails case-insensitively', () => {
  assert.equal(isBootstrappedSuperAdminEmail('krishna0202thakur@gmail.com'), true);
  assert.equal(isBootstrappedSuperAdminEmail('  Krishna0202Thakur@Gmail.com '), true);
  assert.equal(isBootstrappedSuperAdminEmail('owner@ironforge.in'), false);
  assert.equal(isBootstrappedSuperAdminEmail(null), false);
});

test('computeSubscriptionCheckoutAmount charges ₹4,999 onboarding first then ₹999 monthly with zero GST', () => {
  assert.deepEqual(computeSubscriptionCheckoutAmount({ onboardingFeePaid: false }), {
    amountInr: 4999,
    paymentType: 'onboarding_and_month_1',
  });
  assert.deepEqual(computeSubscriptionCheckoutAmount({ onboardingFeePaid: true }), {
    amountInr: 999,
    paymentType: 'monthly_renewal',
  });
  assert.deepEqual(
    computeSubscriptionCheckoutAmount({
      onboardingFeePaid: true,
      monthlyRateInr: 1299,
    }),
    {
      amountInr: 1299,
      paymentType: 'monthly_renewal',
    },
  );
});

test('isTenantAccessBlocked separates admin_suspended from trial_expired and subscription_expired', () => {
  const now = new Date('2026-12-20T10:00:00.000Z');

  assert.deepEqual(
    isTenantAccessBlocked({ status: 'suspended', subscriptionStatus: 'active' }, now),
    { blocked: true, reason: 'admin_suspended' },
  );

  assert.deepEqual(
    isTenantAccessBlocked(
      {
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        trialEndsAt: '2026-12-18T10:00:00.000Z',
      },
      now,
    ),
    { blocked: true, reason: 'trial_expired' },
  );
  assert.equal(
    isTenantBillingExpired(
      {
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        trialEndsAt: '2026-12-25T10:00:00.000Z',
      },
      now,
    ),
    false,
  );

  assert.deepEqual(
    isTenantAccessBlocked(
      {
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2026-12-19T10:00:00.000Z',
      },
      now,
    ),
    { blocked: true, reason: 'subscription_expired' },
  );

  // Legacy tenant docs without new billing fields stay accessible
  assert.deepEqual(isTenantAccessBlocked({ status: 'active' }, now), {
    blocked: false,
    reason: null,
  });
});

test('calculateSubscriptionPeriodEnd stacks +30 days onto max(now, existingEnd)', () => {
  const now = new Date('2026-12-10T00:00:00.000Z');
  const futureEnd = new Date('2026-12-20T00:00:00.000Z');
  const stacked = calculateSubscriptionPeriodEnd(futureEnd.toISOString(), 30, now);
  assert.equal(stacked.toISOString().slice(0, 10), '2027-01-19');

  const pastEnd = new Date('2026-12-01T00:00:00.000Z');
  const fromNow = calculateSubscriptionPeriodEnd(pastEnd.toISOString(), 30, now);
  assert.equal(fromNow.toISOString().slice(0, 10), '2027-01-09');
});

test('calculatePtSplitAmounts splits fee accurately between trainer and gym', () => {
  assert.deepEqual(calculatePtSplitAmounts(1000, 60), {
    trainerShare: 600,
    gymShare: 400,
  });
  assert.deepEqual(calculatePtSplitAmounts(1500), {
    trainerShare: 900,
    gymShare: 600,
  });
});

test('schema.ts contains zero Razorpay references', () => {
  assert.doesNotMatch(fs.readFileSync('src/types/schema.ts', 'utf8'), /razorpay/i);
});

test('getTenantWorkspaceMode and isTrialExpiredReadOnly distinguish active, trial_readonly, subscription_blocked, and suspended', () => {
  const now = new Date('2026-12-20T10:00:00.000Z');
  assert.equal(getTenantWorkspaceMode({ status: 'active', subscriptionStatus: 'active' }, now), 'active');
  assert.equal(
    getTenantWorkspaceMode(
      {
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        trialEndsAt: '2026-12-18T10:00:00.000Z',
      },
      now,
    ),
    'trial_readonly',
  );
  assert.equal(
    isTrialExpiredReadOnly(
      {
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        trialEndsAt: '2026-12-18T10:00:00.000Z',
      },
      now,
    ),
    true,
  );
  assert.equal(
    getTenantWorkspaceMode(
      {
        status: 'active',
        subscriptionStatus: 'active',
        onboardingFeePaid: true,
        currentPeriodEnd: '2026-12-10T10:00:00.000Z',
      },
      now,
    ),
    'subscription_blocked',
  );
  assert.equal(getTenantWorkspaceMode({ status: 'suspended' }, now), 'suspended');
});

test('hasProFeatureAccess blocks Pro-only modules on Starter and respects explicit featureFlags overrides', () => {
  const starterTenant = { saasPlan: 'starter' as const };
  assert.equal(hasProFeatureAccess(starterTenant, 'erpFinance'), false);
  assert.equal(hasProFeatureAccess(starterTenant, 'posStore'), false);
  assert.equal(hasProFeatureAccess(starterTenant, 'multiBranch'), false);
  assert.equal(hasProFeatureAccess(starterTenant, 'biometricBridge'), false);
  // AI Coach is available on Starter (capped at 2 plans/month) unless explicitly toggled off
  assert.equal(hasProFeatureAccess(starterTenant, 'aiCoach'), true);
  assert.equal(
    hasProFeatureAccess({ saasPlan: 'starter', featureFlags: { aiCoach: false } }, 'aiCoach'),
    false,
  );

  const proTenant = { saasPlan: 'pro' as const };
  assert.equal(hasProFeatureAccess(proTenant, 'erpFinance'), true);
  assert.equal(hasProFeatureAccess(proTenant, 'posStore'), true);
  assert.equal(hasProFeatureAccess(proTenant, 'multiBranch'), true);
  assert.equal(hasProFeatureAccess(proTenant, 'biometricBridge'), true);
  assert.equal(
    hasProFeatureAccess({ saasPlan: 'pro', featureFlags: { erpFinance: false } }, 'erpFinance'),
    false,
  );
});

test('resolveRolePermissions returns defaults and merges partial role overrides safely', () => {
  const defaults = resolveRolePermissions(null);
  assert.deepEqual(defaults, DEFAULT_ROLE_PERMISSION_MATRIX);
  assert.equal(defaults.manager.canEditErpSettings, false);
  assert.equal(defaults.receptionist.canFreezeMembers, false);
  assert.equal(defaults.trainer.canViewOwnPayouts, true);
  assert.equal(defaults.member.canSelfFreeze, true);

  const customized = resolveRolePermissions({
    rolePermissions: {
      manager: { ...DEFAULT_ROLE_PERMISSION_MATRIX.manager, canExportData: false },
      receptionist: { ...DEFAULT_ROLE_PERMISSION_MATRIX.receptionist, canViewMemberPhones: false },
      trainer: { ...DEFAULT_ROLE_PERMISSION_MATRIX.trainer, canViewOwnPayouts: false },
      member: { ...DEFAULT_ROLE_PERMISSION_MATRIX.member, canBrowseStore: false },
    },
  });

  assert.equal(customized.manager.canExportData, false);
  assert.equal(customized.manager.canManageStaff, false);
  assert.equal(customized.manager.canViewFinancePnl, true);
  assert.equal(customized.receptionist.canViewMemberPhones, false);
  assert.equal(customized.trainer.canViewOwnPayouts, false);
  assert.equal(customized.member.canBrowseStore, false);
  assert.equal(customized.member.canJoinWaitlist, true);
});


