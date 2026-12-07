import type { RouteContext, RouteResult } from './routes/billingRoutes.js';

export function extractInspectSessionId(
  headerOrCtx?: string | string[] | Pick<RouteContext, 'inspectSessionId'>,
): string | null {
  const raw =
    typeof headerOrCtx === 'object' && headerOrCtx !== null && !Array.isArray(headerOrCtx)
      ? headerOrCtx.inspectSessionId
      : headerOrCtx;

  if (Array.isArray(raw)) {
    const first = raw[0]?.trim();
    return first ? first.slice(0, 128) : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed ? trimmed.slice(0, 128) : null;
  }
  return null;
}

/**
 * Blocks mutating routes whenever the request carries an active Super Admin
 * inspect session header (`X-Inspect-Session-Id`). Inspect mode is strictly
 * read & assist only across client and server.
 */
export function assertNotInspectReadOnly(
  ctx?: Pick<RouteContext, 'inspectSessionId'>,
): RouteResult | null {
  const sessionId = extractInspectSessionId(ctx);
  if (!sessionId) return null;
  return {
    status: 403,
    body: {
      error:
        'Super Admin Inspect Mode is read & assist only. Exit inspection before modifying gym data.',
      code: 'INSPECT_READ_ONLY',
      inspectSessionId: sessionId,
    },
  };
}
