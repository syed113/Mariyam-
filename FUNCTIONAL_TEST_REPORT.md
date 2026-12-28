# Functional & Automated Test Report — Mariyam Maquillage

**Date:** 2026-12-28  
**Branch:** `fix/preview-polish` (branched from `origin/main` at `2cd9829`)

## 1. Automated Test Suites Executed
| Suite | Command | Result | Notes |
|---|---|---|---|
| TypeScript | `npm run type-check` | **PASS** | 0 errors |
| ESLint | `npm run lint` | **PASS** | 0 errors, 0 warnings |
| Catalogue Integrity | `npm run validate:catalogue` | **PASS** | 0 hard errors (50 unique BPC SKUs, 440 quarantined) |
| Catalogue & Lilium Audit | `npm run test:catalogue` | **22/22 PASS** | Includes zero-leak assertion on all 83 Lilium descriptions |
| Core Commerce & BPC Suite | `npm run test` | **75/75 PASS** | Pincodes, server checkout, admin CRUD, AI guardrails, BPC isolation |
| Security Regression Suite | `npm run test:security` | **14/14 PASS** | Bulk import NaN/spoof, negative stock, `javascript:` URLs, Razorpay hex check, scrypt/HMAC |
| Vitest Unit Tests | `npx vitest run` | **16/16 PASS** (4 files) | Pincode, admin, checkout, AI advisor |
| Production Build | `npm run build` | **PASS** | Code-split main chunk **248 kB** (`66 kB` gzip; down from **1,496 kB**) |

*(PostgreSQL 16 integration suite `npm run test:db` previously passed **23/23** on PR #1; no DB schema changes were introduced in this PR.)*

## 2. Playwright Browser E2E Verification (`http://127.0.0.1:3005`, rebuilt `dist/`)
| Flow Tested | Expected Behavior | Result |
|---|---|---|
| `/login` & `/register` | Redirect cleanly to `/account` (no 404) | **PASS** |
| `/ai-beauty-suite` | Redirect cleanly to `/quiz` (no 404) | **PASS** |
| `/cart` | Redirect to `/shop` and open Shopping Bag drawer | **PASS** |
| Unknown `/product/does-not-exist-xyz` | Render `"Product Not Found"` (not `products[0]`) | **PASS** |
| Lilium Hot Wax (`LIL-WAX-600`) PDP | Show official capped price `₹220`; zero leaked wholesale rates (`104.90`, `111.45`, `MP_SUPER_PRICE_LIST`, `"Split SKUs by tier"`) | **PASS** |
| Blank PDF row 21 (`LIL-FK60-01`) PDP | Display `Price TBA` (never `₹0`), Add to Bag disabled | **PASS** |
| Mobile bottom nav Search (`375px`) | Open `SearchOverlay` and match SKU `LIL-SHV-01` at `₹70` | **PASS** |
| `/lilium` → `Shop All` navigation | Reset filter cleanly from **83 Products** to **100 Products** (including `₹5,900` & `₹7,800` SKUs!) | **PASS** |
| `/shop` SKU search | Searching `LIL-WAX-600` returns 1 matching product | **PASS** |
| CartDrawer Add & Promo `minOrder` | Adding `LIL-SHV-01` opens `SHOPPING BAG (1)` (`₹70` + `₹99` = `₹169`); `LUXE20` rejected below `₹999` minimum | **PASS** |
| Checkout Shipping & Preview Honesty | Radio reads `Standard Delivery — ₹99` (NOT `FREE`), explicit **Preview Mode** alert, no hardcoded card numbers | **PASS** |
| AI Beauty Advisor (`/api/ai/advisor`) | Calls live Express endpoint (`200 OK`) and displays `Catalog Engine` honest labeling | **PASS** |
| Returning visitor stale cache migration | Mutated `localStorage` `LIL-SHV-01` `₹149` auto-migrates to `₹70` under `LILIUM_PRICE_REV` | **PASS** |
| Public top customer Navbar | `Admin` link absent from top shopping navigation | **PASS** |

## 3. GitHub Actions CI Status
- Legacy `NodeJS with Grunt` workflow (`.github/workflows/npm-grunt.yml`) was **already replaced** in PR #1 with `.github/workflows/ci.yml` (Node 22 + PostgreSQL 16).
- Latest 6 GitHub Actions runs across PR #1, #2, #3, and `main` (`2cd9829`) all completed **SUCCESS**.

## 4. Known Unchanged Limitations (Preview Mode)
- On `https://mariyam-phi.vercel.app/` specifically, `/api/*` endpoints return `404` until `server.ts` + PostgreSQL are deployed/proxied.
- Real Razorpay payments remain **intentionally disabled**.
- All 50 `IND-COS-*` SKUs remain **`Draft`** and all 440 synthetic entries remain **`Quarantined Synthetic`**.
