import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { isAllowedCorsOrigin, parseAllowedCorsOrigins } from '../utils/securityHelpers.js';
import { buildSecurityHeaders } from './securityHeaders.js';
import { verifyAppCheckHeaderIfEnforced } from './appCheck.js';
import { dispatchVercelApiRequest } from './vercelRouter.js';
import type { DistributedRateLimitStore } from './rateLimit.js';

const unlimitedStore: DistributedRateLimitStore = {
  increment: async () => ({
    count: 1,
    resetAtMs: Date.now() + 60_000,
    backend: 'custom',
  }),
};

describe('Stage 8 — Security Headers, Strict CORS Allow-List, App Check & Health Endpoint', () => {
  it('builds hardened CSP, HSTS, frame-protection, and API no-store security headers', () => {
    const apiHeaders = buildSecurityHeaders({
      isProduction: true,
      isApiRoute: true,
      host: 'gms.fixia.in',
      requestId: 'req-12345678',
    });

    assert.equal(apiHeaders['X-Content-Type-Options'], 'nosniff');
    assert.equal(apiHeaders['X-Frame-Options'], 'DENY');
    assert.equal(apiHeaders['Referrer-Policy'], 'strict-origin-when-cross-origin');
    assert.ok(apiHeaders['Strict-Transport-Security']?.includes('max-age=63072000'));
    assert.ok(apiHeaders['Content-Security-Policy']?.includes("default-src 'none'"));
    assert.ok(apiHeaders['Content-Security-Policy']?.includes("frame-ancestors 'none'"));
    assert.equal(apiHeaders['Cache-Control'], 'no-store, no-cache, must-revalidate, proxy-revalidate');
    assert.equal(apiHeaders['X-Request-Id'], 'req-12345678');

    const prodPageHeaders = buildSecurityHeaders({
      isProduction: true,
      isApiRoute: false,
      host: 'gms.fixia.in',
    });
    assert.equal(prodPageHeaders['X-Frame-Options'], 'DENY');
    assert.ok(prodPageHeaders['Content-Security-Policy']?.includes("object-src 'none'"));
    assert.ok(prodPageHeaders['Content-Security-Policy']?.includes("frame-ancestors 'none'"));
  });

  it('enforces strict CORS allow-list via CORS_ALLOWED_ORIGINS and rejects wildcards and spoofed domains', () => {
    const parsed = parseAllowedCorsOrigins(
      'https://admin.customgym.in, *, https://*.evil.com, not-a-url, https://portal.fixiaclub.in/',
    );
    assert.deepEqual(parsed, ['https://admin.customgym.in', 'https://portal.fixiaclub.in']);

    assert.equal(
      isAllowedCorsOrigin('https://admin.customgym.in', 'gms.fixia.in', 'https://admin.customgym.in'),
      true,
    );
    assert.equal(isAllowedCorsOrigin('*', 'gms.fixia.in'), false);
    assert.equal(isAllowedCorsOrigin('https://evil-fixia.in.attacker.com', 'gms.fixia.in'), false);
    assert.equal(isAllowedCorsOrigin('https://gms.fixia.in', 'gms.fixia.in'), true);
  });

  it('blocks disallowed cross-origin GET and POST API calls with 403 and attaches security headers', async () => {
    const blockedGet = await dispatchVercelApiRequest({
      method: 'GET',
      url: '/api/clubs/public?slug=ironforge',
      headers: {
        origin: 'https://malicious-site.example',
        host: 'gms.fixia.in',
      },
      rateLimitStore: unlimitedStore,
    });
    assert.equal(blockedGet.status, 403);
    assert.equal(blockedGet.headers?.['Access-Control-Allow-Origin'], undefined);
    assert.equal(blockedGet.headers?.['X-Content-Type-Options'], 'nosniff');

    const blockedPost = await dispatchVercelApiRequest({
      method: 'POST',
      url: '/api/public/contact',
      headers: {
        origin: 'https://malicious-site.example',
        host: 'gms.fixia.in',
      },
      body: {},
      rateLimitStore: unlimitedStore,
    });
    assert.equal(blockedPost.status, 403);
    assert.equal(blockedPost.headers?.['X-Frame-Options'], 'DENY');
  });

  it('serves structured /api/health checks without leaking secrets', async () => {
    const res = await dispatchVercelApiRequest({
      method: 'GET',
      url: '/api/health',
      headers: { host: 'gms.fixia.in' },
      rateLimitStore: unlimitedStore,
    });
    assert.equal(res.status, 200);
    const body = res.body as {
      ok: boolean;
      brand: string;
      checks: {
        firebaseConfig: boolean;
        rateLimitBackend: string;
        appCheckEnforced: boolean;
      };
    };
    assert.equal(body.ok, true);
    assert.equal(body.brand, 'Fixia GMS');
    assert.equal(body.checks.firebaseConfig, true);
    assert.ok(['upstash', 'firestore'].includes(body.checks.rateLimitBackend));
    assert.equal(typeof body.checks.appCheckEnforced, 'boolean');
    assert.ok(res.headers?.['X-Request-Id']);

    const serialized = JSON.stringify(body);
    assert.ok(!serialized.includes('PRIVATE KEY'));
    assert.ok(!serialized.includes('AIza'));
  });

  it('enforces Firebase App Check when FIREBASE_APP_CHECK_ENFORCE=true', async () => {
    const prev = process.env.FIREBASE_APP_CHECK_ENFORCE;
    try {
      process.env.FIREBASE_APP_CHECK_ENFORCE = 'false';
      const bypassed = await verifyAppCheckHeaderIfEnforced({});
      assert.equal(bypassed.allowed, true);
      assert.equal(bypassed.enforced, false);

      process.env.FIREBASE_APP_CHECK_ENFORCE = 'true';
      const missing = await verifyAppCheckHeaderIfEnforced({});
      assert.equal(missing.allowed, false);
      assert.equal(missing.enforced, true);

      const valid = await verifyAppCheckHeaderIfEnforced(
        { 'x-firebase-appcheck': 'valid-test-token' },
        async (token) => {
          assert.equal(token, 'valid-test-token');
          return { appId: '1:123456:web:abcdef' };
        },
      );
      assert.equal(valid.allowed, true);
      assert.equal(valid.appId, '1:123456:web:abcdef');

      const routeRejected = await dispatchVercelApiRequest({
        method: 'POST',
        url: '/api/public/contact',
        headers: { host: 'gms.fixia.in' },
        body: {},
        rateLimitStore: unlimitedStore,
      });
      assert.equal(routeRejected.status, 401);
    } finally {
      if (prev === undefined) {
        delete process.env.FIREBASE_APP_CHECK_ENFORCE;
      } else {
        process.env.FIREBASE_APP_CHECK_ENFORCE = prev;
      }
    }
  });

  it('verifies .env.example documents server secrets with empty values and client code never leaks private secrets', () => {
    const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
    const requiredVars = [
      'FIREBASE_SERVICE_ACCOUNT_JSON=',
      'GEMINI_API_KEY=',
      'SENTRY_DSN=',
      'VITE_SENTRY_DSN=',
      'VITE_FIREBASE_APP_CHECK_SITE_KEY=',
      'FIREBASE_APP_CHECK_ENFORCE=',
      'CORS_ALLOWED_ORIGINS=',
    ];
    for (const key of requiredVars) {
      assert.ok(envExample.includes(key), `.env.example must document ${key}`);
    }
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(envExample), '.env.example must not contain literal Google API keys');
    assert.ok(!/sk-[0-9A-Za-z]{20,}/.test(envExample), '.env.example must not contain literal secret keys');

    const forbiddenClientSecrets = [
      'VITE_GEMINI_API_KEY',
      'VITE_FIREBASE_SERVICE_ACCOUNT',
      'VITE_CASHFREE_SECRET_KEY',
      'VITE_UPI_GATEWAY_SECRET',
      'VITE_BIOMETRIC_BRIDGE_SECRET',
      'VITE_UPSTASH_REDIS_REST_TOKEN',
    ];
    const walkFiles = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const results: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'server' || entry.name === 'node_modules') continue;
          results.push(...walkFiles(full));
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          if (entry.name.endsWith('.test.ts')) continue;
          results.push(full);
        }
      }
      return results;
    };

    for (const file of walkFiles(path.resolve(process.cwd(), 'src'))) {
      const content = fs.readFileSync(file, 'utf8');
      for (const secretName of forbiddenClientSecrets) {
        assert.ok(
          !content.includes(secretName),
          `Client file ${file} must never reference ${secretName}`,
        );
      }
    }
  });
});
