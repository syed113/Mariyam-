# Security Audit — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Security Regression Suite:** `npm run test:security` → **`24/24 PASSED`**  
**HTTP Smoke Security Assertions:** **`PASS`** (IDOR `404`, admin `401`, webhook `401`, refund lock `403`, replay/malformed signature `400`, `X-Powered-By` absent)  
**Dependency Audit (`npm audit --omit=dev`):** **`0` critical, `1` high, `1` moderate** (`react-router-dom@6.30.6`)

---

## 1. Security Controls Verified

| Area | Control | Status |
|---|---|---|
| SQL Injection | 100% parameterized queries (`$1, $2, ...`) across `pgRepository.ts` and `db.ts` | PASS |
| XSS / Unsafe URLs | `updateBpcProduct` and `linkDriveAssetToBpcSku` reject `javascript:` URLs; React JSX escaping | PASS (`test:security`) |
| Server Fingerprinting | `app.disable('x-powered-by')` removes `X-Powered-By: Express` header | PASS (HTTP smoke; live pending PR merge) |
| HTTP Security Headers | Live Production returns `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` | PASS (live probe) |
| Password Storage | `crypto.scryptSync` with per-user random salt + timing-safe comparison + dummy hash on unknown email | PASS |
| Session Revocation | Revoked immediately on logout and on password change (`user_sessions`) | PASS (PG16) |
| Brute-Force Throttling | Dedicated limiters on login (`authLoginRateLimit`), register (`authRegisterRateLimit`), password reset (`passwordResetRateLimit`), and failed `X-Admin-Hub-Key` attempts | PASS *(in-memory per Lambda instance — see Open Items)* |
| Account Enumeration | `POST /api/auth/forgot-password` returns identical `200` message for known and unknown emails | PASS (HTTP smoke) |
| IDOR / BOLA | Orders, cancel, refund requests, addresses, cart, wishlist, and beauty profiles strictly filtered by authenticated `user.id` | PASS (PG16 + HTTP smoke `404`) |
| Admin Authorization | `requireHubAdmin` protects every `/api/admin/*` route; runtime `/api/admin/ai-hub/setup` disabled in production (`403`); HMAC keys derived from `ADMIN_SESSION_SECRET \|\| ADMIN_HUB_KEY` | PASS (live `401` + smoke `401`) |
| Payment Integrity | `ENABLE_LIVE_PAYMENTS=false`; `rzp_live_` refused (`403`); missing secrets return `503`; cross-order `razorpayOrderId` replay blocked (`400`); duplicate verify never double-credits points; stale failure never downgrades `Paid` | PASS (`test:security` + PG16 + HTTP smoke) |
| Webhook Security | HMAC-SHA256 verified against `rawBody`; unsigned requests rejected (`503`/`401`); deduplicated via `webhook_events (provider, event_id)`; amount mismatch rejected (`400`) | PASS (`test:security` + PG16 + HTTP smoke) |
| Secret Hygiene | Zero secrets committed in repo or `.env.example`; zero credentials printed in logs or API responses | PASS |
| Wholesale Data Leak | Public BPC & Lilium APIs strip `b2bPrice`, margins, supplier docs, and internal review notes | PASS (live + `test:catalogue`) |
| DPDP Compliance | `consent_logs` protected by PostgreSQL trigger blocking `UPDATE`/`DELETE`; unmatched `sessionRef` rejected | PASS (`test:security` + PG16) |

---

## 2. Open Security Findings & Risk Assessment

| Severity | Finding | Current Mitigation | Planned Resolution |
|---|---|---|---|
| **High (Advisory)** | `react-router` (`6.0.0 - 7.18.2`) via `react-router-dom@6.30.6` — `GHSA-x8j4-g9rr-8j87`, `GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w` | App is a client-side SPA with no SSR hydration or server `redirect()` handler, reducing exploit surface. | Dedicated PR upgrading to `react-router-dom@^7.18.8` with full regression + E2E test pass (avoided forcing major breaking change inside this PR). |
| **Moderate (Advisory)** | `react-router-dom` (`6.0.0-alpha.0 - 7.17.0`) | Same as above. | Resolved simultaneously by v7 upgrade PR. |
| **Medium (Ops)** | Distributed rate limiting | In-memory limiter protects single warm Lambda instance. | Add Redis / Upstash KV rate-limit store before heavy marketing traffic. |
| **Medium (Ops)** | Missing `ADMIN_HUB_KEY` / `ADMIN_SESSION_SECRET` verification on live Vercel | Cannot read live Vercel env var names from this VM (`invalid token`). | Owner should confirm strong random values are set separately for Preview & Production. |
| **Low (UX)** | Unauthenticated `/admin` displays static demo overview before sign-in | All `/api/admin/*` endpoints strictly return `401`; zero real data leaked. | Replace preview overview on `/admin` with an auth gate before public customer launch. |
| **Low (Info)** | Missing `Content-Security-Policy` header | Standard security headers + HSTS + `DENY` active. | Add tuned CSP header in `vercel.json` after confirming final CDN/Razorpay checkout domains. |
