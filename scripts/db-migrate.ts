/**
 * Explicit Standalone Database Schema Migration Runner.
 *
 * Strictly separated from HTTP request handling and from catalogue seeding.
 * Usage:
 *   Preview / local:  npm run db:migrate
 *   Production:       ALLOW_PRODUCTION_MIGRATION=true npm run db:migrate -- --confirm-production
 *
 * Refuses ambiguous environments and refuses missing DATABASE_URL (no fallbacks).
 * Never logs connection strings, passwords, or SQL parameter values.
 */
import { closeDatabasePool, isDatabaseConfigured, runMigrations } from '../src/server/db.js';
import { resolveDeploymentEnvironment } from '../src/server/envPolicy.js';

async function main() {
  const args = new Set(process.argv.slice(2));
  const envInfo = resolveDeploymentEnvironment();

  if (envInfo.environment === 'ambiguous') {
    console.error(`[db:migrate] BLOCKED: ${envInfo.reason || 'Ambiguous deployment environment.'}`);
    process.exit(1);
  }

  if (!isDatabaseConfigured()) {
    console.error('[db:migrate] BLOCKED: DATABASE_URL is not configured. No fallback database will be selected.');
    process.exit(1);
  }

  if (envInfo.environment === 'production') {
    const hasFlag = args.has('--confirm-production');
    const hasEnv = process.env.ALLOW_PRODUCTION_MIGRATION === 'true';
    if (!hasFlag || !hasEnv) {
      console.error(
        '[db:migrate] BLOCKED: Production migrations require BOTH ALLOW_PRODUCTION_MIGRATION=true AND --confirm-production.'
      );
      process.exit(1);
    }
  }

  try {
    const result = await runMigrations();
    console.log(
      JSON.stringify(
        {
          operation: 'db:migrate',
          environment: envInfo.environment,
          source: envInfo.source,
          applied: result.applied,
          alreadyApplied: result.alreadyApplied,
          skipped: result.skipped,
        },
        null,
        2
      )
    );
  } finally {
    await closeDatabasePool();
  }
}

main().catch((err) => {
  console.error('[db:migrate] FAILED:', err instanceof Error ? err.message : 'Migration error');
  process.exit(1);
});
