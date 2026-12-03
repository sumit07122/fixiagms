import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handlePublicContactSubmit } from '../../src/server/routes/billingRoutes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded) ? forwarded[0] : forwarded || req.socket?.remoteAddress;
  const result = await handlePublicContactSubmit({
    body: req.body,
    ip,
  });
  return res.status(result.status).json(result.body);
}
