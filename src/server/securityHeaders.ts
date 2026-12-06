export interface SecurityHeadersOptions {
  isProduction: boolean;
  isApiRoute: boolean;
  host?: string | null;
  requestId?: string;
}

function isEmbeddedPreviewHost(host?: string | null): boolean {
  if (process.env.ALLOW_IFRAME_EMBED === 'true') return true;
  const clean = (host ?? '').trim().toLowerCase().split(':')[0] ?? '';
  return clean.endsWith('.run.app') || clean === 'localhost' || clean === '127.0.0.1';
}

export function buildContentSecurityPolicy(options: {
  isProduction: boolean;
  isApiRoute: boolean;
  allowIframeEmbed?: boolean;
}): string {
  if (options.isApiRoute) {
    return "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
  }

  const frameAncestors = options.allowIframeEmbed
    ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
    : "frame-ancestors 'none'";

  const scriptSrc = options.isProduction
    ? "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.google.com https://www.gstatic.com https://www.recaptcha.net https://maps.googleapis.com https://sdk.cashfree.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.google.com https://www.gstatic.com https://www.recaptcha.net https://maps.googleapis.com https://sdk.cashfree.com";

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self' https://sdk.cashfree.com",
    frameAncestors,
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firebaseappcheck.googleapis.com https://www.google.com https://www.recaptcha.net https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://api.cashfree.com https://sandbox.cashfree.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com https://www.recaptcha.net https://sdk.cashfree.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join('; ');
}

export function buildSecurityHeaders(options: SecurityHeadersOptions): Record<string, string> {
  const allowIframeEmbed = !options.isApiRoute && (!options.isProduction || isEmbeddedPreviewHost(options.host));

  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(self)',
    'X-Permitted-Cross-Domain-Policies': 'none',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Content-Security-Policy': buildContentSecurityPolicy({
      isProduction: options.isProduction,
      isApiRoute: options.isApiRoute,
      allowIframeEmbed,
    }),
  };

  if (options.isApiRoute || (options.isProduction && !allowIframeEmbed)) {
    headers['X-Frame-Options'] = 'DENY';
  }

  if (options.isProduction) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  }

  if (options.isApiRoute) {
    headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, proxy-revalidate';
  }

  if (options.requestId) {
    headers['X-Request-Id'] = options.requestId;
  }

  return headers;
}
