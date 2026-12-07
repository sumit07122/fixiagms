import { getAdminDb } from '../server/firebaseAdmin.js';

export function isCloudSqlConfigured(): boolean {
  try {
    getAdminDb();
    return true;
  } catch {
    return false;
  }
}

export function sanitizeSqlError(err: unknown): { status: number; message: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  console.error('ERP repository operation failed:', err instanceof Error ? err.message : err);

  if (code === '23505' || code === 'already-exists') {
    return { status: 409, message: 'A duplicate record already exists.' };
  }
  if (code === 'invalid-argument') {
    return { status: 400, message: 'Invalid or incomplete record reference.' };
  }
  return { status: 500, message: 'Unable to complete operation right now.' };
}
