import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  extractBearerToken,
  isAllowedCorsOrigin,
  resolveSafeReturnUrl,
  resolveTrustedAppBaseUrl,
  sanitizeCsvFormulaCell,
  sanitizePhoneHref,
  sanitizePlainText,
  SlidingWindowRateLimiter,
  verifyCashfreeWebhookSignature,
  verifyConstantTimeSecret,
  verifyHmacSha256Hex,
} from './securityHelpers.ts';

test('verifyHmacSha256Hex validates hex HMAC signatures in constant time', () => {
  const sig = crypto.createHmac('sha256', 'sec_1').update('{"ok":true}').digest('hex');
  assert.equal(verifyHmacSha256Hex('{"ok":true}', sig, 'sec_1'), true);
  assert.equal(verifyHmacSha256Hex('{"ok":false}', sig, 'sec_1'), false);
  assert.equal(verifyHmacSha256Hex('{"ok":true}', '', 'sec_1'), false);
});

test('verifyCashfreeWebhookSignature validates base64(HMAC-SHA256(timestamp + rawBody))', () => {
  const ts = '1733220000';
  const raw = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
  const sig = crypto.createHmac('sha256', 'cf_secret').update(`${ts}${raw}`).digest('base64');
  assert.equal(verifyCashfreeWebhookSignature(ts, raw, sig, 'cf_secret'), true);
  assert.equal(verifyCashfreeWebhookSignature(ts, raw, 'bad', 'cf_secret'), false);
  assert.equal(verifyCashfreeWebhookSignature('', raw, sig, 'cf_secret'), false);
});

test('verifyConstantTimeSecret compares shared secrets without timing leaks', () => {
  assert.equal(verifyConstantTimeSecret('bio_secret_99', 'bio_secret_99'), true);
  assert.equal(verifyConstantTimeSecret('bio_secret_98', 'bio_secret_99'), false);
  assert.equal(verifyConstantTimeSecret('short', 'bio_secret_99'), false);
  assert.equal(verifyConstantTimeSecret('', 'bio_secret_99'), false);
  assert.equal(verifyConstantTimeSecret('bio_secret_99', undefined), false);
});

test('sanitizePlainText strips HTML tags, null bytes, and control characters', () => {
  assert.equal(
    sanitizePlainText('  <script>alert(1)</script>IronForge\x00 Club  ', 100),
    'scriptalert(1)/scriptIronForge Club',
  );
  assert.equal(sanitizePlainText('<img src=x onerror=alert(1)>', 50), 'img src=x onerror=alert(1)');
});

test('sanitizeCsvFormulaCell neutralizes spreadsheet formula injection', () => {
  assert.equal(sanitizeCsvFormulaCell("=cmd|'/C calc'!A0"), "'=cmd|'/C calc'!A0");
  assert.equal(sanitizeCsvFormulaCell('+HYPERLINK("http://evil.tld")'), '\'+HYPERLINK("http://evil.tld")');
  assert.equal(sanitizeCsvFormulaCell('@SUM(A1:A10)'), "'@SUM(A1:A10)");
  assert.equal(sanitizeCsvFormulaCell('-42.50'), '-42.50');
  assert.equal(sanitizeCsvFormulaCell('Rohan Sharma'), 'Rohan Sharma');
});

test('sanitizePhoneHref strips non-phone characters to prevent javascript: hrefs', () => {
  assert.equal(sanitizePhoneHref('javascript:alert(1)'), '(1)');
  assert.equal(sanitizePhoneHref('+91 98765-43210'), '+91 98765-43210');
});

test('resolveSafeReturnUrl blocks external open-redirects and javascript: schemes', () => {
  const base = resolveTrustedAppBaseUrl('https://gms.fixia.in');
  assert.equal(base, 'https://gms.fixia.in');
  assert.equal(
    resolveSafeReturnUrl('https://evil.example.com/phish', base, '/owner/subscription?cf_order_id=ORD1'),
    'https://gms.fixia.in/owner/subscription?cf_order_id=ORD1',
  );
  assert.equal(
    resolveSafeReturnUrl('javascript:alert(1)', base, '/owner/subscription?cf_order_id=ORD1'),
    'https://gms.fixia.in/owner/subscription?cf_order_id=ORD1',
  );
  assert.equal(
    resolveSafeReturnUrl('https://gms.fixia.in/owner/subscription?cf_order_id=ORD1', base, '/owner/subscription'),
    'https://gms.fixia.in/owner/subscription?cf_order_id=ORD1',
  );
});

test('isAllowedCorsOrigin allows trusted origins and rejects third-party origins', () => {
  assert.equal(isAllowedCorsOrigin('https://gms.fixia.in', 'gms.fixia.in'), true);
  assert.equal(
    isAllowedCorsOrigin('https://ais-dev-5sgdjbnzzz2m6eyovdhv3g-324162086045.asia-east1.run.app'),
    true,
  );
  assert.equal(isAllowedCorsOrigin('https://attacker.example.com', 'gms.fixia.in'), false);
  assert.equal(isAllowedCorsOrigin('javascript:alert(1)', 'gms.fixia.in'), false);
});

test('extractBearerToken and SlidingWindowRateLimiter behave cleanly', () => {
  assert.equal(extractBearerToken('Bearer abc.123'), 'abc.123');
  assert.equal(extractBearerToken('Basic xyz'), null);

  const limiter = new SlidingWindowRateLimiter(2, 60_000);
  assert.equal(limiter.check('u1', 1000).allowed, true);
  assert.equal(limiter.check('u1', 2000).allowed, true);
  assert.equal(limiter.check('u1', 3000).allowed, false);
});

test('zero legacy Razorpay files or references remain in codebase', () => {
  assert.doesNotMatch(fs.readFileSync('.env.example', 'utf8'), /razorpay/i);
  assert.doesNotMatch(fs.readFileSync('src/utils/securityHelpers.ts', 'utf8'), /razorpay/i);
  assert.equal(fs.existsSync('src/utils/razorpayCheckout.ts'), false);
  assert.equal(fs.existsSync('api/payments/create-order.ts'), false);
  assert.equal(fs.existsSync('api/payments/verify.ts'), false);
  assert.equal(fs.existsSync('api/payments/webhook.ts'), false);
});

