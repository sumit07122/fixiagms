import * as Sentry from '@sentry/react';

export interface ObservabilityUserContext {
  uid: string;
  role?: string | null;
  tenantId?: string | null;
}

const REDACTED_HEADER_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-firebase-appcheck',
  'x-biometric-secret',
  'x-api-key',
]);

let clientObservabilityInitialized = false;

export function isClientSentryEnabled(): boolean {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  return Boolean(dsn && /^https?:\/\//i.test(dsn));
}

export function initClientObservability(): boolean {
  if (clientObservabilityInitialized) return isClientSentryEnabled();
  clientObservabilityInitialized = true;

  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn || !/^https?:\/\//i.test(dsn)) {
    return false;
  }

  const rawRate = Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? '0.1');
  const tracesSampleRate =
    Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 1 ? rawRate : 0.1;

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    release: `fixia-gymos@${import.meta.env.VITE_APP_VERSION || '0.1.0'}`,
    tracesSampleRate,
    beforeSend(event) {
      if (event.request?.headers) {
        const cleanedHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(event.request.headers)) {
          cleanedHeaders[k] = REDACTED_HEADER_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : String(v);
        }
        event.request.headers = cleanedHeaders;
      }
      if (event.user) {
        // Keep only non-PII opaque identifier & workspace role context
        event.user = {
          id: event.user.id,
        };
      }
      return event;
    },
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', (event) => {
      const reason =
        event.reason instanceof Error
          ? event.reason
          : new Error(typeof event.reason === 'string' ? event.reason : 'Unhandled promise rejection');
      captureClientException(reason, { source: 'unhandledrejection' });
    });
  }

  return true;
}

export function setObservabilityUserContext(ctx: ObservabilityUserContext | null): void {
  if (!isClientSentryEnabled()) return;
  if (!ctx) {
    Sentry.setUser(null);
    Sentry.setTag('workspace_role', 'anonymous');
    Sentry.setTag('tenant_id', 'none');
    return;
  }
  Sentry.setUser({ id: ctx.uid });
  if (ctx.role) {
    Sentry.setTag('workspace_role', ctx.role);
  }
  Sentry.setTag('tenant_id', ctx.tenantId || 'none');
}

export function addClientBreadcrumb(
  category: string,
  message: string,
  data?: Record<string, string | number | boolean | null | undefined>,
  level: 'info' | 'warning' | 'error' = 'info',
): void {
  if (!isClientSentryEnabled()) return;
  Sentry.addBreadcrumb({
    category,
    message,
    data,
    level,
  });
}

export function captureClientException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  const err = error instanceof Error ? error : new Error(String(error));
  if (isClientSentryEnabled()) {
    Sentry.withScope((scope) => {
      if (context) {
        for (const [key, value] of Object.entries(context)) {
          if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            scope.setTag(key, String(value));
          } else if (value !== undefined) {
            scope.setExtra(key, value);
          }
        }
      }
      Sentry.captureException(err);
    });
  }
}
