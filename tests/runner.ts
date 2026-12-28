/**
 * Production Test Runner for Mariyam Maquillage
 * Executes unit & integration tests directly via tsx.
 */

import { lookupPincode } from '../src/server/pincodeService';
import {
  calculateCheckout,
  createOrderOnServer,
  createOrderWithIdempotency,
  verifyPaymentServer,
  reloadOrdersFromDisk,
  getPersistedOrderById,
  getOrdersStoreFilePath,
  resetOrdersStoreForTesting,
} from '../src/server/checkoutService';
import {
  getServerProducts,
  addServerProduct,
  updateServerProduct,
  deleteServerProduct,
  getServerWarehouseInventory,
  validateBulkImport,
  calculateAnalytics,
} from '../src/server/adminService';
import { askBeautyAdvisor } from '../src/server/aiService';
import { MASTER_PRODUCTS_CATALOG, VERIFIED_CONSUMER_CATALOG } from '../src/data/catalogData';
import { BEAUTY_PERSONAL_CARE_CATALOG, validateBpcCatalog } from '../src/data/beautyPersonalCareData';
import {
  getBpcProducts,
  getBpcProductBySku,
  updateBpcProduct,
  linkDriveAssetToBpcSku,
  importBpcCatalogIdempotent,
  rollbackBpcImport,
  sanitizePublicBpcProduct,
  reloadBpcStoreFromDisk,
  getBpcStoreFilePath,
  resetBpcStoreToBaseline,
} from '../src/server/bpcService';
import { Product } from '../src/types';
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ ${message}`);
    failed++;
  }
}

async function runAllTests() {
  console.log('\n======================================================');
  console.log(' MARIYAM MAQUILLAGE — AUTOMATED TEST SUITE');
  console.log('======================================================\n');

  console.log('[1. Indian Pincode Serviceability & Regional Hubs]');
  {
    const blr = lookupPincode('560038');
    assert(blr.serviceable === true, 'Bengaluru Hub (560038) is serviceable');
    assert(blr.city === 'Bengaluru', 'Bengaluru city matched');
    assert(blr.isExpressAvailable === true, 'Express 24-hr delivery available in Bengaluru');
    assert(blr.codAvailable === true, 'COD available in Bengaluru');

    const bpl = lookupPincode('462001');
    assert(bpl.serviceable === true, 'Bhopal Regional Hub (462001) is serviceable');
    assert(bpl.city === 'Bhopal', 'Bhopal city matched');
    assert(bpl.isExpressAvailable === true, 'Express 24-48 hr delivery available in Bhopal');

    const mum = lookupPincode('400001');
    assert(mum.serviceable === true, 'Mumbai (400001) is serviceable');

    const inv = lookupPincode('123');
    assert(inv.serviceable === false, 'Invalid pincode (123) correctly rejected');
  }

  console.log('\n[2. Server-Side Checkout & Pricing Calculations]');
  {
    const targetProduct = MASTER_PRODUCTS_CATALOG[0];
    const calc = calculateCheckout({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      pincode: '560038',
    });
    assert(calc.valid === true, 'Checkout calculation valid for catalog item');
    assert(calc.subtotal === targetProduct.price, `Subtotal ₹${calc.subtotal} equals price ₹${targetProduct.price}`);
    assert(calc.shipping === 0, 'Free shipping applied for order over ₹999');

    // Promo code test
    const promoCalc = calculateCheckout({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      promoCode: 'LUXE20',
      pincode: '560038',
    });
    assert(promoCalc.appliedCoupon?.code === 'LUXE20', 'LUXE20 coupon recognized');
    assert(promoCalc.discount === Math.round((targetProduct.price * 20) / 100), '20% discount correctly computed');

    // Server Order creation
    const order = createOrderOnServer({
      calculation: promoCalc,
      shippingAddress: {
        fullName: 'Priya Sen',
        phone: '+91 98450 12345',
        addressLine1: 'Indiranagar 100ft Rd',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560038',
        country: 'India',
      },
      paymentMethod: 'UPI',
      city: 'Bengaluru',
      pincode: '560038',
    });
    assert(order.orderNumber.startsWith('MM-IN-'), `Order number format valid: ${order.orderNumber}`);
    assert(order.paymentStatus === 'Pending', 'UPI order starts Pending until payment verification');
    assert(order.trackingSteps.length >= 4, 'Fulfillment tracking stages generated');

    // Duplicate-SKU line-item stock bypass regression test
    const dupBypass = calculateCheckout({
      items: [
        { productId: targetProduct.id, quantity: targetProduct.stockCount },
        { productId: targetProduct.id, quantity: 1 },
      ],
      pincode: '560038',
    });
    assert(dupBypass.valid === false, 'Duplicate line items cannot bypass stock limit');

    // Payment verification
    const payVerify = verifyPaymentServer({
      orderId: order.id,
      paymentMethod: 'UPI',
    });
    assert(payVerify.verified === true, 'Payment verification returns verified status');
  }

  console.log('\n[3. Admin Catalog, Warehouse Inventory & Audit Logs]');
  {
    const prods = getServerProducts();
    assert(prods.length > 0, `Catalog loaded with ${prods.length} active products`);

    const inv = getServerWarehouseInventory();
    assert(inv.length > 0, `Warehouse tracking active for ${inv.length} items`);
    assert(inv[0].central > 0, 'Central warehouse allocated stock');
    assert(inv[0].bengaluru > 0, 'Bengaluru hub allocated stock');
    assert(inv[0].bhopal > 0, 'Bhopal hub allocated stock');

    // Add and delete product
    const testProd: Product = {
      id: 'mm-test-auto-1',
      sku: 'MM-TEST-AUTO-1',
      name: 'Automated Test Luxury Serum',
      slug: 'automated-test-luxury-serum',
      brand: 'Mariyam Maquillage',
      brandType: 'Mariyam Signature',
      department: 'Skincare',
      category: 'Skincare',
      subcategory: 'Serum',
      price: 2499,
      mrp: 2999,
      rating: 5,
      reviewCount: 0,
      images: ['https://images.unsplash.com/photo-1522337360788-8b13dee7a37e'],
      skinTypeCompatibility: ['All' as any],
      concerns: ['Radiance'],
      keyIngredients: ['Rose'],
      shortDescription: 'Test',
      description: 'Test description',
      benefits: ['Glow'],
      ingredients: 'Aqua',
      howToUse: 'Apply',
      sizeVolume: '30 ml',
      inStock: true,
      stockCount: 50,
      status: 'Active',
      authenticity: {
        guaranteed: true,
        seller: 'Mariyam Maquillage',
        manufacturer: 'Maquillage Lab',
        countryOfOrigin: 'India',
        batchNumber: 'MM-26-TEST',
        shelfLifeMonths: 24,
        returnPolicy: '15-Day',
      },
    };
    addServerProduct(testProd, 'admin@mariyammaquillage.com');
    assert(getServerProducts().some((p) => p.id === 'mm-test-auto-1'), 'Product created in server store');

    updateServerProduct('mm-test-auto-1', { price: 2799 }, 'admin@mariyammaquillage.com');
    assert(getServerProducts().find((p) => p.id === 'mm-test-auto-1')?.price === 2799, 'Product price updated');

    deleteServerProduct('mm-test-auto-1', 'admin@mariyammaquillage.com');
    assert(!getServerProducts().some((p) => p.id === 'mm-test-auto-1'), 'Product deleted from server store');

    // Bulk Import validation
    const bulkReport = validateBulkImport([
      { sku: 'MM-VALID-01', name: 'Valid Item 1', price: 999, mrp: 1299, stock: 50 },
      { sku: 'MM-VALID-01', name: 'Duplicate SKU Item', price: 999 },
      { sku: '', name: 'Missing SKU Item', price: 999 },
    ]);
    assert(bulkReport.validCount === 1, 'Bulk validator identified 1 valid item');
    assert(bulkReport.duplicateCount === 1, 'Bulk validator identified 1 duplicate SKU');
    assert(bulkReport.errorCount === 1, 'Bulk validator identified 1 error item');

    const analytics = calculateAnalytics();
    assert(analytics.totalCustomers > 0, 'Analytics customer aggregation computed');
    assert(analytics.topCategories.length > 0, 'Analytics category breakdown computed');
  }

  console.log('\n[4. AI Beauty Concierge & Medical Guardrails]');
  {
    const shadeAdvice = await askBeautyAdvisor({
      message: 'What foundation should I buy for medium warm South Asian skin?',
      userProfile: { skinType: 'Combination', skinTone: 'Medium', undertone: 'warm' },
    });
    assert(shadeAdvice.reply.length > 20, 'AI advisor generated substantive recommendation');
    assert(shadeAdvice.recommendedProducts.length > 0, 'AI recommendations grounded in catalog');
    assert(shadeAdvice.actionType === 'shade', 'Action type classified as shade matching');

    const routineAdvice = await askBeautyAdvisor({
      message: 'What skincare routine should I follow for dry skin?',
    });
    assert(routineAdvice.recommendedProducts.length > 0, 'Skincare routine products recommended');
  }

  console.log('\n[5. Beauty & Personal Care (50 SKUs) Isolation & Integrity]');
  {
    const val = validateBpcCatalog(BEAUTY_PERSONAL_CARE_CATALOG);
    assert(val.totalProducts === 50, `Exact 50 BPC products loaded (got ${val.totalProducts})`);
    assert(val.uniqueSkuCount === 50 && val.duplicateSkus.length === 0, 'All 50 BPC SKUs are unique with 0 duplicates');
    assert(val.totalImages === 79, `Exact 79 active public gallery images wired after IND-COS-005 comparison quarantine (got ${val.totalImages})`);
    assert(
      val.imageBuckets[3] === 1 && val.imageBuckets[2] === 30 && val.imageBuckets[1] === 16 && val.imageBuckets[0] === 3,
      `Image bucket breakdown matches 3/2/1/0 = 1/30/16/3`
    );
    const cos005 = BEAUTY_PERSONAL_CARE_CATALOG.find((p) => p.sku === 'IND-COS-005');
    assert(
      Boolean(
        cos005 &&
          cos005.images.length === 1 &&
          cos005.images[0].endsWith('/IND-COS-005/image_02.webp') &&
          !cos005.images.some((img) => img.endsWith('image_01.webp')) &&
          fs.existsSync(path.join(process.cwd(), 'public/images/products/beauty-personal-care/IND-COS-005/image_01.webp'))
      ),
      'IND-COS-005 promotes clean 45 g image_02.webp as sole primary while preserving quarantined image_01.webp on disk'
    );
    const bpcImageDir = path.join(process.cwd(), 'public/images/products/beauty-personal-care');
    const skuDirs = fs.readdirSync(bpcImageDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    const diskFullWebpCount = skuDirs.reduce(
      (acc, d) =>
        acc +
        fs
          .readdirSync(path.join(bpcImageDir, d.name))
          .filter((f) => f.endsWith('.webp') && f.startsWith('image_')).length,
      0
    );
    const diskThumbWebpCount = skuDirs.reduce(
      (acc, d) =>
        acc +
        fs
          .readdirSync(path.join(bpcImageDir, d.name))
          .filter((f) => f.endsWith('.webp') && f.startsWith('thumb_')).length,
      0
    );
    assert(
      diskFullWebpCount === 80 && diskThumbWebpCount === 80,
      `All 80 full-size image_*.webp and 80 thumb_*.webp files remain preserved on disk (got ${diskFullWebpCount}/${diskThumbWebpCount})`
    );

    const cos038 = BEAUTY_PERSONAL_CARE_CATALOG.find((p) => p.sku === 'IND-COS-038');
    assert(
      Boolean(
        cos038 &&
          cos038.variantVerificationStatus === 'Verified' &&
          cos038.authenticity.countryOfOrigin === 'Germany' &&
          cos038.howToUse.length > 20 &&
          (cos038.warnings || []).length > 0 &&
          cos038.ingredients === ''
      ),
      'IND-COS-038 populated with packaging-verified details (Germany, howToUse, warnings) without fabricating INCI'
    );
    assert(
      BEAUTY_PERSONAL_CARE_CATALOG.every((p) => !p.description.toLowerCase().includes('imported from')),
      'Zero "Imported from" boilerplate remains in any of the 50 BPC descriptions'
    );

    assert(val.draftCount === 50 && val.publishedCount === 0, 'All 50 BPC SKUs remain unpublished Draft by default');
    assert(getBpcProducts({ includeDrafts: false }).length === 0, 'Public default endpoint excludes all unpublished Draft SKUs');
    assert(
      BEAUTY_PERSONAL_CARE_CATALOG.every((p) => p.mrp === 0 && p.stockKnown === false && p.inStock === false),
      'Zero invented MRPs or stock quantities on imported SKUs'
    );
    assert(
      BEAUTY_PERSONAL_CARE_CATALOG.every((p) => p.images.every((img) => fs.existsSync(path.join(process.cwd(), 'public', img)))),
      'All 79 active gallery WebP files exist on disk with zero broken local paths'
    );
    assert(
      MASTER_PRODUCTS_CATALOG.every((p) => !p.sku.startsWith('IND-COS-')),
      'Existing consumer MASTER_PRODUCTS_CATALOG remains isolated from draft BPC SKUs'
    );
    assert(
      VERIFIED_CONSUMER_CATALOG.length === 100 &&
        VERIFIED_CONSUMER_CATALOG.every((p) => p.catalogAuditStatus !== 'Quarantined Synthetic'),
      `VERIFIED_CONSUMER_CATALOG has exactly 100 non-quarantined items (got ${VERIFIED_CONSUMER_CATALOG.length})`
    );

    const reimport = importBpcCatalogIdempotent('test');
    assert(reimport.inserted === 0 && reimport.skippedDuplicates === 50 && reimport.totalProducts === 50, 'Idempotent re-import creates 0 duplicates');

    const blockedUnverified = updateBpcProduct('IND-COS-001', { mrp: 399, stockCount: 10, imageRightsStatus: 'Approved', publishStatus: 'Published' }, 'test');
    assert(!blockedUnverified.ok && blockedUnverified.status === 422, 'Publish gate rejects SKU with unresolved shade verification (422)');

    const blockedNoImg = updateBpcProduct('IND-COS-002', { mrp: 599, stockCount: 10, imageRightsStatus: 'Approved', variantVerificationStatus: 'Verified', publishStatus: 'Published' }, 'test');
    assert(!blockedNoImg.ok && blockedNoImg.status === 422, 'Publish gate rejects SKU with 0 images (422)');

    const upd = updateBpcProduct('IND-COS-001', { mrp: 399, stockCount: 10, imageRightsStatus: 'Approved', variantVerificationStatus: 'Verified', publishStatus: 'Published' }, 'test');
    assert(upd.ok && upd.product.isPublished === true && upd.product.mrp === 399 && upd.product.stockCount === 10, 'Admin update publishes verified SKU accurately');
    assert(getBpcProducts({ includeDrafts: false }).length === 1, 'Published SKU becomes visible while 49 remain Draft');

    assert(
      val.authConfirmedCount === 50 && val.imageRightsApprovedCount === 47,
      `Business authorisation confirmed on 50 SKUs and image permissions approved on 47 matched SKUs (got ${val.authConfirmedCount}/${val.imageRightsApprovedCount})`
    );
    assert(
      BEAUTY_PERSONAL_CARE_CATALOG.every(
        (p) => (p.supplierDocuments || []).length >= 2 && !(p.reviewFlags || []).some((f) => f.toLowerCase().includes('reuse rights pending'))
      ),
      'Source documents attached to every SKU with zero generic copyright-blocker flags'
    );
    assert(
      ['IND-COS-002', 'IND-COS-006', 'IND-COS-041'].every((s) =>
        (BEAUTY_PERSONAL_CARE_CATALOG.find((p) => p.sku === s)?.reviewFlags || []).some((f) => f.toLowerCase().includes('missing supplier/product image'))
      ),
      'Unmatched 0-image SKUs (002, 006, 041) remain individually flagged for review'
    );

    const linked = linkDriveAssetToBpcSku(
      'IND-COS-002',
      {
        driveFileId: 'drv-test-auth-002',
        driveFileName: 'Maybelline_IND-COS-002_Auth.pdf',
        mimeType: 'application/pdf',
        webViewLink: 'https://drive.google.com/file/d/drv-test-auth-002/view',
        docType: 'supplier_authorization',
      },
      'test'
    );
    assert(
      linked.ok && (linked.product.supplierDocuments || []).some((d) => d.fileId === 'drv-test-auth-002' && d.source === 'google_drive'),
      'Google Drive supplier document links to SKU with provenance record'
    );

    const rolled = rollbackBpcImport('test');
    assert(rolled.restoredCount === 50 && getBpcProducts({ includeDrafts: false }).length === 0, 'Rollback restores all 50 SKUs to unpublished Draft snapshot');
  }

  console.log('\n[6. Public Data Sanitization, BPC/Mixed Checkout & Disk Persistence]');
  {
    const rawDraft = getBpcProductBySku('IND-COS-001');
    assert(Boolean(rawDraft && rawDraft.b2bPrice !== undefined), 'Admin BPC record retains internal b2bPrice');
    const sanitized = sanitizePublicBpcProduct(rawDraft!);
    assert(
      sanitized.b2bPrice === undefined &&
        sanitized.tradeMarginPercent === undefined &&
        sanitized.gstInfo === undefined &&
        sanitized.reviewFlags === undefined &&
        sanitized.incompleteFields === undefined &&
        sanitized.supplierDocuments === undefined,
      'Public BPC sanitizer strips b2bPrice, tradeMarginPercent, gstInfo, reviewFlags, incompleteFields & supplierDocuments'
    );

    // Draft BPC product must be rejected at checkout
    const draftCheckout = calculateCheckout({
      items: [{ productId: 'IND-COS-001', quantity: 1 }],
      pincode: '560038',
    });
    assert(
      draftCheckout.valid === false && draftCheckout.errors.some((e) => e.toLowerCase().includes('unpublished')),
      'Server checkout rejects Draft / unpublished BPC SKU'
    );

    // Publish one SKU temporarily with limited stock and verify disk persistence across reload
    const pub = updateBpcProduct(
      'IND-COS-004',
      { mrp: 2500, stockCount: 2, imageRightsStatus: 'Approved', publishStatus: 'Published' },
      'test'
    );
    assert(pub.ok && fs.existsSync(getBpcStoreFilePath()), 'BPC update atomically persists bpc_store.json to disk');

    reloadBpcStoreFromDisk();
    const reloaded = getBpcProductBySku('IND-COS-004');
    assert(
      Boolean(reloaded && reloaded.publishStatus === 'Published' && reloaded.mrp === 2500 && reloaded.stockCount === 2),
      'Persisted BPC edits survive disk reload (simulated server restart)'
    );

    // Insufficient stock rejected
    const oosCalc = calculateCheckout({
      items: [{ productId: 'IND-COS-004', quantity: 5 }],
      pincode: '560038',
    });
    assert(
      oosCalc.valid === false && oosCalc.errors.some((e) => e.includes('only has 2 units')),
      'Server checkout rejects BPC order exceeding available stock'
    );

    // Mixed cart (main catalog + published BPC) succeeds with authoritative pricing & SKU retention
    const mainItem = MASTER_PRODUCTS_CATALOG[0];
    const mixedShade = mainItem.shades?.[0]?.id;
    const mixedCalc = calculateCheckout({
      items: [
        { productId: mainItem.id, quantity: 1, shadeId: mixedShade },
        { productId: 'IND-COS-004', quantity: 1 },
      ],
      pincode: '560038',
    });
    const expectedSubtotal = mainItem.price + (reloaded!.b2cPrice ?? reloaded!.price);
    assert(
      mixedCalc.valid === true && mixedCalc.subtotal === expectedSubtotal && mixedCalc.verifiedItems.length === 2,
      `Mixed main + BPC cart calculates authoritative subtotal ₹${expectedSubtotal}`
    );

    // Quarantined synthetic procedural SKU must be rejected at checkout
    const quarantinedSample = MASTER_PRODUCTS_CATALOG.find(
      (p) => p.catalogAuditStatus === 'Quarantined Synthetic'
    );
    assert(Boolean(quarantinedSample), 'Procedural catalog entries are tagged Quarantined Synthetic');
    const quarantinedCalc = calculateCheckout({
      items: [{ productId: quarantinedSample!.id, quantity: 1 }],
      pincode: '560038',
    });
    assert(
      quarantinedCalc.valid === false && quarantinedCalc.errors.some((e) => e.toLowerCase().includes('quarantined')),
      'Server checkout rejects quarantined synthetic SKU'
    );

    const idemKey = `test-idem-mixed-${Date.now()}`;
    const mixedFirst = createOrderWithIdempotency({
      calculation: mixedCalc,
      shippingAddress: {
        fullName: 'Aisha Khan',
        phone: '+91 98450 54321',
        addressLine1: 'Banjara Hills Rd 12',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500034',
        country: 'India',
      },
      paymentMethod: 'UPI',
      city: 'Hyderabad',
      pincode: '500034',
      idempotencyKey: idemKey,
    });
    const mixedOrder = mixedFirst.order;
    assert(
      mixedFirst.duplicate === false &&
        mixedOrder.items.some((i) => i.sku === 'IND-COS-004') &&
        mixedOrder.items.some((i) => i.sku === mainItem.sku && i.selectedShade === mixedShade),
      'Order retains exact SKU and selected variant/shade for both main and BPC items'
    );

    // Replaying the same idempotencyKey must NOT create a duplicate order
    const mixedReplay = createOrderWithIdempotency({
      calculation: mixedCalc,
      shippingAddress: {
        fullName: 'Aisha Khan',
        phone: '+91 98450 54321',
        addressLine1: 'Banjara Hills Rd 12',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500034',
        country: 'India',
      },
      paymentMethod: 'UPI',
      city: 'Hyderabad',
      pincode: '500034',
      idempotencyKey: idemKey,
    });
    assert(
      mixedReplay.duplicate === true && mixedReplay.order.orderNumber === mixedOrder.orderNumber,
      `Duplicate order prevented via idempotency key (replayed ${mixedReplay.order.orderNumber})`
    );

    // Verify sandbox payment verification and order persistence across disk reload
    const sandboxPay = verifyPaymentServer({
      orderId: mixedOrder.id,
      paymentMethod: 'UPI',
    });
    assert(
      sandboxPay.verified === true && sandboxPay.isSandbox === true,
      'Sandbox payment verification succeeds and explicitly marks isSandbox=true'
    );
    assert(fs.existsSync(getOrdersStoreFilePath()), 'Order store atomically persists orders_store.json to disk');
    const reloadedCount = reloadOrdersFromDisk();
    const persistedOrder = getPersistedOrderById(mixedOrder.orderNumber);
    assert(
      reloadedCount >= 1 && Boolean(persistedOrder && persistedOrder.total === mixedOrder.total),
      'Persisted order survives disk reload (simulated server restart)'
    );

    // Restore clean baselines so repository and runtime stores stay clean
    resetBpcStoreToBaseline();
    resetOrdersStoreForTesting();
    assert(
      getBpcProducts({ includeDrafts: false }).length === 0 && getBpcProducts({ includeDrafts: true }).length === 50,
      'Clean baseline restored: 50 Draft / 0 Published and test orders purged'
    );
  }

  console.log('\n======================================================');
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
