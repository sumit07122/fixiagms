import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleCreateCashfreeOrder } from '../../../src/server/routes/billingRoutes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const result = await handleCreateCashfreeOrder({
    authHeader: req.headers.authorization,
    body: req.body,
  });
  return res.status(result.status).json(result.body);
}
