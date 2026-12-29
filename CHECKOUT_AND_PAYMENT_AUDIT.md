# Checkout & Payment Audit — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Live Payment Status:** **DISABLED & LOCKED (`ENABLE_LIVE_PAYMENTS=false`)**  
**Test-Mode Razorpay Technical Integration:** **PASS (local unit, security, PG16 & HTTP smoke)**  
**Live Customer Transactions:** **BLOCKED** (Requires owner `DATABASE_URL`, `RAZORPAY_*` test keys, webhook secret, and later explicit written approval for live activation).

---

## 1. Cart & Checkout Validation

| Control | Behavior | Verification |
|---|---|---|
| Authoritative server pricing | Client-submitted prices ignored; `calculateCheckout()` and `createOrderInDbTransactional()` recompute subtotal, GST (`18%` included), and total from server/locked DB rows | PASS (`test`, `test:db`) |
| Discount clamping | `safeDiscount = Math.min(Math.max(0, input.discount), lockedSubtotal)` inside DB transaction | PASS (PG16) |
| Draft / Quarantined blocking | Unpublished BPC Draft SKUs, blank Lilium row 21 (`LIL-FK60-01..04`), and 440 synthetic master items rejected (`400`) | PASS (`test`, `test:catalogue`, HTTP smoke) |
| MRP ceiling protection | DB transaction rejects any order row where `price_inr > mrp_inr` | PASS (code + `test:catalogue`) |
| Shipping address & PIN validation | `validateShippingAddress()` checks name length, Indian phone format, address lines, city, state, 6-digit PIN; invalid address returns `400` | PASS (`test:security`, HTTP smoke) |
| Coupon calculation | `POST /api/coupons/validate` live on Production (`LUXE20` on `₹1,899` → `₹380` off, rejected below `₹999`) | PASS (live + `test:security`) |
| Payment method allowlist | Strictly restricted to `UPI`, `UPI / Netbanking`, `Credit/Debit Card`, `Net Banking`, `Cash on Delivery`, `Razorpay` | PASS |
| Cumulative stock check | Duplicate cart lines aggregated; DB uses `SELECT ... FOR UPDATE` sorted by `product_id` (deadlock-free) | PASS (`test:db`: 2/5 succeeded, 3/5 `409`, final stock `0`) |
| Idempotent order creation | `Idempotency-Key` header/body + unique constraint returns existing order (`200 duplicate: true`) instead of double-ordering | PASS (`test:db`: 3 parallel calls → 1 order) |
| Order status lifecycle | Customer cancel (`POST /api/orders/:orderId/cancel`) restores `products.stock_count` + `warehouse_inventory.central` atomically; illegal admin transition (`Cancelled -> Shipped`) returns `409` | PASS (PG16 + HTTP smoke) |
| Refund requests & lock | `POST /api/orders/:orderId/refund-request` records idempotent review request for Paid/Delivered orders (`liveGatewayRefundExecuted: false`). `POST /api/admin/orders/:orderId/refund` returns `403` when `ENABLE_LIVE_PAYMENTS !== 'true'` | PASS (HTTP smoke) |

---

## 2. Razorpay Integration (Test Mode Only)

| Mechanism | File | Verification |
|---|---|---|
| Server-side order creation | `POST /api/payment/create-order` + `createRazorpayOrderOnServer()` | Refuses `rzp_live_` keys with `403` when `ENABLE_LIVE_PAYMENTS !== 'true'`; returns `503` when unset; converts server-verified `total_inr` to paise |
| Payment signature verification | `POST /api/payment/verify` + `verifyPaymentServer()` | Timing-safe HMAC-SHA256 hex check; rejects malformed signatures (`400`); returns `503` in Production when secret unset |
| Cross-order replay protection | `src/server/app.ts` | Rejects mismatched `razorpayOrderId` against `orders.razorpay_order_id` (`400`) and prevents bogus unauthenticated calls from flipping `Pending` orders to `Failed` |
| Accurate sandbox flagging | `src/server/app.ts`, `src/server/pgRepository.ts` | `rzp_test_` keys store `is_sandbox = TRUE` and `signature_verified = TRUE` when HMAC passes |
| Double loyalty credit guard | `src/server/pgRepository.ts` | `INSERT ... ON CONFLICT (gateway_payment_id) DO NOTHING RETURNING id` + `alreadyPaid` check prevents duplicate loyalty grants |
| Stale failure guard | `src/server/pgRepository.ts` | Failed event never downgrades an already-`Paid` order |
| Signed webhook handler | `POST /api/webhooks/razorpay` | Verifies `x-razorpay-signature` against raw request bytes (`rawBody`), returns `503` if secret unset, `401` if invalid, deduplicates via `webhook_events (provider, event_id)`, validates paise amount matches `order.total_inr * 100` |

---

## 3. Production Live Probe Results

- `GET /api/config/public`: `paymentsEnabled: false`, `razorpayConfigured: false`, `freeShippingThreshold: 999`, `flatShippingFee: 99`, `expressSurcharge: 150`.
- `POST /api/payment/verify` (no secrets): HTTP `503` (safe lock — never marks orders `Paid`).
- `POST /api/coupons/validate` (`LUXE20`, `1899`): HTTP `200`, `discountAmount: 380`.

---

## 4. What Must Be Approved Before Real Payments Can Go Live

1. Configure **Test Mode** first (`RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, keep `ENABLE_LIVE_PAYMENTS=false`).
2. Run a real ₹1/₹10 test-mode transaction end-to-end against Preview with `DATABASE_URL` connected and verify webhook `payment.captured` delivery.
3. Confirm GST invoicing, refund SLA policy, customer support contact details, and product photography/catalogue readiness.
4. Only after explicit owner approval: swap in `rzp_live_` keys in Vercel **Production only** and set `ENABLE_LIVE_PAYMENTS=true`.
