import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

let pool: Pool | null = null;
let initialized = false;

export function isDatabaseConfigured(): boolean {
  return Boolean((process.env.DATABASE_URL || '').trim());
}

export function getPool(): Pool | null {
  if (!isDatabaseConfigured()) return null;
  if (!pool) {
    const connectionString = (process.env.DATABASE_URL || '').trim();
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      (process.env.NODE_ENV === 'production' && !connectionString.includes('127.0.0.1') && !connectionString.includes('localhost'));

    const createdPool = new Pool({
      connectionString,
      max: parseInt(process.env.DATABASE_POOL_MAX || '10', 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: useSsl ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } : undefined,
    });
    createdPool.on('error', (err) => {
      console.error('[Mariyam Maquillage DB] Idle pool client error:', err instanceof Error ? err.message : String(err));
    });
    pool = createdPool;
  }
  return pool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('DATABASE_URL is not configured.');
  }
  return activePool.query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('DATABASE_URL is not configured.');
  }
  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function runMigrations(): Promise<{ applied: string[]; skipped: boolean }> {
  const activePool = getPool();
  if (!activePool) {
    return { applied: [], skipped: true };
  }

  const cwdMigrations = path.resolve(process.cwd(), 'db', 'migrations');
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const relMigrations = path.resolve(moduleDir, '..', '..', 'db', 'migrations');
  const migrationsDir = fs.existsSync(cwdMigrations) ? cwdMigrations : relMigrations;
  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], skipped: false };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];
  await withTransaction(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(160) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query(sql);
      await client.query(
        `INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING`,
        [file]
      );
      applied.push(file);
    }
  });

  initialized = true;
  return { applied, skipped: false };
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  migrationsApplied: boolean;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return { configured: false, connected: false, migrationsApplied: false };
  }
  try {
    await dbQuery('SELECT 1');
    return { configured: true, connected: true, migrationsApplied: initialized };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      migrationsApplied: initialized,
      error: process.env.NODE_ENV === 'production' ? 'Database unreachable' : (err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    initialized = false;
  }
}
