import crypto from 'node:crypto';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { getAdminDb } from './firebaseAdmin.js';

export type RateLimitBackend = 'upstash' | 'firestore' | 'custom' | 'degraded_bypass';

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
  resetAtMs: number;
  backend: RateLimitBackend;
  degraded?: boolean;
}

export interface DistributedRateLimitStore {
  increment(
    key: string,
    windowMs: number,
    nowMs: number,
  ): Promise<{ count: number; resetAtMs: number; backend: RateLimitBackend }>;
}

export interface RateLimitPolicy {
  scope: string;
  limitPerUser?: number;
  limitPerIp?: number;
  windowMs: number;
}

export const RATE_LIMIT_POLICIES = {
  apiGlobal: {
    scope: 'api_global',
    limitPerIp: 120,
    windowMs: 60_000,
  },
  utrSubmit: {
    scope: 'utr_submit',
    limitPerUser: 10,
    limitPerIp: 20,
    windowMs: 10 * 60_000,
  },
  claimCode: {
    scope: 'claim_code',
    limitPerUser: 5,
    limitPerIp: 15,
    windowMs: 10 * 60_000,
  },
  leadCapture: {
    scope: 'lead_capture',
    limitPerIp: 10,
    windowMs: 60 * 60_000,
  },
  aiGenerate: {
    scope: 'ai_generate',
    limitPerUser: 10,
    limitPerIp: 20,
    windowMs: 10 * 60_000,
  },
  authAdjacent: {
    scope: 'auth_adjacent',
    limitPerUser: 15,
    limitPerIp: 30,
    windowMs: 10 * 60_000,
  },
  biometricCheckin: {
    scope: 'biometric_checkin',
    limitPerIp: 60,
    windowMs: 60_000,
  },
  sensitiveMutation: {
    scope: 'sensitive_mutation',
    limitPerUser: 60,
    limitPerIp: 120,
    windowMs: 60_000,
  },
} as const satisfies Record<string, RateLimitPolicy>;

/**
 * Hashes arbitrary IP / identifier values into a fixed-length Firestore & Redis-safe key
 * so user-controlled headers (like X-Forwarded-For or IPv6 colons) can never inject paths.
 */
export function buildSafeRateLimitKey(scope: string, dimension: 'uid' | 'ip', rawValue: string): string {
  const cleanScope = scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const normalized = rawValue.trim().toLowerCase() || 'unknown';
  const digest = crypto.createHash('sha256').update(`${cleanScope}:${dimension}:${normalized}`).digest('hex').slice(0, 32);
  return `rl_${cleanScope}_${dimension}_${digest}`;
}

export function normalizeClientIp(rawIp: string | string[] | undefined): string {
  if (Array.isArray(rawIp)) {
    return rawIp[0]?.trim() || 'unknown';
  }
  if (typeof rawIp === 'string' && rawIp.trim()) {
    return rawIp.split(',')[0]?.trim() || 'unknown';
  }
  return 'unknown';
}

export interface UpstashConfig {
  url: string;
  token: string;
  fetchFn?: typeof fetch;
}

export function getUpstashConfig(): UpstashConfig | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

/**
 * Shared serverless rate-limit store backed by Upstash Redis REST API.
 * Uses an atomic pipeline (INCR + PTTL) and sets PEXPIRE on new windows.
 */
export function createUpstashRateLimitStore(config: UpstashConfig): DistributedRateLimitStore {
  const fetchImpl = config.fetchFn ?? fetch;

  return {
    async increment(key: string, windowMs: number, nowMs: number) {
      const pipelineRes = await fetchImpl(`${config.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['PTTL', key],
        ]),
      });

      if (!pipelineRes.ok) {
        throw new Error(`Upstash Redis REST error: HTTP ${pipelineRes.status}`);
      }

      const payload = (await pipelineRes.json()) as Array<{ result?: number; error?: string }>;
      const count = Number(payload[0]?.result ?? 1);
      let pttl = Number(payload[1]?.result ?? -1);

      if (count === 1 || pttl < 0) {
        await fetchImpl(`${config.url}/pipeline`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify([['PEXPIRE', key, String(windowMs)]]),
        });
        pttl = windowMs;
      }

      return {
        count,
        resetAtMs: nowMs + Math.max(1000, pttl),
        backend: 'upstash' as const,
      };
    },
  };
}

/**
 * Shared serverless rate-limit store backed by Cloud Firestore atomic transactions
 * with an `expiresAt` Timestamp field suitable for a Firestore TTL policy on `rateLimits`.
 */
export function createFirestoreRateLimitStore(db: Firestore): DistributedRateLimitStore {
  return {
    async increment(key: string, windowMs: number, nowMs: number) {
      const docRef = db.collection('rateLimits').doc(key);
      const outcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const existing = snap.exists
          ? (snap.data() as { count?: number; windowStartMs?: number; resetAtMs?: number })
          : null;

        if (!existing || typeof existing.resetAtMs !== 'number' || nowMs >= existing.resetAtMs) {
          const resetAtMs = nowMs + windowMs;
          tx.set(docRef, {
            key,
            count: 1,
            windowStartMs: nowMs,
            resetAtMs,
            expiresAt: Timestamp.fromMillis(resetAtMs),
          });
          return { count: 1, resetAtMs };
        }

        const nextCount = Number(existing.count ?? 0) + 1;
        tx.set(docRef, {
          key,
          count: nextCount,
          windowStartMs: existing.windowStartMs ?? nowMs,
          resetAtMs: existing.resetAtMs,
          expiresAt: Timestamp.fromMillis(existing.resetAtMs),
        });
        return { count: nextCount, resetAtMs: existing.resetAtMs };
      });

      return {
        count: outcome.count,
        resetAtMs: outcome.resetAtMs,
        backend: 'firestore' as const,
      };
    },
  };
}

let warnedDegraded = false;

function isAdminCredentialUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('Could not load the default credentials') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Unable to detect a Project Id') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('ECONNREFUSED')
  );
}

export interface EnforceRateLimitOptions {
  policy: RateLimitPolicy;
  userId?: string | null;
  ip?: string | null;
  db?: Firestore;
  store?: DistributedRateLimitStore;
  nowMs?: number;
}

/**
 * Enforces distributed serverless rate limits across both user (`uid`) and client IP (`ip`).
 * Uses zero in-memory storage: selects injected store -> Upstash Redis REST -> Firestore TTL counters.
 */
export async function enforceRateLimit(
  options: EnforceRateLimitOptions,
): Promise<RateLimitCheckResult> {
  const nowMs = options.nowMs ?? Date.now();
  const { policy } = options;

  let activeStore: DistributedRateLimitStore;
  if (options.store) {
    activeStore = options.store;
  } else if (!options.db) {
    const upstash = getUpstashConfig();
    if (upstash) {
      activeStore = createUpstashRateLimitStore(upstash);
    } else {
      const hasAdminCreds = Boolean(
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
          process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim(),
      );
      if (!hasAdminCreds && process.env.RATE_LIMIT_FAIL_CLOSED !== 'true') {
        if (!warnedDegraded) {
          warnedDegraded = true;
          console.warn(
            'Distributed rate-limit store unavailable in current preview/test environment; configure FIREBASE_SERVICE_ACCOUNT_JSON or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN for production enforcement.',
          );
        }
        const fallbackLimit = policy.limitPerIp ?? policy.limitPerUser ?? 60;
        return {
          allowed: true,
          limit: fallbackLimit,
          remaining: fallbackLimit,
          retryAfterSec: 0,
          resetAtMs: nowMs + policy.windowMs,
          backend: 'degraded_bypass',
          degraded: true,
        };
      }
      activeStore = createFirestoreRateLimitStore(getAdminDb());
    }
  } else {
    activeStore = createFirestoreRateLimitStore(options.db);
  }

  const checks: Array<{ key: string; limit: number }> = [];
  if (policy.limitPerUser && options.userId && options.userId.trim()) {
    checks.push({
      key: buildSafeRateLimitKey(policy.scope, 'uid', options.userId),
      limit: policy.limitPerUser,
    });
  }
  if (policy.limitPerIp && options.ip && options.ip.trim()) {
    checks.push({
      key: buildSafeRateLimitKey(policy.scope, 'ip', options.ip),
      limit: policy.limitPerIp,
    });
  }

  if (checks.length === 0) {
    return {
      allowed: true,
      limit: policy.limitPerIp ?? policy.limitPerUser ?? 100,
      remaining: policy.limitPerIp ?? policy.limitPerUser ?? 100,
      retryAfterSec: 0,
      resetAtMs: nowMs + policy.windowMs,
      backend: 'firestore',
    };
  }

  try {
    let worstResult: RateLimitCheckResult | null = null;

    for (const check of checks) {
      const { count, resetAtMs, backend } = await activeStore.increment(
        check.key,
        policy.windowMs,
        nowMs,
      );
      const allowed = count <= check.limit;
      const remaining = Math.max(0, check.limit - count);
      const retryAfterSec = allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

      const current: RateLimitCheckResult = {
        allowed,
        limit: check.limit,
        remaining,
        retryAfterSec,
        resetAtMs,
        backend,
      };

      if (!allowed) {
        return current;
      }
      if (!worstResult || current.remaining < worstResult.remaining) {
        worstResult = current;
      }
    }

    return worstResult!;
  } catch (err) {
    const failClosed = process.env.RATE_LIMIT_FAIL_CLOSED === 'true';
    if (failClosed || !isAdminCredentialUnavailableError(err)) {
      throw err;
    }

    if (!warnedDegraded) {
      warnedDegraded = true;
      console.warn(
        'Distributed rate-limit store unavailable in current preview/test environment; configure FIREBASE_SERVICE_ACCOUNT_JSON or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN for production enforcement.',
      );
    }

    const fallbackLimit = policy.limitPerIp ?? policy.limitPerUser ?? 60;
    return {
      allowed: true,
      limit: fallbackLimit,
      remaining: fallbackLimit,
      retryAfterSec: 0,
      resetAtMs: nowMs + policy.windowMs,
      backend: 'degraded_bypass',
      degraded: true,
    };
  }
}

export function buildRateLimitExceededResponse(
  rate: RateLimitCheckResult,
  messagePrefix = 'Too many requests',
): { status: number; headers: Record<string, string>; body: { error: string } } {
  const retryAfter = Math.max(1, rate.retryAfterSec);
  return {
    status: 429,
    headers: {
      'Retry-After': String(retryAfter),
    },
    body: {
      error: `${messagePrefix}. Please retry in ${retryAfter}s.`,
    },
  };
}
