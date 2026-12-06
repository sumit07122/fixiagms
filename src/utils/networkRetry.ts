import { addClientBreadcrumb } from '../lib/observability';

export interface FetchRetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryOnStatuses?: number[];
  /**
   * By default, only safe/idempotent methods (GET, HEAD, OPTIONS) are automatically retried
   * so financial POST mutations cannot accidentally double-submit. Pass `true` only when the
   * caller guarantees idempotency.
   */
  retryUnsafeMethods?: boolean;
  sleep?: (ms: number) => Promise<void>;
  fetchImpl?: typeof fetch;
  random?: () => number;
}

const DEFAULT_RETRY_STATUSES = [408, 429, 502, 503, 504];
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function parseRetryAfterSeconds(headerValue: string | null | undefined): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.min(60, Math.ceil(numeric));
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
    return Math.max(0, Math.min(60, diffSec));
  }
  return null;
}

export function computeBackoffDelayMs(
  attempt: number,
  baseDelayMs: number = 350,
  maxDelayMs: number = 4000,
  jitterFactor: number = 0.2,
  retryAfterSec?: number | null,
  random: () => number = Math.random,
): number {
  if (typeof retryAfterSec === 'number' && Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.min(maxDelayMs, Math.round(retryAfterSec * 1000));
  }
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const exp = Math.min(maxDelayMs, baseDelayMs * 2 ** safeAttempt);
  const clampedJitter = Math.max(0, Math.min(0.5, jitterFactor));
  const offset = (random() * 2 - 1) * exp * clampedJitter;
  return Math.max(50, Math.min(maxDelayMs, Math.round(exp + offset)));
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: FetchRetryOptions = {},
): Promise<Response> {
  const maxRetries = Math.max(0, options.maxRetries ?? 2);
  const baseDelayMs = options.baseDelayMs ?? 350;
  const maxDelayMs = options.maxDelayMs ?? 4000;
  const retryStatuses = new Set(options.retryOnStatuses ?? DEFAULT_RETRY_STATUSES);
  const sleep = options.sleep ?? defaultSleep;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const random = options.random ?? Math.random;

  const method = (
    init?.method ??
    (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
  ).toUpperCase();

  const canRetryMethod = SAFE_HTTP_METHODS.has(method) || options.retryUnsafeMethods === true;
  const totalAttempts = canRetryMethod ? maxRetries + 1 : 1;

  let lastError: unknown;

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    try {
      const response = await fetchImpl(input, init);
      const isLastAttempt = attempt >= totalAttempts - 1;
      if (!retryStatuses.has(response.status) || isLastAttempt) {
        return response;
      }

      const retryAfterSec = parseRetryAfterSeconds(response.headers?.get?.('Retry-After'));
      const delayMs = computeBackoffDelayMs(
        attempt,
        baseDelayMs,
        maxDelayMs,
        0.2,
        retryAfterSec,
        random,
      );
      await sleep(delayMs);
    } catch (err) {
      lastError = err;
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const isLastAttempt = attempt >= totalAttempts - 1;
      if (isAbort || isLastAttempt) {
        throw err;
      }
      const delayMs = computeBackoffDelayMs(attempt, baseDelayMs, maxDelayMs, 0.2, null, random);
      await sleep(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed after retries.');
}

let apiInterceptorInstalled = false;
let registeredAppCheckProvider: () => Promise<string | null> = async () => null;

function createWrappedApiFetch(
  nativeFetch: typeof fetch,
  getAppCheckToken: () => Promise<string | null>,
  getOrigin: () => string | undefined,
): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const origin = getOrigin();
    const isSameOriginApi =
      rawUrl.startsWith('/api/') ||
      (Boolean(origin) && rawUrl.startsWith(`${origin}/api/`));

    if (!isSameOriginApi) {
      return nativeFetch(input, init);
    }

    const headers = new Headers(
      init?.headers ?? (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined),
    );

    if (!headers.has('X-Firebase-AppCheck')) {
      try {
        const appCheckToken = await getAppCheckToken();
        if (appCheckToken) {
          headers.set('X-Firebase-AppCheck', appCheckToken);
        }
      } catch {
        // Never block requests if App Check token retrieval fails in preview/offline mode
      }
    }

    const skipRetry = headers.get('X-No-Retry') === '1';
    headers.delete('X-No-Retry');

    const method = (
      init?.method ??
      (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')
    ).toUpperCase();

    const nextInit: RequestInit = {
      ...init,
      headers,
    };

    try {
      const response = skipRetry
        ? await nativeFetch(input, nextInit)
        : await fetchWithRetry(input, nextInit, {
            fetchImpl: nativeFetch,
            maxRetries: 2,
            baseDelayMs: 350,
            maxDelayMs: 3000,
          });

      if (response.status >= 500) {
        addClientBreadcrumb(
          'http',
          `${method} ${rawUrl} -> ${response.status}`,
          { status: response.status, method },
          'error',
        );
      }
      return response;
    } catch (error) {
      addClientBreadcrumb(
        'http',
        `${method} ${rawUrl} network error`,
        { method },
        'warning',
      );
      throw error;
    }
  };
}

/**
 * Direct helper for same-origin `/api/*` requests with App Check token injection and safe GET retry.
 * Works even in sandboxed environments where `window.fetch` is a read-only getter.
 */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const baseFetch = globalThis.fetch.bind(globalThis);
  const wrapped = createWrappedApiFetch(
    baseFetch,
    registeredAppCheckProvider,
    () => (typeof window !== 'undefined' ? window.location?.origin : undefined),
  );
  return wrapped(input, init);
}

/**
 * Safely wraps `targetGlobal.fetch` for same-origin `/api/*` requests so every portal call
 * automatically receives Firebase App Check tokens (when configured), exponential-backoff
 * retries for safe GET reads on transient 5xx/network hiccups, and Sentry breadcrumbs.
 * Handles getter-only or non-configurable `window.fetch` descriptors gracefully without throwing.
 */
export function installApiFetchInterceptor(
  getAppCheckToken: () => Promise<string | null>,
  targetGlobal?: { fetch?: typeof fetch; location?: { origin?: string } },
): boolean {
  registeredAppCheckProvider = getAppCheckToken;

  const target = targetGlobal ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target || typeof target.fetch !== 'function') {
    return false;
  }
  if (!targetGlobal && apiInterceptorInstalled) {
    return true;
  }

  const nativeFetch = target.fetch.bind(target);
  const wrappedFetch = createWrappedApiFetch(
    nativeFetch,
    getAppCheckToken,
    () => target.location?.origin,
  );

  try {
    const descriptor = Object.getOwnPropertyDescriptor(target, 'fetch');
    if (descriptor && descriptor.writable === true) {
      target.fetch = wrappedFetch;
    } else if (!descriptor || descriptor.configurable === true) {
      Object.defineProperty(target, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
        enumerable: descriptor?.enumerable ?? true,
      });
    } else {
      // Non-configurable getter-only fetch (frozen sandbox host) — keep native fetch safely
      return false;
    }

    if (!targetGlobal) {
      apiInterceptorInstalled = true;
    }
    return true;
  } catch {
    // Never crash application boot if host environment forbids overriding window.fetch
    return false;
  }
}
