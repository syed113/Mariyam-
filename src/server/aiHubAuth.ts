import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

// Derive HMAC signing secret from configured server env secret so tokens verify across
// serverless/multi-instance deployments. Falls back to ephemeral CSPRNG bytes when unset.
function getSigningSecret(): Buffer {
  const configured = (process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_HUB_KEY || '').trim();
  if (configured) {
    return crypto.createHash('sha256').update(`mm-admin-session-v1:${configured}`, 'utf8').digest();
  }
  return ephemeralSecret;
}
const ephemeralSecret = crypto.randomBytes(32);
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (short-lived in-memory session)

// First-run fallback credential hash (used only when process.env.ADMIN_HUB_KEY is unset).
interface StoredCredential {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

let claimedCredential: StoredCredential | null = null;

function sha256Digest(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function safeEqualStrings(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

function hashPasscode(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

function getEnvAdminKey(): string {
  return (process.env.ADMIN_HUB_KEY || '').trim();
}

export function getAuthStatus(): {
  envConfigured: boolean;
  authKeyPersisted: boolean;
  needsSetup: boolean;
  configured: boolean;
} {
  const envConfigured = getEnvAdminKey().length > 0;
  const claimed = claimedCredential !== null;
  return {
    envConfigured,
    authKeyPersisted: envConfigured,
    needsSetup: !envConfigured && !claimed,
    configured: envConfigured || claimed,
  };
}

export function claimInitialPasscode(passcode: string): { ok: boolean; error?: string; token?: string } {
  const envKey = getEnvAdminKey();
  if (envKey.length > 0) {
    return { ok: false, error: 'ADMIN_HUB_KEY is already configured on the server.' };
  }
  if (claimedCredential !== null) {
    return { ok: false, error: 'Admin access key has already been set.' };
  }
  if (typeof passcode !== 'string' || passcode.trim().length < 8) {
    return { ok: false, error: 'Passcode must be at least 8 characters long.' };
  }
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasscode(passcode.trim(), saltHex);
  claimedCredential = {
    saltHex,
    hashHex,
    claimedAt: new Date().toISOString(),
  };
  return { ok: true, token: issueSessionToken('hub_admin') };
}

export function verifyAdminPasscode(candidate: string): boolean {
  if (typeof candidate !== 'string' || candidate.trim().length === 0) {
    return false;
  }
  const trimmed = candidate.trim();
  const envKey = getEnvAdminKey();
  if (envKey.length > 0) {
    return safeEqualStrings(trimmed, envKey);
  }
  if (!claimedCredential) {
    return false;
  }
  const computedHex = hashPasscode(trimmed, claimedCredential.saltHex);
  const a = Buffer.from(computedHex, 'hex');
  const b = Buffer.from(claimedCredential.hashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function issueSessionToken(subject: string): string {
  const payload = {
    sub: subject,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): { valid: true; sub: string } | { valid: false } {
  if (typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return { valid: false };
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      iat?: number;
      exp?: number;
    };
    if (
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number' ||
      payload.iat > Date.now() + 60_000 ||
      Date.now() > payload.exp
    ) {
      return { valid: false };
    }
    return { valid: true, sub: typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : 'hub_admin' };
  } catch {
    return { valid: false };
  }
}

export function getHubAdminSubject(req: Request): string | null {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified.valid) {
      return verified.sub;
    }
  }

  // Allow direct header verification for server-to-server callers when ADMIN_HUB_KEY is set
  const headerKey = typeof req.headers['x-admin-hub-key'] === 'string' ? req.headers['x-admin-hub-key'] : '';
  if (headerKey && verifyAdminPasscode(headerKey)) {
    return 'server_key_admin';
  }

  return null;
}

export function isHubAdminRequest(req: Request): boolean {
  return getHubAdminSubject(req) !== null;
}

export function requireHubAdmin(req: Request, res: Response, next: NextFunction): void {
  const headerKey = typeof req.headers['x-admin-hub-key'] === 'string' ? req.headers['x-admin-hub-key'] : '';
  const subject = getHubAdminSubject(req);
  if (subject) {
    res.locals.adminSubject = subject;
    next();
    return;
  }

  // Rate-limit failed direct X-Admin-Hub-Key header attempts so callers cannot bypass /login throttling
  if (headerKey) {
    const allowed = consumeRateLimitToken(req, 'ai_hub_header_auth_fail', 10, 10 * 60 * 1000);
    if (!allowed) {
      res.status(429).json({ error: 'Too many failed authentication attempts. Please wait a few minutes and try again.' });
      return;
    }
  }

  res.status(401).json({ error: 'Authentication required for admin operations.' });
}

// ==========================================
// Sliding-window in-memory rate limiter
// ==========================================
interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

function consumeRateLimitToken(req: Request, bucket: string, maxRequests: number, windowMs: number): boolean {
  // Uses Express req.ip (requires app.set('trust proxy', 1) when behind a reverse proxy).
  const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${bucket}:${rawIp}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const existing = rateBuckets.get(key) || { timestamps: [] };
  const recent = existing.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    return false;
  }

  recent.push(now);
  rateBuckets.set(key, { timestamps: recent });

  // Light cleanup to prevent unbounded map growth
  if (rateBuckets.size > 2000) {
    for (const [entryKey, entry] of rateBuckets.entries()) {
      if (entry.timestamps.every((ts) => ts <= cutoff)) {
        rateBuckets.delete(entryKey);
      }
    }
  }

  return true;
}

export function createRateLimiter(options: { bucket: string; maxRequests: number; windowMs: number }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!consumeRateLimitToken(req, options.bucket, options.maxRequests, options.windowMs)) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }

    next();
  };
}
