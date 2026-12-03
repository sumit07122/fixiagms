import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleBillingStatus } from '../../src/server/routes/billingRoutes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const result = await handleBillingStatus({
    authHeader: req.headers.authorization,
    query: req.query as Record<string, string | string[] | undefined>,
  });
  return res.status(result.status).json(result.body);
}
