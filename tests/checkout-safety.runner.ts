/**
 * Preview Checkout Safety Audit Regression Suite.
 * Covers all 15 required security scenarios against real Express HTTP handlers
 * and a disposable PostgreSQL database (DATABASE_URL).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createApiApp } from '../src/server/app';
import { closeDatabasePool, dbQuery, isDatabaseConfigured, runMigrations } from '../src/server/db';
import {
  calculateCheckout,
  createOrderOnServer,
  markOrderPaymentVerified,
  resetOrdersStoreForTesting,
} from '../src/server/checkoutService';
import {
  cancelOrderInDbTransactional,
  recordPaymentVerificationInDb,
  seedCatalogIfEmpty,
} from '../src/server/pgRepository';
import { MASTER_PRODUCTS_CATALOG } from '../src/data/catalogData';

let passed = 0;
let failed = 0;

function check(cond: boolean, label: string, detail = '') {
  if (cond) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

const VALID_ADDR = {
  fullName: 'Checkout Audit User',
  phone: '+919845012345',
  addressLine1: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  postalCode: '560038',
  country: 'India',
};

async function startServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const srv = http.createServer(createApiApp());
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const { port } = srv.address() as { port: number };
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => srv.close(() => resolve())),
  };
}

async function run() {
  console.log('\n======================================================');
  console.log(' MARIYAM MAQUILLAGE — CHECKOUT SAFETY AUDIT SUITE');
  console.log('======================================================\n');

  if (!isDatabaseConfigured()) {
    console.error('  ✗ DATABASE_URL is required (use a disposable test DB only).');
    process.exit(1);
  }

  const savedEnv = {
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NODE_ENV: process.env.NODE_ENV,
    ENABLE_LIVE_PAYMENTS: process.env.ENABLE_LIVE_PAYMENTS,
    ENABLE_COD: process.env.ENABLE_COD,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
  };

  try {
    await runMigrations();
    await seedCatalogIfEmpty({ authorized: true });

    // Force Preview environment with payments & COD disabled
    process.env.VERCEL = '1';
    process.env.VERCEL_ENV = 'preview';
    process.env.NODE_ENV = 'production';
    process.env.ENABLE_LIVE_PAYMENTS = 'false';
    delete process.env.ENABLE_COD;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    const srv = await startServer();
    const ordersCount = async () => Number((await dbQuery<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM orders`)).rows[0].cnt);
    const prodStock = async (id: string) => Number((await dbQuery<{ stock_count: number }>(`SELECT stock_count FROM products WHERE id = $1`, [id])).rows[0].stock_count);

    // Prepare verified customer + Customer B + persistent cart
    const custAReg = await fetch(`${srv.base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `chk-a-${Date.now()}@example.com`, password: 'StrongPassword!123', name: 'Buyer A' }),
    });
    const custA = (await custAReg.json()) as { token: string; user: { id: string; rewardPoints: number } };
    const custBReg = await fetch(`${srv.base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `chk-b-${Date.now()}@example.com`, password: 'StrongPassword!123', name: 'Buyer B' }),
    });
    const custB = (await custBReg.json()) as { token: string; user: { id: string } };
    await fetch(`${srv.base}/api/cart`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }] }),
    });

    const cfg = (await (await fetch(`${srv.base}/api/config/public`)).json()) as Record<string, unknown>;
    check(
      cfg.onlinePaymentsEnabled === false && cfg.codEnabled === false && cfg.checkoutEnabled === false && cfg.paymentsEnabled === false,
      'Public config reports all checkout payment methods disabled in Preview'
    );

    const stockBefore = await prodStock('mm-prod-1');
    const ordersBefore = await ordersCount();

    // 1 & 2. Card payment while disabled + raw card field rejection
    const rawCardRes = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({
        items: [{ productId: 'mm-prod-1', quantity: 1 }],
        shippingAddress: VALID_ADDR,
        paymentMethod: 'Credit/Debit Card',
        cardNumber: '4111111111111111',
        cardExpiry: '12/30',
        cardCvc: '123',
      }),
    });
    check(rawCardRes.status === 400 && (await rawCardRes.json()).code === 'RAW_CARD_DATA_REJECTED', 'Raw card PAN/expiry/CVC payload rejected with 400');

    const cardDisabled = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Credit/Debit Card' }),
    });
    check(cardDisabled.status === 503 && (await cardDisabled.json()).code === 'PAYMENTS_DISABLED', 'Card payment blocked with 503 PAYMENTS_DISABLED');

    // 3. UPI disabled
    const upiDisabled = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'UPI' }),
    });
    check(upiDisabled.status === 503 && (await upiDisabled.json()).code === 'PAYMENTS_DISABLED', 'UPI payment blocked with 503 PAYMENTS_DISABLED');

    // 4. Net Banking disabled
    const nbDisabled = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Net Banking' }),
    });
    check(nbDisabled.status === 503 && (await nbDisabled.json()).code === 'PAYMENTS_DISABLED', 'Net Banking payment blocked with 503 PAYMENTS_DISABLED');

    // 5. COD disabled
    const codDisabled = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Cash on Delivery' }),
    });
    check(codDisabled.status === 503 && (await codDisabled.json()).code === 'COD_DISABLED', 'COD blocked with 503 COD_DISABLED when ENABLE_COD is unset');

    // Verify unsupported method rejected
    const badMethod = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'CryptoWallet' }),
    });
    check(badMethod.status === 400, 'Unsupported payment method rejected with 400');

    // Zero orders inserted, zero inventory deducted, persistent cart intact after rejected attempts
    const stockAfterRejected = await prodStock('mm-prod-1');
    const ordersAfterRejected = await ordersCount();
    const cartAfterRejected = (await (await fetch(`${srv.base}/api/cart`, { headers: { Authorization: `Bearer ${custA.token}` } })).json()) as { items: Array<{ quantity: number }> };
    check(
      stockAfterRejected === stockBefore && ordersAfterRejected === ordersBefore && cartAfterRejected.items.length === 1 && Number(cartAfterRejected.items[0].quantity) === 1,
      'Rejected checkouts create 0 orders, deduct 0 inventory, and keep persistent cart intact'
    );

    // 7. Fake payment verification while disabled
    const verifyDisabled = await fetch(`${srv.base}/api/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ orderId: 'fake-ord', paymentMethod: 'UPI', verified: true, paymentStatus: 'Paid' }),
    });
    check(verifyDisabled.status === 503 && (await verifyDisabled.json()).verified === false, 'Fake payment-success submission rejected while Razorpay disabled');

    // Now explicitly enable COD ONLY to verify COD workflow, pricing, shipping, idempotency, invalid/unpublished SKUs
    process.env.ENABLE_COD = 'true';
    const idemKey = `audit-cod-${Date.now()}`;
    const authoritativeProd = MASTER_PRODUCTS_CATALOG.find((p) => p.id === 'mm-prod-1')!;
    const codPayload = {
      items: [{ productId: 'mm-prod-1', quantity: 1, price: 1 }],
      subtotal: 1,
      discount: 9999,
      shipping: 0,
      total: 1,
      status: 'Confirmed',
      paymentStatus: 'Paid',
      deliveryMethod: 'express',
      shippingAddress: VALID_ADDR,
      paymentMethod: 'Cash on Delivery',
    };

    // 6, 8, 9, 10. Valid COD + price/shipping manipulation ignored + duplicate idempotency
    const codPtsBefore = Number((await dbQuery<{ reward_points: number }>(`SELECT reward_points FROM users WHERE id = $1`, [custA.user.id])).rows[0].reward_points);
    const codRes1 = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey, Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify(codPayload),
    });
    const codBody1 = (await codRes1.json()) as { id: string; orderNumber: string; subtotal: number; shipping: number; total: number; status: string; paymentStatus: string; duplicate: boolean };
    const codPtsAfter = Number((await dbQuery<{ reward_points: number }>(`SELECT reward_points FROM users WHERE id = $1`, [custA.user.id])).rows[0].reward_points);
    check(
      codRes1.status === 201 &&
        codBody1.paymentStatus === 'Pending COD' &&
        codBody1.status === 'Confirmed' &&
        codPtsAfter === codPtsBefore,
      'Enabled COD creates Pending COD order (never Paid) without premature loyalty points'
    );
    check(
      codBody1.subtotal === authoritativeProd.price &&
        codBody1.shipping === 150 &&
        codBody1.total === authoritativeProd.price + 150,
      `Server ignores tampered price/discount/shipping (expected ₹${authoritativeProd.price} + ₹150 = ₹${authoritativeProd.price + 150}, got ₹${codBody1.total})`
    );

    const codRes2 = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey, Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify(codPayload),
    });
    const codBody2 = (await codRes2.json()) as { orderNumber: string; duplicate: boolean };
    const dupOrderRows = Number((await dbQuery<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM orders WHERE idempotency_key = $1`, [idemKey])).rows[0].cnt);
    check(
      codRes2.status === 200 && codBody2.duplicate === true && codBody2.orderNumber === codBody1.orderNumber && dupOrderRows === 1,
      'Duplicate Place Order submission returns original order and creates only 1 DB row'
    );

    // 11. Invalid product SKU
    const invalidSkuRes = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'NON-EXISTENT-SKU-999', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Cash on Delivery' }),
    });
    check(invalidSkuRes.status === 400, 'Invalid product SKU rejected with 400');

    // 12. Unpublished / Draft / Quarantined products (both BPC and main Draft Lilium)
    const draftBpcRes = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'IND-COS-001', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Cash on Delivery' }),
    });
    const draftMainRes = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'lil-fk60-gold', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'Cash on Delivery' }),
    });
    const quarantinedCalc = calculateCheckout({ items: [{ productId: 'mm-prod-101', quantity: 1 }], pincode: '560038' });
    check(
      draftBpcRes.status === 400 && draftMainRes.status === 400 && !quarantinedCalc.valid,
      'Draft BPC, Draft main (LIL-FK60-01), and Quarantined Synthetic SKUs all blocked from purchase'
    );

    // 13 & 15. Enable mock Razorpay test keys to test failed payment, IDOR, COD-to-Paid block & Cancelled-to-Paid block
    process.env.RAZORPAY_KEY_ID = 'rzp_test_mock_key_id';
    process.env.RAZORPAY_KEY_SECRET = 'mock_razorpay_test_secret';

    // Create Pending Payment online order under test mode
    const onlineOrderRes = await fetch(`${srv.base}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ items: [{ productId: 'mm-prod-1', quantity: 1 }], shippingAddress: VALID_ADDR, paymentMethod: 'UPI' }),
    });
    const onlineOrder = (await onlineOrderRes.json()) as { id: string; status: string; paymentStatus: string };
    assert.equal(onlineOrderRes.status, 201);
    assert.equal(onlineOrder.status, 'Pending Payment');
    assert.equal(onlineOrder.paymentStatus, 'Pending');

    await dbQuery(`UPDATE orders SET razorpay_order_id = $2 WHERE id = $1`, [onlineOrder.id, 'order_mock_verify_1']);

    // Unauthenticated verify -> 401; Customer B verify -> 404 (IDOR blocked)
    const unauthVerify = await fetch(`${srv.base}/api/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: onlineOrder.id, razorpayOrderId: 'order_mock_verify_1', razorpayPaymentId: 'pay_1', razorpaySignature: '0'.repeat(64) }),
    });
    const idorVerify = await fetch(`${srv.base}/api/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custB.token}` },
      body: JSON.stringify({ orderId: onlineOrder.id, razorpayOrderId: 'order_mock_verify_1', razorpayPaymentId: 'pay_1', razorpaySignature: '0'.repeat(64) }),
    });
    check(unauthVerify.status === 401 && idorVerify.status === 404, 'Payment verification rejects unauthenticated (401) and cross-customer (404) attempts');

    // Failed signature -> 400 and payment_status transitions to Failed (NOT Paid / Confirmed)
    const badSigRes = await fetch(`${srv.base}/api/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ orderId: onlineOrder.id, razorpayOrderId: 'order_mock_verify_1', razorpayPaymentId: 'pay_bad_sig', razorpaySignature: 'f'.repeat(64) }),
    });
    const failedOrderRow = (await dbQuery<{ status: string; payment_status: string }>(`SELECT status, payment_status FROM orders WHERE id = $1`, [onlineOrder.id])).rows[0];
    check(
      badSigRes.status === 400 && failedOrderRow.status === 'Pending Payment' && failedOrderRow.payment_status === 'Failed',
      'Invalid signature marks payment_status=Failed while keeping order unconfirmed'
    );

    // COD order cannot be marked prepaid via online verify (409) or DB function
    const codVerifyRes = await fetch(`${srv.base}/api/payment/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custA.token}` },
      body: JSON.stringify({ orderId: codBody1.id, razorpayOrderId: 'order_cod', razorpayPaymentId: 'pay_cod', razorpaySignature: crypto.createHmac('sha256', 'mock_razorpay_test_secret').update('order_cod|pay_cod').digest('hex') }),
    });
    const codDbBlocked = await recordPaymentVerificationInDb({ orderId: codBody1.id, gateway: 'Razorpay', gatewayPaymentId: 'pay_cod_direct', verified: true, isSandbox: true });
    check(codVerifyRes.status === 409 && codDbBlocked === false, 'COD order cannot be marked prepaid via API or repository');

    // Cancelled order cannot be resurrected to Paid
    const cancelledOk = await cancelOrderInDbTransactional({ orderIdOrNumber: onlineOrder.id, userId: custA.user.id, reason: 'Cancel test', actor: 'audit' });
    assert.ok(cancelledOk.ok);
    const resurrectBlocked = await recordPaymentVerificationInDb({ orderId: onlineOrder.id, gateway: 'Razorpay', gatewayPaymentId: 'pay_resurrect', verified: true, isSandbox: true });
    const afterResurrect = (await dbQuery<{ status: string; payment_status: string }>(`SELECT status, payment_status FROM orders WHERE id = $1`, [onlineOrder.id])).rows[0];
    check(!resurrectBlocked && afterResurrect.status === 'Cancelled' && afterResurrect.payment_status !== 'Paid', 'Cancelled order cannot be transitioned to Paid');

    // File-fallback markOrderPaymentVerified state guard check
    resetOrdersStoreForTesting();
    const localCod = createOrderOnServer({ calculation: calculateCheckout({ items: [{ productId: 'mm-prod-1', quantity: 1 }], pincode: '560038' }), shippingAddress: VALID_ADDR, paymentMethod: 'Cash on Delivery' });
    check(markOrderPaymentVerified(localCod.id, true) === null, 'markOrderPaymentVerified refuses to mark COD order as Paid');
    resetOrdersStoreForTesting();

    await srv.close();
    await closeDatabasePool();
  } finally {
    Object.entries(savedEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }

  console.log('\n======================================================');
  console.log(` CHECKOUT SAFETY RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');
  if (failed > 0) process.exit(1);
}

run().catch(async (err) => {
  console.error('Fatal checkout safety test error:', err);
  await closeDatabasePool();
  process.exit(1);
});
