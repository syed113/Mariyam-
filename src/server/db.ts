import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { resolveDeploymentEnvironment } from './envPolicy.js';

// Deterministic 32-bit advisory lock keys for Neon PgBouncer transaction-pooling safety ('MMIG').
const MIGRATION_LOCK_NS = 1296917313;
const MIGRATION_LOCK_ID = 1;

let pool: Pool | null = null;
let poolConnectionKey: string | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean((process.env.DATABASE_URL || '').trim());
}

export interface NormalizedDatabaseUrl {
  valid: boolean;
  connectionString: string;
  wasWrappedOrQuoted: boolean;
  isPooledHost: boolean;
  hasSslMode: boolean;
  hasUrlSslParams: boolean;
  isLocalHost: boolean;
}

export function normalizeDatabaseUrl(raw: string): NormalizedDatabaseUrl {
  let candidate = (raw || '').trim();
  let wasWrappedOrQuoted = false;

  if (/^DATABASE_URL\s*=/i.test(candidate)) {
    candidate = candidate.replace(/^DATABASE_URL\s*=\s*/i, '').trim();
    wasWrappedOrQuoted = true;
  }

  if (/^psql\s+/i.test(candidate)) {
    candidate = candidate.replace(/^psql\s+/i, '').trim();
    wasWrappedOrQuoted = true;
  }

  if (
    (candidate.startsWith('"') && candidate.endsWith('"') && candidate.length >= 2) ||
    (candidate.startsWith("'") && candidate.endsWith("'") && candidate.length >= 2)
  ) {
    candidate = candidate.slice(1, -1).trim();
    wasWrappedOrQuoted = true;
  }

  if (!candidate) {
    return {
      valid: false,
      connectionString: '',
      wasWrappedOrQuoted,
      isPooledHost: false,
      hasSslMode: false,
      hasUrlSslParams: false,
      isLocalHost: false,
    };
  }

  try {
    const parsed = new URL(candidate);
    const validProtocol = parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:';
    const host = (parsed.hostname || '').trim().toLowerCase();
    const validHost = Boolean(host) && host !== 'base';
    const hasSslMode = parsed.searchParams.has('sslmode');
    const hasUrlSslParams =
      hasSslMode ||
      parsed.searchParams.has('sslrootcert') ||
      parsed.searchParams.has('sslcert') ||
      parsed.searchParams.has('sslkey');

    return {
      valid: validProtocol && validHost,
      connectionString: candidate,
      wasWrappedOrQuoted,
      isPooledHost: host.includes('-pooler'),
      hasSslMode,
      hasUrlSslParams,
      isLocalHost: host === '127.0.0.1' || host === 'localhost' || host === '::1',
    };
  } catch {
    return {
      valid: false,
      connectionString: candidate,
      wasWrappedOrQuoted,
      isPooledHost: false,
      hasSslMode: false,
      hasUrlSslParams: false,
      isLocalHost: false,
    };
  }
}

export function classifyDatabaseError(err: unknown): { errorCode: string; sqlState?: string } {
  const errObj = (err && typeof err === 'object' ? err : {}) as { code?: unknown; message?: unknown };
  const code = typeof errObj.code === 'string' ? errObj.code.trim() : '';
  const msg = typeof errObj.message === 'string' ? errObj.message.toLowerCase() : '';
  const sqlState = /^[0-9A-Z]{5}$/.test(code) ? code : undefined;

  if (code === 'INVALID_URL_FORMAT') return { errorCode: 'INVALID_URL_FORMAT' };
  if (code === '28P01' || code === '28000' || msg.includes('password authentication failed')) {
    return { errorCode: 'AUTH_FAILED', sqlState };
  }
  if (code === '3D000' || (msg.includes('database') && msg.includes('does not exist'))) {
    return { errorCode: 'DATABASE_NOT_FOUND', sqlState };
  }
  if (code === '42501') {
    return { errorCode: 'PERMISSION_DENIED', sqlState };
  }
  if (code === '53300' || code === '53400' || msg.includes('too many clients') || msg.includes('no more connections')) {
    return { errorCode: 'TOO_MANY_CONNECTIONS', sqlState };
  }
  if (code === '08P01' || msg.includes('unsupported startup parameter')) {
    return { errorCode: 'UNSUPPORTED_STARTUP_PARAM', sqlState };
  }
  if (
    code.startsWith('ERR_TLS_') ||
    code.startsWith('CERT_') ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' ||
    msg.includes('ssl') ||
    msg.includes('certificate') ||
    msg.includes('no encryption')
  ) {
    return { errorCode: 'SSL_HANDSHAKE_FAILED', sqlState };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || msg.includes('getaddrinfo')) {
    return { errorCode: 'DNS_LOOKUP_FAILED', sqlState };
  }
  if (code === 'ECONNREFUSED') {
    return { errorCode: 'CONNECTION_REFUSED', sqlState };
  }
  if (code === 'ECONNRESET' || code === 'EPIPE' || code === '57P01' || code === '57P02' || code === '57P03') {
    return { errorCode: 'CONNECTION_RESET', sqlState };
  }
  if (
    code === 'ETIMEDOUT' ||
    msg.includes('connection timeout') ||
    msg.includes('query read timeout') ||
    msg.includes('timed out')
  ) {
    return { errorCode: 'TIMEOUT', sqlState };
  }
  if (msg.includes('endpoint is disabled') || msg.includes('compute node') || msg.includes('sni')) {
    return { errorCode: 'ENDPOINT_OR_COMPUTE_ERROR', sqlState };
  }
  if (sqlState) {
    return { errorCode: `PG_${sqlState}`, sqlState };
  }
  return { errorCode: 'DB_CONNECT_ERROR' };
}

export function getPool(): Pool | null {
  if (!isDatabaseConfigured()) return null;
  const normalized = normalizeDatabaseUrl(process.env.DATABASE_URL || '');
  if (!normalized.valid) {
    const invalidErr = Object.assign(new Error('Invalid DATABASE_URL format.'), { code: 'INVALID_URL_FORMAT' });
    throw invalidErr;
  }
  const currentKey = crypto.createHash('sha256').update(normalized.connectionString, 'utf8').digest('hex');
  if (pool && poolConnectionKey && poolConnectionKey !== currentKey) {
    throw Object.assign(
      new Error('DATABASE_URL changed while an active pool is open; refusing to mix database targets.'),
      { code: 'DATABASE_TARGET_MISMATCH' }
    );
  }
  if (!pool) {
    const envInfo = resolveDeploymentEnvironment();
    const isServerless = envInfo.isVercel;
    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      (envInfo.isStrictSecurity && !normalized.isLocalHost);

    const defaultMax = isServerless ? '3' : '10';
    const parsedMax = parseInt(process.env.DATABASE_POOL_MAX || defaultMax, 10);
    const safeMax = Number.isFinite(parsedMax) && parsedMax > 0 ? Math.min(parsedMax, 50) : Number(defaultMax);

    const createdPool = new Pool({
      connectionString: normalized.connectionString,
      max: safeMax,
      idleTimeoutMillis: isServerless ? 15_000 : 30_000,
      connectionTimeoutMillis: 12_000,
      query_timeout: 10_000,
      ssl: normalized.hasUrlSslParams
        ? undefined
        : useSsl
        ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : undefined,
    });
    createdPool.on('error', (err) => {
      const classified = classifyDatabaseError(err);
      console.error(`[Mariyam Maquillage DB] Idle pool client error: code=${classified.errorCode}`);
    });
    pool = createdPool;
    poolConnectionKey = currentKey;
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

export async function runMigrations(): Promise<{ applied: string[]; alreadyApplied: string[]; skipped: boolean }> {
  const activePool = getPool();
  if (!activePool) {
    return { applied: [], alreadyApplied: [], skipped: true };
  }

  const cwdMigrations = path.resolve(process.cwd(), 'db', 'migrations');
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const relMigrations = path.resolve(moduleDir, '..', '..', 'db', 'migrations');
  const migrationsDir = fs.existsSync(cwdMigrations) ? cwdMigrations : relMigrations;
  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], alreadyApplied: [], skipped: false };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];
  const alreadyApplied: string[] = [];

  await withTransaction(async (client) => {
    // Transaction-scoped advisory lock serializes concurrent serverless cold starts
    // and remains safe under Neon PgBouncer transaction pooling.
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [MIGRATION_LOCK_NS, MIGRATION_LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(160) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        checksum_sha256 VARCHAR(64)
      );
    `);
    // Safe additive upgrade for databases migrated before checksum tracking existed.
    await client.query(`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum_sha256 VARCHAR(64);`);

    const existingRes = await client.query<{ filename: string; checksum_sha256: string | null }>(
      `SELECT filename, checksum_sha256 FROM schema_migrations`
    );
    const existingMap = new Map<string, string | null>(
      existingRes.rows.map((row) => [row.filename, row.checksum_sha256])
    );

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql, 'utf8').digest('hex');

      if (existingMap.has(file)) {
        const recordedChecksum = existingMap.get(file);
        if (recordedChecksum && recordedChecksum !== checksum) {
          throw new Error(`Migration checksum mismatch detected for ${file}. Aborting safely.`);
        }
        alreadyApplied.push(file);
        continue;
      }

      await client.query(sql);
      await client.query(
        `INSERT INTO schema_migrations (filename, checksum_sha256) VALUES ($1, $2) ON CONFLICT (filename) DO NOTHING`,
        [file, checksum]
      );
      applied.push(file);
    }
  });

  return { applied, alreadyApplied, skipped: false };
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  migrationsApplied: boolean;
  migrationsCount?: number;
  urlFormatValid?: boolean;
  wasWrappedOrQuoted?: boolean;
  isPooledHost?: boolean;
  hasSslMode?: boolean;
  errorCode?: string;
  sqlState?: string;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return { configured: false, connected: false, migrationsApplied: false };
  }
  const envInfo = resolveDeploymentEnvironment();
  const normalized = normalizeDatabaseUrl(process.env.DATABASE_URL || '');
  const meta = {
    urlFormatValid: normalized.valid,
    wasWrappedOrQuoted: normalized.wasWrappedOrQuoted,
    isPooledHost: normalized.isPooledHost,
    hasSslMode: normalized.hasSslMode,
  };
  if (!normalized.valid) {
    console.error(`[Mariyam Maquillage DB] Health check failed: code=INVALID_URL_FORMAT wrapped=${normalized.wasWrappedOrQuoted}`);
    return {
      configured: true,
      connected: false,
      migrationsApplied: false,
      ...meta,
      errorCode: 'INVALID_URL_FORMAT',
      error: envInfo.isStrictSecurity ? 'Database unreachable' : 'Invalid DATABASE_URL format.',
    };
  }
  try {
    await dbQuery('SELECT 1');
    let migrationsCount: number | undefined;
    let migrationsApplied = false;
    try {
      const migRes = await dbQuery<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM schema_migrations`);
      migrationsCount = Number(migRes.rows[0]?.cnt || 0);
      migrationsApplied = migrationsCount > 0;
    } catch {
      migrationsApplied = false;
    }
    return { configured: true, connected: true, migrationsApplied, migrationsCount, ...meta };
  } catch (err) {
    const classified = classifyDatabaseError(err);
    console.error(
      `[Mariyam Maquillage DB] Health check failed: code=${classified.errorCode}` +
        (classified.sqlState ? ` sqlState=${classified.sqlState}` : '') +
        ` pooled=${normalized.isPooledHost} sslmode=${normalized.hasSslMode} wrapped=${normalized.wasWrappedOrQuoted}`
    );
    return {
      configured: true,
      connected: false,
      migrationsApplied: false,
      ...meta,
      errorCode: classified.errorCode,
      ...(classified.sqlState ? { sqlState: classified.sqlState } : {}),
      error: envInfo.isStrictSecurity ? 'Database unreachable' : (err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    poolConnectionKey = null;
  }
}
