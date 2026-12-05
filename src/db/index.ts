import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

declare global {
  var _postgresPool: Pool | undefined;
}

function getOrCreatePool(): Pool {
  if (!global._postgresPool) {
    const pool = new Pool({
      host: process.env.SQL_HOST,
      port: 5432,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
    pool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });
    global._postgresPool = pool;
  }
  return global._postgresPool;
}

export function isCloudSqlConfigured(): boolean {
  return Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_PASSWORD &&
      process.env.SQL_DB_NAME,
  );
}

let cachedDb: NodePgDatabase<typeof schema> | null = null;

export function getSqlDb(): NodePgDatabase<typeof schema> {
  if (!cachedDb) {
    cachedDb = drizzle(getOrCreatePool(), { schema });
  }
  return cachedDb;
}

export function sanitizeSqlError(err: unknown): { status: number; message: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  console.error('ERP SQL operation failed:', err instanceof Error ? err.message : err);

  if (code === '23505') {
    return { status: 409, message: 'A duplicate record already exists.' };
  }
  if (code === '23503' || code === '22P02' || code === '23502') {
    return { status: 400, message: 'Invalid or incomplete record reference.' };
  }
  if (code === '40001') {
    return { status: 409, message: 'Concurrent update conflict. Please retry.' };
  }
  return { status: 500, message: 'Unable to complete financial operation right now.' };
}
