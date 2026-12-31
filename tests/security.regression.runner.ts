/**
 * Security & Autogravity Remediation Regression Tests.
 */
import { validateBulkImport, commitBulkImport, deleteServerProduct, updateWarehouseStock } from '../src/server/adminService';
import { appendConsentRevocation } from '../src/server/aiHubService';
import { updateBpcProduct, linkDriveAssetToBpcSku } from '../src/server/bpcService';
import crypto from 'node:crypto';
import {
  verifyPaymentServer,
  validatePromoCode,
  verifyRazorpayWebhookSignature,
  createRazorpayOrderOnServer,
  validateShippingAddress,
} from '../src/server/checkoutService';
import {
  claimInitialPasscode,
  verifyAdminPasscode,
  issueSessionToken,
  verifySessionToken,
} from '../src/server/aiHubAuth';
import { normalizeDatabaseUrl, classifyDatabaseError } from '../src/server/db';
import { resolveDeploymentEnvironment, getDatabaseInitPolicy } from '../src/server/envPolicy';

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
  console.log(' MARIYAM MAQUILLAGE — SECURITY REGRESSION SUITE');
  console.log('======================================================\n');

  // 1. Bulk import NaN & spoofed status bypass
  const nanReport = validateBulkImport([
    { sku: 'MM-NAN-1', name: 'NaN Price', price: 'not-a-number', stock: 10 },
    { sku: 'MM-NEG-1', name: 'Negative Stock', price: 500, stock: -5 },
  ]);
  check(nanReport.errorCount === 2 && nanReport.validCount === 0, 'validateBulkImport rejects NaN price and negative stock');

  const spoofedCommit = commitBulkImport([
    { sku: 'MM-SPOOF-1', name: 'Spoofed Bad Price', brand: 'Test', department: 'Makeup', subcategory: 'Lip', price: -999, mrp: 100, stock: 5, status: 'valid', errors: [], warnings: [] },
  ], 'test');
  check(spoofedCommit.length === 0, 'commitBulkImport re-validates rows server-side and rejects spoofed valid status');

  // 2. Clean up guard check on valid commit
  const goodCommit = commitBulkImport([
    { sku: 'MM-SEC-OK-1', name: 'Clean Valid Item', brand: 'Test', department: 'Makeup', subcategory: 'Lip', price: 499, mrp: 599, stock: 5, status: 'valid', errors: [], warnings: [] },
  ], 'test');
  check(goodCommit.length === 1, 'commitBulkImport accepts genuinely valid row');
  if (goodCommit[0]) {
    const stockRes = updateWarehouseStock(goodCommit[0].id, { central: -10 as number }, 'test');
    check(Boolean(stockRes && stockRes.central >= 0), 'updateWarehouseStock ignores negative stock updates');
    deleteServerProduct(goodCommit[0].id, 'test');
  }

  // 3. URL injection protection in BPC image & Drive asset endpoints
  const badImg = updateBpcProduct('IND-COS-001', { images: ['javascript:alert(1)'] }, 'test');
  check(!badImg.ok && badImg.status === 400, 'updateBpcProduct rejects javascript: image URLs');

  const badDrive = linkDriveAssetToBpcSku('IND-COS-001', {
    driveFileId: 'test-xss',
    driveFileName: 'bad.png',
    mimeType: 'image/png',
    webViewLink: 'javascript:alert(1)',
    docType: 'approved_image',
  }, 'test');
  check(!badDrive.ok && badDrive.status === 400, 'linkDriveAssetToBpcSku rejects javascript: webViewLink');

  // 4. Consent revocation must NOT silently attach to beautyHubs[0]
  const unmatchedRevoke = appendConsentRevocation({ sessionRef: 'nonexistent-session-ref-9999' });
  check(!unmatchedRevoke.ok, 'appendConsentRevocation rejects unmatched sessionRef instead of mutating BPL-001');

  // 5. Razorpay HMAC strict hex verification
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_SECRET = 'test_secret_key_for_hmac';
  const badSig = verifyPaymentServer({
    orderId: 'ord-test',
    paymentMethod: 'Razorpay',
    razorpayOrderId: 'order_123',
    razorpayPaymentId: 'pay_123',
    razorpaySignature: 'zzzz-not-hex',
  });
  check(badSig.verified === false && badSig.isSandbox === false, 'verifyPaymentServer rejects malformed non-hex Razorpay signature');
  if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
  else process.env.RAZORPAY_KEY_SECRET = prevSecret;

  // 6. Admin auth token signing & tampering rejection
  const prevAdminKey = process.env.ADMIN_HUB_KEY;
  delete process.env.ADMIN_HUB_KEY;
  const claim = claimInitialPasscode('SuperSecure!Pass1');
  check(claim.ok && Boolean(claim.token), 'Initial passcode claim enforces scrypt hashing and returns session token');
  check(verifyAdminPasscode('SuperSecure!Pass1') === true, 'Valid admin passcode accepted');
  check(verifyAdminPasscode('WrongPasscode!') === false, 'Invalid admin passcode rejected');
  const secondClaim = claimInitialPasscode('AnotherPass!1234');
  check(!secondClaim.ok, 'Second passcode claim rejected once locked');

  const tok = issueSessionToken('hub_admin');
  check(verifySessionToken(tok).valid === true, 'Valid HMAC session token accepted');
  check(verifySessionToken(`${tok}tampered`).valid === false, 'Tampered HMAC session token rejected');

  // 7. Production payment verify guard (must never mark Paid without RAZORPAY_KEY_SECRET)
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowSandbox = process.env.ALLOW_SANDBOX_PAYMENTS;
  delete process.env.RAZORPAY_KEY_SECRET;
  delete process.env.ALLOW_SANDBOX_PAYMENTS;
  process.env.NODE_ENV = 'production';
  const prodNoSecret = verifyPaymentServer({
    orderId: 'ord-prod-test',
    paymentMethod: 'Razorpay',
  });
  check(
    prodNoSecret.verified === false && prodNoSecret.isSandbox === true,
    'verifyPaymentServer blocks fake Paid status in production when RAZORPAY_KEY_SECRET is unset'
  );
  if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = prevNodeEnv;
  if (prevAllowSandbox === undefined) delete process.env.ALLOW_SANDBOX_PAYMENTS;
  else process.env.ALLOW_SANDBOX_PAYMENTS = prevAllowSandbox;
  if (prevSecret !== undefined) process.env.RAZORPAY_KEY_SECRET = prevSecret;

  // 8. Server-side coupon validation rules
  const lowCoupon = validatePromoCode('LUXE20', 70);
  check(!lowCoupon.valid, 'validatePromoCode rejects LUXE20 below ₹999 minimum');
  const validCoupon = validatePromoCode('LUXE20', 1899);
  check(validCoupon.valid && validCoupon.discountAmount === 380, 'validatePromoCode computes ₹380 off for LUXE20 on ₹1,899');

  // 9. Multi-instance HMAC verification using configured ADMIN_HUB_KEY
  process.env.ADMIN_HUB_KEY = 'shared-cluster-key-test-123456';
  const sharedTok = issueSessionToken('hub_admin');
  check(verifySessionToken(sharedTok).valid === true, 'HMAC session token verifies with shared ADMIN_HUB_KEY');
  process.env.ADMIN_HUB_KEY = 'different-instance-key-654321';
  check(verifySessionToken(sharedTok).valid === false, 'HMAC session token rejected when ADMIN_HUB_KEY mismatches');

  if (prevAdminKey === undefined) delete process.env.ADMIN_HUB_KEY;
  else process.env.ADMIN_HUB_KEY = prevAdminKey;

  // 10. Razorpay webhook HMAC raw-body verification
  const rawWebhookPayload = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } }), 'utf8');
  const webhookSecret = 'whsec_test_secret_123456';
  const goodWebhookSig = crypto.createHmac('sha256', webhookSecret).update(rawWebhookPayload).digest('hex');
  check(verifyRazorpayWebhookSignature(rawWebhookPayload, goodWebhookSig, webhookSecret).ok === true, 'Valid Razorpay webhook HMAC-SHA256 signature accepted');
  check(verifyRazorpayWebhookSignature(rawWebhookPayload, '0'.repeat(64), webhookSecret).ok === false, 'Invalid Razorpay webhook HMAC-SHA256 signature rejected');
  check(verifyRazorpayWebhookSignature(rawWebhookPayload, goodWebhookSig, '').reason === 'secret-missing', 'Webhook verification refuses unsigned payloads when secret is unset');

  // 11. Live Razorpay key refused when ENABLE_LIVE_PAYMENTS !== 'true'
  const prevKeyId = process.env.RAZORPAY_KEY_ID;
  const prevKeySec = process.env.RAZORPAY_KEY_SECRET;
  const prevLiveFlag = process.env.ENABLE_LIVE_PAYMENTS;
  process.env.RAZORPAY_KEY_ID = 'rzp_live_blocked_probe';
  process.env.RAZORPAY_KEY_SECRET = 'dummy_secret';
  process.env.ENABLE_LIVE_PAYMENTS = 'false';
  const liveLock = await createRazorpayOrderOnServer({ orderNumber: 'MM-IN-999999', amountInr: 1899 });
  check(!liveLock.ok && liveLock.status === 403, 'createRazorpayOrderOnServer refuses rzp_live_ keys when ENABLE_LIVE_PAYMENTS=false');
  if (prevKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
  else process.env.RAZORPAY_KEY_ID = prevKeyId;
  if (prevKeySec === undefined) delete process.env.RAZORPAY_KEY_SECRET;
  else process.env.RAZORPAY_KEY_SECRET = prevKeySec;
  if (prevLiveFlag === undefined) delete process.env.ENABLE_LIVE_PAYMENTS;
  else process.env.ENABLE_LIVE_PAYMENTS = prevLiveFlag;

  // 12. Shipping address validation enforces valid Indian PIN code and phone
  const badAddr = validateShippingAddress({ fullName: 'Aanya', phone: '123', addressLine1: 'MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '000123' });
  const goodAddr = validateShippingAddress({ fullName: 'Aanya Sen', phone: '+91 98450 12345', addressLine1: '100 Feet Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038' });
  check(!badAddr.ok && goodAddr.ok, 'validateShippingAddress rejects invalid phone/PIN and accepts valid Indian address');

  // 13. Neon / serverless DATABASE_URL normalization & secret-free error classification
  const neonPooled = normalizeDatabaseUrl(
    'postgresql://neondb_owner:secret123@ep-test-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
  );
  check(
    neonPooled.valid && neonPooled.isPooledHost && neonPooled.hasSslMode && neonPooled.hasUrlSslParams && !neonPooled.wasWrappedOrQuoted,
    'normalizeDatabaseUrl accepts pooled Neon URL with sslmode and channel_binding'
  );
  const psqlWrapped = normalizeDatabaseUrl(
    "psql 'postgresql://neondb_owner:secret123@ep-test-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'"
  );
  check(
    psqlWrapped.valid && psqlWrapped.wasWrappedOrQuoted && !psqlWrapped.connectionString.startsWith('psql'),
    'normalizeDatabaseUrl strips accidental psql command prefix and surrounding quotes'
  );
  const doubleQuoted = normalizeDatabaseUrl(
    '"postgresql://neondb_owner:secret123@ep-test-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"'
  );
  check(
    doubleQuoted.valid && doubleQuoted.wasWrappedOrQuoted,
    'normalizeDatabaseUrl strips accidental surrounding double quotes'
  );
  const brokenUrl = normalizeDatabaseUrl('not-a-valid-postgres-url');
  check(!brokenUrl.valid, 'normalizeDatabaseUrl rejects invalid DATABASE_URL format');

  const authErr = classifyDatabaseError({ code: '28P01', message: 'password authentication failed for user neondb_owner secret123' });
  const dnsErr = classifyDatabaseError({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND ep-secret-host.neon.tech' });
  const sslErr = classifyDatabaseError({ code: 'SELF_SIGNED_CERT_IN_CHAIN', message: 'self-signed certificate in certificate chain' });
  const paramErr = classifyDatabaseError({ code: '08P01', message: 'unsupported startup parameter: statement_timeout' });
  check(
    authErr.errorCode === 'AUTH_FAILED' &&
      authErr.sqlState === '28P01' &&
      dnsErr.errorCode === 'DNS_LOOKUP_FAILED' &&
      sslErr.errorCode === 'SSL_HANDSHAKE_FAILED' &&
      paramErr.errorCode === 'UNSUPPORTED_STARTUP_PARAM' &&
      !JSON.stringify([authErr, dnsErr, sslErr, paramErr]).includes('secret'),
    'classifyDatabaseError maps PG/TLS/DNS/param errors to safe codes without leaking secrets'
  );

  // 14. Environment-aware initialization policy (never rely on NODE_ENV alone; fail closed when ambiguous)
  const previewInfo = resolveDeploymentEnvironment({ VERCEL: '1', VERCEL_ENV: 'preview', NODE_ENV: 'production' });
  const previewPolicy = getDatabaseInitPolicy({ VERCEL: '1', VERCEL_ENV: 'preview', NODE_ENV: 'production' });
  check(
    previewInfo.environment === 'preview' &&
      previewInfo.source === 'vercel_env' &&
      previewPolicy.autoMigrate === true &&
      previewPolicy.autoSeed === false &&
      previewPolicy.failClosed === false,
    'Vercel Preview (NODE_ENV=production + VERCEL_ENV=preview) resolves as preview with autoMigrate=true, autoSeed=false'
  );

  const prodInfo = resolveDeploymentEnvironment({ VERCEL: '1', VERCEL_ENV: 'production', NODE_ENV: 'production' });
  const prodPolicy = getDatabaseInitPolicy({ VERCEL: '1', VERCEL_ENV: 'production', NODE_ENV: 'production' });
  check(
    prodInfo.environment === 'production' &&
      prodPolicy.autoMigrate === false &&
      prodPolicy.autoSeed === false &&
      prodPolicy.failClosed === false,
    'Vercel Production disables automatic migrations and automatic catalogue seeding'
  );

  const nodeProdPolicy = getDatabaseInitPolicy({ NODE_ENV: 'production' });
  check(
    nodeProdPolicy.environment === 'production' && nodeProdPolicy.autoMigrate === false && nodeProdPolicy.autoSeed === false,
    'Non-Vercel NODE_ENV=production disables automatic migrations and automatic seeding'
  );

  const missingVercelEnv = getDatabaseInitPolicy({ VERCEL: '1', NODE_ENV: 'production' });
  const conflictingEnv = getDatabaseInitPolicy({ VERCEL: '1', VERCEL_ENV: 'preview', APP_ENV: 'production' });
  const unknownNodeEnv = getDatabaseInitPolicy({ NODE_ENV: 'staging' });
  const conflictingNodeApp = getDatabaseInitPolicy({ NODE_ENV: 'production', APP_ENV: 'development' });
  check(
    missingVercelEnv.environment === 'ambiguous' &&
      missingVercelEnv.failClosed &&
      !missingVercelEnv.autoMigrate &&
      !missingVercelEnv.autoSeed &&
      conflictingEnv.environment === 'ambiguous' &&
      conflictingEnv.failClosed &&
      unknownNodeEnv.environment === 'ambiguous' &&
      unknownNodeEnv.failClosed &&
      conflictingNodeApp.environment === 'ambiguous' &&
      conflictingNodeApp.failClosed,
    'Ambiguous or conflicting deployment environment signals fail closed with autoMigrate=false and autoSeed=false'
  );

  const disabledPreview = getDatabaseInitPolicy({
    VERCEL: '1',
    VERCEL_ENV: 'preview',
    NODE_ENV: 'production',
    DISABLE_AUTO_MIGRATIONS: 'true',
  });
  check(
    disabledPreview.environment === 'preview' && !disabledPreview.autoMigrate && !disabledPreview.autoSeed,
    'DISABLE_AUTO_MIGRATIONS=true disables automatic migrations even in Preview'
  );

  console.log('\n======================================================');
  console.log(` SECURITY RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal security test error:', err);
  process.exit(1);
});
