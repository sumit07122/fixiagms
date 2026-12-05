import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';

const FIREBASE_PROJECT_ID = 'compact-continuity-qcf5x';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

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
  if (certCache && certCache.expiresAtMs > now) return certCache.certs;
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) throw new Error(`Unable to fetch Firebase certificates (${res.status}).`);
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
    email_verified?: boolean;
  }>(payloadB64);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid authentication token.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session expired.');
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
  if (!publicCert) throw new Error('Unknown signing key.');

  const signature = Buffer.from(
    signatureB64.replace(/-/g, '+').replace(/_/g, '/'),
    'base64',
  );
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  if (!verifier.verify(publicCert, signature)) {
    throw new Error('Signature verification failed.');
  }
  return { uid: payload.sub, emailVerified: payload.email_verified === true };
}

function extractBearer(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw) return null;
  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}

function verifyHmac(payload: string, expectedSig: string, secret: string): boolean {
  const computed = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedSig.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const VerifyOrderSchema = z.object({
  razorpay_order_id: z.string().trim().min(5).max(120),
  razorpay_payment_id: z.string().trim().min(5).max(120),
  razorpay_signature: z.string().trim().min(16).max(256),
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  const bearer = extractBearer(req.headers.authorization);
  if (!bearer) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    await verifyIdToken(bearer);
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid authentication session.',
    });
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret || keyId === 'YOUR_RAZORPAY_KEY_ID') {
    return res.status(503).json({
      error: 'Razorpay credentials are not configured on the server.',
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

  const parsed = VerifyOrderSchema.safeParse(body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment verification payload.' });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
  const isValidSig = verifyHmac(
    `${razorpay_order_id}|${razorpay_payment_id}`,
    razorpay_signature,
    keySecret,
  );

  if (!isValidSig) {
    return res.status(400).json({
      error: 'Payment cryptographic signature verification failed.',
    });
  }

  const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  try {
    const orderRes = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
      {
        headers: { Authorization: `Basic ${basicAuth}` },
      },
    );
    const orderData = (await orderRes.json()) as {
      id?: string;
      status?: string;
      amount_paid?: number;
      notes?: Record<string, string>;
    };

    if (!orderRes.ok || !orderData.id) {
      return res.status(502).json({ error: 'Unable to verify order status with Razorpay.' });
    }

    return res.status(200).json({
      verified: true,
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      status: orderData.status ?? 'paid',
      amountPaidPaise: orderData.amount_paid ?? 0,
      notes: orderData.notes ?? {},
    });
  } catch (err) {
    console.error('Razorpay verification lookup failed:', err);
    return res.status(502).json({ error: 'Unable to confirm payment status with Razorpay.' });
  }
}
