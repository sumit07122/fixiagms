import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchVercelApiRequest } from '../src/server/vercelRouter.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const result = await dispatchVercelApiRequest({
    method: req.method,
    url: req.url,
    headers: req.headers,
    query: req.query as Record<string, string | string[] | undefined>,
    body: req.body,
    ip: req.socket?.remoteAddress,
  });

  if (result.allow) {
    res.setHeader('Allow', result.allow);
  }

  return res.status(result.status).json(result.body);
}
