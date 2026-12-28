# Security Policy - Mariyam Maquillage

## 1. Secrets & Credential Isolation
- `.env` and `.env.local` are excluded via `.gitignore`.
- `GEMINI_API_KEY`, `RAZORPAY_KEY_SECRET`, `DATABASE_URL`, and `ADMIN_HUB_KEY` are accessed strictly inside `server.ts` and `src/server/*` (never `VITE_`-prefixed).
- Public source maps are disabled (`sourcemap: false`) and internal raw assets (`public/assets/aistudio/`) are excluded from `dist/` at build time.

## 2. Authentication & Access Control
- **Admin Endpoints (`/api/admin/*`)**: Protected server-side by `requireHubAdmin` (ephemeral HMAC-SHA256 bearer session token or constant-time `X-Admin-Hub-Key`). Runtime `/api/admin/ai-hub/setup` is **disabled in production (`403`)** unless `ALLOW_RUNTIME_ADMIN_SETUP=true`.
- **Customer Accounts (`/api/auth/*`, `/api/orders/me`)**: Passwords hashed with per-user random salt using `crypto.scryptSync`. Session tokens are stored only as SHA-256 hashes in PostgreSQL `user_sessions` and revoked immediately on logout. Order history (`/api/orders/me`) filters strictly by authenticated `user_id` (no IDOR).
- **Rate Limiting**: Sliding-window per-IP rate limiters protect auth, setup, checkout, payment verification, AI advisor, pincode lookup, consent, and inquiry endpoints. Failed `X-Admin-Hub-Key` attempts are throttled identically to `/login`.

## 3. Payments, Inventory & Data Integrity
- **Payment Lifecycle**: Non-COD orders start in `Pending Payment` / `Pending` and promote to `Confirmed` / `Paid` only after payment verification runs.
- **Razorpay Verification**: Validates signature is strictly 64 lowercase hex characters before `crypto.timingSafeEqual` HMAC-SHA256 verification.
- **Concurrent Stock Protection**: PostgreSQL order creation locks product rows via `SELECT ... FOR UPDATE` in sorted ID order inside a transaction, decrements stock atomically, and enforces UNIQUE `idempotency_key` deduplication. Duplicate cart lines are aggregated before stock checks.
- **Bulk Import & URL Safety**: `commitBulkImport` re-validates every row server-side (`Number.isFinite` checks, never trusting client `status`). BPC image URLs and Google Drive links allow only `https://`, `http://`, or relative `/` paths.

## 4. Privacy, Headers & CORS
- **DPDP Consent Ledger**: Append-only PostgreSQL trigger (`prevent_consent_log_mutation`) blocks `UPDATE`/`DELETE`; unmatched consent revocations are rejected rather than defaulting to `BPL-001`.
- **Security Headers**: Both `server.ts` and `vercel.json` send `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Scoped CORS**: CORS enforcement applies strictly to `/api` (never blocking static images/assets) with same-origin `Host` matching and clean JSON `403` error responses.
- **Known Dependency Advisory**: `npm audit --omit=dev` flags `react-router` (CVE-2025-68470 bypass, High) / `react-router-dom` (Moderate). Tracked in `RELEASE_BLOCKERS.md` (requires breaking upgrade to React Router v7).
