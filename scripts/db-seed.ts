/**
 * Explicit Standalone Catalogue Seeding Runner.
 *
 * Strictly separated from schema migrations and NEVER executed during HTTP requests.
 * Usage:
 *   Preview / local (empty DB only):
 *     npm run db:seed -- --confirm-seed
 *   Production (explicit human approval only):
 *     ALLOW_PRODUCTION_SEED=true npm run db:seed -- --confirm-seed --confirm-production
 *
 * Optional: --allow-partial inserts only missing IDs/SKUs with ON CONFLICT DO NOTHING
 * without modifying any existing rows or publish statuses.
 *
 * Guarantees:
 * - All 50 BPC SKUs remain Draft (stock_known=false, in_stock=false).
 * - All 440 Quarantined Synthetic master SKUs remain Draft (in_stock=false, stock_count=0).
 * - Existing product rows are never overwritten.
 */
import { closeDatabasePool, isDatabaseConfigured } from '../src/server/db.js';
import { resolveDeploymentEnvironment } from '../src/server/envPolicy.js';
import { seedCatalogIfEmpty } from '../src/server/pgRepository.js';

async function main() {
  const args = new Set(process.argv.slice(2));
  const envInfo = resolveDeploymentEnvironment();

  if (envInfo.environment === 'ambiguous') {
    console.error(`[db:seed] BLOCKED: ${envInfo.reason || 'Ambiguous deployment environment.'}`);
    process.exit(1);
  }

  if (!isDatabaseConfigured()) {
    console.error('[db:seed] BLOCKED: DATABASE_URL is not configured. No fallback database will be selected.');
    process.exit(1);
  }

  if (!args.has('--confirm-seed')) {
    console.error('[db:seed] BLOCKED: Explicit --confirm-seed flag is required.');
    process.exit(1);
  }

  if (envInfo.environment === 'production') {
    const hasFlag = args.has('--confirm-production');
    const hasEnv = process.env.ALLOW_PRODUCTION_SEED === 'true';
    if (!hasFlag || !hasEnv) {
      console.error(
        '[db:seed] BLOCKED: Production seeding requires BOTH ALLOW_PRODUCTION_SEED=true AND --confirm-production.'
      );
      process.exit(1);
    }
  }

  try {
    const result = await seedCatalogIfEmpty({
      authorized: true,
      allowPartialInsert: args.has('--allow-partial'),
    });
    console.log(
      JSON.stringify(
        {
          operation: 'db:seed',
          environment: envInfo.environment,
          source: envInfo.source,
          ...result,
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
  console.error('[db:seed] FAILED:', err instanceof Error ? err.message : 'Seed error');
  process.exit(1);
});
