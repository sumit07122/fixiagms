import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRateLimitExceededResponse,
  buildSafeRateLimitKey,
  createFirestoreRateLimitStore,
  createUpstashRateLimitStore,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type RateLimitPolicy,
} from './rateLimit';

function createMockFirestoreForRateLimits() {
  const store: Record<string, Record<string, unknown>> = {};
  const db: any = {
    collection: (col: string) => ({
      doc: (id: string) => ({
        id,
        path: `${col}/${id}`,
      }),
    }),
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: { path: string; id: string }) => ({
          exists: Boolean(store[ref.path]),
          id: ref.id,
          data: () => (store[ref.path] ? { ...store[ref.path] } : undefined),
        }),
        set: (ref: { path: string }, data: Record<string, unknown>) => {
          store[ref.path] = { ...data };
        },
      };
      return fn(tx);
    },
  };
  return { db, store };
}

describe('distributed serverless rateLimit', () => {
  it('builds Firestore/Redis-safe hashed keys that prevent path injection from raw IPs', () => {
    const key = buildSafeRateLimitKey('utr_submit', 'ip', '::ffff:192.168.1.1/../../admin');
    assert.match(key, /^rl_utr_submit_ip_[a-f0-9]{32}$/);
    assert.equal(key.includes('/'), false);
    assert.equal(key.includes(':'), false);
  });

  it('enforces dual per-user AND per-IP limits via Firestore transactional TTL counters and resets on window expiry', async () => {
    const { db, store } = createMockFirestoreForRateLimits();
    const policy: RateLimitPolicy = {
      scope: 'test_utr',
      limitPerUser: 2,
      limitPerIp: 3,
      windowMs: 60_000,
    };

    const t0 = 1_700_000_000_000;

    // 1st and 2nd calls for user_A pass
    const r1 = await enforceRateLimit({ policy, userId: 'user_A', ip: '203.0.113.10', db, nowMs: t0 });
    assert.equal(r1.allowed, true);
    assert.equal(r1.backend, 'firestore');

    const r2 = await enforceRateLimit({ policy, userId: 'user_A', ip: '203.0.113.10', db, nowMs: t0 + 1000 });
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    // 3rd call for user_A is blocked by per-user limit (2)
    const r3 = await enforceRateLimit({ policy, userId: 'user_A', ip: '203.0.113.10', db, nowMs: t0 + 2000 });
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSec >= 57 && r3.retryAfterSec <= 59);
    const http429 = buildRateLimitExceededResponse(r3, 'Too many UTR attempts');
    assert.equal(http429.status, 429);
    assert.equal(Number(http429.headers['Retry-After']), r3.retryAfterSec);

    // Verify expiresAt Timestamp is persisted for Firestore TTL policy
    const storedDocs = Object.values(store);
    assert.ok(storedDocs.length >= 2);
    assert.ok(storedDocs.every((doc) => Boolean(doc.expiresAt)));

    // Different user_B on same IP still works once (IP count becomes 3), then 4th on same IP is blocked by per-IP limit (3)!
    const r4 = await enforceRateLimit({ policy, userId: 'user_B', ip: '203.0.113.10', db, nowMs: t0 + 3000 });
    assert.equal(r4.allowed, true);

    const r5 = await enforceRateLimit({ policy, userId: 'user_C', ip: '203.0.113.10', db, nowMs: t0 + 4000 });
    assert.equal(r5.allowed, false);

    // After window rolls over (t0 + 61_000), user_A is allowed again
    const r6 = await enforceRateLimit({ policy, userId: 'user_A', ip: '203.0.113.10', db, nowMs: t0 + 61_000 });
    assert.equal(r6.allowed, true);
  });

  it('supports Upstash Redis REST pipeline (INCR + PTTL + PEXPIRE)', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    let counter = 0;

    const mockFetch = (async (url: string, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body || '[]'));
      calls.push({ url, body: parsedBody });
      if (parsedBody[0]?.[0] === 'INCR') {
        counter += 1;
        return {
          ok: true,
          status: 200,
          json: async () => [{ result: counter }, { result: counter === 1 ? -1 : 45_000 }],
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => [{ result: 1 }],
      } as Response;
    }) as typeof fetch;

    const store = createUpstashRateLimitStore({
      url: 'https://example.upstash.io',
      token: 'test-token',
      fetchFn: mockFetch,
    });

    const policy: RateLimitPolicy = {
      scope: 'upstash_claim',
      limitPerUser: 2,
      windowMs: 60_000,
    };

    const a1 = await enforceRateLimit({ policy, userId: 'u1', store, nowMs: 1_700_000_000_000 });
    assert.equal(a1.allowed, true);
    assert.equal(a1.backend, 'upstash');

    const a2 = await enforceRateLimit({ policy, userId: 'u1', store, nowMs: 1_700_000_005_000 });
    assert.equal(a2.allowed, true);

    const a3 = await enforceRateLimit({ policy, userId: 'u1', store, nowMs: 1_700_000_010_000 });
    assert.equal(a3.allowed, false);

    // PEXPIRE was invoked on the first window creation
    assert.ok(calls.some((c) => JSON.stringify(c.body).includes('PEXPIRE')));
  });

  it('exposes shared store policies for UTR, claim code, lead capture, AI, and global API', () => {
    const { db } = createMockFirestoreForRateLimits();
    const fsStore = createFirestoreRateLimitStore(db);
    assert.equal(typeof fsStore.increment, 'function');
    assert.ok(RATE_LIMIT_POLICIES.utrSubmit.limitPerUser > 0);
    assert.ok(RATE_LIMIT_POLICIES.utrSubmit.limitPerIp > 0);
    assert.ok(RATE_LIMIT_POLICIES.claimCode.limitPerUser > 0);
    assert.ok(RATE_LIMIT_POLICIES.claimCode.limitPerIp > 0);
    assert.ok(RATE_LIMIT_POLICIES.aiGenerate.limitPerUser > 0);
    assert.ok(RATE_LIMIT_POLICIES.aiGenerate.limitPerIp > 0);
    assert.ok(RATE_LIMIT_POLICIES.leadCapture.limitPerIp > 0);
  });
});
