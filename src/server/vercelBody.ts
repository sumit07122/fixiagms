import type { IncomingMessage } from 'node:http';

export async function readRawRequestBody(req: IncomingMessage & { body?: unknown }): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk));
  }
  if (chunks.length > 0) {
    return Buffer.concat(chunks).toString('utf8');
  }
  if (typeof req.body === 'string') {
    return req.body;
  }
  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  return '';
}
