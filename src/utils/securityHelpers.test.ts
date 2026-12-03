import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  extractBearerToken,
  SlidingWindowRateLimiter,
  verifyCashfreeWebhookSignature,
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

test('extractBearerToken and SlidingWindowRateLimiter behave cleanly', () => {
  assert.equal(extractBearerToken('Bearer abc.123'), 'abc.123');
  assert.equal(extractBearerToken('Basic xyz'), null);

  const limiter = new SlidingWindowRateLimiter(2, 60_000);
  assert.equal(limiter.check('u1', 1000).allowed, true);
  assert.equal(limiter.check('u1', 2000).allowed, true);
  assert.equal(limiter.check('u1', 3000).allowed, false);
});

test('zero Razorpay references remain in securityHelpers or .env.example', () => {
  assert.doesNotMatch(fs.readFileSync('.env.example', 'utf8'), /razorpay/i);
  assert.doesNotMatch(fs.readFileSync('src/utils/securityHelpers.ts', 'utf8'), /razorpay/i);
});
