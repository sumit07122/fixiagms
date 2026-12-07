import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeBackoffDelayMs,
  fetchWithRetry,
  installApiFetchInterceptor,
  parseRetryAfterSeconds,
} from './networkRetry.js';

describe('Stage 8 — Network Retry & Exponential Backoff', () => {
  it('computes bounded exponential backoff and respects Retry-After headers', () => {
    const d0 = computeBackoffDelayMs(0, 300, 3000, 0, null, () => 0.5);
    const d1 = computeBackoffDelayMs(1, 300, 3000, 0, null, () => 0.5);
    const d2 = computeBackoffDelayMs(2, 300, 3000, 0, null, () => 0.5);
    const dCap = computeBackoffDelayMs(8, 300, 3000, 0, null, () => 0.5);
    const dRetryAfter = computeBackoffDelayMs(0, 300, 5000, 0, 2, () => 0.5);

    assert.equal(d0, 300);
    assert.equal(d1, 600);
    assert.equal(d2, 1200);
    assert.equal(dCap, 3000);
    assert.equal(dRetryAfter, 2000);
    assert.equal(parseRetryAfterSeconds('3'), 3);
    assert.equal(parseRetryAfterSeconds('invalid'), null);
  });

  it('retries GET requests on transient 503 and 429 responses and succeeds', async () => {
    let calls = 0;
    const delays: number[] = [];

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({ error: 'temporary' }), { status: 503 });
      }
      if (calls === 2) {
        return new Response(JSON.stringify({ error: 'throttled' }), {
          status: 429,
          headers: { 'Retry-After': '1' },
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const res = await fetchWithRetry('/api/health', { method: 'GET' }, {
      fetchImpl: mockFetch,
      maxRetries: 2,
      baseDelayMs: 200,
      maxDelayMs: 2000,
      random: () => 0.5,
      sleep: async (ms) => {
        delays.push(ms);
      },
    });

    assert.equal(res.status, 200);
    assert.equal(calls, 3);
    assert.deepEqual(delays, [200, 1000]);
  });

  it('does NOT auto-retry non-idempotent POST requests unless retryUnsafeMethods is true', async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: 'gateway timeout' }), { status: 504 });
    };

    const res = await fetchWithRetry(
      '/api/member-payments/upi/verify-utr',
      { method: 'POST', body: '{}' },
      {
        fetchImpl: mockFetch,
        maxRetries: 2,
        sleep: async () => {},
      },
    );

    assert.equal(res.status, 504);
    assert.equal(calls, 1);
  });

  it('retries GET on transient network failure and aborts immediately on AbortError', async () => {
    let calls = 0;
    const recoveringFetch: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const res = await fetchWithRetry('/api/health', { method: 'GET' }, {
      fetchImpl: recoveringFetch,
      maxRetries: 2,
      sleep: async () => {},
    });
    assert.equal(res.status, 200);
    assert.equal(calls, 2);

    let abortCalls = 0;
    const abortingFetch: typeof fetch = async () => {
      abortCalls += 1;
      throw new DOMException('Aborted', 'AbortError');
    };

    await assert.rejects(
      () =>
        fetchWithRetry('/api/health', { method: 'GET' }, {
          fetchImpl: abortingFetch,
          maxRetries: 2,
          sleep: async () => {},
        }),
      { name: 'AbortError' },
    );
    assert.equal(abortCalls, 1);
  });

  it('handles getter-only window.fetch descriptors safely without throwing', async () => {
    const seenHeaders: string[] = [];
    const baseFetch: typeof fetch = async (_input, init) => {
      const h = new Headers(init?.headers);
      seenHeaders.push(h.get('X-Firebase-AppCheck') ?? '');
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    // Case 1: Configurable getter-only property (like browser / sandbox proxies)
    const configurableWin: { fetch?: typeof fetch; location?: { origin?: string } } = {
      location: { origin: 'https://gms.fixia.in' },
    };
    Object.defineProperty(configurableWin, 'fetch', {
      get: () => baseFetch,
      configurable: true,
      enumerable: true,
    });
    const installedConfigurable = installApiFetchInterceptor(
      async () => 'appcheck-tok-123',
      configurableWin,
    );
    assert.equal(installedConfigurable, true);
    await configurableWin.fetch!('/api/health');
    assert.deepEqual(seenHeaders, ['appcheck-tok-123']);

    // Case 2: Non-configurable getter-only property (frozen host window)
    const frozenWin: { fetch?: typeof fetch; location?: { origin?: string } } = {
      location: { origin: 'https://gms.fixia.in' },
    };
    Object.defineProperty(frozenWin, 'fetch', {
      get: () => baseFetch,
      configurable: false,
      enumerable: true,
    });
    const installedFrozen = installApiFetchInterceptor(
      async () => 'appcheck-tok-123',
      frozenWin,
    );
    assert.equal(installedFrozen, false);
  });
});
