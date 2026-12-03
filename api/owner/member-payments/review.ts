import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleOwnerReviewMemberPayment } from '../../../src/server/routes/operationsRoutes';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const result = await handleOwnerReviewMemberPayment({
    authHeader: req.headers.authorization,
    body: req.body,
  });
  return res.status(result.status).json(result.body);
}
