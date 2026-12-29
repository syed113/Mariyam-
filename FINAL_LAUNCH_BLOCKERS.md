# Final Launch Blockers — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Overall Launch Status:** **READY WITH RESTRICTIONS**  
**Safe for Real Customers Today?** **NO** (Browsing/catalog/coupons work safely, but customer accounts, durable orders, and payments require owner Vercel setup.)  
**Safe for Real Payments Today?** **NO** (`ENABLE_LIVE_PAYMENTS=false`; no Razorpay keys configured; owner approval required.)

---

## P0 — Must Resolve Before Real Customer Orders / Payments

1. **Production Database Missing (`DATABASE_URL`) — BLOCKED (Owner Action)**
   - Live Production `/api/health` reports `databaseConfigured: false`, `storageMode: ephemeral-serverless`.
   - **Action:** Create a Neon (or Supabase) PostgreSQL 16 project (separate DBs for Preview and Production) and add pooled `DATABASE_URL` in Vercel Environment Variables. Migrations `001`, `002`, and `003` run automatically and safely on first serverless request.
2. **Admin Secrets Verification (`ADMIN_HUB_KEY`, `ADMIN_SESSION_SECRET`) — BLOCKED (Owner Action)**
   - Verify strong random values exist in Vercel Environment Variables (separate for Preview & Production). Never leave empty or predictable.
3. **Razorpay Test-Mode Verification & Approval (`RAZORPAY_*`, `ENABLE_LIVE_PAYMENTS`) — BLOCKED (Owner Action)**
   - Add **Test Mode** `rzp_test_` keys + `RAZORPAY_WEBHOOK_SECRET` in Preview first, keep `ENABLE_LIVE_PAYMENTS=false`, verify end-to-end checkout + webhook capture. Do **not** enable live payments until written owner sign-off.
4. **Authentic Flagship Product Photography (`mm-prod-1`) — BLOCKED (Content)**
   - Confirmed visually in `pdp_375.png`: *Royal Silk Luminous Foundation SPF 25* currently displays stock shampoo/conditioner bottle imagery (`Repair & Protect`). Replace before launching paid ads or real sales.

---

## P1 — Important Before Broad Public Launch

5. **Email Delivery Provider (`RESEND_API_KEY` or `SMTP_URL`) — BLOCKED (Owner Action)**
   - Password reset and email verification tokens work securely in PostgreSQL, but emails cannot be sent until a transactional mail provider is connected.
6. **Verified Supplier Catalogue Data (50 BPC Draft SKUs) — BLOCKED (Supplier Data)**
   - All 50 `IND-COS-*` SKUs remain strictly in `Draft`, and 440 synthetic entries remain `Quarantined Synthetic`.
   - Unresolved: 3 missing images (`IND-COS-002`, `IND-COS-006`, `IND-COS-041`), 17 shade verifications (`001`, `003`, `012–018`, `021–024`, `042–045`), 4 pack/title conflicts (`IND-COS-004`, `IND-COS-020`, `IND-COS-040`, `IND-COS-045`), and missing `Mariyam_Maquillage_India_Pricing_Rate_Sheet_Dec_2026.xlsx`.
7. **Lilium Price List Follow-Ups (`MP_SUPER_PRICE_LIST.pdf`) — Owner Decision**
   - Row 21 (`LIL-FK60-01..04`) remains unpriced (`Draft`/`Price TBA`, out-of-stock).
   - `LIL-WAX-600` capped at `₹220` pending owner approval to split the `₹250` flavor tier.
8. **Official Brand Contact, Policy & Legal Details — Owner Input**
   - Confirm official business street address, GSTIN, customer care phone/email, returns/refund SLA, and official social URLs.
9. **`react-router-dom@6.30.6` Security Advisory (`npm audit`: 1 High / 1 Moderate) — Planned PR**
   - `GHSA-x8j4-g9rr-8j87` / `GHSA-wrjc-x8rr-h8h6` / `GHSA-337j-9hxr-rhxg` / `GHSA-7m2v-44vx-v55w`. Requires dedicated major-version upgrade PR to `react-router-dom@^7.18.8` with full regression testing.
10. **Gemini AI Key (`GEMINI_API_KEY`) — Optional (Owner Action)**
    - App runs honestly on `Catalog Engine` fallback (`fallbackReason: not-configured`) until key is added.

---

## P2 — Post-Launch Polish & Hardening

11. **Gate `/admin` Preview Overview Behind Login Screen** — Currently displays static sample overview (`Aanya Sen`) before sign-in; server APIs already return `401`.
12. **Wire Frontend Account Tabs to New Backend Endpoints** — Connect profile edit, saved addresses, password change/reset, and cancel/refund-request UI controls in `AccountPage.tsx` to the newly built APIs once `DATABASE_URL` and email delivery are enabled.
13. **Distributed Rate Limiting (Upstash Redis / Vercel KV)** — Upgrade single-instance in-memory limiter for multi-region traffic bursts.
14. **Pre-existing Seeded Review Counts** — Audit/reset hardcoded `reviewCount` numbers before enabling verified buyer reviews.
15. **Content-Security-Policy (CSP) Header** — Add tuned CSP header in `vercel.json` after confirming final CDN and Razorpay domains.
16. **Minor `320px` Floating Chat Position** — Optional spacing tweak so the fixed AI Advisor bubble does not touch the right edge of the hero quiz button at initial scroll on `320px` screens.
