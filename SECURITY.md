# Security Policy - Mariyam Maquillage

## 1. Secrets & Credential Management
- **Never commit `.env` or `.env.local` files**: `.gitignore` excludes local environment files and key pairs.
- **Server-Side Key Isolation**: `GEMINI_API_KEY`, `RAZORPAY_KEY_SECRET`, `DATABASE_URL`, and `ADMIN_HUB_KEY` are accessed strictly inside Node.js / Express server modules (`server.ts`, `src/server/*`). They are never prefixed with `VITE_` and never bundled into client JavaScript.
- **Ephemeral Signing Key**: Admin session bearer tokens are HMAC-SHA256 signed with an in-memory `crypto.randomBytes(32)` secret generated at server startup and held strictly in React state (never `localStorage` or `sessionStorage`).

## 2. Authentication & Access Control
- **Protected Admin Endpoints**: Every `/api/admin/*` route (catalog management, inventory, audit logs, analytics, bulk imports, and all AI Hub operations) requires server-side authentication via `requireHubAdmin` (bearer session token or `X-Admin-Hub-Key` matching `process.env.ADMIN_HUB_KEY`).
- **Server-Derived Audit Actor**: Audit logs record the authenticated server subject rather than trusting client-supplied `x-actor` headers.
- **First-Run Fallback**: When `ADMIN_HUB_KEY` is unset in preview/dev environments, a one-time setup route hashes the initial passcode with `scrypt` and locks itself once claimed. Setting `ADMIN_HUB_KEY` always overrides any claimed fallback hash.

## 3. Payment Data, DPDP Consent & Privacy Protection
- **No Plaintext Card Storage**: Card numbers are never stored in plain text or browser storage.
- **Razorpay Signature Verification**: When `RAZORPAY_KEY_SECRET` is configured, payment verification computes HMAC-SHA256 on `${razorpayOrderId}|${razorpayPaymentId}` and validates using `crypto.timingSafeEqual`.
- **Anonymized Public AI Hub Directory**: `/api/ai-hub/hubs-public` returns only anonymized hub previews (`hubCode`, `locality`, `tradeType`, `chairCount`, `cameraReady`, `stage`). Shop names, owner names, raw phone numbers, and internal rates are never exposed publicly.
- **Append-Only DPDP Consent Ledger**: `consent_logs` enforces immutability via a PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`prevent_consent_log_mutation()`). Withdrawals append a separate timestamped `action = 'revoke'` entry. Optional session/phone references are SHA-256 hashed server-side before storage.

## 4. Input Validation, CORS & Rate Limiting
- **Restricted CORS**: Production CORS permits only same-origin requests and origins listed in `VITE_SITE_URL` or `ALLOWED_ORIGINS` (no wildcard `*` on authenticated endpoints).
- **Rate Limiting**: Public POST routes (`/api/ai-hub/vendor-inquiry`, `/api/ai-hub/join`, `/api/ai-hub/consent`, `/api/ai-hub/consent/revoke`, `/api/admin/ai-hub/login`, `/api/admin/ai-hub/setup`, `/api/ai/advisor`, `/api/checkout/*`, `/api/payment/verify`, `/api/pincode/check`) are protected by sliding-window IP rate limiters using Express `req.ip` (`trust proxy` enabled).
- **Face-Blur QA Gate**: Capture batches cannot be marked `approved` or `paid` unless `face_blur_verified` is `true` (enforced in both service logic and PostgreSQL CHECK constraint).
- **CSV Export Safety**: Admin CSV exports neutralize spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`, tab, CR).
- **Production Error Redaction**: Server error responses omit raw internal error messages when `NODE_ENV=production`.
