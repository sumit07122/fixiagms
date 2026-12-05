import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function verifyWebhookHmac(rawBody: string, expectedSig: string, secret: string): boolean {
  if (!rawBody || !expectedSig || !secret) return false;
  const computed = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(expectedSig.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || webhookSecret === 'YOUR_RAZORPAY_WEBHOOK_SECRET') {
    return res.status(503).json({
      error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
    });
  }

  const signatureHeader = req.headers['x-razorpay-signature'];
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  if (!signature) {
    return res.status(400).json({ error: 'Missing x-razorpay-signature header.' });
  }

  const rawBody =
    typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});

  if (!verifyWebhookHmac(rawBody, signature, webhookSecret)) {
    return res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
  }

  let eventPayload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          status?: string;
          notes?: Record<string, string>;
        };
      };
    };
  } = {};

  try {
    eventPayload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ error: 'Malformed JSON webhook body.' });
  }

  const eventName = eventPayload.event || 'unknown';
  const paymentEntity = eventPayload.payload?.payment?.entity;

  return res.status(200).json({
    received: true,
    event: eventName,
    paymentId: paymentEntity?.id ?? null,
    orderId: paymentEntity?.order_id ?? null,
    purpose: paymentEntity?.notes?.purpose ?? null,
    tenantId: paymentEntity?.notes?.tenantId ?? null,
  });
}
