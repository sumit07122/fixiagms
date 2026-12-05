import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleCashfreeWebhook } from '../../src/server/routes/billingRoutes.js';
import { readRawRequestBody } from '../../src/server/vercelBody.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const rawBody = await readRawRequestBody(req);
  const result = await handleCashfreeWebhook({
    rawBody,
    headers: req.headers,
  });
  return res.status(result.status).json(result.body);
}
