/**
 * Automated Catalogue SKU-to-Image, SKU-to-Pricing & Verification Tests.
 */
import { BEAUTY_PERSONAL_CARE_CATALOG, computeBpcVerificationMatrix } from '../src/data/beautyPersonalCareData';
import { LILIUM_PRODUCTS, LILIUM_PRICE_LIST_BY_SKU } from '../src/data/liliumCatalogData';
import { calculateCheckout } from '../src/server/checkoutService';
import { updateBpcProduct, resetBpcStoreToBaseline } from '../src/server/bpcService';
import { runCatalogueValidation } from '../scripts/validate-catalogue';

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

console.log('\n======================================================');
console.log(' MARIYAM MAQUILLAGE — CATALOGUE AUDIT & MAPPING SUITE');
console.log('======================================================\n');

const report = runCatalogueValidation();
check(report.totalBpcSkus === 50 && report.uniqueSkus === 50, 'Exact 50 unique BPC SKUs validated');
check(report.errorCount === 0, `Zero duplicate SKUs, broken paths, unsafe URLs, or duplicate image MD5 hashes (errors=${report.errorCount})`);
check(report.publishEligibleCount === 0, 'Zero unverified BPC SKUs are marked publishEligible');
check(report.quarantinedMasterCount === 440, 'All 440 synthetic master-catalog entries remain Quarantined Synthetic');

// SKU-to-image mapping isolation: every active image URL belongs strictly to its SKU folder
const mismatchedPaths = BEAUTY_PERSONAL_CARE_CATALOG.flatMap((p) =>
  p.images.filter((img) => !img.includes(`/beauty-personal-care/${p.sku}/`))
);
check(mismatchedPaths.length === 0, 'Every BPC image path strictly matches its own SKU directory');

// Specific exception SKUs remain held & non-eligible
for (const sku of ['IND-COS-002', 'IND-COS-006', 'IND-COS-041']) {
  const item = BEAUTY_PERSONAL_CARE_CATALOG.find((p) => p.sku === sku)!;
  const matrix = computeBpcVerificationMatrix(item);
  check(matrix.imageVerificationStatus === 'Missing Image' && !matrix.publishEligible, `${sku} flagged Missing Image & blocked from publish`);
}

for (const sku of ['IND-COS-004', 'IND-COS-020', 'IND-COS-040', 'IND-COS-045']) {
  const item = BEAUTY_PERSONAL_CARE_CATALOG.find((p) => p.sku === sku)!;
  const matrix = computeBpcVerificationMatrix(item);
  check(matrix.priceVerificationStatus === 'Conflict — Hold' && !matrix.publishEligible, `${sku} flagged Pricing/Identity Exception Hold`);
}

// Selling price > verified MRP rejected server-side
const overMrp = updateBpcProduct('IND-COS-001', { b2cPrice: 500, mrp: 400 }, 'test');
check(!overMrp.ok && overMrp.status === 400, 'Server rejects selling price ₹500 exceeding verified MRP ₹400');

// Valid MRP >= price calculates accurate discount percentage
const validMrp = updateBpcProduct('IND-COS-001', { b2cPrice: 300, mrp: 400 }, 'test');
check(validMrp.ok && validMrp.product.discountPercent === 25, 'Server computes exact 25% discount (₹300 vs MRP ₹400)');

resetBpcStoreToBaseline();

// Lilium MP_SUPER_PRICE_LIST.pdf pricing assertions (all 83 SKUs)
check(LILIUM_PRODUCTS.length === 83, `All 83 Lilium SKUs present (got ${LILIUM_PRODUCTS.length})`);
const overMrpLilium = LILIUM_PRODUCTS.filter((p) => p.mrp > 0 && p.price > p.mrp);
check(overMrpLilium.length === 0, `Zero Lilium SKUs exceed official printed MRP (found ${overMrpLilium.length})`);

const pricedLilium = LILIUM_PRODUCTS.filter((p) => p.price > 0);
check(pricedLilium.length === 79, `79 Lilium SKUs priced directly from MP_SUPER_PRICE_LIST.pdf (got ${pricedLilium.length})`);

const blankRow21Skus = ['LIL-FK60-01', 'LIL-FK60-02', 'LIL-FK60-03', 'LIL-FK60-04'];
const blankOk = blankRow21Skus.every((sku) => {
  const p = LILIUM_PRODUCTS.find((x) => x.sku === sku);
  return Boolean(p && p.price === 0 && p.mrp === 0 && !p.inStock && p.needsReview && p.publishStatus === 'Draft');
});
check(blankOk, 'Blank PDF row 21 SKUs (LIL-FK60-01..04) remain unpriced, Draft, out-of-stock, and flagged for review');

const fk60Checkout = calculateCheckout({ items: [{ productId: 'LIL-FK60-01', quantity: 1 }] });
check(!fk60Checkout.valid, 'Checkout blocks unpriced blank PDF row 21 SKU (LIL-FK60-01)');

// Key PDF row spot checks
const expectedSpots: Record<string, { mrp: number; b2b: number; gst: string }> = {
  'LIL-SHV-01': { mrp: 70, b2b: 30.86, gst: '5% GST' },
  'LIL-SHV-02': { mrp: 80, b2b: 33.34, gst: '5% GST' },
  'LIL-SHM-01': { mrp: 360, b2b: 180, gst: '5% GST' },
  'LIL-SHF-01': { mrp: 250, b2b: 88.89, gst: '18% GST' },
  'LIL-SCT-01': { mrp: 200, b2b: 70.8, gst: '18% GST' },
  'LIL-SPF-45': { mrp: 350, b2b: 175, gst: '18% GST' },
  'LIL-SPF-60': { mrp: 360, b2b: 180, gst: '18% GST' },
  'LIL-SPF-70': { mrp: 400, b2b: 200, gst: '18% GST' },
  'LIL-FS-01': { mrp: 450, b2b: 225, gst: '18% GST' },
  'LIL-FK5-01': { mrp: 800, b2b: 400, gst: '18% GST' },
  'LIL-FK7-01': { mrp: 3000, b2b: 1500, gst: '18% GST' },
  'LIL-FKS-1100': { mrp: 1400, b2b: 700, gst: '18% GST' },
  'LIL-BL-270': { mrp: 550, b2b: 275, gst: '18% GST' },
  'LIL-BL-1KG': { mrp: 900, b2b: 450, gst: '18% GST' },
  'LIL-WXC-01': { mrp: 410, b2b: 205, gst: '18% GST' },
  'LIL-WXC-02': { mrp: 500, b2b: 250, gst: '18% GST' },
  'LIL-WAX-600': { mrp: 220, b2b: 104.9, gst: '18% GST' },
};
const spotsMatch = Object.entries(expectedSpots).every(([sku, exp]) => {
  const p = LILIUM_PRODUCTS.find((x) => x.sku === sku);
  return Boolean(p && p.price === exp.mrp && p.mrp === exp.mrp && p.b2bPrice === exp.b2b && p.gstInfo === exp.gst && p.discountPercent === 0);
});
check(spotsMatch, 'All 17 key Lilium PDF row spot checks match exact MRP, distributor/super rate, GST slab, and 0% discount');

const row12Entry = LILIUM_PRICE_LIST_BY_SKU['LIL-MC-250'];
check(Boolean(row12Entry && row12Entry.basicExGst === 254.24 && row12Entry.note?.includes('164.46')), 'PDF row 12 GST-column typo (164.46 vs 254.24) documented on LIL-MC-250');

const leakedDesc = LILIUM_PRODUCTS.filter((p) =>
  /MP_SUPER_PRICE_LIST|104\.90|111\.45|Split SKUs by tier|PDF GST column|row \d+/i.test(p.description)
);
check(leakedDesc.length === 0, `Zero internal PDF notes or wholesale rates leaked in public Lilium descriptions (found ${leakedDesc.length})`);

console.log('\n======================================================');
console.log(` CATALOGUE RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('======================================================\n');

if (failed > 0) process.exit(1);
