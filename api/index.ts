import type { VercelRequest, VercelResponse } from '@vercel/node';
import { dispatchVercelApiRequest } from '../src/server/vercelRouter.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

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
  if (result.headers) {
    for (const [key, val] of Object.entries(result.headers)) {
      res.setHeader(key, val);
    }
  }

  if (result.status === 204) {
    return res.status(204).end();
  }

  return res.status(result.status).json(result.body);
}
