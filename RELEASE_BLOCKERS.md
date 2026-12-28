# Release Blockers — Mariyam Maquillage

Current Release Gate Status: **CONDITIONALLY READY** (code/build/DB/security/mobile gates verified locally; external credentials, supplier catalog data, React Router v7 major upgrade, and CI workflow remain owner actions).

## External Owner Credentials & Hosting (BLOCKED)
1. **`DATABASE_URL` (Production PostgreSQL 14+/16+)**
   - Schema, migration runner, transactional locking, and multi-instance persistence are **implemented and verified against local PostgreSQL 16**, but production Neon / Supabase / Cloud SQL provisioning and `DATABASE_URL` secret injection require the repository owner.
2. **`GEMINI_API_KEY`**
   - AI Beauty Advisor is wired to `/api/ai/advisor` with conversation history and falls back honestly to `catalog-engine` mode. Live Gemini responses require a configured `GEMINI_API_KEY`.
3. **`RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`**
   - Server HMAC-SHA256 signature verification (`crypto.timingSafeEqual` + strict 64-hex check) is implemented. Without these secrets, payment verification runs in explicit `isSandbox: true` mode.
4. **`ADMIN_HUB_KEY`**
   - Production runtime setup (`/api/admin/ai-hub/setup`) is now **disabled by default in production** (`403`). Set a strong `ADMIN_HUB_KEY` before starting production.
5. **Vercel / Cloud Run Live Deployment & Domain Cutover**
   - Requires owner-authenticated Vercel / GCP project connection. Because `vercel.json` serves static assets only, `server.ts` must either run on a persistent Node host (Option A — recommended) or behind a `/api/:path*` rewrite proxy (Option B).

## Verified Supplier Catalog Data (BLOCKED — Zero Values Fabricated)
All 50 Beauty & Personal Care SKUs remain strictly in **`Draft`** (blocked at checkout and guarded by server `422` publish validation + DB CHECK constraint), and all 440 synthetic master-catalog entries remain **`Quarantined Synthetic`**:
- **Missing authorized images (3 SKUs)**: `IND-COS-002` (Maybelline Sky High Mascara), `IND-COS-006` (Cetaphil Gentle Skin Cleanser), `IND-COS-041` (Clinique Almost Lipstick - Black Honey).
- **Unresolved shade verification (17 SKUs)**: `IND-COS-001`, `IND-COS-003`, `IND-COS-012`–`018`, `IND-COS-021`–`024`, `IND-COS-042`–`045`.
- **Unresolved pack verification (1 SKU)**: `IND-COS-020`.
- **Missing supplier fields**: `ingredients` (50/50), `howToUse` (49/50), `description` (49/50), `mrp` (50/50), `stockKnown` (50/50).

## Open Technical Follow-Ups
1. **React Router CVE-2025-68470 bypass (`npm audit --omit=dev`: 1 High / 1 Moderate)**
   - Upgrading to latest v6 (`react-router-dom@6.30.6`) still carries the advisory; full remediation requires migrating to **`react-router-dom@^7`**. Needs dedicated regression pass after major upgrade.
2. **GitHub Actions CI Workflow (`.github/workflows/npm-grunt.yml`)**
   - Every push on `main` fails because `npm-grunt.yml` runs `grunt` (absent from project). Previously replaced with a real Node 22 CI workflow and reverted per user preference; owner should approve replacing it with `type-check` / `lint` / `test` / `build`.
3. **Full Frontend Checkout & Admin CRUD Cutover**
   - Backend endpoints (`/api/checkout/create-order`, `/api/payment/verify`, `/api/auth/*`, `/api/orders/me`, `/api/admin/*`) are live and PostgreSQL-backed, while the current React `CheckoutPage.tsx` still retains `StoreContext` `localStorage` fallback. Wire `CheckoutPage` + `AccountPage` login forms directly once production `DATABASE_URL` and Razorpay checkout keys are provisioned.
4. **Bundle Optimization & Raw Assets**
   - `App.tsx` eagerly bundles all routes (`1.48 MB` JS / `394 KB` gzip); add `React.lazy` code-splitting.
   - `public/assets/aistudio/` (48 MB, 98 duplicates) is excluded from `dist/` at build time, but remains in git for `scripts/import-india-cosmetics.mjs`.
5. **Node Engine Version**
   - `firebase@13.5.1` (`@firebase/*`) declares `node >=24.12.0` (verified working on Node `v22.23.5` with `EBADENGINE` warnings).
