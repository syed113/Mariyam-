# Deployment Verification Report — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**GitHub Repository:** `https://github.com/syed113/Mariyam-`  
**Production Branch (`main`):** `7f37075c1416c5cbfe2f168e078207056e61d03f` (PR #6 merged)  
**Hardening Branch:** `feat/production-readiness-hardening` (isolated branch; **not merged** to `main`)  
**Live Production URL:** `https://mariyam-phi.vercel.app/`

---

## 1. Live Production HTTP Probes (`https://mariyam-phi.vercel.app/`)

| Endpoint | Method | HTTP Status | Sanitized Observed Result |
|---|---|---:|---|
| `/` | GET | `200` | SPA served with `nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `HSTS` |
| `/api/health` | GET | `200` | `runtime: vercel-serverless`, `database.configured: false`, `database.connected: false`, `storageMode: ephemeral-serverless`, `geminiConfigured: false`, `razorpayConfigured: false` *(note: `x-powered-by: Express` observed on PR #6; disabled on `feat/production-readiness-hardening`)* |
| `/api/config/public` | GET | `200` | `databaseConfigured: false`, `geminiConfigured: false`, `razorpayConfigured: false`, `paymentsEnabled: false`, `previewMode: true`, `freeShippingThreshold: 999`, `flatShippingFee: 99`, `expressSurcharge: 150` |
| `/api/products` | GET | `200` | `total: 100`, `hasLeakedB2b: false` |
| `/api/products/LIL-SHV-01` | GET | `200` | Public B2C only (`price: 70`, `mrp: 70`, `b2cPrice: 70`; zero wholesale leak) |
| `/api/coupons/validate` | POST | `200` | `LUXE20` on `subtotal: 1899` → `discountAmount: 380` |
| `/api/bpc-products` | GET | `200` | `[]` (all 50 Draft BPC SKUs hidden) |
| `/api/admin/products` (unauth) | GET | `401` | Blocked server-side |
| `/api/auth/me` (unauth) | GET | `503` | Controlled fail-closed response (`DATABASE_URL` unset) |
| `/api/payment/verify` (no secret) | POST | `503` | Controlled fail-closed lock (`RAZORPAY_KEY_SECRET` unset) |

---

## 2. Vercel Serverless Compatibility Check

- Executed `npm run test:serverless` (`6/6 PASSED`):
  - Zero extensionless or JSON-attribute relative imports in `@vercel/node` compiled output.
  - `api/index.ts` compiles cleanly without pulling `server.js` or `vite`.
  - Native Node ESM handler serves public routes cleanly without `DATABASE_URL` or payment secrets (and strips `X-Powered-By`, returns `503` on unsigned `/api/webhooks/razorpay`).
  - Survives unreachable `DATABASE_URL` with controlled JSON responses rather than exiting with code `1`.
  - Executes migrations `001`/`002`/`003`, catalog seed, and PostgreSQL auth end-to-end against Docker `postgres:16-alpine`.

---

## 3. Environment Separation & Vercel Inspection Limits

- **Vercel CLI token status:** The sandbox VM does not have a valid Vercel authentication token (`The specified token is not valid`), so Vercel dashboard environment variable **names** could not be enumerated directly from CLI.
- **Required Preview vs Production separation:**
  - Never point **Preview** and **Production** to the same `DATABASE_URL` or share Razorpay live/test keys.
  - Keep `ENABLE_LIVE_PAYMENTS=false` in both Preview and Production until explicit launch approval.
  - Preview URLs (`*.vercel.app` branch deployments) are protected by Vercel Authentication SSO (`302` redirect to `vercel.com/sso-api` for unauthenticated requests). The owner must open the PR Preview URL while signed into Vercel to inspect the live branch deployment.

---

## 4. Simple Environment Variables Checklist (Owner Setup in Vercel)

Go to **Vercel → Project `Mariyam-` → Settings → Environment Variables** and add (separately for **Preview** and **Production**; never paste secrets into chat):

1. `DATABASE_URL` — Pooled PostgreSQL 16 connection string (e.g., Neon `-pooler` URL). Use a separate test DB for Preview and production DB for Production.
2. `DATABASE_POOL_MAX` — `3` (matches serverless default).
3. `ADMIN_HUB_KEY` — Strong random passphrase (min 24+ chars) for admin access.
4. `ADMIN_SESSION_SECRET` — Different strong random string for HMAC admin session signing.
5. `ENABLE_LIVE_PAYMENTS` — Keep **`false`**.
6. `RAZORPAY_KEY_ID` — Start with a **Test Mode** key (`rzp_test_...`).
7. `RAZORPAY_KEY_SECRET` — Matching Razorpay Test Mode secret.
8. `RAZORPAY_WEBHOOK_SECRET` — Webhook secret configured for `https://<your-domain>/api/webhooks/razorpay`.
9. `GEMINI_API_KEY` — Optional; enables live Gemini replies in AI Beauty Advisor (otherwise honestly uses `Catalog Engine`).
10. `GEMINI_MODEL` — Optional (`gemini-3.8-flash` default).
11. `RESEND_API_KEY` or `SMTP_URL` — Optional; enables emailing password reset and email verification links.

*(See `.env.example` for the full reference template.)*
