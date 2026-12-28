import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { askBeautyAdvisor } from './src/server/aiService';
import { lookupPincode } from './src/server/pincodeService';
import {
  calculateCheckout,
  createOrderWithIdempotency,
  verifyPaymentServer,
} from './src/server/checkoutService';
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

async function startServer() {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>(
    [
      process.env.VITE_SITE_URL,
      ...(process.env.ALLOWED_ORIGINS || '').split(','),
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]
      .map((s) => (s || '').trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / non-browser requests without an Origin header.
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.has(normalized) || !isProduction) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy.'));
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Hub-Key', 'Idempotency-Key'],
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api/admin', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  const publicApiRateLimit = createRateLimiter({ bucket: 'public_api', maxRequests: 60, windowMs: 10 * 60 * 1000 });
  const errorPayload = (message: string, err?: unknown) =>
    isProduction
      ? { error: message }
      : { error: message, details: err instanceof Error ? err.message : undefined };

  // ==========================================
  // API ROUTES
  // ==========================================

  // Health & Environment info
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      brand: 'Mariyam Maquillage',
      tagline: 'Your Beauty, Your Power!',
      environment: process.env.NODE_ENV || 'development',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      hubs: ['Bengaluru Central', 'Bhopal Regional', 'Pan-India Surface'],
      currency: 'INR (₹)',
      version: '1.0.0-production',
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

  // Secure Order Creation (always recomputes prices, stock & draft checks server-side)
  app.post('/api/checkout/create-order', publicApiRateLimit, (req: Request, res: Response) => {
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
  app.post('/api/payment/verify', publicApiRateLimit, (req: Request, res: Response) => {
    try {
      const result = verifyPaymentServer(req.body);
      res.status(result.verified ? 200 : 400).json(result);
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
    const updated = updateServerProduct(req.params.id, req.body, actor);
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
    const success = deleteServerProduct(req.params.id, actor);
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
    const updated = updateWarehouseStock(req.params.productId, req.body, actor);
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
    res.json(calculateAnalytics());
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
    const item = getBpcProductBySku(req.params.sku);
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
    const result = updateBpcProduct(req.params.sku, req.body || {}, actor);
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
    const result = linkDriveAssetToBpcSku(req.params.sku, req.body || {}, actor);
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
    const result = updateAdminHub(req.params.id, (req.body || {}) as Record<string, unknown>);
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
    const result = updateAdminBatch(req.params.id, (req.body || {}) as Record<string, unknown>);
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
    const result = updateAdminVendorInquiry(req.params.id, (req.body || {}) as Record<string, unknown>);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.data);
  });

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
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Mariyam Maquillage Server] Running on http://0.0.0.0:${PORT} (env: ${process.env.NODE_ENV || 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
