/**
 * Automated Catalogue SKU-to-Image, SKU-to-Pricing & Verification Tests.
 */
import { BEAUTY_PERSONAL_CARE_CATALOG, computeBpcVerificationMatrix } from '../src/data/beautyPersonalCareData';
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

console.log('\n======================================================');
console.log(` CATALOGUE RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('======================================================\n');

if (failed > 0) process.exit(1);
