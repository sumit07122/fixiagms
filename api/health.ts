import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createGeminiClient } from '../src/server/aiHandler';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  return res.status(200).json({
    ok: true,
    brand: 'Fixia GMS',
    aiConfigured: Boolean(createGeminiClient()),
  });
}
