import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleGenerateAiPlan } from '../../src/server/aiHandler';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const result = await handleGenerateAiPlan({
    authHeader: req.headers.authorization,
    body: req.body,
  });

  return res.status(result.status).json(result.body);
}
