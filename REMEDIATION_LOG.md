# Remediation Log — Mariyam Maquillage

## Wave 6 — Vercel Node 24.x ESM Function Invocation Fix (`fix/vercel-serverless-esm`, branched from `origin/main` `672cae0`)
1. **Root Cause Established & Fixed (`FUNCTION_INVOCATION_FAILED` / exit code 1)**:
   - Because `package.json` uses `"type": "module"` while root `tsconfig.json` uses `"module": "ESNext", "moduleResolution": "bundler"`, Vercel `@vercel/node` compiled `api/index.ts`, `server.ts`, `src/server/*.ts`, and `src/data/*.ts` individually with extensionless relative imports (`import app from '../server'`, etc.) and a bare JSON ESM import (`./indiaCosmeticsImages.json`), crashing Node 24 native ESM on cold start (`ERR_MODULE_NOT_FOUND`, followed by `ERR_IMPORT_ATTRIBUTE_MISSING`).
   - Extracted the Express API router into [`src/server/app.ts`](src/server/app.ts) (`createApiApp` + default export) with zero `vite` or listener imports, kept `server.ts` as the local Vite dev / static `dist/` bootstrapper, and pointed `api/index.ts` directly to `../src/server/app.js` (cutting traced serverless files from `862` to `447` and removing `vite` devDependency from the Lambda trace).
   - Added explicit `.js` / `index.js` extensions to all relative imports across `api/index.ts`, `server.ts`, `src/server/*.ts`, and `src/data/*.ts`.
   - Generated [`src/data/indiaCosmeticsImagesManifest.ts`](src/data/indiaCosmeticsImagesManifest.ts) from `src/data/indiaCosmeticsImages.json` (and updated `scripts/import-india-cosmetics.mjs` + `src/data/beautyPersonalCareData.ts`) so Vite, `tsc` 5.2, and Node 24 native ESM load the 50-SKU BPC manifest cleanly without JSON import attributes.
2. **Serverless Database & Error Handling Hardening**:
   - `src/server/db.ts`: Switched `import.meta.url` path resolution to `fileURLToPath`, attached `pool.on('error', ...)` so idle serverless PostgreSQL disconnects never crash the Node process.
   - `src/server/pgRepository.ts`: Fast-pathed `seedCatalogIfEmpty()` when baseline products are already present (1 `COUNT` query instead of 590 roundtrips).
   - `src/server/app.ts`: Wrapped `/api/health`, `/api/auth/me`, and `/api/orders/me` DB calls in `try/catch` so unavailable DB states always return controlled JSON.
3. **Regression Coverage & CI**:
   - Added `tests/vercel-serverless.runner.ts` (`npm run test:serverless`) and wired it into `.github/workflows/ci.yml`. Verified `@vercel/node`-equivalent TypeScript output running in native `node` without `tsx` across no-DB, unreachable-DB, and live PostgreSQL 16 scenarios (`6/6` pass).

---

## Wave 5 — Vercel Serverless Backend Cutover & Real API Integration (`fix/vercel-backend-api`, branched from `origin/main` `21d60b1`)
1. **Vercel `/api/*` 404 Root Cause Fix**:
   - `server.ts`: Extracted and exported `createApiApp()` (plus `export default defaultApp;`), guarded `startServer()` / `app.listen()` behind `isDirectEntry && !process.env.VERCEL`, added lazy cached `ensureDatabaseInitialized()` middleware for warm serverless containers, added `process.env.VERCEL_URL` to CORS origins, and enhanced `/api/health` with `runtime`, `razorpayConfigured`, and `storageMode`.
   - `api/index.ts` (new): Exports the Express app directly as a Vercel Serverless Function handler.
   - `vercel.json`: Configured `functions["api/index.ts"]` (`maxDuration: 30`, `includeFiles: "db/migrations/**"`) and added `/api/(.*)` → `/api/index` rewrite before the SPA fallback.
   - `src/server/db.ts`: Resolved SQL migrations against both `process.cwd()/db/migrations` and `import.meta.url` relative fallback (`../../db/migrations`).
2. **Serverless & Production Security Fixes**:
   - `src/server/checkoutService.ts` & `src/server/bpcService.ts`: Switched ephemeral JSON fallback directory to `/tmp/mm-data` when `VERCEL` is set (prevents `EROFS` on read-only `/var/task`). Exported `validatePromoCode()`.
   - `src/server/checkoutService.ts` & `server.ts`: Blocked sandbox payment auto-verification when `NODE_ENV=production` and `RAZORPAY_KEY_SECRET` is unset (returns HTTP `503`, preventing false `Paid` status on unpaid orders).
   - `src/server/aiHubAuth.ts`: Derived HMAC session signing key from `ADMIN_SESSION_SECRET || ADMIN_HUB_KEY` (SHA-256 domain separation) so admin tokens verify across serverless instances and cold starts.
   - `src/server/pgRepository.ts`: Preserved `Draft` publish status for unpriced Lilium row 21 SKUs (`LIL-FK60-01..04`) during PostgreSQL seeding.
3. **New Public Customer APIs & Real Frontend Wiring**:
   - `server.ts`: Added `GET /api/config/public`, `GET /api/products` (100 sanitized SKUs stripping `b2bPrice`, `tradeMarginPercent`, `gstInfo`, `reviewFlags`, `incompleteFields`, `supplierDocuments`), `GET /api/products/:slugOrId`, and `POST /api/coupons/validate`.
   - `src/pages/CheckoutPage.tsx` & `src/context/StoreContext.tsx`: Loaded backend readiness flags from `/api/config/public`, submitted orders to `/api/checkout/create-order` with `Idempotency-Key` and optional `Bearer` token, surfaced all `4xx` server validation/stock errors (`400`/`409`/`422`), and propagated authoritative `serverOrder` `id`/`orderNumber`/`total` to `OrderSuccessPage`.
   - `src/pages/AccountPage.tsx`: Added Sign In / Create Account / Sign Out wired to `/api/auth/*`, fetched `/api/orders/me` into a dedicated `Verified Account Orders` section when authenticated, and preserved honest `503` preview fallback when `DATABASE_URL` is unset.
   - `.env.example`: Documented `ADMIN_SESSION_SECRET` and `ENABLE_LIVE_PAYMENTS=false`.
   - `tests/security.regression.runner.ts`: Added regression coverage for production payment verification block, `validatePromoCode`, and shared `ADMIN_HUB_KEY` HMAC verification.

---

## Wave 4 — Live Preview Audit, Overlap/Visual Polish & Code-Splitting (`fix/preview-polish`, branched from `origin/main` `2cd9829`)
1. **Security & Data Leak Prevention**:
   - `src/data/liliumCatalogData.ts`: Stripped internal `MP_SUPER_PRICE_LIST.pdf` notes, wholesale rates (`₹104.90`, `₹111.45`), and dev notes (`"Split SKUs by tier."`) from customer-facing `product.description` (retained strictly in `LILIUM_PRICE_LIST_BY_SKU` & `reviewFlags`). Exported `LILIUM_PRICE_REV = 'mp-super-2026-12-v2'`.
   - `tests/catalogue-audit.runner.ts`: Added assertion verifying zero leaked PDF/wholesale strings across all 83 Lilium descriptions (`22/22` pass).
   - `src/components/common/SeoHead.tsx`: Only emit Schema.org `aggregateRating` when `product.reviewCount > 0`; removed unverified placeholder street/phone.
2. **Functional & Commerce Bug Fixes**:
   - `src/context/StoreContext.tsx`: Added `LILIUM_PRICE_REV` localStorage cache migration so returning visitors receive updated Lilium prices; guarded `addToCart` against `!inStock || price <= 0`; enforced server-aligned `minOrder` rules (`LUXE20` ₹999, `GLAM15` ₹499, `REWARD200` ₹1500, `REWARD500` ₹2500); changed non-COD preview orders from `Confirmed`/`Paid` to `Processing`/`Pending`.
   - `src/pages/CheckoutPage.tsx`: Fixed Standard Delivery radio label mismatch (`FREE` → `₹99` below ₹999); added **Preview Mode** alert; cleared prefilled mock card numbers (`4242`); updated confirmation headline.
   - `src/pages/ProductsPage.tsx`: Raised price slider ceiling `₹5,000` → `₹10,000` (restoring 2 hidden luxury SKUs: `HUDA-EMPOWER` ₹5,900 & `CT-MAGIC-CRM` ₹7,800 so `/shop` shows all 100 products); fixed `/lilium` → `/shop` brand reset; computed brand filters dynamically (eliminating dead 0-result checkboxes); added SKU/subcategory/concerns search matching.
   - `src/components/search/SearchOverlay.tsx`: Mounted in `App.tsx` (fixing dead mobile bottom-nav Search button); added SKU matching, `Price TBA` display, disabled `TBA` button, budget filter `price > 0` guard, and dynamic real brands.
   - `src/components/product/ProductCard.tsx`, `QuickViewModal.tsx`, `ProductDetailPage.tsx`: Disabled Add to Bag for unpriced/out-of-stock SKUs (`Price TBA`); fixed unknown PDP slug fallback (`products[0]` → `"Product Not Found"`), shade/review reset on slug navigation, `verifiedPurchase: false` for unverified local reviews, and missing `aria-label`s.
   - `src/components/cart/CartDrawer.tsx`: Updated promo error message with `minOrder` rules and added `aria-label`s to close/remove/`-`/`+` buttons.
   - `src/App.tsx`: Added route aliases `/cart`, `/login`, `/register`, `/ai-beauty-suite`, mounted `<SearchOverlay />`, switched shell to `100dvh`, and added `React.lazy` + `<Suspense>` route code-splitting.
   - `src/components/ai/BeautyAdvisorChatbot.tsx`: Corrected offline shade names (`Warm Almond 35W` → `128 Warm Sand, 220 Golden Beige, 230 Natural Olive`).
3. **Visual, Responsive & Performance Fixes**:
   - `src/components/ai/BeautyAdvisorChatbot.tsx` & `src/pages/ProductDetailPage.tsx`: Compacted floating AI trigger to circular avatar across all viewports; constrained PDP pincode input width (`240px`) so `Check` button stays completely clear.
   - `src/data/visualAssets.ts`, `src/data/catalogData.ts`, `src/pages/HomePage.tsx`: Replaced dead `photo-1608248597359-00994f17fa39` and off-theme hammer (`photo-1516972810927-80185027ca84`) / hair-back images with verified beauty photography; gave all 3 Beauty Journal cards distinct photos; added 8th `Lilium Professional` category card (`4×2` symmetric grid); fixed mobile hero promo badge positioning, centered AI Suite mobile CTA text, and replaced hardcoded `"4,500+ Verified Reviews"` copy.
   - `src/components/Navbar.tsx`, `src/components/Footer.tsx`, `src/pages/AboutContactPage.tsx`: Removed `Admin` from top customer navbar & draft BPC label from public footer/drawer; removed `"Inspired by Nykaa & Sephora."`; harmonized US placeholder contact info to `Bengaluru & Bhopal, India`; linked unlinked social icons cleanly to Journal/Tutorials/Portfolio; added footer bottom clearance (`pb: { xs: 11, md: 9 }`).
   - `vite.config.ts`: Added `manualChunks` (`vendor-react`, `vendor-mui`). Main app bundle shrank **83%** (`1,496 kB` → `248 kB`, `66 kB` gzip).
4. **Audit & Verification Reports Added/Updated**:
   - `LIVE_WEBSITE_AUDIT.md`, `MOBILE_RESPONSIVENESS_REPORT.md`, `FUNCTIONAL_TEST_REPORT.md`, `RELEASE_BLOCKERS.md`, `REMEDIATION_LOG.md`.

---

## Earlier Waves (All Merged to `main` as `2cd9829`)
- **PR #3 (`07afc34`, merged `2cd9829`)**: Aligned all 83 Lilium SKUs to `MP_SUPER_PRICE_LIST.pdf` (79 priced at official MRP with distributor/super rates & GST slab, 55 over-MRP fixes, 4 blank PDF row 21 SKUs held `Price TBA`/`Draft`, `LILIUM_PRICING_AUDIT.csv`, 7 new tests).
- **PR #2 (`c05e3f7`, merged `28b230b`)**: Audited all 50 BPC SKUs, added server MRP-ceiling guard, `object-fit: contain` fixes, `scripts/validate-catalogue.ts`, `tests/catalogue-audit.runner.ts`, and 5 catalogue audit reports.
- **PR #1 (`71949e6`/`4164d4c`, merged `ca9b860`)**: Express 5 hardening, PostgreSQL 16 schema/migrations/repository (`23/23` tests), transactional `SELECT FOR UPDATE` stock locking, scrypt/HMAC auth, security regression suite (`14/14`), replaced broken Grunt workflow with `.github/workflows/ci.yml` (Node 22 + PostgreSQL 16), and mobile baseline fixes.
