import crypto from 'node:crypto';
import * as Sentry from '@sentry/node';
import { createGeminiClient } from './aiHandler.js';
import { getFirebaseConfig } from './firebaseAdmin.js';
import { isAppCheckEnforced } from './appCheck.js';

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_PATTERN =
  /(authorization|cookie|secret|token|password|api[_-]?key|service[_-]?account|private[_-]?key|utr[_-]?secret)/i;

let serverSentryInitialized = false;
const SERVER_BOOT_TIME_MS = Date.now();

function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 3) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length > 500) {
      return `${value.slice(0, 500)}…`;
    }
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeLogValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function isServerSentryConfigured(): boolean {
  const dsn = process.env.SENTRY_DSN?.trim();
  return Boolean(dsn && /^https?:\/\//i.test(dsn));
}

export function initServerObservability(): boolean {
  if (serverSentryInitialized) return isServerSentryConfigured();
  serverSentryInitialized = true;

  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || !/^https?:\/\//i.test(dsn)) {
    return false;
  }

  const rawSampleRate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? '0.1');
  const tracesSampleRate =
    Number.isFinite(rawSampleRate) && rawSampleRate >= 0 && rawSampleRate <= 1
      ? rawSampleRate
      : 0.1;

  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: `fixia-gymos@${process.env.npm_package_version || '0.1.0'}`,
    tracesSampleRate,
    beforeSend(event) {
      if (event.request?.headers) {
        const cleaned: Record<string, string> = {};
        for (const [k, v] of Object.entries(event.request.headers)) {
          cleaned[k] = SENSITIVE_KEY_PATTERN.test(k) ? '[REDACTED]' : String(v);
        }
        event.request.headers = cleaned;
      }
      return event;
    },
  });

  return true;
}

export function writeStructuredLog(
  level: LogLevel,
  event: string,
  fields?: Record<string, unknown>,
): void {
  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    service: 'fixia-gymos-api',
    event,
    ...(fields ? (sanitizeLogValue(fields) as Record<string, unknown>) : {}),
  };

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function logInfo(event: string, fields?: Record<string, unknown>): void {
  writeStructuredLog('info', event, fields);
}

export function logWarn(event: string, fields?: Record<string, unknown>): void {
  writeStructuredLog('warn', event, fields);
}

export function logError(event: string, fields?: Record<string, unknown>): void {
  writeStructuredLog('error', event, fields);
}

export function sanitizeRequestId(candidate?: string | string[] | null): string {
  const raw = Array.isArray(candidate) ? candidate[0] : candidate;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
    if (cleaned.length >= 8) {
      return cleaned;
    }
  }
  return crypto.randomUUID();
}

export function hashClientIpForLog(ip?: string | null): string {
  const clean = (ip ?? '').trim();
  if (!clean || clean === 'unknown') return 'unknown';
  return crypto.createHash('sha256').update(clean).digest('hex').slice(0, 12);
}

export function logApiRequest(params: {
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  ip?: string;
}): void {
  const level: LogLevel =
    params.status >= 500 ? 'error' : params.status >= 400 ? 'warn' : 'info';
  writeStructuredLog(level, 'api_request', {
    requestId: params.requestId,
    method: params.method,
    path: params.path,
    status: params.status,
    durationMs: Math.max(0, Math.round(params.durationMs)),
    ipHash: hashClientIpForLog(params.ip),
  });
}

export function captureServerException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  const err = error instanceof Error ? error : new Error(String(error));
  logError('server_exception', {
    message: err.message,
    name: err.name,
    ...(context ?? {}),
  });

  if (isServerSentryConfigured()) {
    Sentry.withScope((scope) => {
      if (context) {
        const sanitized = sanitizeLogValue(context) as Record<string, unknown>;
        for (const [k, v] of Object.entries(sanitized)) {
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            scope.setTag(k, String(v));
          } else {
            scope.setExtra(k, v);
          }
        }
      }
      Sentry.captureException(err);
    });
  }
}

export interface HealthCheckPayload {
  ok: boolean;
  brand: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  aiConfigured: boolean;
  checks: {
    firebaseConfig: boolean;
    geminiAi: boolean;
    rateLimitBackend: 'upstash' | 'firestore';
    sentryServer: boolean;
    appCheckEnforced: boolean;
    corsAllowListConfigured: boolean;
  };
}

export function buildHealthPayload(): HealthCheckPayload {
  let firebaseConfigOk = false;
  try {
    const cfg = getFirebaseConfig();
    firebaseConfigOk = Boolean(cfg.projectId && cfg.firestoreDatabaseId);
  } catch {
    firebaseConfigOk = false;
  }

  const aiConfigured = Boolean(createGeminiClient());
  const upstashConfigured = Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
  );

  return {
    ok: firebaseConfigOk,
    brand: 'Fixia GMS',
    version: process.env.npm_package_version || '0.1.0',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - SERVER_BOOT_TIME_MS) / 1000)),
    aiConfigured,
    checks: {
      firebaseConfig: firebaseConfigOk,
      geminiAi: aiConfigured,
      rateLimitBackend: upstashConfigured ? 'upstash' : 'firestore',
      sentryServer: isServerSentryConfigured(),
      appCheckEnforced: isAppCheckEnforced(),
      corsAllowListConfigured: Boolean(
        process.env.CORS_ALLOWED_ORIGINS?.trim() ||
          process.env.PUBLIC_APP_URL?.trim() ||
          process.env.APP_URL?.trim(),
      ),
    },
  };
}
