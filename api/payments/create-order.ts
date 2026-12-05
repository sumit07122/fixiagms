import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';

const FIREBASE_PROJECT_ID = 'compact-continuity-qcf5x';
const FIRESTORE_DB_ID = 'ai-studio-fixiagymos-960b1ff5-4fab-4601-b6b1-35c9100046f1';
const PRO_PLAN_PRICE_INR = 2499;
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DB_ID}/documents`;

let certCache: { certs: Record<string, string>; expiresAtMs: number } | null = null;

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
    throw new Error(`Unable to fetch Firebase signing certificates (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  certCache = { certs, expiresAtMs: now + 3600 * 1000 };
  return certs;
}

async function verifyIdToken(idToken: string) {
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) throw new Error('Malformed authentication token.');
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid authentication token.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    !payload.sub
  ) {
    throw new Error('Authentication token claim mismatch.');
  }

  const certs = await fetchFirebasePublicCerts();
  const publicCert = certs[header.kid];
  if (!publicCert) throw new Error('Unknown signing key on authentication token.');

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
  };
}

function extractBearer(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw) return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}

const CreateOrderSchema = z.discriminatedUnion('purpose', [
  z.object({
    purpose: z.literal('saas_pro_upgrade'),
    tenantId: z.string().trim().min(1).max(128),
  }),
  z.object({
    purpose: z.literal('member_plan_renewal'),
    tenantId: z.string().trim().min(1).max(128),
    planId: z.string().trim().min(1).max(128),
    memberId: z.string().trim().min(1).max(128),
  }),
]);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  const bearer = extractBearer(req.headers.authorization);
  if (!bearer) {
    return res.status(401).json({ error: 'Authentication required to initiate checkout.' });
  }

  let verifiedUser: { uid: string; email: string; emailVerified: boolean };
  try {
    verifiedUser = await verifyIdToken(bearer);
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid authentication session.',
    });
  }

  if (!verifiedUser.emailVerified) {
    return res.status(403).json({
      error: 'Please verify your email address before initiating payment.',
    });
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret || keyId === 'YOUR_RAZORPAY_KEY_ID') {
    return res.status(503).json({
      error:
        'Razorpay checkout is not configured on this server yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to your environment variables to enable live online payments.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    });
  }

  let body: unknown = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Malformed JSON body.' });
    }
  }

  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment order request parameters.' });
  }

  const data = parsed.data;
  let amountInPaise = 0;
  let currency = 'INR';
  let description = '';
  const notes: Record<string, string> = {
    purpose: data.purpose,
    tenantId: data.tenantId,
    uid: verifiedUser.uid,
  };

  if (data.purpose === 'saas_pro_upgrade') {
    amountInPaise = PRO_PLAN_PRICE_INR * 100;
    description = 'FIXIA GymOS Pro SaaS Subscription (Monthly)';
  } else {
    const planRes = await fetch(
      `${FIRESTORE_BASE_URL}/tenants/${encodeURIComponent(data.tenantId)}/plans/${encodeURIComponent(data.planId)}`,
      { headers: { Authorization: `Bearer ${bearer}` } },
    );
    if (!planRes.ok) {
      return res.status(404).json({ error: 'Selected membership plan was not found.' });
    }
    const planDoc = (await planRes.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; integerValue?: string; doubleValue?: number }
      >;
    };
    const rawPrice =
      planDoc.fields?.price?.doubleValue ??
      (planDoc.fields?.price?.integerValue ? Number(planDoc.fields.price.integerValue) : 0);
    const planName = planDoc.fields?.name?.stringValue || 'Gym Membership';

    if (!Number.isFinite(rawPrice) || rawPrice <= 0) {
      return res.status(400).json({ error: 'Selected membership plan has an invalid price.' });
    }
    amountInPaise = Math.round(rawPrice * 100);
    description = `${planName} Renewal`;
    notes.planId = data.planId;
    notes.memberId = data.memberId;
    notes.planName = planName.slice(0, 60);
  }

  const receipt = `fixia_${Date.now().toString(36)}_${verifiedUser.uid.slice(0, 6)}`;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  try {
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt,
        notes,
      }),
    });

    const rzpPayload = (await rzpRes.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!rzpRes.ok || !rzpPayload.id) {
      return res.status(502).json({
        error: rzpPayload?.error?.description || 'Failed to create Razorpay order.',
      });
    }

    return res.status(200).json({
      keyId,
      orderId: rzpPayload.id,
      amount: rzpPayload.amount ?? amountInPaise,
      currency: rzpPayload.currency ?? currency,
      description,
      notes,
    });
  } catch (err) {
    console.error('Razorpay order creation failed:', err);
    return res.status(502).json({
      error: 'Unable to reach Razorpay payment gateway. Please try again.',
    });
  }
}
