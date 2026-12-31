/**
 * Deployment Environment & Database Initialization Safety Policy.
 *
 * Single source of truth for distinguishing Preview, Production, Development,
 * Test, and Ambiguous environments without relying on NODE_ENV alone.
 *
 * Key invariants:
 * - Vercel Preview sets NODE_ENV="production" alongside VERCEL_ENV="preview",
 *   so NODE_ENV alone must never be used to distinguish Preview vs Production.
 * - Unknown or conflicting environment signals fail closed ("ambiguous").
 * - Automatic migrations on ordinary HTTP requests are disabled in Production
 *   and Ambiguous environments.
 * - Automatic catalogue seeding on ordinary HTTP requests is disabled in ALL
 *   environments.
 */

export type DeploymentEnvironment = 'production' | 'preview' | 'development' | 'test' | 'ambiguous';

export type EnvironmentSource = 'vercel_env' | 'app_env' | 'node_env' | 'default' | 'conflict';

export interface DeploymentEnvironmentInfo {
  environment: DeploymentEnvironment;
  source: EnvironmentSource;
  isVercel: boolean;
  isStrictSecurity: boolean;
  reason?: string;
}

export interface DatabaseInitPolicy {
  environment: DeploymentEnvironment;
  source: EnvironmentSource;
  autoMigrate: boolean;
  autoSeed: boolean;
  failClosed: boolean;
  reason: string;
}

const VALID_EXPLICIT_ENVS = new Set(['production', 'preview', 'development', 'test']);
const VALID_VERCEL_ENVS = new Set(['production', 'preview', 'development']);

function normalizeToken(value: string | undefined): string {
  return (value || '').trim().toLowerCase();
}

function isTruthyFlag(value: string | undefined): boolean {
  const norm = normalizeToken(value);
  return norm === '1' || norm === 'true';
}

export function resolveDeploymentEnvironment(env: NodeJS.ProcessEnv = process.env): DeploymentEnvironmentInfo {
  const isVercel = isTruthyFlag(env.VERCEL);
  const vercelEnv = normalizeToken(env.VERCEL_ENV);
  const mariyamEnv = normalizeToken(env.MARIYAM_ENV);
  const appEnv = normalizeToken(env.APP_ENV);
  const nodeEnv = normalizeToken(env.NODE_ENV);

  if (mariyamEnv && !VALID_EXPLICIT_ENVS.has(mariyamEnv)) {
    return {
      environment: 'ambiguous',
      source: 'conflict',
      isVercel,
      isStrictSecurity: true,
      reason: 'Unrecognized MARIYAM_ENV value; failing closed.',
    };
  }
  if (appEnv && !VALID_EXPLICIT_ENVS.has(appEnv)) {
    return {
      environment: 'ambiguous',
      source: 'conflict',
      isVercel,
      isStrictSecurity: true,
      reason: 'Unrecognized APP_ENV value; failing closed.',
    };
  }
  if (mariyamEnv && appEnv && mariyamEnv !== appEnv) {
    return {
      environment: 'ambiguous',
      source: 'conflict',
      isVercel,
      isStrictSecurity: true,
      reason: 'Conflicting MARIYAM_ENV and APP_ENV values; failing closed.',
    };
  }

  const explicitEnv = (mariyamEnv || appEnv) as DeploymentEnvironment | '';

  if (vercelEnv) {
    if (!VALID_VERCEL_ENVS.has(vercelEnv)) {
      return {
        environment: 'ambiguous',
        source: 'conflict',
        isVercel: true,
        isStrictSecurity: true,
        reason: 'Unrecognized VERCEL_ENV value; failing closed.',
      };
    }
    if (explicitEnv && explicitEnv !== vercelEnv) {
      return {
        environment: 'ambiguous',
        source: 'conflict',
        isVercel: true,
        isStrictSecurity: true,
        reason: 'Conflicting VERCEL_ENV and explicit APP_ENV/MARIYAM_ENV values; failing closed.',
      };
    }
    const resolved = vercelEnv as DeploymentEnvironment;
    return {
      environment: resolved,
      source: 'vercel_env',
      isVercel: true,
      isStrictSecurity: resolved === 'production' || resolved === 'preview',
    };
  }

  // On Vercel without VERCEL_ENV, NODE_ENV alone cannot distinguish Preview vs Production.
  if (isVercel) {
    if (explicitEnv) {
      return {
        environment: explicitEnv,
        source: 'app_env',
        isVercel: true,
        isStrictSecurity: explicitEnv !== 'development' && explicitEnv !== 'test',
      };
    }
    return {
      environment: 'ambiguous',
      source: 'conflict',
      isVercel: true,
      isStrictSecurity: true,
      reason: 'VERCEL is set without VERCEL_ENV; failing closed.',
    };
  }

  if (explicitEnv) {
    // NODE_ENV=production combined with APP_ENV=preview is normal for Node preview servers.
    if (nodeEnv === 'production' && (explicitEnv === 'development' || explicitEnv === 'test')) {
      return {
        environment: 'ambiguous',
        source: 'conflict',
        isVercel: false,
        isStrictSecurity: true,
        reason: 'Conflicting NODE_ENV=production and non-production APP_ENV/MARIYAM_ENV; failing closed.',
      };
    }
    return {
      environment: explicitEnv,
      source: 'app_env',
      isVercel: false,
      isStrictSecurity: explicitEnv === 'production' || explicitEnv === 'preview',
    };
  }

  if (nodeEnv === 'test') {
    return { environment: 'test', source: 'node_env', isVercel: false, isStrictSecurity: false };
  }
  if (nodeEnv === 'production') {
    return { environment: 'production', source: 'node_env', isVercel: false, isStrictSecurity: true };
  }
  if (!nodeEnv || nodeEnv === 'development') {
    return {
      environment: 'development',
      source: nodeEnv ? 'node_env' : 'default',
      isVercel: false,
      isStrictSecurity: false,
    };
  }

  return {
    environment: 'ambiguous',
    source: 'conflict',
    isVercel: false,
    isStrictSecurity: true,
    reason: 'Unrecognized NODE_ENV value; failing closed.',
  };
}

export function getDatabaseInitPolicy(env: NodeJS.ProcessEnv = process.env): DatabaseInitPolicy {
  const info = resolveDeploymentEnvironment(env);

  if (info.environment === 'ambiguous') {
    return {
      environment: 'ambiguous',
      source: info.source,
      autoMigrate: false,
      autoSeed: false,
      failClosed: true,
      reason: info.reason || 'Ambiguous deployment environment; automatic initialization blocked.',
    };
  }

  if (info.environment === 'production') {
    return {
      environment: 'production',
      source: info.source,
      autoMigrate: false,
      autoSeed: false,
      failClosed: false,
      reason: 'Automatic Production migrations and catalogue seeding are disabled; use explicit approved scripts.',
    };
  }

  if (isTruthyFlag(env.DISABLE_AUTO_MIGRATIONS)) {
    return {
      environment: info.environment,
      source: info.source,
      autoMigrate: false,
      autoSeed: false,
      failClosed: false,
      reason: 'DISABLE_AUTO_MIGRATIONS is enabled; automatic migrations are skipped.',
    };
  }

  // Preview, Development, and Test allow concurrency-safe schema migrations only.
  // Automatic catalogue seeding is ALWAYS disabled on HTTP requests across every environment.
  return {
    environment: info.environment,
    source: info.source,
    autoMigrate: true,
    autoSeed: false,
    failClosed: false,
    reason:
      info.environment === 'preview'
        ? 'Preview allows concurrency-safe migrations only; catalogue seeding requires explicit scripts.'
        : 'Non-production environment allows concurrency-safe migrations only; catalogue seeding requires explicit scripts.',
  };
}
