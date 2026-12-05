import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDemoSeedBundle,
  DEMO_PRIMARY_TENANT_ID,
} from './demoSeed.js';
import { SAAS_FLAT_PRICING_INR } from '../types/schema.js';

test('buildDemoSeedBundle produces 3 gyms across active, trial, and suspended states', () => {
  const bundle = buildDemoSeedBundle('uid_super_admin', 'krishna0202thakur@gmail.com');

  assert.equal(bundle.tenants.length, 3);
  assert.equal(bundle.tenants[0]?.id, DEMO_PRIMARY_TENANT_ID);
  assert.equal(bundle.tenants[0]?.subscriptionStatus, 'active');
  assert.equal(bundle.tenants[0]?.onboardingFeePaid, true);
  assert.equal(bundle.tenants[1]?.subscriptionStatus, 'trialing');
  assert.equal(bundle.tenants[2]?.status, 'suspended');

  for (const tenant of bundle.tenants) {
    assert.equal(tenant.onboardingFeeInr, SAAS_FLAT_PRICING_INR.onboardingFeeInr);
    assert.equal(tenant.monthlyRateInr, SAAS_FLAT_PRICING_INR.monthlyFeeInr);
    assert.ok(typeof tenant.lat === 'number' && typeof tenant.lng === 'number');
  }
});

test('buildDemoSeedBundle includes geofence-only attendance, pending UPI approvals, and inquiries', () => {
  const bundle = buildDemoSeedBundle('uid_super_admin', 'krishna0202thakur@gmail.com');

  assert.ok(bundle.members.some((m) => m.uid === 'uid_super_admin'));
  assert.ok(bundle.members.some((m) => m.status === 'expiring'));
  assert.ok(bundle.members.some((m) => m.status === 'expired'));
  assert.ok(bundle.members.some((m) => m.status === 'paused'));

  assert.ok(bundle.attendance.every((a) => a.method === 'Geofence' || a.method === 'Manual'));
  assert.ok(bundle.attendance.some((a) => a.status === 'checked_in'));
  assert.ok(bundle.attendance.some((a) => a.checkOutConfirmationStatus === 'pending'));

  assert.ok(bundle.payments.some((p) => p.status === 'pending_verification'));
  assert.ok(bundle.saasPayments.some((sp) => sp.status === 'pending_verification'));
  assert.ok(bundle.classes.some((c) => c.bookedCount === c.capacity));
  assert.ok(bundle.inquiries.some((i) => i.status === 'new'));
});
