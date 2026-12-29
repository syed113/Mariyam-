# Database & Storage Audit — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Target Engine:** PostgreSQL 14+ / 16+ (Neon, Supabase, Cloud SQL, or self-hosted)  
**Verified Against:** Docker `postgres:16-alpine` (`127.0.0.1:5439/mariyam_test`)  
**Live Production Status:** **BLOCKED** — `DATABASE_URL` is not configured in Vercel Production (`storageMode: ephemeral-serverless`).

---

## 1. Live Production Baseline Finding

Direct probe of `https://mariyam-phi.vercel.app/api/health` returned HTTP `200`:

```json
{
  "status": "healthy",
  "environment": "production",
  "runtime": "vercel-serverless",
  "geminiConfigured": false,
  "razorpayConfigured": false,
  "storageMode": "ephemeral-serverless",
  "database": {
    "configured": false,
    "connected": false,
    "migrationsApplied": false
  }
}
```

**Why this occurs:** Vercel Production does not currently have `DATABASE_URL` set. The app intentionally stays read-only/ephemeral rather than crashing (`FUNCTION_INVOCATION_FAILED`), and fails closed (`503`) on customer account routes (`/api/auth/me`) and live payment verification (`/api/payment/verify`). Exact Vercel environment variable names could not be inspected from this VM because the local Vercel CLI token is invalid/unauthenticated.

---

## 2. Schema & Migration Architecture

Three idempotent, strictly additive SQL migrations exist under `db/migrations/`:

1. **`001_ai_hub_schema.sql`**
   - `beauty_hubs`, `vendor_inquiries`, `capture_batches`, `consent_logs`
   - Includes PostgreSQL trigger blocking `UPDATE` and `DELETE` on `consent_logs` (DPDP immutability).
   - Includes `CHECK` constraint blocking `capture_batches` approval without `face_blur_verified`.
2. **`002_commerce_schema.sql`**
   - `users`, `user_sessions`, `user_addresses`, `beauty_profiles`, `routine_plans`, `products`, `warehouse_inventory`, `cart_items`, `wishlist_items`, `orders`, `order_items`, `payment_records`, `returns_refunds`, `product_reviews`, `loyalty_ledger`, `admin_audit_logs`
   - Includes `CHECK` constraint blocking publishing BPC SKUs with `MRP = 0` or unknown stock.
3. **`003_production_hardening.sql`** *(added in `feat/production-readiness-hardening`)*
   - Adds `email_verified`, `email_verified_at`, `last_login_at` to `users` + `idx_users_role`.
   - Adds `password_reset_tokens` (SHA-256 `token_hash` only; single-use `used_at`).
   - Adds `email_verification_tokens` (SHA-256 `token_hash` only; single-use `used_at`).
   - Adds `webhook_events` with `UNIQUE (provider, event_id)` for idempotent webhook processing.
   - Adds `cancellation_reason`, `cancelled_at`, and unique partial index `idx_orders_razorpay_order_id` to `orders`.
   - Adds `idempotency_key` (unique partial index), `processed_by`, and `idx_returns_refunds_order_id` to `returns_refunds`.
   - Adds `idx_order_items_product_id`, `idx_payment_records_gateway_order_id`, and `idx_admin_audit_logs_entity`.

All 23 domain tables (plus `schema_migrations`) are created safely with `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` and never drop or mutate existing rows.

---

## 3. Serverless Connection Pooling & Timeout Hardening

Updated [`src/server/db.ts`](file:///home/antigravity/Mariyam-/src/server/db.ts):

- `max`: `Number(process.env.DATABASE_POOL_MAX) || (process.env.VERCEL ? 3 : 10)` — avoids exhausting Postgres connection limits across concurrent Vercel Lambda instances.
- `idleTimeoutMillis`: `15_000` on Vercel (`30_000` local).
- `connectionTimeoutMillis`: `8_000`.
- `statement_timeout`: `10_000` ms per query.
- `pool.on('error')`: logs unexpected idle-client disconnects safely without crashing the Lambda process.
- `checkDatabaseHealth()` now queries `schema_migrations` and returns `migrationsCount`.

**Recommendation for owner:** Use a **pooled** connection string (e.g., Neon `-pooler` endpoint or Supabase Supavisor transaction pooler port `6543`) for `DATABASE_URL` in Vercel. Keep separate databases for **Preview** and **Production**.

---

## 4. Transactional Durability & Concurrency Verification

Executed against a fresh Docker `postgres:16-alpine` instance (`npm run test:db` — **33/33 PASSED**):

- Clean cold-start migration (`001`, `002`, `003`) + idempotent re-run (**PASS**).
- Initial seed inserted `590` products (`540` main + `50` BPC `Draft`); re-seed inserted `0` duplicates (**PASS**).
- Concurrent stock lock test: 5 parallel orders against stock `2` → exactly `2` succeeded, `3` rejected with HTTP `409`, final stock `0` (**PASS**).
- Concurrent idempotent order creation: 3 parallel calls with identical `Idempotency-Key` → exactly `1` DB order (**PASS**).
- Multi-instance durability: closed primary `Pool`, connected via fresh independent `Pool` → committed `Confirmed`/`Paid` order and payment record read cleanly (**PASS**).
- Duplicate payment verification does **not** double-credit loyalty points; stale failed event does **not** downgrade `Paid` (**PASS**).
- Webhook event deduplication via `UNIQUE (provider, event_id)` (**PASS**).
- Atomic order cancellation restores both `products.stock_count` and `warehouse_inventory.central`, and blocks illegal status jumps (`Cancelled -> Shipped`, `409`) (**PASS**).
- `lockedSubtotal`, `safeDiscount`, `lockedTax`, and `lockedTotal` computed strictly from locked DB rows (**PASS**).
- DPDP immutability trigger prevents `UPDATE`/`DELETE` on `consent_logs` (**PASS**).
- Capture batch `CHECK` blocks approval without `face_blur_verified` (**PASS**).
