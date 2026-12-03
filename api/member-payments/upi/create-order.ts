import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleMemberUpiCreateOrder } from '../../../src/server/routes/operationsRoutes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const result = await handleMemberUpiCreateOrder({
    authHeader: req.headers.authorization,
    body: req.body,
  });
  return res.status(result.status).json(result.body);
}
