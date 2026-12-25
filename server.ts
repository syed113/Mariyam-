import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import { askBeautyAdvisor } from './src/server/aiService';
import { lookupPincode } from './src/server/pincodeService';
import { calculateCheckout, createOrderOnServer, verifyPaymentServer } from './src/server/checkoutService';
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
} from './src/server/adminService';
import {
  getAuthStatus,
  claimInitialPasscode,
  verifyAdminPasscode,
  issueSessionToken,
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

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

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
  app.post('/api/pincode/check', (req: Request, res: Response) => {
    const { pincode } = req.body;
    if (!pincode) {
      return res.status(400).json({ error: 'Pincode is required.' });
    }
    const result = lookupPincode(pincode);
    res.json(result);
  });

  // Gemini AI Beauty Concierge
  app.post('/api/ai/advisor', async (req: Request, res: Response) => {
    try {
      const { message, userProfile, history } = req.body;
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: 'Message query is required.' });
      }
      const response = await askBeautyAdvisor({ message, userProfile, history });
      res.json(response);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to process AI beauty consultation.', details: err?.message });
    }
  });

  // Server-side Cart & Checkout Calculation (Strict price & tax validation)
  app.post('/api/checkout/calculate', (req: Request, res: Response) => {
    try {
      const result = calculateCheckout(req.body);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to calculate checkout values.', details: err?.message });
    }
  });

  // Secure Order Creation
  app.post('/api/checkout/create-order', (req: Request, res: Response) => {
    try {
      const { calculation, shippingAddress, paymentMethod, city, pincode } = req.body;
      if (!calculation || !shippingAddress || !paymentMethod) {
        return res.status(400).json({ error: 'Missing required order placement payload.' });
      }
      const order = createOrderOnServer({
        calculation,
        shippingAddress,
        paymentMethod,
        city,
        pincode,
      });
      res.status(201).json(order);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to create order on server.', details: err?.message });
    }
  });

  // Payment Verification
  app.post('/api/payment/verify', (req: Request, res: Response) => {
    try {
      const result = verifyPaymentServer(req.body);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: 'Payment verification failed.', details: err?.message });
    }
  });

  // Admin: Catalog Management
  app.get('/api/admin/products', (_req: Request, res: Response) => {
    res.json(getServerProducts());
  });

  app.post('/api/admin/products', (req: Request, res: Response) => {
    try {
      const product = addServerProduct(req.body, req.headers['x-actor'] as string || 'admin');
      res.status(201).json(product);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to create product.', details: err?.message });
    }
  });

  app.put('/api/admin/products/:id', (req: Request, res: Response) => {
    const updated = updateServerProduct(req.params.id, req.body, req.headers['x-actor'] as string || 'admin');
    if (!updated) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json(updated);
  });

  app.delete('/api/admin/products/:id', (req: Request, res: Response) => {
    const success = deleteServerProduct(req.params.id, req.headers['x-actor'] as string || 'admin');
    if (!success) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    res.json({ success: true, message: 'Product removed from catalog.' });
  });

  // Admin: Warehouse Inventory
  app.get('/api/admin/inventory', (_req: Request, res: Response) => {
    res.json(getServerWarehouseInventory());
  });

  app.put('/api/admin/inventory/:productId', (req: Request, res: Response) => {
    const updated = updateWarehouseStock(req.params.productId, req.body, req.headers['x-actor'] as string || 'admin');
    if (!updated) {
      return res.status(404).json({ error: 'Inventory reference not found.' });
    }
    res.json(updated);
  });

  // Admin: Audit Logs
  app.get('/api/admin/audit-logs', (_req: Request, res: Response) => {
    res.json(getServerAuditLogs());
  });

  // Admin: Analytics
  app.get('/api/admin/analytics', (_req: Request, res: Response) => {
    res.json(calculateAnalytics());
  });

  // Admin: Bulk Import Validation & Commit
  app.post('/api/admin/bulk-import/validate', (req: Request, res: Response) => {
    try {
      const { rows } = req.body;
      if (!Array.isArray(rows)) {
        return res.status(400).json({ error: 'Rows array is required.' });
      }
      const report = validateBulkImport(rows);
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to validate bulk import data.', details: err?.message });
    }
  });

  app.post('/api/admin/bulk-import/commit', (req: Request, res: Response) => {
    try {
      const { validRows } = req.body;
      if (!Array.isArray(validRows)) {
        return res.status(400).json({ error: 'Valid rows array is required.' });
      }
      const committed = commitBulkImport(validRows, req.headers['x-actor'] as string || 'admin');
      res.json({ success: true, count: committed.length, products: committed });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to commit bulk items.', details: err?.message });
    }
  });

  // ==========================================
  // AI HUB & FIELD OPERATIONS (BHOPAL B2B)
  // ==========================================
  const vendorInquiryRateLimit = createRateLimiter({ bucket: 'ai_hub_vendor_inquiry', maxRequests: 20, windowMs: 10 * 60 * 1000 });
  const joinRateLimit = createRateLimiter({ bucket: 'ai_hub_join', maxRequests: 20, windowMs: 10 * 60 * 1000 });
  const consentRateLimit = createRateLimiter({ bucket: 'ai_hub_consent', maxRequests: 40, windowMs: 10 * 60 * 1000 });
  const authRateLimit = createRateLimiter({ bucket: 'ai_hub_auth', maxRequests: 15, windowMs: 10 * 60 * 1000 });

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
