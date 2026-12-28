/**
 * Reusable Catalogue Validation Script for Mariyam Maquillage.
 * Checks all 50 Beauty & Personal Care SKUs for:
 * - Duplicate SKUs
 * - Duplicate image paths and MD5 binary hashes across SKUs
 * - Missing images & broken local file paths
 * - Unsafe URL schemes
 * - Missing descriptions, usage instructions, and ingredients
 * - Invalid prices & selling price > verified MRP
 * - Missing pack sizes & unresolved shade/pack variants
 * - Mandatory Draft/Quarantine isolation
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BEAUTY_PERSONAL_CARE_CATALOG,
  computeBpcVerificationMatrix,
} from '../src/data/beautyPersonalCareData';
import { MASTER_PRODUCTS_CATALOG } from '../src/data/catalogData';

function isSafeUrl(u: string): boolean {
  const s = u.trim();
  if (!s) return false;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  try {
    const p = new URL(s);
    return p.protocol === 'https:' || p.protocol === 'http:';
  } catch {
    return false;
  }
}

export function runCatalogueValidation() {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenSkus = new Set<string>();
  const pathToSkus = new Map<string, Set<string>>();
  const md5ToSkus = new Map<string, Set<string>>();

  for (const p of BEAUTY_PERSONAL_CARE_CATALOG) {
    const sku = p.sku.toUpperCase();
    if (seenSkus.has(sku)) errors.push(`Duplicate SKU: ${sku}`);
    seenSkus.add(sku);

    if (!p.packSize || !p.packSize.trim()) {
      errors.push(`${sku}: missing pack size`);
    }
    if (!Number.isFinite(p.price) || p.price <= 0) {
      errors.push(`${sku}: invalid selling price (${p.price})`);
    }
    if (p.mrp > 0 && p.price > p.mrp) {
      errors.push(`${sku}: selling price ₹${p.price} exceeds verified MRP ₹${p.mrp}`);
    }
    if (p.publishStatus !== 'Draft' || p.isPublished) {
      errors.push(`${sku}: expected Draft status in baseline catalog`);
    }

    if (p.images.length === 0) {
      warnings.push(`${sku}: missing product image`);
    }
    for (const img of p.images) {
      if (!isSafeUrl(img)) {
        errors.push(`${sku}: unsafe or invalid image URL (${img})`);
        continue;
      }
      if (!pathToSkus.has(img)) pathToSkus.set(img, new Set());
      pathToSkus.get(img)!.add(sku);

      if (img.startsWith('/')) {
        const diskPath = path.join(process.cwd(), 'public', img);
        if (!fs.existsSync(diskPath)) {
          errors.push(`${sku}: broken local image path (${img})`);
        } else {
          const hash = crypto.createHash('md5').update(fs.readFileSync(diskPath)).digest('hex');
          if (!md5ToSkus.has(hash)) md5ToSkus.set(hash, new Set());
          md5ToSkus.get(hash)!.add(sku);
        }
      }
    }

    if (!p.description || !p.description.trim()) warnings.push(`${sku}: missing verified description`);
    if (!p.howToUse || !p.howToUse.trim()) warnings.push(`${sku}: missing verified howToUse`);
    if (!p.ingredients || !p.ingredients.trim()) warnings.push(`${sku}: missing verified ingredients/INCI`);
    if (p.mrp <= 0) warnings.push(`${sku}: missing verified printed MRP`);
    if (!p.stockKnown) warnings.push(`${sku}: unknown physical stock quantity`);
    if (p.variantVerificationStatus === 'Needs Shade Verification') {
      warnings.push(`${sku}: unresolved shade/variant verification`);
    }
    if (p.variantVerificationStatus === 'Needs Pack Verification') {
      warnings.push(`${sku}: unresolved pack verification`);
    }
  }

  for (const [img, skus] of pathToSkus.entries()) {
    if (skus.size > 1) {
      errors.push(`Duplicate image path assigned across SKUs (${Array.from(skus).join(', ')}): ${img}`);
    }
  }
  for (const [hash, skus] of md5ToSkus.entries()) {
    if (skus.size > 1) {
      errors.push(`Duplicate image binary (MD5 ${hash}) assigned across SKUs (${Array.from(skus).join(', ')})`);
    }
  }

  const quarantinedCount = MASTER_PRODUCTS_CATALOG.filter((p) => p.catalogAuditStatus === 'Quarantined Synthetic').length;
  const eligibleCount = BEAUTY_PERSONAL_CARE_CATALOG.filter((p) => computeBpcVerificationMatrix(p).publishEligible).length;

  return {
    totalBpcSkus: BEAUTY_PERSONAL_CARE_CATALOG.length,
    uniqueSkus: seenSkus.size,
    publishEligibleCount: eligibleCount,
    quarantinedMasterCount: quarantinedCount,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
  };
}

if (process.argv[1] && process.argv[1].endsWith('validate-catalogue.ts')) {
  const report = runCatalogueValidation();
  console.log('\n=== CATALOGUE VALIDATION SUMMARY ===');
  console.log(JSON.stringify({
    totalBpcSkus: report.totalBpcSkus,
    uniqueSkus: report.uniqueSkus,
    publishEligibleCount: report.publishEligibleCount,
    quarantinedMasterCount: report.quarantinedMasterCount,
    errorCount: report.errorCount,
    warningCount: report.warningCount,
  }, null, 2));
  if (report.errors.length > 0) {
    console.error('\nERRORS:');
    report.errors.forEach((e) => console.error(`  ✗ ${e}`));
    process.exit(1);
  }
  console.log('\n✓ Zero hard integrity errors. All warnings represent unverified fields awaiting supplier/workbook data.');
}
