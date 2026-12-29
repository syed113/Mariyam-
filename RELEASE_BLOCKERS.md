# Release Blockers — Mariyam Maquillage

Current Release Status: **CONDITIONALLY READY — PR #5 PENDING MERGE & VERCEL ENV SETUP** (Vercel serverless `/api/*` adapter, production payment guard, multi-instance HMAC signing, and Checkout/Account API wiring are implemented and verified locally; live `https://mariyam-phi.vercel.app/api/*` remains unverified until PR #5 deploys to Vercel, and production PostgreSQL / owner credentials remain **BLOCKED**).

## External Owner Credentials & Hosting (BLOCKED)
1. **Vercel Backend Deployment (`api/index.ts` pending PR #5 merge & live verification)**
   - Root cause of HTTP `404` on `/api/*` fixed in PR #5 (`api/index.ts` + `vercel.json` `/api/(.*)` rewrite + exported `createApiApp()` from `server.ts` + `/tmp/mm-data` read-only FS handling).
   - **Action needed:** Merge PR #5 and verify `/api/health`, `/api/config/public`, and `/api/products` on the live Vercel deployment.
2. **`DATABASE_URL` (Production PostgreSQL 14+/16+)**
   - Schema, lazy serverless migration runner, transactional stock locking, and multi-instance persistence are verified locally against PostgreSQL 16 (`23/23`), awaiting production Neon / Supabase / Cloud SQL provisioning in Vercel env vars.
3. **`GEMINI_API_KEY`**
   - AI Beauty Advisor is wired to `/api/ai/advisor` and falls back honestly to `Catalog Engine` (or `Offline Fallback` when backend is unreachable). Live Gemini answers require a configured `GEMINI_API_KEY`.
4. **`RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` (plus `ENABLE_LIVE_PAYMENTS=false`)**
   - Real payments remain **intentionally disabled**. PR #5 blocks sandbox auto-verification in `NODE_ENV=production` (returns HTTP `503` instead of falsely marking orders `Paid`).
5. **`ADMIN_HUB_KEY` & `ADMIN_SESSION_SECRET`**
   - Runtime admin setup (`/api/admin/ai-hub/setup`) is disabled in production by default (`403`). PR #5 derives HMAC session keys from `ADMIN_SESSION_SECRET || ADMIN_HUB_KEY` so admin tokens verify across serverless instances. Set strong random values in Vercel env vars.
6. **Official Brand Contact & Social Profile Details**
   - Conflicting New York placeholder copy (`450 Madison Avenue`, `+1 (212) 555-GLAM`) was replaced with neutral `Bengaluru & Bhopal, India` wording. Confirm official street address, customer-care phone, and live Instagram/YouTube/Pinterest URLs.

## Verified Supplier Catalog Data (BLOCKED — Zero Values Fabricated)
All 50 Beauty & Personal Care SKUs remain strictly in **`Draft`** (blocked at checkout and guarded by server `422` publish validation), and all 440 synthetic master-catalog entries remain **`Quarantined Synthetic`**:
- **Missing authorized BPC images (3 SKUs):** `IND-COS-002`, `IND-COS-006`, `IND-COS-041`.
- **Unresolved BPC shade verification (17 SKUs):** `IND-COS-001`, `IND-COS-003`, `IND-COS-012`–`018`, `IND-COS-021`–`024`, `IND-COS-042`–`045`.
- **Unresolved BPC pack/title exceptions:** `IND-COS-004`, `IND-COS-020`, `IND-COS-040`, `IND-COS-045`.
- **Missing Excel workbook:** `Mariyam_Maquillage_India_Pricing_Rate_Sheet_Dec_2026.xlsx` not supplied (`ingredients`, `howToUse`, `description`, `mrp`, `stockKnown` remain incomplete).
- **Lilium PDF follow-ups (`MP_SUPER_PRICE_LIST.pdf`):**
  - Blank row 21 (`LIL-FK60-01..04`, *Facial Kit In Pouch 60 GM*) held unpriced (`Price TBA`, `Draft`, out-of-stock) in both client catalog and PostgreSQL seeding (`seedCatalogIfEmpty`).
  - Row 58/59 (`LIL-WAX-600`, *Hot Wax 600 GM*) currently capped at **₹220** (Aloe/Honey tier); owner approval needed to split Chocolate/Gold/D-Tan/White Chocolate (`₹250` tier) into a separate SKU.
  - Row 12 (`LIL-MC-250`) PDF GST-column typo (`164.46` vs true `254.24`) and weight mismatches (`LIL-FK11`, `LIL-FK7-01`, `LIL-HG-01`, `LIL-SHF`, `LIL-WAX-600`) documented in `LILIUM_PRICING_AUDIT.csv`.
  - **Authentic Flagship Photography:** `mm-prod-1` (*Royal Silk Luminous Foundation SPF 25*) currently displays Unsplash bottle imagery depicting a shampoo/conditioner trio — replace with genuine studio product photography before full commercial launch. Also review pre-existing hardcoded `reviewCount` values on flagship/Lilium catalog seeds before enabling live verified reviews.

## Resolved / Open Technical Follow-Ups
- **GitHub Actions Grunt workflow — RESOLVED:** `.github/workflows/npm-grunt.yml` was replaced in PR #1 with `.github/workflows/ci.yml` (Node 22 + PostgreSQL 16). Latest CI runs on PRs #1–#4 and `main` (`21d60b1`) all **PASSED**.
- **Bundle Code-Splitting — RESOLVED:** `App.tsx` lazy-loads routes + Vite `manualChunks`; main app chunk dropped from **1,496 kB** to **248 kB** (`66 kB` gzip).
- **Full Frontend Auth & Checkout Backend Cutover — IMPLEMENTED (PR #5, awaiting `DATABASE_URL`):** `CheckoutPage` posts orders to `/api/checkout/create-order` with `Idempotency-Key`, surfaces 4xx validation/stock errors, and carries server `orderNumber`/`total` to `OrderSuccessPage`. `AccountPage` supports live `/api/auth/*` sessions and `/api/orders/me` history while honestly falling back to Preview Profile when `DATABASE_URL` is unset (`503`).
- **React Router Advisory (`npm audit --omit=dev`: 1 High / 1 Moderate) — OPEN (Planned v7 Upgrade):** `react-router-dom@6.30.6` still carries `GHSA-x8j4-g9rr-8j87` (ReDoS in `matchPath`/`matchRoutes` trailing-slash handling) and `GHSA-wrjc-x8rr-h8h6` / `GHSA-337j-9hxr-rhxg` / `GHSA-7m2v-44vx-v55w`. Left on v6.30.6 to avoid an unrequested breaking major upgrade; schedule a dedicated PR upgrading to `react-router-dom@^7.18.8` with full regression testing.
- **Raw Assets Size:** `public/assets/aistudio/` (48 MB) is excluded from `dist/` at build time but remains in git for `scripts/import-india-cosmetics.mjs`.
- **Node Engine Warning:** `firebase@13.5.1` declares `node >=24.12.0` (verified working on Node 22 with `EBADENGINE` warnings).
