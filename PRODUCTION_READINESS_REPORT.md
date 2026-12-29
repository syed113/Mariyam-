# Production Readiness Report — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Repository:** `https://github.com/syed113/Mariyam-`  
**Production Baseline:** `main` @ `7f37075c1416c5cbfe2f168e078207056e61d03f` (PR #6 merged)  
**Hardening Branch:** `feat/production-readiness-hardening` (isolated branch; **not merged** to `main`)  
**Live Production URL:** `https://mariyam-phi.vercel.app/`  
**Overall Launch Status:** **READY WITH RESTRICTIONS** (Codebase, PostgreSQL persistence, auth, checkout, webhook/test-mode payment hardening, and responsive UI are verified locally and in Docker PostgreSQL 16. Live Production still runs without `DATABASE_URL`, `RAZORPAY_*`, `GEMINI_API_KEY`, `RESEND_API_KEY`/`SMTP_URL`, and `ADMIN_HUB_KEY`/`ADMIN_SESSION_SECRET`, so real customer accounts and real payment collection are **not** yet active.)

---

## Executive Summary

| Domain | Codebase / Local Verification | Live Production (`mariyam-phi.vercel.app`) | Status |
|---|---|---|---|
| Frontend Build & Bundle Splitting | `tsc` + `vite build` (`248.68 kB` / `66.36 kB` gzip entry) | Serving HTTP `200` | PASS |
| Serverless `/api/*` Runtime | Native Node ESM `6/6` pass (`test:serverless`) | `/api/health`, `/api/products`, `/api/config/public` HTTP `200` | PASS |
| Production Database (PostgreSQL 16) | Migrations `001`/`002`/`003`, `33/33` PG16 integration pass | `databaseConfigured: false`, `storageMode: ephemeral-serverless` | BLOCKED (Owner env var) |
| Customer Auth & Sessions | `scrypt`, session tokens, IDOR block, reset/verify tokens (`27/27` HTTP smoke) | `/api/auth/me` returns HTTP `503` (missing `DATABASE_URL`) | BLOCKED (Owner env var) |
| Cart, Checkout & Order Lifecycle | Locked DB prices, stock reserve/restore, `Idempotency-Key`, cancel/refund requests | Server validation live; durable order storage awaits `DATABASE_URL` | READY WITH RESTRICTIONS |
| Razorpay Payment Integration | Test-mode order creation, HMAC verify, replay guard, webhook dedup | `razorpayConfigured: false`, `ENABLE_LIVE_PAYMENTS=false` (locked `503`) | BLOCKED (Owner approval & keys) |
| Catalogue Integrity | `0` hard errors (`validate:catalogue`), `22/22` `test:catalogue`, `50` BPC `Draft` | `/api/bpc-products` returns `[]`; `hasLeakedB2b: false` | READY WITH RESTRICTIONS |
| Gemini AI Beauty Advisor | Honest `catalog-engine` fallback (`fallbackReason: not-configured`) | `geminiConfigured: false` | READY WITH RESTRICTIONS |
| Security Hardening | `24/24` security suite, `X-Powered-By` removed, `npm audit`: 1 high / 1 mod (`react-router-dom@6.30.6`) | Security headers live; `X-Powered-By` fix pending PR merge | READY WITH RESTRICTIONS |
| Mobile & Desktop Responsiveness | Playwright `65/65` checks (`320px–1920px`), `0` overflow, `0` blank, `0` page errors | PR #4 layout live | PASS |

---

## Automated Verification Summary (`feat/production-readiness-hardening`)

| Suite | Command | Result |
|---|---|---|
| TypeScript (Frontend + Config) | `npm run type-check` | **PASS** |
| Strict Server & Serverless `tsc` | `tsc --noEmit --strict ... api/index.ts server.ts src/server/app.ts` | **PASS** |
| ESLint (`--max-warnings 0`) | `npm run lint` | **PASS** |
| Catalogue Integrity Validator | `npm run validate:catalogue` | **PASS** (`0` errors, `269` supplier verification warnings) |
| Catalogue Mapping Audit Suite | `npm run test:catalogue` | **PASS** (`22/22`) |
| Core Application Suite | `npm run test` | **PASS** (`75/75`) |
| Security Regression Suite | `npm run test:security` | **PASS** (`24/24`) |
| PostgreSQL 16 Integration Suite | `DATABASE_URL=... npm run test:db` | **PASS** (`33/33`, fresh DB + idempotency + multi-instance pool check) |
| Vercel Serverless Native ESM Suite | `DATABASE_URL=... npm run test:serverless` | **PASS** (`6/6`) |
| Vitest Unit Suite | `npx vitest run` | **PASS** (`16/16` across 4 test files) |
| Live HTTP Smoke Suite (PG 16) | `scratch/http_smoke.mjs` | **PASS** (`27/27`) |
| Playwright Browser Audit (9 viewports) | `scratch/playwright_audit.py` | **PASS** (`65/65` route/viewport checks, `0` overflow, `0` blank, `0` page errors, `e2eAddToBagAndCheckout: true`) |
| Production Vite Build | `npm run build` | **PASS** (`22.60s`, `0` errors) |
| Production Dependency Audit | `npm audit --omit=dev` | **OPEN ADVISORY** (`0` critical, `1` high, `1` moderate — `react-router-dom@6.30.6`) |

---

## Key Defects Discovered & Fixed in This Branch

1. **Duplicate payment verification could double-credit loyalty points** — Fixed in [`src/server/pgRepository.ts`](file:///home/antigravity/Mariyam-/src/server/pgRepository.ts) by checking `RETURNING id` on `INSERT ... ON CONFLICT DO NOTHING` and checking `alreadyPaid` before awarding points.
2. **Stale payment failure could downgrade an already-`Paid` order** — Fixed in [`src/server/pgRepository.ts`](file:///home/antigravity/Mariyam-/src/server/pgRepository.ts) so failed events never overwrite `payment_status = 'Paid'`.
3. **Cross-order Razorpay signature replay risk** — Fixed in [`src/server/app.ts`](file:///home/antigravity/Mariyam-/src/server/app.ts) by validating that `razorpayOrderId` matches the stored `orders.razorpay_order_id` before promoting an order, and preventing unauthenticated bogus signatures from flipping `Pending` orders to `Failed`.
4. **Test-mode Razorpay sandbox accuracy** — `POST /api/payment/verify` now accurately flags `is_sandbox = TRUE` for `rzp_test_` keys while preserving `signature_verified = TRUE` when HMAC verification passes.
5. **Discount clamping & locked DB total recomputation** — `createOrderInDbTransactional()` now recomputes `subtotal`, `tax`, and `total` strictly from locked `products` rows and clamps `discount` to `[0, lockedSubtotal]`.
6. **`X-Powered-By: Express` header exposed in Production** — Disabled via `app.disable('x-powered-by')` in [`src/server/app.ts`](file:///home/antigravity/Mariyam-/src/server/app.ts).
7. **Timing side channel & permissive auth rate limits** — Added dummy `scryptSync` comparison for unknown login emails, tightened auth rate limiters (`authLoginRateLimit`, `authRegisterRateLimit`, `passwordResetRateLimit`), and pruned expired sessions on login.
8. **Missing production backend lifecycle endpoints** — Added `GET/PUT /api/auth/profile`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/request-email-verification`, `POST /api/auth/verify-email`, `GET/POST/PUT/DELETE /api/addresses`, `GET/PUT /api/cart`, `GET/POST/DELETE /api/wishlist`, `GET/PUT /api/profile/beauty`, `GET /api/orders/:orderId`, `POST /api/orders/:orderId/cancel`, `POST /api/orders/:orderId/refund-request`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:orderId/status`, `POST /api/admin/orders/:orderId/refund` (locked `403`), `POST /api/payment/create-order`, and `POST /api/webhooks/razorpay`.
9. **Serverless connection pooling** — Defaulted `DATABASE_POOL_MAX` to `3` on Vercel (`VERCEL=1`), added `connectionTimeoutMillis: 8000` and `statement_timeout: 10000` in [`src/server/db.ts`](file:///home/antigravity/Mariyam-/src/server/db.ts).

---

## Companion Reports

- [`DATABASE_AND_STORAGE_AUDIT.md`](./DATABASE_AND_STORAGE_AUDIT.md)
- [`CUSTOMER_AUTHENTICATION_AUDIT.md`](./CUSTOMER_AUTHENTICATION_AUDIT.md)
- [`CHECKOUT_AND_PAYMENT_AUDIT.md`](./CHECKOUT_AND_PAYMENT_AUDIT.md)
- [`CATALOGUE_INTEGRITY_REPORT.md`](./CATALOGUE_INTEGRITY_REPORT.md)
- [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md)
- [`MOBILE_RESPONSIVENESS_REPORT.md`](./MOBILE_RESPONSIVENESS_REPORT.md)
- [`DEPLOYMENT_VERIFICATION_REPORT.md`](./DEPLOYMENT_VERIFICATION_REPORT.md)
- [`FINAL_LAUNCH_BLOCKERS.md`](./FINAL_LAUNCH_BLOCKERS.md)
