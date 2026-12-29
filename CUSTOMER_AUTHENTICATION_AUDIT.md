# Customer Authentication & Account Audit — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Live Production Status:** **BLOCKED** (`/api/auth/me` returns HTTP `503` until `DATABASE_URL` is configured).  
**Local PostgreSQL 16 Status:** **PASS** (`33/33` PG16 integration + `27/27` HTTP smoke).

---

## 1. Authentication & Session Controls

| Feature | Implementation | Status |
|---|---|---|
| Registration | `POST /api/auth/register` — validates email/password, duplicate email returns `409`, grants 100 welcome loyalty points | PASS (PG16 + HTTP smoke) |
| Password Hashing | Node `crypto.scryptSync` with per-user random salt (`never plaintext`) | PASS |
| Login & Timing Protection | `POST /api/auth/login` — dummy `scryptSync` against static salt/hash for unknown emails to reduce user-enumeration timing signal; updates `last_login_at`; prunes expired sessions | PASS |
| Session Revocation & Rotation | Opaque session tokens stored hashed in `user_sessions`; `POST /api/auth/logout` revokes immediately; `POST /api/auth/change-password` rotates salt/hash and revokes all prior sessions | PASS (PG16) |
| Brute-Force Protection | Separate strict rate limiters (`authLoginRateLimit`, `authRegisterRateLimit`, `passwordResetRateLimit`) | PASS |
| Anti-Enumeration Password Reset | `POST /api/auth/forgot-password` returns identical `200` message for existing & non-existing emails; stores SHA-256 `token_hash` only in `password_reset_tokens` | PASS (HTTP smoke) |
| Password Reset Consumption | `POST /api/auth/reset-password` — single-use token validation, expiry enforcement, password update | PASS (code implemented; awaits email provider) |
| Email Verification | `POST /api/auth/request-email-verification` & `POST /api/auth/verify-email` — SHA-256 `token_hash` in `email_verification_tokens`; honestly reports `emailDeliveryConfigured: false` when `RESEND_API_KEY`/`SMTP_URL` are unset | READY WITH RESTRICTIONS (Needs email provider) |

---

## 2. Customer Data Isolation (IDOR / BOLA)

Verified in both `tests/db.integration.runner.ts` and `scratch/http_smoke.mjs`:

- **Profile:** `GET/PUT /api/auth/profile` scoped strictly to authenticated `user.id`.
- **Addresses:** `GET/POST /api/addresses`, `PUT/DELETE /api/addresses/:id` — Customer B sees `[]` and cannot modify or delete Customer A addresses.
- **Orders:** `GET /api/orders/me`, `GET /api/orders/:orderId`, `POST /api/orders/:orderId/cancel`, `POST /api/orders/:orderId/refund-request` — Customer B receives HTTP `404` when attempting to read or cancel Customer A's order.
- **Cart & Wishlist:** `GET/PUT /api/cart` (automatically excludes Draft BPC & Quarantined SKUs) and `GET/POST/DELETE /api/wishlist/:productId` scoped strictly to `user.id`.
- **Beauty Profile:** `GET/PUT /api/profile/beauty` scoped strictly to `user.id`.

---

## 3. Separation Between Customer & Admin Access

- Customer bearer tokens resolve via `requireCustomer` (`user_sessions`) and are **never** accepted by `requireHubAdmin`.
- Every `/api/admin/*` route enforces `requireHubAdmin` (`X-Admin-Hub-Key` or HMAC session token derived from `ADMIN_SESSION_SECRET || ADMIN_HUB_KEY`).
- Unauthenticated live probe to `GET https://mariyam-phi.vercel.app/api/admin/products` → **HTTP `401`**.
- Unauthenticated local smoke probe to `GET /api/admin/orders` → **HTTP `401`**.
- **UI Observation (Non-blocking polish item):** Unauthenticated browser visits to `/admin` display a client-side preview/demo dashboard (`Aanya Sen (Sign in for Server Ops)` with sample `₹2,478` revenue card) before the operator signs in. No real server data or mutations are exposed (`401` enforced server-side), but hiding this demo overview behind a clean login gate is recommended before commercial launch.

---

## 4. External Blockers

1. **`DATABASE_URL`**: Required before live registration, login, saved addresses, persistent carts, wishlists, beauty profiles, and order history function on Production.
2. **`RESEND_API_KEY` or `SMTP_URL`**: Required to actually email password-reset and email-verification links to customers. Until configured, tokens are generated safely in PostgreSQL without emailing raw tokens in HTTP responses.
3. **Frontend wiring follow-up:** `AccountPage.tsx` currently calls `/api/auth/me`, `/api/orders/me`, and `/api/auth/logout` with an honest `Preview Profile` badge when `DATABASE_URL` is unset. Connecting the new profile/address/password-reset UI tabs to the new backend endpoints is a recommended follow-up PR once `DATABASE_URL` and an email provider are live.
4. **Shared serverless rate limiter:** Current in-memory limiter protects a single warm Lambda container. Adding Upstash Redis / Vercel KV is recommended for distributed brute-force protection under high traffic.
