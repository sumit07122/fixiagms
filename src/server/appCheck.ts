import { getAppCheck } from 'firebase-admin/app-check';
import { getAdminApp } from './firebaseAdmin.js';

export interface AppCheckVerificationResult {
  allowed: boolean;
  enforced: boolean;
  appId?: string;
  error?: string;
}

export function isAppCheckEnforced(): boolean {
  return process.env.FIREBASE_APP_CHECK_ENFORCE?.trim().toLowerCase() === 'true';
}

export function extractAppCheckHeader(
  headers?: Record<string, string | string[] | undefined>,
): string | null {
  if (!headers) return null;
  const raw = headers['x-firebase-appcheck'] ?? headers['X-Firebase-AppCheck'];
  const token = Array.isArray(raw) ? raw[0] : raw;
  const clean = typeof token === 'string' ? token.trim() : '';
  return clean || null;
}

export async function verifyAppCheckHeaderIfEnforced(
  headers?: Record<string, string | string[] | undefined>,
  verifier?: (token: string) => Promise<{ appId: string }>,
): Promise<AppCheckVerificationResult> {
  const enforced = isAppCheckEnforced();
  if (!enforced) {
    return { allowed: true, enforced: false };
  }

  const token = extractAppCheckHeader(headers);
  if (!token) {
    return {
      allowed: false,
      enforced: true,
      error: 'Missing Firebase App Check token.',
    };
  }

  try {
    const verifyFn =
      verifier ??
      (async (rawToken: string) => {
        const res = await getAppCheck(getAdminApp()).verifyToken(rawToken);
        return { appId: res.appId };
      });
    const verified = await verifyFn(token);
    return {
      allowed: true,
      enforced: true,
      appId: verified.appId,
    };
  } catch {
    return {
      allowed: false,
      enforced: true,
      error: 'Invalid or expired Firebase App Check token.',
    };
  }
}
