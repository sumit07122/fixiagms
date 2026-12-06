import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchVercelApiRequest, normalizeApiPathname } from './vercelRouter';

test('normalizeApiPathname handles full URLs, trailing slashes, and Vercel route params', () => {
  assert.equal(normalizeApiPathname('/api/health/'), '/api/health');
  assert.equal(
    normalizeApiPathname('/api/billing/status?orderId=ord_1'),
    '/api/billing/status',
  );
  assert.equal(
    normalizeApiPathname(undefined, ['billing', 'upi', 'create-order']),
    '/api/billing/upi/create-order',
  );
  assert.equal(
    normalizeApiPathname('/api/index?__route=billing/upi/create-order', 'billing/upi/create-order'),
    '/api/billing/upi/create-order',
  );
});

test('dispatchVercelApiRequest routes /api/health and enforces HTTP methods & 404s', async () => {
  const health = await dispatchVercelApiRequest({
    method: 'GET',
    url: '/api/health',
  });
  assert.equal(health.status, 200);
  const healthBody = health.body as { ok?: boolean; brand?: string };
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.brand, 'Fixia GMS');

  const wrongMethod = await dispatchVercelApiRequest({
    method: 'GET',
    url: '/api/billing/upi/create-order',
  });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.allow, 'POST');

  const missing = await dispatchVercelApiRequest({
    method: 'GET',
    url: '/api/does-not-exist',
  });
  assert.equal(missing.status, 404);
});

test('dispatchVercelApiRequest rejects unauthenticated protected routes with 401', async () => {
  const routes = [
    '/api/billing/upi/create-order',
    '/api/billing/upi/verify-utr',
    '/api/billing/cashfree/create-order',
    '/api/billing/cashfree/verify',
    '/api/admin/billing/review-utr',
    '/api/member-payments/upi/create-order',
    '/api/member-payments/upi/verify-utr',
    '/api/owner/member-payments/review',
    '/api/classes/book',
    '/api/classes/cancel',
    '/api/onboarding/join-trainer',
    '/api/ai/generate-plan',
    '/api/attendance/checkin',
    '/api/attendance/checkout',
    '/api/members/enroll',
    '/api/members/renew',
    '/api/staff/role',
  ];

  for (const route of routes) {
    const res = await dispatchVercelApiRequest({
      method: 'POST',
      url: route,
      body: {},
    });
    assert.equal(res.status, 401, `Expected 401 for ${route}, got ${res.status}`);
  }
});
