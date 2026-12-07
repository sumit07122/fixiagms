export interface ObservabilityUserContext {
  uid: string;
  role?: string | null;
  tenantId?: string | null;
}

let clientObservabilityInitialized = false;

export function isClientSentryEnabled(): boolean {
  return false;
}

export function initClientObservability(): boolean {
  if (clientObservabilityInitialized) return false;
  clientObservabilityInitialized = true;
  return false;
}

export function setObservabilityUserContext(_ctx: ObservabilityUserContext | null): void {
  // No-op lightweight observability stub (Sentry SDK intentionally omitted).
}

export function addClientBreadcrumb(
  _category: string,
  _message: string,
  _data?: Record<string, string | number | boolean | null | undefined>,
  _level: 'info' | 'warning' | 'error' = 'info',
): void {
  // No-op lightweight breadcrumb stub.
}

export function captureClientException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  if (import.meta.env?.DEV) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error('[Fixia GMS Client Exception]', err.message, context ?? {});
  }
}
