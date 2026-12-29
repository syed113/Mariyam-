import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { askBeautyAdvisor } from './src/server/aiService';
import { lookupPincode } from './src/server/pincodeService';
import {
  calculateCheckout,
  createOrderWithIdempotency,
  getPersistedOrders,
  markOrderPaymentVerified,
  validatePromoCode,
  verifyPaymentServer,
} from './src/server/checkoutService';
import { VERIFIED_CONSUMER_CATALOG } from './src/data/catalogData';
import { Product } from './src/types';
import {
  checkDatabaseHealth,
  isDatabaseConfigured,
  runMigrations,
} from './src/server/db';
import {
  createOrderInDbTransactional,
  getUserBySessionToken,
  listOrdersForUserFromDb,
  loginUserInDb,
  recordPaymentVerificationInDb,
  registerUserInDb,
  revokeSessionInDb,
  seedCatalogIfEmpty,
} from './src/server/pgRepository';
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
} from './src/server/adminService';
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
} from './src/server/bpcService';
import {
  getAuthStatus,
  claimInitialPasscode,
  verifyAdminPasscode,
  issueSessionToken,
  isHubAdminRequest,
  requireHubAdmin,
  createRateLimiter,
} from './src/server/aiHubAuth';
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
} from './src/server/aiHubService';

const isProduction = process.env.NODE_ENV === 'production';
const PORT = parseInt(process.env.PORT || '3000', 10);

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

let dbInitPromise: Promise<void> | null = null;
async function ensureDatabaseInitialized(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const mig = await runMigrations();
      const seeded = await seedCatalogIfEmpty();
      console.log(
        `[Mariyam Maquillage DB] Connected. Migrations verified (${mig.applied.length}). Products seeded: ${seeded.productsSeeded}.`
      );
    })().catch((err) => {
      dbInitPromise = null;
      console.error('[Mariyam Maquillage DB] Lazy init error:', err);
      throw err;
    });
  }
  await dbInitPromise;
}

export function createApiApp(): express.Express {
  const app = express();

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
      if (!origin || !isProduction) {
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

  app.use(express.json({ limit: '2mb' }));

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
  const errorPayload = (message: string, err?: unknown) =>
    isProduction
      ? { error: message }
      : { error: message, details: err instanceof Error ? err.message : undefined };

  // ==========================================
  // API ROUTES
  // ==========================================

  // Lazy DB initialization for serverless runtimes (only attempts when DATABASE_URL is set)
  app.use(['/api/auth', '/api/orders', '/api/checkout/create-order', '/api/payment/verify'], async (_req: Request, _res: Response, next: NextFunction) => {
    if (isDatabaseConfigured()) {
      await ensureDatabaseInitialized().catch(() => {
        // Individual handlers surface 503/500 cleanly if DB is down
      });
    }
    next();
  });

  // Health & Environment info
  app.get('/api/health', async (_req: Request, res: Response) => {
    const dbHealth = await checkDatabaseHealth();
    const isServerless = Boolean(process.env.VERCEL);
    res.json({
      status: 'healthy',
      brand: 'Mariyam Maquillage',
      tagline: 'Your Beauty, Your Power!',
      environment: process.env.NODE_ENV || 'development',
      runtime: isServerless ? 'vercel-serverless' : 'node-server',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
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
    const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    res.json({
      databaseConfigured: isDatabaseConfigured(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      razorpayConfigured,
      paymentsEnabled: razorpayConfigured && process.env.ENABLE_LIVE_PAYMENTS === 'true',
      previewMode: !isDatabaseConfigured() || !razorpayConfigured,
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

  app.post('/api/auth/register', publicApiRateLimit, async (req: Request, res: Response) => {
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

  app.post('/api/auth/login', publicApiRateLimit, async (req: Request, res: Response) => {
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
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Account persistence requires DATABASE_URL to be configured.' });
    }
    const token = extractBearer(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const user = await getUserBySessionToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    res.json({ user });
  });

  app.get('/api/orders/me', async (req: Request, res: Response) => {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({ error: 'Order history persistence requires DATABASE_URL to be configured.' });
    }
    const token = extractBearer(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const user = await getUserBySessionToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    const orders = await listOrdersForUserFromDb(user.id);
    res.json({ orders });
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

  // Secure Order Creation (always recomputes prices, stock & draft checks server-side)
  app.post('/api/checkout/create-order', publicApiRateLimit, async (req: Request, res: Response) => {
    try {
      const { calculation, items, promoCode, deliveryMethod, shippingAddress, paymentMethod, city, pincode } = req.body;
      if ((!calculation && !Array.isArray(items)) || !shippingAddress || !paymentMethod) {
        return res.status(400).json({ error: 'Missing required order placement payload.' });
      }
      const rawItems = Array.isArray(items)
        ? items
        : Array.isArray(calculation?.verifiedItems)
        ? calculation.verifiedItems.map((i: { productId: string; quantity: number; shadeId?: string }) => ({
            productId: i.productId,
            quantity: i.quantity,
            shadeId: i.shadeId,
          }))
        : [];
      const authoritativeCalc = calculateCheckout({
        items: rawItems,
        promoCode: typeof promoCode === 'string' ? promoCode : calculation?.appliedCoupon?.code,
        pincode: typeof pincode === 'string' ? pincode : shippingAddress?.postalCode,
        city: typeof city === 'string' ? city : shippingAddress?.city,
        deliveryMethod: deliveryMethod === 'express' ? 'express' : 'standard',
      });
      if (!authoritativeCalc.valid || authoritativeCalc.verifiedItems.length === 0) {
        return res.status(400).json({
          error: authoritativeCalc.errors[0] || 'Cart validation failed.',
          errors: authoritativeCalc.errors,
        });
      }
      const headerKey = req.header('Idempotency-Key');
      const bodyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : undefined;
      const idempotencyKey = (headerKey || bodyKey || '').trim().slice(0, 128) || undefined;

      if (isDatabaseConfigured()) {
        const bearer = extractBearer(req);
        const sessionUser = bearer ? await getUserBySessionToken(bearer) : null;
        const resolvedCity = typeof city === 'string' && city.trim() ? city.trim() : (shippingAddress?.city || 'Bengaluru');
        const resolvedPin = typeof pincode === 'string' && pincode.trim() ? pincode.trim() : (shippingAddress?.postalCode || '560038');
        const dbResult = await createOrderInDbTransactional({
          userId: sessionUser?.id || null,
          idempotencyKey,
          items: authoritativeCalc.verifiedItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            shadeId: i.shadeId,
          })),
          shippingAddress,
          paymentMethod,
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
          total: dbResult.total,
          status: dbResult.status,
          paymentStatus: dbResult.paymentStatus,
          duplicate: dbResult.duplicate,
          persistedTo: 'postgres',
        });
      }

      const { order, duplicate } = createOrderWithIdempotency({
        calculation: authoritativeCalc,
        shippingAddress,
        paymentMethod,
        city,
        pincode,
        idempotencyKey,
      });
      res.status(duplicate ? 200 : 201).json(duplicate ? { ...order, duplicate: true } : order);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Failed to create order on server.', err));
    }
  });

  // Payment Verification
  app.post('/api/payment/verify', publicApiRateLimit, async (req: Request, res: Response) => {
    try {
      const result = verifyPaymentServer(req.body);
      if (isDatabaseConfigured() && req.body?.orderId) {
        await recordPaymentVerificationInDb({
          orderId: String(req.body.orderId),
          gateway: String(result.gateway || req.body?.paymentMethod || 'Razorpay'),
          gatewayOrderId: typeof req.body?.razorpayOrderId === 'string' ? req.body.razorpayOrderId : undefined,
          gatewayPaymentId: result.paymentId || undefined,
          verified: result.verified,
          isSandbox: result.isSandbox,
          rawMeta: { message: result.message },
        });
      } else if (req.body?.orderId) {
        markOrderPaymentVerified(String(req.body.orderId), result.verified);
      }
      const status = result.verified ? 200 : result.isSandbox ? 503 : 400;
      res.status(status).json(result);
    } catch (err: unknown) {
      res.status(500).json(errorPayload('Payment verification failed.', err));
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
    if (isProduction && process.env.ALLOW_RUNTIME_ADMIN_SETUP !== 'true') {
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

async function startServer() {
  const app = defaultApp;

  // ==========================================
  // FRONTEND INTEGRATION (Vite dev or Static dist)
  // ==========================================
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), 'dist')));
    app.use((req: Request, res: Response) => {
      if (req.method === 'GET' || req.method === 'HEAD') {
        res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
      } else {
        res.status(404).json({ error: 'Not found.' });
      }
    });
  }

  if (isDatabaseConfigured()) {
    try {
      await ensureDatabaseInitialized();
    } catch (err) {
      console.error('[Mariyam Maquillage DB] Migration/seed error on boot:', err);
      if (isProduction && process.env.ALLOW_DEGRADED_DB_BOOT !== 'true') {
        throw err;
      }
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Mariyam Maquillage Server] Running on http://0.0.0.0:${PORT} (env: ${process.env.NODE_ENV || 'development'}, db: ${isDatabaseConfigured() ? 'postgres' : 'file-fallback'})`
    );
  });
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  !process.env.VERCEL &&
  (process.argv[1].endsWith('/server.ts') || process.argv[1].endsWith('/server.js') || process.argv[1] === 'server.ts');

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
