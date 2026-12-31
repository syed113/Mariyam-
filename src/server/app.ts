import crypto from 'node:crypto';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { askBeautyAdvisor } from './aiService.js';
import { lookupPincode } from './pincodeService.js';
import {
  calculateCheckout,
  checkRazorpayKeyMode,
  createOrderWithIdempotency,
  createRazorpayOrderOnServer,
  getCheckoutPaymentPolicy,
  getPersistedOrders,
  markOrderPaymentVerified,
  validatePromoCode,
  validateShippingAddress,
  verifyPaymentServer,
  verifyRazorpayWebhookSignature,
} from './checkoutService.js';
import { VERIFIED_CONSUMER_CATALOG } from '../data/catalogData.js';
import { Product } from '../types/index.js';
import {
  checkDatabaseHealth,
  classifyDatabaseError,
  isDatabaseConfigured,
  runMigrations,
} from './db.js';
import { getDatabaseInitPolicy, resolveDeploymentEnvironment } from './envPolicy.js';
import {
  addUserWishlistItemInDb,
  cancelOrderInDbTransactional,
  changePasswordInDb,
  claimWebhookEventInDb,
  consumeEmailVerificationTokenInDb,
  consumePasswordResetTokenInDb,
  createEmailVerificationTokenInDb,
  createOrderInDbTransactional,
  createPasswordResetTokenInDb,
  createRefundRequestInDb,
  createUserAddressInDb,
  deleteUserAddressInDb,
  finalizeWebhookEventInDb,
  findOrderByRazorpayOrderId,
  getBeautyProfileFromDb,
  getOrderDetailForUserFromDb,
  getUserBySessionToken,
  getUserCartFromDb,
  linkRazorpayOrderIdInDb,
  listAllOrdersForAdminFromDb,
  listOrdersForUserFromDb,
  listUserAddressesFromDb,
  listUserWishlistFromDb,
  loginUserInDb,
  recordPaymentVerificationInDb,
  registerUserInDb,
  removeUserWishlistItemInDb,
  replaceUserCartInDb,
  revokeSessionInDb,
  updateOrderStatusByAdminInDb,
  updateUserAddressInDb,
  updateUserProfileInDb,
  upsertBeautyProfileInDb,
  writeAdminAuditLogToDb,
} from './pgRepository.js';
import {
  getServerProducts,
  addServerProduct,
  updateServerProduct,
  deleteServerProduct,
  getServerWarehouseInventory,
  updateWarehouseStock,
  getServerAuditLogs,
  calculateAnalytics,
  validateBulkImport,
  commitBulkImport,
  bulkUpdateServerProducts,
} from './adminService.js';
import {
  getBpcProducts,
  getBpcProductBySku,
  getBpcSummary,
  updateBpcProduct,
  linkDriveAssetToBpcSku,
  confirmAllBpcAuthorizations,
  importBpcCatalogIdempotent,
  rollbackBpcImport,
  sanitizePublicBpcProduct,
} from './bpcService.js';
import {
  getAuthStatus,
  claimInitialPasscode,
  verifyAdminPasscode,
  issueSessionToken,
  isHubAdminRequest,
  requireHubAdmin,
  createRateLimiter,
} from './aiHubAuth.js';
import {
  getPublicHubPreviews,
  getPublicNetworkStats,
  submitVendorInquiry,
  registerPipelineHub,
  appendConsentGrant,
  appendConsentRevocation,
  getAdminOverview,
  getAdminHubs,
  createAdminHub,
  bulkImportAdminHubs,
  updateAdminHub,
  getAdminBatches,
  createAdminBatch,
  updateAdminBatch,
  getAdminConsentLogs,
  getAdminVendorInquiries,
  updateAdminVendorInquiry,
} from './aiHubService.js';

function paramString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] || '') : (value || '');
}

function sanitizePublicProduct(product: Product): Product {
  const publicProduct = { ...product };
  delete publicProduct.b2bPrice;
  delete publicProduct.tradeMarginPercent;
  delete publicProduct.gstInfo;
  delete publicProduct.reviewFlags;
  delete publicProduct.incompleteFields;
  delete publicProduct.supplierDocuments;
  return publicProduct;
}

export interface DatabaseInitResult {
  ran: boolean;
  reason: string;
  applied?: string[];
  alreadyApplied?: string[];
}

let dbInitPromise: Promise<DatabaseInitResult> | null = null;
let dbInitCacheKey: string | null = null;

export function resetDatabaseInitStateForTests(): void {
  dbInitPromise = null;
  dbInitCacheKey = null;
}

export async function ensureDatabaseInitialized(): Promise<DatabaseInitResult> {
  if (!isDatabaseConfigured()) {
    return { ran: false, reason: 'database_not_configured' };
  }

  const policy = getDatabaseInitPolicy();
  if (!policy.autoMigrate) {
    return {
      ran: false,
      reason: policy.environment === 'ambiguous' ? 'ambiguous_environment_blocked' : 'auto_init_disabled',
    };
  }

  const urlDigest = crypto
    .createHash('sha256')
    .update((process.env.DATABASE_URL || '').trim(), 'utf8')
    .digest('hex')
    .slice(0, 12);
  const key = `${policy.environment}:${urlDigest}`;

  if (!dbInitPromise || dbInitCacheKey !== key) {
    dbInitCacheKey = key;
    dbInitPromise = (async () => {
      const mig = await runMigrations();
      console.log(
        `[Mariyam Maquillage DB] Connected (env=${policy.environment}). Migrations applied=${mig.applied.length}, alreadyApplied=${mig.alreadyApplied.length}. Auto-seed=disabled.`
      );
      return {
        ran: true,
        reason: 'migrations_verified',
        applied: mig.applied,
        alreadyApplied: mig.alreadyApplied,
      };
    })().catch((err) => {
      dbInitPromise = null;
      dbInitCacheKey = null;
      const classified = classifyDatabaseError(err);
      console.error(`[Mariyam Maquillage DB] Lazy init error: code=${classified.errorCode}`);
      throw err;
    });
  }
  return dbInitPromise;
}

export function createApiApp(): express.Express {
  const app = express();
  const envInfo = resolveDeploymentEnvironment();
  const isStrictEnv = envInfo.isStrictSecurity;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>(
    [
      process.env.VITE_SITE_URL,
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
      ...(process.env.ALLOWED_ORIGINS || '').split(','),
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .map((s) => (s || '').trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  app.use(
    '/api',
    cors((req, callback) => {
      const rawOrigin = req.headers.origin;
      const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
      if (!origin || !isStrictEnv) {
        callback(null, {
          origin: true,
          credentials: false,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Hub-Key', 'Idempotency-Key'],
        });
        return;
      }

      const normalized = origin.trim().replace(/\/+$/, '');
      let matchesHost = false;
      try {
        const forwarded = req.headers['x-forwarded-host'];
        const rawHost = Array.isArray(forwarded) ? forwarded[0] : (forwarded || req.headers.host || '');
        const host = String(rawHost).split(',')[0].trim();
        matchesHost = Boolean(host && new URL(normalized).host === host);
      } catch {
        matchesHost = false;
      }

      if (allowedOrigins.has(normalized) || matchesHost) {
        callback(null, {
          origin: true,
          credentials: false,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Hub-Key', 'Idempotency-Key'],
        });
        return;
      }

      callback(new Error('Origin not allowed by CORS policy.'));
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        if (buf && buf.length > 0) {
          (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    })
  );

  app.use((err: Error & { type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (err?.message === 'Origin not allowed by CORS policy.') {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return;
    }
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    next(err);
  });

  const publicApiRateLimit = createRateLimiter({ bucket: 'public_api', maxRequests: 60, windowMs: 10 * 60 * 1000 });
  const authLoginRateLimit = createRateLimiter({ bucket: 'customer_auth_login', maxRequests: 10, windowMs: 15 * 60 * 1000 });
  const authRegisterRateLimit = createRateLimiter({ bucket: 'customer_auth_register', maxRequests: 10, windowMs: 15 * 60 * 1000 });
  const passwordResetRateLimit = createRateLimiter({ bucket: 'customer_password_reset', maxRequests: 5, windowMs: 15 * 60 * 1000 });
  const errorPayload = (message: string, err?: unknown) =>
    isStrictEnv
      ? { error: message }
      : { error: message, details: err instanceof Error ? err.message : undefined };

  // ==========================================
  // API ROUTES
  // ==========================================

  // Lazy DB migration guard for non-production runtimes only.
  // Production and ambiguous environments NEVER auto-migrate; NO environment auto-seeds on HTTP requests.
  app.use(
    [
      '/api/auth',
      '/api/addresses',
      '/api/cart',
      '/api/wishlist',
      '/api/profile',
      '/api/orders',
      '/api/admin/orders',
      '/api/checkout/create-order',
      '/api/payment',
      '/api/webhooks/razorpay',
    ],
    async (_req: Request, _res: Response, next: NextFunction) => {
      if (isDatabaseConfigured()) {
        await ensureDatabaseInitialized().catch(() => {
          // Individual handlers surface 503/500 cleanly if DB is down
        });
      }
      next();
    }
  );

  // Health & Environment info (strictly read-only; never runs migrations or seeding)
  app.get('/api/health', async (_req: Request, res: Response) => {
    const liveEnvInfo = resolveDeploymentEnvironment();
    const initPolicy = getDatabaseInitPolicy();
    const isServerless = liveEnvInfo.isVercel;
    const keyMode = checkRazorpayKeyMode();
    let dbHealth: Awaited<ReturnType<typeof checkDatabaseHealth>>;
    try {
      dbHealth = await checkDatabaseHealth();
    } catch {
      dbHealth = {
        configured: isDatabaseConfigured(),
        connected: false,
        migrationsApplied: false,
        error: 'Database health check failed',
      };
    }
    res.json({
      status: 'healthy',
      brand: 'Mariyam Maquillage',
      tagline: 'Your Beauty, Your Power!',
      environment: liveEnvInfo.environment,
      environmentSource: liveEnvInfo.source,
      runtime: isServerless ? 'vercel-serverless' : 'node-server',
      databaseInitPolicy: {
        autoMigrate: initPolicy.autoMigrate,
        autoSeed: initPolicy.autoSeed,
        failClosed: initPolicy.failClosed,
      },
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      razorpayConfigured: keyMode.configured,
      razorpayMode: !keyMode.configured ? 'disabled' : keyMode.isTestKey ? 'test' : keyMode.livePaymentsEnabled ? 'live' : 'live-locked',
      storageMode: dbHealth.connected
        ? 'postgres'
        : dbHealth.configured
        ? 'postgres-degraded'
        : isServerless
        ? 'ephemeral-serverless'
        : 'file-fallback',
      database: dbHealth,
      hubs: ['Bengaluru Central', 'Bhopal Regional', 'Pan-India Surface'],
      currency: 'INR (₹)',
      version: '1.0.0-production',
    });
  });

  // Public runtime flags (non-secret) so frontend displays honest backend/payment mode
  app.get('/api/config/public', (_req: Request, res: Response) => {
    const liveEnvInfo = resolveDeploymentEnvironment();
    const policy = getCheckoutPaymentPolicy();
    res.json({
      environment: liveEnvInfo.environment,
      databaseConfigured: isDatabaseConfigured(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      razorpayConfigured: policy.razorpayConfigured,
      razorpayMode: policy.razorpayMode,
      emailDeliveryConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
      paymentsEnabled: policy.onlinePaymentsEnabled,
      onlinePaymentsEnabled: policy.onlinePaymentsEnabled,
      codEnabled: policy.codEnabled,
      checkoutEnabled: policy.checkoutEnabled,
      paymentMethods: policy.paymentMethods,
      previewMode: liveEnvInfo.environment === 'preview' || !isDatabaseConfigured() || !policy.onlinePaymentsEnabled,
      freeShippingThreshold: 999,
      flatShippingFee: 99,
      expressSurcharge: 150,
    });
  });

  // Public Consumer Catalog (verified 100 SKUs; strips B2B/wholesale/audit fields)
  app.get('/api/products', publicApiRateLimit, (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const inStockOnly = req.query.inStock === 'true';
    const minPrice = req.query.minPrice !== undefined ? Number(req.query.minPrice) : 0;
    const maxPrice = req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : Infinity;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : '';

    const items = VERIFIED_CONSUMER_CATALOG.filter((p) => {
      if (category && category !== 'All' && p.category !== category && p.department !== category) return false;
      if (brand && p.brand.toLowerCase() !== brand.toLowerCase()) return false;
      if (inStockOnly && (!p.inStock || p.stockCount <= 0)) return false;
      if (Number.isFinite(minPrice) && p.price < minPrice) return false;
      if (Number.isFinite(maxPrice) && p.price > maxPrice) return false;
      if (search) {
        const hay = [p.sku, p.name, p.brand, p.subcategory, p.category, p.description, ...(p.concerns || [])]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    }).map(sanitizePublicProduct);

    if (sort === 'price-low') items.sort((a, b) => a.price - b.price);
    else if (sort === 'price-high') items.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') items.sort((a, b) => b.rating - a.rating);
    else if (sort === 'newest') items.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));

    res.json({ products: items, total: items.length });
  });

  app.get('/api/products/:slugOrId', publicApiRateLimit, (req: Request, res: Response) => {
    const key = paramString(req.params.slugOrId).trim();
    const keyLower = key.toLowerCase();
    const product = VERIFIED_CONSUMER_CATALOG.find(
      (p) => p.slug === key || p.id === key || p.sku.toLowerCase() === keyLower
    );
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json({ product: sanitizePublicProduct(product) });
  });

  // Server-side Coupon Validation
  app.post('/api/coupons/validate', publicApiRateLimit, (req: Request, res: Response) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const subtotal = Number(req.body?.subtotal ?? 0);
    if (!code.trim()) {
      return res.status(400).json({ valid: false, error: 'Promo code is required.' });
    }
    const result = validatePromoCode(code, subtotal);
    res.status(result.valid ? 200 : 400).json(result);
  });

  // Customer Accounts & Sessions (PostgreSQL-backed; returns 503 when DATABASE_URL is unset)
  const extractBearer = (req: Request): string => {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  };

  const requireCustomer = async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      res.status(503).json({ error: 'This feature requires DATABASE_URL to be configured.' });
      return null;
    }
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return null;
    }
    try {
      const user = await getUserBySessionToken(token);
      if (!user) {
        res.status(401).json({ error: 'Invalid or expired session.' });
        return null;
      }
      return user;
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to verify customer session.', err));
      return null;
    }
  };

  app.post('/api/auth/register', authRegisterRateLimit, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Account persistence requires DATABASE_URL to be configured.' });
    }
    try {
      const { email, password, name, phone } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string') {
        return res.status(400).json({ error: 'email, password, and name are required.' });
      }
      const result = await registerUserInDb({
        email,
        password,
        name,
        phone: typeof phone === 'string' ? phone : undefined,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.status(201).json({ user: result.user, token: result.sessionToken });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Registration failed.', err));
    }
  });

  app.post('/api/auth/login', authLoginRateLimit, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Account persistence requires DATABASE_URL to be configured.' });
    }
    try {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'email and password are required.' });
      }
      const result = await loginUserInDb({ email, password });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ user: result.user, token: result.sessionToken });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Sign-in failed.', err));
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (isDatabaseConfigured() && token) {
      await revokeSessionInDb(token).catch(() => {});
    }
    res.json({ success: true });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    res.json({ user });
  });

  app.get('/api/auth/profile', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    res.json({ user });
  });

  app.put('/api/auth/profile', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const result = await updateUserProfileInDb(user.id, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        phone: req.body?.phone === null ? null : typeof req.body?.phone === 'string' ? req.body.phone : undefined,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ user: result.user });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to update profile.', err));
    }
  });

  app.post('/api/auth/change-password', authLoginRateLimit, async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'currentPassword and newPassword are required.' });
    }
    try {
      const result = await changePasswordInDb({ userId: user.id, currentPassword, newPassword });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ success: true, token: result.sessionToken });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to update password.', err));
    }
  });

  app.post('/api/auth/forgot-password', passwordResetRateLimit, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Password reset requires DATABASE_URL to be configured.' });
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    try {
      await createPasswordResetTokenInDb(email);
      // Always return generic message to prevent email enumeration; never expose raw tokens.
      res.json({
        success: true,
        emailDeliveryConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
        message: 'If an account exists for this email, a password reset link will be sent once email delivery is configured.',
      });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Unable to process password reset request.', err));
    }
  });

  app.post('/api/auth/reset-password', passwordResetRateLimit, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Password reset requires DATABASE_URL to be configured.' });
    }
    const { token, newPassword } = req.body || {};
    if (typeof token !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'token and newPassword are required.' });
    }
    try {
      const result = await consumePasswordResetTokenInDb({ token, newPassword });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ success: true, message: 'Password updated. Please sign in with your new password.' });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Unable to reset password.', err));
    }
  });

  app.post('/api/auth/request-email-verification', passwordResetRateLimit, async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      await createEmailVerificationTokenInDb(user.id);
      res.json({
        success: true,
        emailDeliveryConfigured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_URL),
        message: (process.env.RESEND_API_KEY || process.env.SMTP_URL)
          ? 'Verification email queued.'
          : 'Verification token generated, but email delivery (RESEND_API_KEY/SMTP_URL) is not yet configured.',
      });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to generate verification request.', err));
    }
  });

  app.post('/api/auth/verify-email', passwordResetRateLimit, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Email verification requires DATABASE_URL to be configured.' });
    }
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    try {
      const result = await consumeEmailVerificationTokenInDb(token);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ success: true, message: 'Email verified.' });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Unable to verify email.', err));
    }
  });

  // Saved Addresses (strictly scoped to authenticated user)
  app.get('/api/addresses', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const addresses = await listUserAddressesFromDb(user.id);
      res.json({ addresses });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to load addresses.', err));
    }
  });

  app.post('/api/addresses', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    const valid = validateShippingAddress(req.body);
    if (!valid.ok) {
      return res.status(400).json({ error: valid.error });
    }
    try {
      const address = await createUserAddressInDb(user.id, {
        ...valid.value,
        isDefault: Boolean(req.body?.isDefault),
      });
      res.status(201).json({ address });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to save address.', err));
    }
  });

  app.put('/api/addresses/:id', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    const valid = validateShippingAddress(req.body);
    if (!valid.ok) {
      return res.status(400).json({ error: valid.error });
    }
    try {
      const updated = await updateUserAddressInDb(user.id, paramString(req.params.id), {
        ...valid.value,
        isDefault: Boolean(req.body?.isDefault),
      });
      if (!updated) {
        return res.status(404).json({ error: 'Address not found.' });
      }
      res.json({ address: updated });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to update address.', err));
    }
  });

  app.delete('/api/addresses/:id', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const deleted = await deleteUserAddressInDb(user.id, paramString(req.params.id));
      if (!deleted) {
        return res.status(404).json({ error: 'Address not found.' });
      }
      res.json({ success: true });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to delete address.', err));
    }
  });

  // Persistent Cart & Wishlist (strictly scoped to authenticated user)
  app.get('/api/cart', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const items = await getUserCartFromDb(user.id);
      res.json({ items });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to load cart.', err));
    }
  });

  app.put('/api/cart', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    if (!Array.isArray(req.body?.items)) {
      return res.status(400).json({ error: 'items array is required.' });
    }
    try {
      const result = await replaceUserCartInDb(user.id, req.body.items);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ success: true, count: result.count });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to sync cart.', err));
    }
  });

  app.get('/api/wishlist', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const productIds = await listUserWishlistFromDb(user.id);
      res.json({ productIds });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to load wishlist.', err));
    }
  });

  app.post('/api/wishlist/:productId', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const ok = await addUserWishlistItemInDb(user.id, paramString(req.params.productId));
      if (!ok) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      res.status(201).json({ success: true });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to update wishlist.', err));
    }
  });

  app.delete('/api/wishlist/:productId', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      await removeUserWishlistItemInDb(user.id, paramString(req.params.productId));
      res.json({ success: true });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to remove wishlist item.', err));
    }
  });

  app.get('/api/profile/beauty', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const profile = await getBeautyProfileFromDb(user.id);
      res.json({ profile });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to load beauty profile.', err));
    }
  });

  app.put('/api/profile/beauty', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const profile = await upsertBeautyProfileInDb(user.id, (req.body || {}) as Record<string, unknown>);
      res.json({ profile });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to save beauty profile.', err));
    }
  });

  // Customer Orders (IDOR-safe: strictly scoped to authenticated user)
  app.get('/api/orders/me', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const orders = await listOrdersForUserFromDb(user.id);
      res.json({ orders });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to fetch customer orders.', err));
    }
  });

  app.get('/api/orders/:orderId', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const order = await getOrderDetailForUserFromDb(paramString(req.params.orderId), user.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      res.json({ order });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to fetch order details.', err));
    }
  });

  app.post('/api/orders/:orderId/cancel', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    try {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const result = await cancelOrderInDbTransactional({
        orderIdOrNumber: paramString(req.params.orderId),
        userId: user.id,
        reason,
        actor: user.email,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ success: true, orderNumber: result.orderNumber, restoredUnits: result.restoredUnits });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to cancel order.', err));
    }
  });

  app.post('/api/orders/:orderId/refund-request', async (req: Request, res: Response) => {
    const user = await requireCustomer(req, res);
    if (!user) return;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    const idempotencyKey = (req.header('Idempotency-Key') || '').trim() || undefined;
    try {
      const result = await createRefundRequestInDb({
        orderIdOrNumber: paramString(req.params.orderId),
        userId: user.id,
        reason,
        idempotencyKey,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.status(201).json({
        success: true,
        refund: result.refund,
        liveGatewayRefundExecuted: false,
        message: 'Refund request recorded for admin review. No automated gateway refund was issued.',
      });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to submit refund request.', err));
    }
  });

  // Admin: Order Management (Protected by server-side admin authentication)
  app.get('/api/admin/orders', requireHubAdmin, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.json({ orders: getPersistedOrders(), storageMode: 'file-fallback' });
    }
    try {
      const orders = await listAllOrdersForAdminFromDb({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      res.json({ orders, storageMode: 'postgres' });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to list orders.', err));
    }
  });

  app.patch('/api/admin/orders/:orderId/status', requireHubAdmin, async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Order lifecycle updates require DATABASE_URL.' });
    }
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status : '';
    const actor = String(res.locals.adminSubject || 'admin');
    try {
      const result = await updateOrderStatusByAdminInDb({
        orderIdOrNumber: paramString(req.params.orderId),
        nextStatus,
        actor,
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      res.json({ order: result.order });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to update order status.', err));
    }
  });

  app.post('/api/admin/orders/:orderId/refund', requireHubAdmin, async (req: Request, res: Response) => {
    if (process.env.ENABLE_LIVE_PAYMENTS !== 'true') {
      if (isDatabaseConfigured()) {
        await writeAdminAuditLogToDb({
          actor: String(res.locals.adminSubject || 'admin'),
          role: 'order_manager',
          action: 'REFUND_BLOCKED_LIVE_DISABLED',
          entity: 'Order',
          entityId: paramString(req.params.orderId),
          details: 'Blocked automated gateway refund because ENABLE_LIVE_PAYMENTS is false.',
        }).catch(() => {});
      }
      return res.status(403).json({
        error: 'Automated Razorpay refunds are locked because ENABLE_LIVE_PAYMENTS is false.',
      });
    }
    return res.status(501).json({
      error: 'Live Razorpay refund API dispatch requires explicit owner activation and webhook verification.',
    });
  });

  // Pincode Serviceability Engine
  app.post('/api/pincode/check', publicApiRateLimit, (req: Request, res: Response) => {
    const { pincode } = req.body;
    if (!pincode || typeof pincode !== 'string') {
      return res.status(400).json({ error: 'Pincode is required.' });
    }
    const result = lookupPincode(pincode);
    res.json(result);
  });

  // Gemini AI Beauty Concierge
  app.post('/api/ai/advisor', publicApiRateLimit, async (req: Request, res: Response) => {
    try {
      const { message, userProfile, history } = req.body;
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Message query is required.' });
      }
      const response = await askBeautyAdvisor({ message, userProfile, history });
      res.json(response);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to process AI beauty consultation.', err));
    }
  });

  // Server-side Cart & Checkout Calculation (Strict price & tax validation)
  app.post('/api/checkout/calculate', publicApiRateLimit, (req: Request, res: Response) => {
    try {
      const result = calculateCheckout(req.body);
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to calculate checkout values.', err));
    }
  });

  // Secure Order Creation (always recomputes prices, stock, delivery, and payment policy server-side)
  app.post('/api/checkout/create-order', publicApiRateLimit, async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      // Never accept raw card PAN, expiry, or CVC fields on our servers.
      const forbiddenCardKeys = ['cardNumber', 'cardExpiry', 'cardCvc', 'cvc', 'cvv', 'card', 'pan', 'securityCode'];
      for (const key of forbiddenCardKeys) {
        if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
          return res.status(400).json({
            error: 'Raw card details are never accepted or stored by this server.',
            code: 'RAW_CARD_DATA_REJECTED',
          });
        }
      }

      const { calculation, items, promoCode, deliveryMethod, shippingAddress, paymentMethod, city, pincode } = body;
      if ((!calculation && !Array.isArray(items)) || !shippingAddress || !paymentMethod) {
        return res.status(400).json({ error: 'Missing required order placement payload.' });
      }
      const allowedMethods = new Set(['UPI', 'UPI / Netbanking', 'Credit/Debit Card', 'Net Banking', 'Cash on Delivery', 'Razorpay']);
      if (typeof paymentMethod !== 'string' || !allowedMethods.has(paymentMethod)) {
        return res.status(400).json({ error: 'Unsupported payment method.', code: 'UNSUPPORTED_PAYMENT_METHOD' });
      }

      // Enforce payment / COD availability policy BEFORE any DB order insert or stock deduction.
      const paymentPolicy = getCheckoutPaymentPolicy();
      const isCod = paymentMethod === 'Cash on Delivery';
      if (isCod && !paymentPolicy.codEnabled) {
        return res.status(503).json({
          error: 'Cash on Delivery is currently disabled in this environment. No order has been created and nothing has been charged.',
          code: 'COD_DISABLED',
        });
      }
      if (!isCod && !paymentPolicy.onlinePaymentsEnabled) {
        return res.status(503).json({
          error: 'Online payments are currently disabled in this preview environment. No card, UPI, or bank account can be charged and no order has been created.',
          code: 'PAYMENTS_DISABLED',
        });
      }

      const addrCheck = validateShippingAddress(shippingAddress);
      if (!addrCheck.ok) {
        return res.status(400).json({ error: addrCheck.error });
      }

      // Strictly strip any client-submitted prices, discounts, shipping, totals, or payment statuses.
      const rawItems = Array.isArray(items)
        ? items.map((i: { productId?: unknown; quantity?: unknown; shadeId?: unknown }) => ({
            productId: typeof i?.productId === 'string' ? i.productId : '',
            quantity: Number(i?.quantity),
            shadeId: typeof i?.shadeId === 'string' ? i.shadeId : undefined,
          }))
        : Array.isArray((calculation as { verifiedItems?: unknown })?.verifiedItems)
        ? ((calculation as { verifiedItems: Array<{ productId?: unknown; quantity?: unknown; shadeId?: unknown }> }).verifiedItems).map((i) => ({
            productId: typeof i?.productId === 'string' ? i.productId : '',
            quantity: Number(i?.quantity),
            shadeId: typeof i?.shadeId === 'string' ? i.shadeId : undefined,
          }))
        : [];
      const resolvedPin = typeof pincode === 'string' && pincode.trim() ? pincode.trim() : addrCheck.value.postalCode;
      const resolvedCity = typeof city === 'string' && city.trim() ? city.trim() : addrCheck.value.city;
      const authoritativeCalc = calculateCheckout({
        items: rawItems,
        promoCode:
          typeof promoCode === 'string'
            ? promoCode
            : typeof (calculation as { appliedCoupon?: { code?: unknown } })?.appliedCoupon?.code === 'string'
            ? (calculation as { appliedCoupon: { code: string } }).appliedCoupon.code
            : undefined,
        pincode: resolvedPin,
        city: resolvedCity,
        deliveryMethod: deliveryMethod === 'express' ? 'express' : 'standard',
      });
      if (!authoritativeCalc.valid || authoritativeCalc.verifiedItems.length === 0) {
        return res.status(400).json({
          error: authoritativeCalc.errors[0] || 'Cart validation failed.',
          errors: authoritativeCalc.errors,
        });
      }
      if (!authoritativeCalc.pincodeDetails.serviceable) {
        return res.status(400).json({ error: 'Delivery is not currently serviceable for this PIN code.' });
      }
      if (isCod && !authoritativeCalc.pincodeDetails.codAvailable) {
        return res.status(400).json({ error: 'Cash on Delivery is not available for this PIN code.' });
      }

      const headerKey = req.header('Idempotency-Key');
      const bodyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;
      const idempotencyKey = (headerKey || bodyKey || '').trim().slice(0, 128) || undefined;

      if (isDatabaseConfigured()) {
        const bearer = extractBearer(req);
        const sessionUser = bearer ? await getUserBySessionToken(bearer) : null;
        const dbResult = await createOrderInDbTransactional({
          userId: sessionUser?.id || null,
          idempotencyKey,
          items: authoritativeCalc.verifiedItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            shadeId: i.shadeId,
          })),
          shippingAddress: addrCheck.value,
          paymentMethod: paymentMethod as 'UPI' | 'Credit/Debit Card' | 'Net Banking' | 'Cash on Delivery',
          promoCode: authoritativeCalc.appliedCoupon?.code,
          subtotal: authoritativeCalc.subtotal,
          shipping: authoritativeCalc.shipping,
          discount: authoritativeCalc.discount,
          tax: authoritativeCalc.tax,
          total: authoritativeCalc.total,
          city: resolvedCity,
          pincode: resolvedPin,
          courierName: resolvedPin.startsWith('560')
            ? 'Delhivery Express Indiranagar Hub'
            : resolvedPin.startsWith('462')
            ? 'BlueDart Air MP Nagar Hub'
            : 'Shadowfax Express Surface',
          estimatedDelivery: resolvedPin.startsWith('560') || resolvedPin.startsWith('462') ? 'Tomorrow by 8:00 PM' : '3-4 Business Days',
        });
        if (!dbResult.ok) {
          return res.status(dbResult.status).json({ error: dbResult.error });
        }
        return res.status(dbResult.duplicate ? 200 : 201).json({
          id: dbResult.orderId,
          orderNumber: dbResult.orderNumber,
          subtotal: authoritativeCalc.subtotal,
          shipping: authoritativeCalc.shipping,
          discount: authoritativeCalc.discount,
          total: dbResult.total,
          status: dbResult.status,
          paymentStatus: dbResult.paymentStatus,
          duplicate: dbResult.duplicate,
          persistedTo: 'postgres',
        });
      }

      if (envInfo.isStrictSecurity || envInfo.isVercel) {
        return res.status(503).json({
          error: 'Order placement requires DATABASE_URL to be configured in this environment. Fallback file writes are disabled.',
        });
      }

      const { order, duplicate } = createOrderWithIdempotency({
        calculation: authoritativeCalc,
        shippingAddress: addrCheck.value,
        paymentMethod: paymentMethod as 'UPI' | 'Credit/Debit Card' | 'Net Banking' | 'Cash on Delivery',
        city: addrCheck.value.city,
        pincode: addrCheck.value.postalCode,
        idempotencyKey,
      });
      res.status(duplicate ? 200 : 201).json(duplicate ? { ...order, duplicate: true } : order);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to create order on server.', err));
    }
  });

  // Server-side Razorpay Order Creation (Test-mode only while ENABLE_LIVE_PAYMENTS !== 'true')
  app.post('/api/payment/create-order', publicApiRateLimit, async (req: Request, res: Response) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!orderId) {
      return res.status(400).json({ error: 'orderId is required.' });
    }
    try {
      if (!isDatabaseConfigured()) {
        return res.status(503).json({ error: 'Server-side Razorpay order creation requires DATABASE_URL.' });
      }
      const user = await requireCustomer(req, res);
      if (!user) return;
      const order = await getOrderDetailForUserFromDb(orderId, user.id);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (order.payment_method === 'Cash on Delivery') {
        return res.status(409).json({ error: 'Cannot create an online payment order for a Cash on Delivery order.' });
      }
      if (order.status !== 'Pending Payment') {
        return res.status(409).json({ error: `Cannot create payment order for status "${String(order.status)}".` });
      }
      const created = await createRazorpayOrderOnServer({
        orderNumber: String(order.order_number),
        amountInr: Number(order.total_inr),
        notes: { orderNumber: String(order.order_number), environment: resolveDeploymentEnvironment().environment },
      });
      if (!created.ok) {
        return res.status(created.status).json({ error: created.error });
      }
      await linkRazorpayOrderIdInDb(String(order.id), created.razorpayOrderId);
      res.status(201).json({
        razorpayOrderId: created.razorpayOrderId,
        keyId: created.keyId,
        amountPaise: created.amountPaise,
        currency: created.currency,
        mode: created.mode,
      });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to initialize Razorpay order.', err));
    }
  });

  // Payment Verification (never marks orders Paid without authenticated owner + valid Razorpay HMAC signature)
  app.post('/api/payment/verify', publicApiRateLimit, async (req: Request, res: Response) => {
    try {
      const paymentPolicy = getCheckoutPaymentPolicy();
      if (envInfo.isStrictSecurity && !paymentPolicy.onlinePaymentsEnabled) {
        return res.status(503).json({
          verified: false,
          code: 'PAYMENTS_DISABLED',
          error: 'Online payment verification is disabled while Razorpay is not configured.',
        });
      }

      if (isDatabaseConfigured()) {
        const user = await requireCustomer(req, res);
        if (!user) return;
        const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
        if (!orderId) {
          return res.status(400).json({ verified: false, error: 'orderId is required.' });
        }
        const orderRecord = await getOrderDetailForUserFromDb(orderId, user.id);
        if (!orderRecord) {
          return res.status(404).json({ verified: false, error: 'Order not found.' });
        }
        if (orderRecord.payment_method === 'Cash on Delivery') {
          return res.status(409).json({ verified: false, error: 'Cash on Delivery orders cannot be marked prepaid.' });
        }
        if (orderRecord.status === 'Cancelled' || orderRecord.status === 'Refunded') {
          return res.status(409).json({ verified: false, error: `Cannot verify payment for a ${String(orderRecord.status)} order.` });
        }
        const result = verifyPaymentServer(req.body);
        if (result.isSandbox) {
          return res.status(503).json({
            verified: false,
            isSandbox: true,
            code: 'PAYMENTS_DISABLED',
            message: 'Simulated payment verification cannot mark orders as Paid.',
          });
        }
        const expectedRzpOrderId = orderRecord.razorpay_order_id ? String(orderRecord.razorpay_order_id) : '';
        const providedRzpOrderId = typeof req.body?.razorpayOrderId === 'string' ? req.body.razorpayOrderId.trim() : '';
        if (!expectedRzpOrderId || providedRzpOrderId !== expectedRzpOrderId) {
          return res.status(400).json({ verified: false, error: 'Razorpay order ID does not match this order.' });
        }
        const recorded = await recordPaymentVerificationInDb({
          orderId: String(orderRecord.id),
          gateway: String(result.gateway || req.body?.paymentMethod || 'Razorpay'),
          gatewayOrderId: providedRzpOrderId,
          gatewayPaymentId: result.paymentId || undefined,
          verified: result.verified,
          isSandbox: (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'),
          rawMeta: { message: result.message },
        });
        if (!recorded) {
          return res.status(409).json({ verified: false, error: 'Order state does not permit payment verification.' });
        }
        return res.status(result.verified ? 200 : 400).json(result);
      }

      const result = verifyPaymentServer(req.body);
      if (result.verified && !result.isSandbox && req.body?.orderId) {
        markOrderPaymentVerified(String(req.body.orderId), true);
      }
      const status = result.verified ? 200 : result.isSandbox ? 503 : 400;
      res.status(status).json(result);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Payment verification failed.', err));
    }
  });

  // Razorpay Signed Webhook Handler (HMAC-SHA256 rawBody + DB event deduplication)
  app.post('/api/webhooks/razorpay', async (req: Request, res: Response) => {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header('x-razorpay-signature');
    const sigCheck = verifyRazorpayWebhookSignature(rawBody || Buffer.alloc(0), signature);
    if (!sigCheck.ok) {
      if (sigCheck.reason === 'secret-missing') {
        return res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' });
      }
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Webhook persistence requires DATABASE_URL.' });
    }

    const payload = (req.body || {}) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } };
      };
    };
    const eventType = String(payload.event || 'unknown');
    const paymentEntity = payload.payload?.payment?.entity;
    const payloadHash = crypto.createHash('sha256').update(rawBody || Buffer.alloc(0)).digest('hex');
    const eventId = (req.header('x-razorpay-event-id') || payloadHash).trim().slice(0, 160);

    try {
      const claim = await claimWebhookEventInDb({
        provider: 'razorpay',
        eventId,
        eventType,
        payloadHash,
      });
      if (claim.duplicate) {
        return res.status(200).json({ received: true, duplicate: true });
      }

      if (eventType === 'payment.captured' && paymentEntity?.order_id) {
        const order = await findOrderByRazorpayOrderId(paymentEntity.order_id);
        if (!order) {
          await finalizeWebhookEventInDb({ provider: 'razorpay', eventId, status: 'ignored', errorMessage: 'Order not matched' });
          return res.status(200).json({ received: true, ignored: true });
        }
        const expectedPaise = Math.round(order.totalInr * 100);
        if (typeof paymentEntity.amount === 'number' && paymentEntity.amount !== expectedPaise) {
          await finalizeWebhookEventInDb({ provider: 'razorpay', eventId, status: 'failed', errorMessage: 'Amount mismatch' });
          return res.status(400).json({ error: 'Webhook payment amount does not match order total.' });
        }
        await recordPaymentVerificationInDb({
          orderId: order.id,
          gateway: 'Razorpay',
          gatewayOrderId: paymentEntity.order_id,
          gatewayPaymentId: paymentEntity.id,
          verified: true,
          isSandbox: (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'),
          rawMeta: { source: 'webhook', eventType },
        });
        await finalizeWebhookEventInDb({ provider: 'razorpay', eventId, status: 'processed' });
        return res.status(200).json({ received: true, processed: true });
      }

      if (eventType === 'payment.failed' && paymentEntity?.order_id) {
        const order = await findOrderByRazorpayOrderId(paymentEntity.order_id);
        if (order && order.paymentStatus !== 'Paid') {
          await recordPaymentVerificationInDb({
            orderId: order.id,
            gateway: 'Razorpay',
            gatewayOrderId: paymentEntity.order_id,
            gatewayPaymentId: paymentEntity.id,
            verified: false,
            isSandbox: (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'),
            rawMeta: { source: 'webhook', eventType },
          });
        }
        await finalizeWebhookEventInDb({ provider: 'razorpay', eventId, status: 'processed' });
        return res.status(200).json({ received: true, processed: true });
      }

      await finalizeWebhookEventInDb({ provider: 'razorpay', eventId, status: 'ignored' });
      res.status(200).json({ received: true, ignored: true });
    } catch (err: unknown) {
      await finalizeWebhookEventInDb({
        provider: 'razorpay',
        eventId,
        status: 'failed',
        errorMessage: err instanceof Error ? err.message.slice(0, 300) : 'Unhandled webhook error',
      }).catch(() => {});
      res.status(500).json(errorPayload('Webhook processing error.', err));
    }
  });

  // Admin: Catalog Management (Protected by server-side admin authentication)
  app.get('/api/admin/products', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getServerProducts());
  });

  app.post('/api/admin/products', requireHubAdmin, (req: Request, res: Response) => {
    try {
      const actor = String(res.locals.adminSubject || 'admin');
      const product = addServerProduct(req.body, actor);
      res.status(201).json(product);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to create product.', err));
    }
  });

  app.put('/api/admin/products/:id', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const updated = updateServerProduct(paramString(req.params.id), req.body, actor);
    if (!updated) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json(updated);
  });

  app.post('/api/admin/products/bulk-update', requireHubAdmin, (req: Request, res: Response) => {
    const rows = req.body?.rows;
    if (!Array.isArray(rows)) {
      return res.status(400).json({ error: 'Rows array is required.' });
    }
    const actor = String(res.locals.adminSubject || 'admin');
    const result = bulkUpdateServerProducts(rows, actor);
    res.json(result);
  });

  app.delete('/api/admin/products/:id', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const success = deleteServerProduct(paramString(req.params.id), actor);
    if (!success) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json({ success: true, message: 'Product removed from catalog.' });
  });

  // Admin: Warehouse Inventory
  app.get('/api/admin/inventory', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getServerWarehouseInventory());
  });

  app.put('/api/admin/inventory/:productId', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const updated = updateWarehouseStock(paramString(req.params.productId), req.body, actor);
    if (!updated) {
      return res.status(404).json({ error: 'Inventory reference not found.' });
    }
    res.json(updated);
  });

  // Admin: Audit Logs
  app.get('/api/admin/audit-logs', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getServerAuditLogs());
  });

  // Admin: Analytics
  app.get('/api/admin/analytics', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(calculateAnalytics(getPersistedOrders()));
  });

  // Admin: Bulk Import Validation & Commit
  app.post('/api/admin/bulk-import/validate', requireHubAdmin, (req: Request, res: Response) => {
    try {
      const { rows } = req.body;
      if (!Array.isArray(rows)) {
        return res.status(400).json({ error: 'Rows array is required.' });
      }
      const report = validateBulkImport(rows);
      res.json(report);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to validate bulk import data.', err));
    }
  });

  app.post('/api/admin/bulk-import/commit', requireHubAdmin, (req: Request, res: Response) => {
    try {
      const { validRows } = req.body;
      if (!Array.isArray(validRows)) {
        return res.status(400).json({ error: 'Valid rows array is required.' });
      }
      const actor = String(res.locals.adminSubject || 'admin');
      const committed = commitBulkImport(validRows, actor);
      res.json({ success: true, count: committed.length, products: committed });
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to commit bulk items.', err));
    }
  });

  // ==========================================
  // BEAUTY & PERSONAL CARE (50 SKUs — ISOLATED)
  // ==========================================
  app.get('/api/bpc-products', (req: Request, res: Response) => {
    const isAdmin = isHubAdminRequest(req);
    const includeDrafts = isAdmin && req.query.includeDrafts === 'true';
    const items = getBpcProducts({ includeDrafts });
    res.json(isAdmin ? items : items.map(sanitizePublicBpcProduct));
  });

  app.get('/api/bpc-products/:sku', (req: Request, res: Response) => {
    const isAdmin = isHubAdminRequest(req);
    const item = getBpcProductBySku(paramString(req.params.sku));
    if (!item || (!isAdmin && (item.publishStatus !== 'Published' || !item.isPublished))) {
      return res.status(404).json({ error: 'Beauty & Personal Care SKU not found.' });
    }
    res.json(isAdmin ? item : sanitizePublicBpcProduct(item));
  });

  app.get('/api/admin/bpc-products', requireHubAdmin, (_req: Request, res: Response) => {
    res.json({
      products: getBpcProducts({ includeDrafts: true }),
      summary: getBpcSummary(),
    });
  });

  app.put('/api/admin/bpc-products/:sku', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const result = updateBpcProduct(paramString(req.params.sku), req.body || {}, actor);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.product);
  });

  app.post('/api/admin/bpc-products/import', requireHubAdmin, (_req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    res.json(importBpcCatalogIdempotent(actor));
  });

  app.post('/api/admin/bpc-products/rollback', requireHubAdmin, (_req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    res.json(rollbackBpcImport(actor));
  });

  app.post('/api/admin/bpc-products/confirm-authorizations', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
    res.json(confirmAllBpcAuthorizations(actor, notes));
  });

  app.post('/api/admin/bpc-products/:sku/link-drive-asset', requireHubAdmin, (req: Request, res: Response) => {
    const actor = String(res.locals.adminSubject || 'admin');
    const result = linkDriveAssetToBpcSku(paramString(req.params.sku), req.body || {}, actor);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.product);
  });

  // ==========================================
  // AI HUB & FIELD OPERATIONS (BHOPAL B2B)
  // ==========================================
  const vendorInquiryRateLimit = createRateLimiter({ bucket: 'ai_hub_vendor_inquiry', maxRequests: 20, windowMs: 10 * 60 * 1000 });
  const joinRateLimit = createRateLimiter({ bucket: 'ai_hub_join', maxRequests: 20, windowMs: 10 * 60 * 1000 });
  const consentRateLimit = createRateLimiter({ bucket: 'ai_hub_consent', maxRequests: 40, windowMs: 10 * 60 * 1000 });
  const authRateLimit = createRateLimiter({ bucket: 'ai_hub_auth', maxRequests: 10, windowMs: 10 * 60 * 1000 });

  // Public anonymized stats and directory preview (no shop names, phones, or rates)
  app.get('/api/ai-hub/stats', (_req: Request, res: Response) => {
    res.json(getPublicNetworkStats());
  });

  app.get('/api/ai-hub/hubs-public', (_req: Request, res: Response) => {
    res.json(getPublicHubPreviews());
  });

  // Public POST endpoints (validated and IP rate limited)
  app.post('/api/ai-hub/vendor-inquiry', vendorInquiryRateLimit, (req: Request, res: Response) => {
    const result = submitVendorInquiry((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.post('/api/ai-hub/intake', vendorInquiryRateLimit, (req: Request, res: Response) => {
    const result = submitVendorInquiry((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.post('/api/ai-hub/join', joinRateLimit, (req: Request, res: Response) => {
    const result = registerPipelineHub((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.post('/api/ai-hub/consent', consentRateLimit, (req: Request, res: Response) => {
    const result = appendConsentGrant((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.post('/api/ai-hub/consent/revoke', consentRateLimit, (req: Request, res: Response) => {
    const result = appendConsentRevocation((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  // Admin auth status, first-run claim (only when ADMIN_HUB_KEY env is unset), and sign-in
  app.get('/api/admin/ai-hub/auth-status', (_req: Request, res: Response) => {
    res.json(getAuthStatus());
  });

  app.post('/api/admin/ai-hub/setup', authRateLimit, (req: Request, res: Response) => {
    if (isStrictEnv && process.env.ALLOW_RUNTIME_ADMIN_SETUP !== 'true') {
      return res.status(403).json({
        error: 'Runtime admin setup is disabled in production. Configure ADMIN_HUB_KEY in your environment.',
      });
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const result = claimInitialPasscode(passcode);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.status(201).json({ token: result.token });
  });

  app.post('/api/admin/ai-hub/login', authRateLimit, (req: Request, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!verifyAdminPasscode(passcode)) {
      return res.status(401).json({ error: 'Invalid admin access key.' });
    }
    res.json({ token: issueSessionToken('hub_admin') });
  });

  // Protected Admin Operations routes
  app.get('/api/admin/ai-hub/overview', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getAdminOverview());
  });

  app.get('/api/admin/ai-hub/hubs', requireHubAdmin, (req: Request, res: Response) => {
    const hubs = getAdminHubs({
      stage: typeof req.query.stage === 'string' ? req.query.stage : undefined,
      locality: typeof req.query.locality === 'string' ? req.query.locality : undefined,
      tradeType: typeof req.query.tradeType === 'string' ? req.query.tradeType : undefined,
      cameraReady: typeof req.query.cameraReady === 'string' ? req.query.cameraReady : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json(hubs);
  });

  app.post('/api/admin/ai-hub/hubs', requireHubAdmin, (req: Request, res: Response) => {
    const result = createAdminHub((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.post('/api/admin/ai-hub/hubs/bulk-import', requireHubAdmin, (req: Request, res: Response) => {
    const report = bulkImportAdminHubs(req.body?.rows);
    res.status(201).json(report);
  });

  app.patch('/api/admin/ai-hub/hubs/:id', requireHubAdmin, (req: Request, res: Response) => {
    const result = updateAdminHub(paramString(req.params.id), (req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  });

  app.get('/api/admin/ai-hub/batches', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getAdminBatches());
  });

  app.post('/api/admin/ai-hub/batches', requireHubAdmin, (req: Request, res: Response) => {
    const result = createAdminBatch((req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.status(201).json(result.data);
  });

  app.patch('/api/admin/ai-hub/batches/:id', requireHubAdmin, (req: Request, res: Response) => {
    const result = updateAdminBatch(paramString(req.params.id), (req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  });

  app.get('/api/admin/ai-hub/consents', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getAdminConsentLogs());
  });

  app.get('/api/admin/ai-hub/inquiries', requireHubAdmin, (_req: Request, res: Response) => {
    res.json(getAdminVendorInquiries());
  });

  app.patch('/api/admin/ai-hub/inquiries/:id', requireHubAdmin, (req: Request, res: Response) => {
    const result = updateAdminVendorInquiry(paramString(req.params.id), (req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  });

  // Never fall through to SPA index.html for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

const defaultApp = createApiApp();
export default defaultApp;
