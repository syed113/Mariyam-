/**
 * Real PostgreSQL Integration, Constraint, Concurrency & Restart Persistence Tests.
 * Runs against process.env.DATABASE_URL (PostgreSQL 14+ / 16+).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import {
  closeDatabasePool,
  dbQuery,
  isDatabaseConfigured,
  runMigrations,
} from '../src/server/db';
import {
  addUserWishlistItemInDb,
  cancelOrderInDbTransactional,
  changePasswordInDb,
  claimWebhookEventInDb,
  createOrderInDbTransactional,
  createUserAddressInDb,
  getBeautyProfileFromDb,
  getOrderDetailForUserFromDb,
  getUserBySessionToken,
  getUserCartFromDb,
  listOrdersForUserFromDb,
  listUserAddressesFromDb,
  listUserWishlistFromDb,
  loginUserInDb,
  recordPaymentVerificationInDb,
  registerUserInDb,
  replaceUserCartInDb,
  revokeSessionInDb,
  seedCatalogIfEmpty,
  updateOrderStatusByAdminInDb,
  updateUserProfileInDb,
  upsertBeautyProfileInDb,
} from '../src/server/pgRepository';

let passed = 0;
let failed = 0;

function check(cond: boolean, label: string) {
  if (cond) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}`);
    failed++;
  }
}

async function run() {
  console.log('\n======================================================');
  console.log(' MARIYAM MAQUILLAGE — POSTGRESQL INTEGRATION SUITE');
  console.log('======================================================\n');

  if (!isDatabaseConfigured()) {
    console.error('  ✗ DATABASE_URL is required to run db.integration.test.ts');
    process.exit(1);
  }

  // 0. Pre-migration empty-DB safety gate (only executes on fresh DB without schema_migrations)
  const existingMigCheck = await dbQuery<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'schema_migrations') AS exists`
  );
  if (!existingMigCheck.rows[0]?.exists) {
    const http = await import('node:http');
    const { createApiApp, resetDatabaseInitStateForTests } = await import('../src/server/app');
    const prevVercel = process.env.VERCEL;
    const prevVercelEnv = process.env.VERCEL_ENV;
    const prevNodeEnv = process.env.NODE_ENV;

    try {
      const checkTablesCount = async () => {
        const r = await dbQuery<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`
        );
        return Number(r.rows[0]?.cnt || 0);
      };

      // Production ordinary HTTP requests + health check must NEVER initialize or seed DB
      process.env.VERCEL = '1';
      process.env.VERCEL_ENV = 'production';
      process.env.NODE_ENV = 'production';
      resetDatabaseInitStateForTests();
      const prodSrv = http.createServer(createApiApp());
      await new Promise<void>((r) => prodSrv.listen(0, '127.0.0.1', () => r()));
      const prodPort = (prodSrv.address() as { port: number }).port;
      const prodBase = `http://127.0.0.1:${prodPort}`;

      const prodHealth = await (await fetch(`${prodBase}/api/health`)).json();
      await fetch(`${prodBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword123' }),
      });
      await fetch(`${prodBase}/api/orders/me`);
      const tablesAfterProd = await checkTablesCount();
      prodSrv.close();
      check(
        tablesAfterProd === 0 &&
          prodHealth.environment === 'production' &&
          prodHealth.databaseInitPolicy?.autoMigrate === false &&
          prodHealth.databaseInitPolicy?.autoSeed === false &&
          prodHealth.database?.migrationsApplied === false,
        `Production HTTP requests & /api/health never create tables or seed DB (tables=${tablesAfterProd})`
      );

      // Ambiguous env (VERCEL=1 without VERCEL_ENV) must fail closed without creating tables
      delete process.env.VERCEL_ENV;
      resetDatabaseInitStateForTests();
      const ambSrv = http.createServer(createApiApp());
      await new Promise<void>((r) => ambSrv.listen(0, '127.0.0.1', () => r()));
      const ambPort = (ambSrv.address() as { port: number }).port;
      const ambBase = `http://127.0.0.1:${ambPort}`;
      const ambHealth = await (await fetch(`${ambBase}/api/health`)).json();
      await fetch(`${ambBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword123' }),
      });
      const tablesAfterAmb = await checkTablesCount();
      ambSrv.close();
      check(
        tablesAfterAmb === 0 && ambHealth.environment === 'ambiguous' && ambHealth.databaseInitPolicy?.failClosed === true,
        `Ambiguous environment fails closed without creating tables (tables=${tablesAfterAmb})`
      );

      // Preview /api/health check must stay read-only (never creates schema_migrations)
      process.env.VERCEL_ENV = 'preview';
      resetDatabaseInitStateForTests();
      const prevSrv = http.createServer(createApiApp());
      await new Promise<void>((r) => prevSrv.listen(0, '127.0.0.1', () => r()));
      const prevPort = (prevSrv.address() as { port: number }).port;
      const prevHealth = await (await fetch(`http://127.0.0.1:${prevPort}/api/health`)).json();
      const tablesAfterPrevHealth = await checkTablesCount();
      prevSrv.close();
      check(
        tablesAfterPrevHealth === 0 && prevHealth.environment === 'preview' && prevHealth.databaseInitPolicy?.autoSeed === false,
        `Preview /api/health is strictly read-only and reports environment=preview (tables=${tablesAfterPrevHealth})`
      );
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevVercelEnv;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      resetDatabaseInitStateForTests();
    }
  }

  // 1. Idempotent migrations + concurrent advisory-lock safety + skip-applied check
  const migConcurrent = await Promise.all([runMigrations(), runMigrations(), runMigrations()]);
  const totalNewlyApplied = migConcurrent.reduce((acc, r) => acc + r.applied.length, 0);
  check(
    totalNewlyApplied === 3 &&
      migConcurrent.some((r) => r.applied.includes('001_ai_hub_schema.sql')) &&
      migConcurrent.some((r) => r.applied.includes('002_commerce_schema.sql')) &&
      migConcurrent.some((r) => r.applied.includes('003_production_hardening.sql')),
    `Concurrent migrations 001, 002 & 003 serialize safely via advisory lock (total newly applied=${totalNewlyApplied})`
  );
  const mig2 = await runMigrations();
  check(
    mig2.applied.length === 0 && mig2.alreadyApplied.length === 3,
    'Re-running migrations 001, 002 & 003 skips already-applied files idempotently'
  );

  // 2. Explicit catalog seeding authorization, non-empty DB guard & BPC Draft/quarantine isolation
  const unauthorizedSeed = await seedCatalogIfEmpty();
  check(
    unauthorizedSeed.skipped &&
      unauthorizedSeed.productsSeeded === 0 &&
      unauthorizedSeed.reason === 'explicit_authorization_required',
    'seedCatalogIfEmpty refuses to seed without explicit authorization'
  );

  const seed1 = await seedCatalogIfEmpty({ authorized: true });
  const seed2 = await seedCatalogIfEmpty({ authorized: true });
  check(seed1.productsSeeded >= 590, `Explicit authorized seed populated ${seed1.productsSeeded} products (540 main + 50 BPC)`);
  check(
    seed2.skipped && seed2.productsSeeded === 0 && seed2.reason === 'catalog_not_empty',
    'Re-seeding refuses non-empty database (0 duplicates inserted, existing rows protected)'
  );

  const bpcDraftRes = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM products WHERE catalog_source = 'bpc' AND publish_status = 'Draft'`
  );
  check(Number(bpcDraftRes.rows[0].count) === 50, 'All 50 BPC SKUs persisted as Draft in PostgreSQL');

  const quarantinedPubRes = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM products WHERE catalog_audit_status = 'Quarantined Synthetic' AND publish_status <> 'Draft'`
  );
  const quarantinedStockRes = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM products WHERE catalog_audit_status = 'Quarantined Synthetic' AND (in_stock = TRUE OR stock_count > 0)`
  );
  check(
    Number(quarantinedPubRes.rows[0].count) === 0 && Number(quarantinedStockRes.rows[0].count) === 0,
    'All 440 Quarantined Synthetic SKUs persisted as Draft with in_stock=false and stock_count=0'
  );

  // 2b. Partial DB safety: even with allowPartialInsert=true, existing product edits are NEVER overwritten
  const origPriceRes = await dbQuery<{ price_inr: string }>(`SELECT price_inr::text FROM products WHERE id = 'mm-prod-1'`);
  await dbQuery(`UPDATE products SET price_inr = 1234.50 WHERE id = 'mm-prod-1'`);
  const partialRes = await seedCatalogIfEmpty({ authorized: true, allowPartialInsert: true });
  const preservedPrice = await dbQuery<{ price_inr: string }>(`SELECT price_inr::text FROM products WHERE id = 'mm-prod-1'`);
  await dbQuery(`UPDATE products SET price_inr = $1 WHERE id = 'mm-prod-1'`, [origPriceRes.rows[0].price_inr]);
  check(
    partialRes.productsSeeded === 0 && Number(preservedPrice.rows[0].price_inr) === 1234.5,
    'Explicit partial seed uses ON CONFLICT DO NOTHING and preserves existing product edits'
  );

  // 3. Constraint check: publishing BPC with 0 MRP / unknown stock rejected by DB
  let bpcConstraintFailed = false;
  try {
    await dbQuery(`UPDATE products SET publish_status = 'Published' WHERE sku = 'IND-COS-001'`);
  } catch {
    bpcConstraintFailed = true;
  }
  check(bpcConstraintFailed, 'DB CHECK constraint blocks publishing BPC SKU with MRP=0 / unknown stock');

  // 4. DPDP consent_logs immutability trigger (append-only)
  const hubInsert = await dbQuery<{ id: string }>(
    `INSERT INTO beauty_hubs (hub_code, shop_name, owner_name, phone, locality, trade_type, chair_count, preferred_opportunity, stage)
     VALUES ($1,'Test Studio','Owner','+919000099999','MP Nagar','Barbershop',3,'both','approved')
     ON CONFLICT (hub_code) DO UPDATE SET shop_name = EXCLUDED.shop_name
     RETURNING id`,
    [`BPL-TST-${crypto.randomInt(100, 999)}`]
  );
  const testHubId = hubInsert.rows[0].id;
  const testReceipt = `DPDP-TST-${crypto.randomUUID().slice(0, 8)}`;
  await dbQuery(
    `INSERT INTO consent_logs (receipt_code, hub_id, hub_code, action, language, role, purpose, explicit_consent)
     VALUES ($1,$2,'BPL-TST','grant','en','staff','pov_data',TRUE)`,
    [testReceipt, testHubId]
  );

  let consentUpdateBlocked = false;
  try {
    await dbQuery(`UPDATE consent_logs SET explicit_consent = FALSE WHERE receipt_code = $1`, [testReceipt]);
  } catch {
    consentUpdateBlocked = true;
  }
  let consentDeleteBlocked = false;
  try {
    await dbQuery(`DELETE FROM consent_logs WHERE receipt_code = $1`, [testReceipt]);
  } catch {
    consentDeleteBlocked = true;
  }
  check(consentUpdateBlocked && consentDeleteBlocked, 'DPDP consent_logs trigger blocks UPDATE and DELETE');

  // 5. Face-blur QA constraint on capture_batches
  let blurConstraintBlocked = false;
  try {
    await dbQuery(
      `INSERT INTO capture_batches (batch_code, hub_id, vendor_name, task_type, recorded_hours, approved_hours, face_blur_verified, status)
       VALUES ($1,$2,'Test Vendor','Fade POV',2,1,FALSE,'approved')`,
      [`BATCH-TST-${crypto.randomUUID().slice(0, 6)}`, testHubId]
    );
  } catch {
    blurConstraintBlocked = true;
  }
  check(blurConstraintBlocked, 'capture_batches CHECK constraint blocks approval without face_blur_verified');

  // 6. Customer auth: register, hashed password/session, login, reject bad password, logout
  const email = `customer-${Date.now()}@example.com`;
  const reg = await registerUserInDb({
    email,
    password: 'StrongPassword!123',
    name: 'Ananya Verma',
    phone: '+919845099999',
  });
  check(reg.ok && reg.user.rewardPoints === 100, 'Customer registered with 100 welcome loyalty points');
  assert(reg.ok);

  const dupReg = await registerUserInDb({
    email,
    password: 'StrongPassword!123',
    name: 'Duplicate',
  });
  check(!dupReg.ok && dupReg.status === 409, 'Duplicate email registration rejected with 409');

  const rawPassCheck = await dbQuery<{ password_hash: string }>(
    `SELECT password_hash FROM users WHERE id = $1`,
    [reg.user.id]
  );
  check(!rawPassCheck.rows[0].password_hash.includes('StrongPassword'), 'Password stored as scrypt hash (never plaintext)');

  const badLogin = await loginUserInDb({ email, password: 'WrongPassword!' });
  check(!badLogin.ok && badLogin.status === 401, 'Invalid password rejected with 401');

  const goodLogin = await loginUserInDb({ email, password: 'StrongPassword!123' });
  check(goodLogin.ok, 'Valid password login issued session token');
  assert(goodLogin.ok);

  const sessionUser = await getUserBySessionToken(goodLogin.sessionToken);
  check(Boolean(sessionUser && sessionUser.id === reg.user.id), 'Session token resolves authenticated user');

  await revokeSessionInDb(goodLogin.sessionToken);
  const revokedUser = await getUserBySessionToken(goodLogin.sessionToken);
  check(revokedUser === null, 'Revoked session token rejected immediately');

  // 7. Concurrent inventory protection (stock=2, 5 parallel orders for qty=1 => exactly 2 succeed, 3 return 409)
  const raceProdId = `db-race-${Date.now()}`;
  const raceSku = `MM-RACE-${crypto.randomInt(10000, 99999)}`;
  await dbQuery(
    `INSERT INTO products (id, sku, slug, catalog_source, name, brand, department, price_inr, mrp_inr, stock_count, stock_known, in_stock, publish_status)
     VALUES ($1,$2,$3,'main','Race Test Serum','Mariyam','Skincare',1999,2499,2,TRUE,TRUE,'Published')`,
    [raceProdId, raceSku, raceSku.toLowerCase()]
  );
  await dbQuery(
    `INSERT INTO warehouse_inventory (product_id, sku, central, bengaluru, bhopal, low_stock_threshold)
     VALUES ($1,$2,2,0,0,1)`,
    [raceProdId, raceSku]
  );

  const racePromises = Array.from({ length: 5 }, (_, idx) =>
    createOrderInDbTransactional({
      userId: reg.user.id,
      idempotencyKey: `race-key-${raceProdId}-${idx}`,
      items: [{ productId: raceProdId, quantity: 1 }],
      shippingAddress: {
        fullName: 'Ananya Verma',
        phone: '+919845099999',
        addressLine1: '100ft Rd Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      paymentMethod: 'UPI',
      subtotal: 1999,
      shipping: 0,
      discount: 0,
      tax: 305,
      total: 1999,
      city: 'Bengaluru',
      pincode: '560038',
      courierName: 'Delhivery Express',
      estimatedDelivery: 'Tomorrow',
    })
  );

  const raceResults = await Promise.all(racePromises);
  const succeeded = raceResults.filter((r) => r.ok && !r.duplicate);
  const rejected409 = raceResults.filter((r) => !r.ok && r.status === 409);
  check(succeeded.length === 2 && rejected409.length === 3, `Concurrent stock lock: 2 succeeded, 3 rejected with 409 (got ${succeeded.length}/${rejected409.length})`);

  const stockAfter = await dbQuery<{ stock_count: number }>(`SELECT stock_count FROM products WHERE id = $1`, [raceProdId]);
  check(Number(stockAfter.rows[0].stock_count) === 0, 'Final product stock is exactly 0 (zero overselling)');

  // 8. Concurrent idempotent order creation (3 parallel calls with same idempotency key => 1 DB row)
  const firstOrder = succeeded[0];
  assert(firstOrder.ok);
  const idemKey = `idem-db-${Date.now()}`;
  const idemResults = await Promise.all(
    Array.from({ length: 3 }, () =>
      createOrderInDbTransactional({
        userId: reg.user.id,
        idempotencyKey: idemKey,
        items: [{ productId: 'mm-prod-1', quantity: 1 }],
        shippingAddress: {
          fullName: 'Ananya Verma',
          phone: '+919845099999',
          addressLine1: '100ft Rd Indiranagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          country: 'India',
        },
        paymentMethod: 'UPI',
        subtotal: 1899,
        shipping: 0,
        discount: 0,
        tax: 290,
        total: 1899,
        city: 'Bengaluru',
        pincode: '560038',
        courierName: 'Delhivery Express',
        estimatedDelivery: 'Tomorrow',
      })
    )
  );
  const uniqueOrderNumbers = new Set(idemResults.filter((r) => r.ok).map((r) => r.ok && r.orderNumber));
  check(uniqueOrderNumbers.size === 1, 'Parallel identical idempotency keys produce exactly 1 order');
  const idemOrder = idemResults.find((r) => r.ok);
  assert(idemOrder && idemOrder.ok);
  check(idemOrder.paymentStatus === 'Pending', 'Non-COD DB order starts in Pending payment status');

  // 9. Payment verification promotes order to Confirmed / Paid and awards loyalty points
  const payOk = await recordPaymentVerificationInDb({
    orderId: idemOrder.orderId,
    gateway: 'Razorpay',
    gatewayOrderId: `order_test_${Date.now()}`,
    gatewayPaymentId: `pay_test_${Date.now()}`,
    verified: true,
    isSandbox: false,
  });
  check(payOk, 'Payment record inserted and order promoted to Confirmed/Paid');

  // 10. Multi-instance durability check: close primary pool and read via fresh independent Pool
  await closeDatabasePool();
  const secondInstancePool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const orderCheck = await secondInstancePool.query<{ status: string; payment_status: string }>(
      `SELECT status, payment_status FROM orders WHERE id = $1`,
      [idemOrder.orderId]
    );
    check(
      orderCheck.rows[0]?.status === 'Confirmed' && orderCheck.rows[0]?.payment_status === 'Paid',
      'Second independent DB instance reads committed Confirmed/Paid order cleanly'
    );
    const payCheck = await secondInstancePool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM payment_records WHERE order_id = $1`,
      [idemOrder.orderId]
    );
    check(Number(payCheck.rows[0].count) === 1, 'Payment verification record persisted across instances');
  } finally {
    await secondInstancePool.end();
  }

  // 11. Duplicate payment verification must NOT double-credit loyalty points, and stale failure must NOT downgrade Paid
  const ptsBeforeDup = await dbQuery<{ reward_points: number }>(`SELECT reward_points FROM users WHERE id = $1`, [reg.user.id]);
  const dupPayId = `pay_dup_${Date.now()}`;
  await recordPaymentVerificationInDb({
    orderId: idemOrder.orderId,
    gateway: 'Razorpay',
    gatewayOrderId: `order_dup_${Date.now()}`,
    gatewayPaymentId: dupPayId,
    verified: true,
    isSandbox: false,
  });
  await recordPaymentVerificationInDb({
    orderId: idemOrder.orderId,
    gateway: 'Razorpay',
    gatewayOrderId: `order_dup_${Date.now()}`,
    gatewayPaymentId: dupPayId,
    verified: true,
    isSandbox: false,
  });
  await recordPaymentVerificationInDb({
    orderId: idemOrder.orderId,
    gateway: 'Razorpay',
    gatewayPaymentId: `pay_stale_fail_${Date.now()}`,
    verified: false,
    isSandbox: false,
  });
  const ptsAfterDup = await dbQuery<{ reward_points: number }>(`SELECT reward_points FROM users WHERE id = $1`, [reg.user.id]);
  const orderStillPaid = await dbQuery<{ payment_status: string }>(`SELECT payment_status FROM orders WHERE id = $1`, [idemOrder.orderId]);
  check(
    Number(ptsAfterDup.rows[0].reward_points) === Number(ptsBeforeDup.rows[0].reward_points) &&
      orderStillPaid.rows[0]?.payment_status === 'Paid',
    'Duplicate payment verify does not double-credit loyalty points and stale failure never downgrades Paid'
  );

  // 12. Webhook event deduplication
  const evtId = `evt_test_${Date.now()}`;
  const claim1 = await claimWebhookEventInDb({ provider: 'razorpay', eventId: evtId, eventType: 'payment.captured', payloadHash: 'abc123' });
  const claim2 = await claimWebhookEventInDb({ provider: 'razorpay', eventId: evtId, eventType: 'payment.captured', payloadHash: 'abc123' });
  check(!claim1.duplicate && claim2.duplicate, 'Webhook event deduplication blocks duplicate event delivery');

  // 13. Cross-customer IDOR protection (second customer cannot read or cancel customer 1 order)
  const reg2 = await registerUserInDb({
    email: `other-${Date.now()}@example.com`,
    password: 'OtherPassword!123',
    name: 'Other Customer',
  });
  assert(reg2.ok);
  const crossRead = await getOrderDetailForUserFromDb(idemOrder.orderId, reg2.user.id);
  const crossCancel = await cancelOrderInDbTransactional({
    orderIdOrNumber: idemOrder.orderId,
    userId: reg2.user.id,
    actor: reg2.user.email,
  });
  check(crossRead === null && !crossCancel.ok && crossCancel.status === 404, 'Customer 2 cannot read or cancel Customer 1 orders (IDOR blocked)');

  // 14. Profile update, address CRUD, cart, wishlist, beauty profile & password change session revocation
  const profUpd = await updateUserProfileInDb(reg.user.id, { name: 'Ananya V.', phone: '+919845088888' });
  check(profUpd.ok && profUpd.user.name === 'Ananya V.', 'Customer profile update persists');

  const savedAddr = await createUserAddressInDb(reg.user.id, {
    fullName: 'Ananya V.',
    phone: '+919845088888',
    addressLine1: '100 Feet Road, Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560038',
    country: 'India',
    isDefault: true,
  });
  const addrList1 = await listUserAddressesFromDb(reg.user.id);
  const addrList2 = await listUserAddressesFromDb(reg2.user.id);
  check(Boolean(savedAddr.id) && addrList1.length === 1 && addrList2.length === 0, 'Saved address isolated per customer account');

  const cartSaved = await replaceUserCartInDb(reg.user.id, [{ productId: 'mm-prod-1', quantity: 2 }, { productId: 'IND-COS-001', quantity: 1 }]);
  const cartLoaded = await getUserCartFromDb(reg.user.id);
  check(cartSaved.ok && cartLoaded.length === 1 && Number(cartLoaded[0].quantity) === 2, 'Persistent DB cart excludes Draft BPC SKUs and retains verified SKU');

  await addUserWishlistItemInDb(reg.user.id, 'mm-prod-1');
  const wish = await listUserWishlistFromDb(reg.user.id);
  check(wish.includes('mm-prod-1'), 'Persistent DB wishlist stores item');

  await upsertBeautyProfileInDb(reg.user.id, { skinType: 'Combination', undertone: 'warm', concerns: ['Hydration'] });
  const bp = await getBeautyProfileFromDb(reg.user.id);
  check(bp?.undertone === 'warm', 'Persistent beauty profile saved to PostgreSQL');

  const pwLogin = await loginUserInDb({ email, password: 'StrongPassword!123' });
  assert(pwLogin.ok);
  const pwChange = await changePasswordInDb({ userId: reg.user.id, currentPassword: 'StrongPassword!123', newPassword: 'RotatedPassword!456' });
  assert(pwChange.ok);
  const oldSessCheck = await getUserBySessionToken(pwLogin.sessionToken);
  const newSessCheck = await getUserBySessionToken(pwChange.sessionToken);
  check(oldSessCheck === null && newSessCheck !== null, 'Password change revokes old sessions and issues a new active session');

  // 15. Cancellation restores stock atomically & admin transition guard rejects invalid jumps
  const cancelProdId = `db-cancel-${Date.now()}`;
  const cancelSku = `MM-CNCL-${crypto.randomInt(10000, 99999)}`;
  await dbQuery(
    `INSERT INTO products (id, sku, slug, catalog_source, name, brand, department, price_inr, mrp_inr, stock_count, stock_known, in_stock, publish_status)
     VALUES ($1,$2,$3,'main','Cancel Restore Test','Mariyam','Skincare',999,1299,5,TRUE,TRUE,'Published')`,
    [cancelProdId, cancelSku, cancelSku.toLowerCase()]
  );
  await dbQuery(
    `INSERT INTO warehouse_inventory (product_id, sku, central, bengaluru, bhopal, low_stock_threshold)
     VALUES ($1,$2,5,0,0,1)`,
    [cancelProdId, cancelSku]
  );
  const cancellableOrder = await createOrderInDbTransactional({
    userId: reg.user.id,
    idempotencyKey: `cancel-test-${cancelProdId}`,
    items: [{ productId: cancelProdId, quantity: 2 }],
    shippingAddress: {
      fullName: 'Ananya V.',
      phone: '+919845088888',
      addressLine1: '100ft Rd Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      country: 'India',
    },
    paymentMethod: 'Cash on Delivery',
    subtotal: 1998,
    shipping: 0,
    discount: 0,
    tax: 305,
    total: 1998,
    city: 'Bengaluru',
    pincode: '560038',
    courierName: 'Delhivery Express',
    estimatedDelivery: 'Tomorrow',
  });
  assert(cancellableOrder.ok);
  const cancelRes = await cancelOrderInDbTransactional({
    orderIdOrNumber: cancellableOrder.orderId,
    userId: reg.user.id,
    reason: 'Ordered wrong shade',
    actor: reg.user.email,
  });
  const stockRestored = await dbQuery<{ stock_count: number }>(`SELECT stock_count FROM products WHERE id = $1`, [cancelProdId]);
  const badJump = await updateOrderStatusByAdminInDb({
    orderIdOrNumber: cancellableOrder.orderId,
    nextStatus: 'Shipped',
    actor: 'admin-test',
  });
  check(
    cancelRes.ok && cancelRes.restoredUnits === 2 && Number(stockRestored.rows[0].stock_count) === 5 && !badJump.ok && badJump.status === 409,
    'Order cancellation restores stock atomically and blocks illegal status jump (Cancelled -> Shipped)'
  );

  // Cleanup check: count orders for user
  const ordersForUser = await listOrdersForUserFromDb(reg.user.id);
  check(ordersForUser.length === 4, `Authenticated user order history returns all 4 orders (got ${ordersForUser.length})`);
  await closeDatabasePool();

  console.log('\n======================================================');
  console.log(` POSTGRESQL RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) process.exit(1);
}

run().catch(async (err) => {
  console.error('Fatal DB integration test error:', err);
  await closeDatabasePool();
  process.exit(1);
});
