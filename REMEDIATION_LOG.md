# Remediation Log — Mariyam Maquillage

Branch: `fix/production-remediation` (branched cleanly from `origin/main` at `cdbdd5f`, preserving all responsive fixes from `cdbdd5f`).

## Code Changes Applied
1. **Production Server Hardening (`server.ts`)**:
   - Express 5 wildcard crash fixed (`app.get('*')` → middleware fallback + `/api` JSON `404`).
   - Added `paramString()` for Express 5 strict route parameter types.
   - Scoped CORS strictly to `/api` with same-origin `Host` / `X-Forwarded-Host` matching.
   - Added `X-Frame-Options: DENY`, `Permissions-Policy`, and clean JSON `403`/`400` error handling.
   - Blocked unauthenticated `/api/admin/ai-hub/setup` in production unless `ALLOW_RUNTIME_ADMIN_SETUP=true`.
   - Connected `/api/health` to real PostgreSQL health probe (`storageMode`: `postgres` | `postgres-degraded` | `file-fallback`).
   - Added PostgreSQL-backed customer auth endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, and `GET /api/orders/me` (returns `503` cleanly when `DATABASE_URL` is unset).
   - Routed `/api/checkout/create-order` and `/api/payment/verify` through transactional PostgreSQL persistence when `DATABASE_URL` is configured (file fallback only for local dev).
   - Added idempotent migration & catalog seed execution on server boot when `DATABASE_URL` is configured.
2. **PostgreSQL Production Persistence (`db/migrations/002_commerce_schema.sql`, `src/server/db.ts`, `src/server/pgRepository.ts`)**:
   - Added idempotent schema covering `users`, `user_sessions`, `user_addresses`, `beauty_profiles`, `routine_plans`, `products`, `warehouse_inventory`, `cart_items`, `wishlist_items`, `orders`, `order_items`, `payment_records`, `returns_refunds`, `product_reviews`, `loyalty_ledger`, and `admin_audit_logs`.
   - Implemented `scrypt` salted password hashing + SHA-256 hashed DB session tokens.
   - Implemented concurrent-safe transactional order creation (`SELECT ... FOR UPDATE` in sorted product ID order) with atomic stock decrement, UNIQUE `idempotency_key` handling, and `Pending Payment` initial status until payment verification completes.
3. **Catalog, Security & Validation Fixes**:
   - `src/server/bpcService.ts`: Enforced strict `422` publish gate (blocks publishing SKUs with `mrp <= 0`, unknown stock, 0 images, unapproved image rights, or unresolved shade/pack verification) and `isSafeAssetUrl()` URL scheme validation.
   - `src/server/checkoutService.ts`: Aggregated duplicate cart lines before stock check, strict 64-hex Razorpay signature check, crypto-safe IDs (`randomUUID`/`randomInt`), `Pending` initial payment status on non-COD orders, and `markOrderPaymentVerified()`.
   - `src/server/adminService.ts`: Rejected `NaN`/negative bulk import values, re-validated rows server-side in `commitBulkImport`, validated numeric product/warehouse updates, prevented `id` overwrite.
   - `src/server/aiHubService.ts`: Removed silent `beautyHubs[0]` fallback in `appendConsentRevocation`.
   - `src/types/index.ts`: Added `'Pending' | 'Failed'` to `Order['paymentStatus']`.
   - `src/server/aiService.ts`: Forwarded sanitized conversation `history` (last 6 turns) to Gemini.
4. **Customer UI, AI Chatbot & Mobile Fixes**:
   - `src/components/ai/BeautyAdvisorChatbot.tsx`: Wired to `/api/ai/advisor` with explicit `Catalog Engine` vs `Live Gemini AI` labeling; compacted mobile trigger button on `xs` to circular avatar to stop overlapping hero text and Shop sort controls.
   - `src/components/product/ProductCard.tsx`: Constrained and compacted top badges on `xs` so they do not crowd wishlist/quick-view buttons on 320px 2-column grids.
   - `src/index.css` & `src/pages/HomePage.tsx`: Added `width: 100%; min-height: 100dvh` on `#root` and replaced `overflowX: 'hidden'` with `overflowX: 'clip'`.
   - `src/pages/CheckoutPage.tsx` & `src/context/StoreContext.tsx`: Added `address.state` validation, aligned express surcharge to `₹150`, passed `shippingMethod` into `createOrder`, formatted dates in `en-IN`.
   - `src/pages/OrderSuccessPage.tsx`: Removed fallback to `orders[0]` on unknown `:orderId` and fixed COD status label.
5. **Build, Security & SEO**:
   - `package.json`: Added `pg` + `@types/pg`, pinned `vitest@^2.1.9`, upgraded `react-router-dom@^6.30.6`, added `test:security` and `test:db` scripts.
   - `vite.config.ts`: Excluded raw `public/assets/aistudio/` (48 MB) from `dist/` and disabled public sourcemaps.
   - `vercel.json`: Added `X-Frame-Options: DENY` and `Permissions-Policy`.
   - `public/sitemap.xml`: Added all active storefront and AI Hub public routes.
6. **Tests Added / Updated**:
   - `tests/runner.ts`: Expanded from 72 → 75 assertions (added duplicate-SKU stock bypass, Pending initial payment lifecycle, strict BPC publish gate tests).
   - `tests/security.regression.runner.ts`: 14 passing assertions covering `NaN`/spoofed bulk import, negative stock, `javascript:` URLs, unmatched consent revocation, malformed Razorpay signature, and admin scrypt/HMAC tokens.
   - `tests/db.integration.runner.ts`: 23 passing assertions verified against real **PostgreSQL 16** (idempotent migrations, constraints, DPDP trigger, face-blur gate, scrypt auth, concurrent `SELECT FOR UPDATE` stock locking, parallel idempotency, payment verification, multi-instance pool read).
   - `tests/checkout.test.ts`: Updated for `Processing`/`Pending` initial non-COD order status.

## Verification Evidence
- `npm run type-check`: PASS
- `npm run lint`: PASS (0 errors, 0 warnings)
- `npm run test`: **75 passed, 0 failed**
- `npm run test:security`: **14 passed, 0 failed**
- `npm run test:db` (PostgreSQL 16): **23 passed, 0 failed**
- `npx vitest run`: **4/4 files, 16/16 passed**
- `npm run build`: PASS (~6s, `dist/` ~13 MB)
- Live PostgreSQL-backed E2E API test (`NODE_ENV=production PORT=3002`):
  - `/api/health` returned `storageMode: "postgres"`, `connected: true`, `migrationsApplied: true`.
  - Register → `/api/auth/me` → unauth `/api/orders/me` (`401`) → `create-order` (`Pending Payment`/`Pending`, `persistedTo: "postgres"`) → `payment/verify` → `/api/orders/me` (`Confirmed`/`Paid`).
  - Unauth `POST /api/admin/products` → `401`; admin `GET /api/admin/bpc-products` → `50 Draft / 0 Published`.
  - `POST /api/ai/advisor` → `source: "catalog-engine"` (transparently non-Gemini without `GEMINI_API_KEY`).
