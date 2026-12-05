import fs from 'node:fs';
import path from 'node:path';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { UserRole } from '../types/schema.js';
import { extractBearerToken, verifyFirebaseIdToken } from '../utils/securityHelpers.js';

export interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  tenantId: string | null;
  memberId?: string | null;
  name?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;
let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
  if (!parsed.projectId || !parsed.firestoreDatabaseId) {
    throw new Error('firebase-applet-config.json is missing projectId or firestoreDatabaseId.');
  }
  cachedConfig = {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId,
  };
  return cachedConfig;
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  const jsonString = raw.startsWith('{')
    ? raw
    : Buffer.from(raw, 'base64').toString('utf8');
  const parsed = JSON.parse(jsonString) as ServiceAccount;
  return parsed;
}

export function getAdminApp(): App {
  if (cachedApp) return cachedApp;
  if (getApps().length > 0) {
    cachedApp = getApps()[0]!;
    return cachedApp;
  }

  const config = getFirebaseConfig();
  const serviceAccount = parseServiceAccountFromEnv();

  if (serviceAccount) {
    cachedApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: config.projectId,
    });
    return cachedApp;
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    cachedApp = initializeApp({
      credential: applicationDefault(),
      projectId: config.projectId,
    });
    return cachedApp;
  }

  cachedApp = initializeApp({
    projectId: config.projectId,
  });
  return cachedApp;
}

export function getAdminDb(): Firestore {
  if (cachedDb) return cachedDb;
  const config = getFirebaseConfig();
  const app = getAdminApp();
  cachedDb = getFirestore(app, config.firestoreDatabaseId);
  return cachedDb;
}

export async function verifyRequestTokenOnly(
  authHeader: string | string[] | undefined,
): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    const err = new Error('Missing or invalid Authorization Bearer token.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  const config = getFirebaseConfig();
  let verified;
  try {
    verified = await verifyFirebaseIdToken(token, config.projectId);
  } catch (err) {
    const authErr = new Error(
      err instanceof Error ? err.message : 'Invalid or expired Firebase ID token.',
    );
    (authErr as Error & { statusCode?: number }).statusCode = 401;
    throw authErr;
  }

  if (!verified.emailVerified) {
    const err = new Error('Please verify your email address before continuing.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  return {
    uid: verified.uid,
    email: verified.email || '',
    emailVerified: verified.emailVerified,
  };
}

export { Timestamp };

export async function authenticateRequest(
  authHeader: string | string[] | undefined,
): Promise<AuthenticatedUser> {
  const verified = await verifyRequestTokenOnly(authHeader);
  const db = getAdminDb();
  const userSnap = await db.collection('users').doc(verified.uid).get();
  if (!userSnap.exists) {
    const err = new Error('Authenticated user profile was not found in database.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  const data = userSnap.data() as {
    role?: UserRole;
    tenantId?: string | null;
    memberId?: string | null;
    name?: string;
    email?: string;
  };

  if (!data?.role) {
    const err = new Error('User account is missing an assigned role.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  return {
    uid: verified.uid,
    email: verified.email || data.email || '',
    emailVerified: verified.emailVerified,
    role: data.role,
    tenantId: data.tenantId ?? null,
    memberId: data.memberId ?? null,
    name: data.name,
  };
}
