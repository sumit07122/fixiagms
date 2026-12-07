import crypto from 'node:crypto';

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  exp: number;
  iat: number;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: CertCache | null = null;

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const json = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAtMs > now) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public signing certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSeconds = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;

  certCache = {
    certs,
    expiresAtMs: now + ttlSeconds * 1000,
  };
  return certs;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) using Google's
 * public X.509 certificates. Requires zero IAM permissions or service account keys.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string,
  customCerts?: Record<string, string>,
): Promise<VerifiedFirebaseToken> {
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (!header || !payload) {
    throw new Error('Invalid authentication token encoding.');
  }
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Authentication token issued-at timestamp is invalid.');
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error('Authentication token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error('Authentication token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Authentication token subject is missing.');
  }

  const certs = customCerts ?? (await fetchFirebasePublicCerts());
  const publicCert = certs[header.kid];
  if (!publicCert) {
    throw new Error('Unknown signing key on authentication token.');
  }

  const signature = Buffer.from(
    signatureB64.replace(/-/g, '+').replace(/_/g, '/'),
    'base64',
  );
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(publicCert, signature)) {
    throw new Error('Authentication token signature verification failed.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: payload.email_verified === true,
    exp: payload.exp,
    iat: payload.iat,
  };
}

export function extractBearerToken(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw) return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}

/**
 * Constant-time hex HMAC-SHA256 verification for micro-gateway webhooks and signed tokens.
 */
export function verifyHmacSha256Hex(
  payload: string,
  expectedSignature: string,
  secret: string,
): boolean {
  if (!payload || !expectedSignature || !secret) {
    return false;
  }
  const computed = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedSignature.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Constant-time HMAC-SHA256 verification for Cashfree PG webhooks
 * (`base64(hmac_sha256(timestamp + rawBody, secret))`).
 */
export function verifyCashfreeWebhookSignature(
  timestamp: string,
  rawBody: string,
  signatureBase64: string,
  secret: string,
): boolean {
  if (!timestamp || !rawBody || !signatureBase64 || !secret) {
    return false;
  }
  const computed = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}${rawBody}`)
    .digest('base64');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(signatureBase64.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * In-memory sliding window rate limiter keyed by user UID or IP.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs: number = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSec };
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSec: 0 };
  }
}

export function readFirestoreRestString(
  fields: Record<string, { stringValue?: string }> | undefined,
  key: string,
): string | null {
  const val = fields?.[key]?.stringValue;
  return typeof val === 'string' ? val : null;
}

export function readFirestoreRestNumber(
  fields: Record<string, { integerValue?: string; doubleValue?: number }> | undefined,
  key: string,
): number | null {
  const field = fields?.[key];
  if (!field) return null;
  if (typeof field.doubleValue === 'number') return field.doubleValue;
  if (typeof field.integerValue === 'string') {
    const parsed = Number(field.integerValue);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function readFirestoreRestTimestamp(
  fields: Record<string, { timestampValue?: string; stringValue?: string }> | undefined,
  key: string,
): string | null {
  const field = fields?.[key];
  if (!field) return null;
  return field.timestampValue ?? field.stringValue ?? null;
}

/**
 * Constant-time comparison of shared secrets (such as hardware biometric bridge headers)
 * by comparing SHA-256 digests with crypto.timingSafeEqual so neither length nor byte
 * prefixes leak via timing side-channels.
 */
export function verifyConstantTimeSecret(
  provided: string | undefined | null,
  expected: string | undefined | null,
): boolean {
  const cleanProvided = typeof provided === 'string' ? provided.trim() : '';
  const cleanExpected = typeof expected === 'string' ? expected.trim() : '';
  if (!cleanProvided || !cleanExpected) {
    return false;
  }
  const hashA = crypto.createHash('sha256').update(cleanProvided, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(cleanExpected, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB) && cleanProvided.length === cleanExpected.length;
}

/**
 * Sanitizes untrusted user text inputs by removing null bytes, control characters,
 * and angle-bracket HTML tags to prevent stored XSS and log injection.
 */
export function sanitizePlainText(
  input: string | undefined | null,
  maxLength: number = 500,
): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Protects exported CSV cells against spreadsheet formula injection (=, +, -, @, tab, CR)
 * when opened in Excel, Google Sheets, or LibreOffice Calc.
 */
export function sanitizeCsvFormulaCell(value: string | number | null | undefined): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const raw = String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  if (/^[=+\-@\t\r]/.test(raw) && !/^-[0-9]+(\.[0-9]+)?$/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

/**
 * Sanitizes a phone string for safe use inside a `tel:` href attribute, blocking
 * `javascript:` or `data:` URI injection.
 */
export function sanitizePhoneHref(phone: string | undefined | null): string {
  if (typeof phone !== 'string') return '';
  return phone.replace(/[^0-9+\-() ]/g, '').trim().slice(0, 30);
}

/**
 * Resolves the canonical server-side application base URL from environment configuration,
 * ignoring untrusted client-supplied origins for webhook notify URLs.
 */
export function resolveTrustedAppBaseUrl(envUrl?: string | null): string {
  const candidate =
    (envUrl ?? process.env.PUBLIC_APP_URL ?? process.env.APP_URL ?? 'https://gms.fixia.in').trim();
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fall back to default production domain
  }
  return 'https://gms.fixia.in';
}

/**
 * Validates a client-supplied checkout returnUrl against the trusted application origin,
 * preventing open-redirect and `javascript:` URI attacks after payment completion.
 */
export function resolveSafeReturnUrl(
  candidateUrl: string | undefined | null,
  trustedBaseUrl: string,
  defaultPath: string,
): string {
  const safeBase = resolveTrustedAppBaseUrl(trustedBaseUrl);
  const fallback = `${safeBase}${defaultPath.startsWith('/') ? defaultPath : `/${defaultPath}`}`;
  if (!candidateUrl || typeof candidateUrl !== 'string') {
    return fallback;
  }
  const trimmed = candidateUrl.trim();
  if (!trimmed) return fallback;

  try {
    const baseParsed = new URL(safeBase);
    const parsed = trimmed.startsWith('/')
      ? new URL(trimmed, safeBase)
      : new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    if (parsed.host !== baseParsed.host) {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

/**
 * Parses comma-separated explicit origins from `CORS_ALLOWED_ORIGINS`.
 * Wildcard entries (`*`) or malformed URLs are ignored.
 */
export function parseAllowedCorsOrigins(rawEnv?: string | null): string[] {
  const source = rawEnv ?? process.env.CORS_ALLOWED_ORIGINS ?? '';
  if (!source.trim()) return [];
  const origins: string[] = [];
  for (const token of source.split(',')) {
    const trimmed = token.trim();
    if (!trimmed || trimmed === '*' || trimmed.includes('*')) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.push(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore invalid origin entry
    }
  }
  return origins;
}

/**
 * Validates whether a request `Origin` header is permitted to access API routes.
 * Never allows wildcard `*` on authenticated routes; permits same-origin, configured
 * `CORS_ALLOWED_ORIGINS`, `PUBLIC_APP_URL`/`APP_URL`, AI Studio `.run.app` preview origins,
 * and localhost in non-production environments.
 */
export function isAllowedCorsOrigin(
  origin: string | undefined | null,
  hostHeader?: string | null,
  extraAllowedEnv?: string | null,
): boolean {
  if (!origin || typeof origin !== 'string') {
    return false;
  }
  if (origin.trim() === '*' || origin.includes('*')) {
    return false;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const normalizedOrigin = parsed.origin.toLowerCase();
    const cleanHost = (hostHeader ?? '').trim().toLowerCase();
    if (cleanHost && parsed.host.toLowerCase() === cleanHost) {
      return true;
    }
    const configuredAllowList = parseAllowedCorsOrigins(extraAllowedEnv);
    if (configuredAllowList.includes(normalizedOrigin)) {
      return true;
    }
    const trustedBase = resolveTrustedAppBaseUrl();
    if (normalizedOrigin === trustedBase.toLowerCase()) {
      return true;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'gms.fixia.in' ||
      hostname.endsWith('.fixia.in') ||
      hostname.endsWith('.run.app')
    ) {
      return true;
    }
    if (
      process.env.NODE_ENV !== 'production' &&
      (hostname === 'localhost' || hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}


