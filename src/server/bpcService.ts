import {
  BEAUTY_PERSONAL_CARE_CATALOG,
  validateBpcCatalog,
} from '../data/beautyPersonalCareData';
import { Product, ProductImageSource, ProductShade } from '../types';
import { logAuditAction } from './adminService';

function cloneCatalog(items: Product[]): Product[] {
  return JSON.parse(JSON.stringify(items)) as Product[];
}

// Isolated in-memory store for Beauty & Personal Care (50 verified SKUs).
// Kept separate from MASTER_PRODUCTS_CATALOG so consumer /shop and checkout remain clean until admin publishes.
let bpcProducts: Product[] = cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG);
let bpcSnapshot: Product[] = cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG);
const bpcImportErrors: { sku: string; reason: string; timestamp: string }[] = [];

export function getBpcProducts(options?: { includeDrafts?: boolean }): Product[] {
  const includeDrafts = Boolean(options?.includeDrafts);
  if (includeDrafts) return bpcProducts;
  return bpcProducts.filter((p) => p.publishStatus === 'Published' && Boolean(p.isPublished));
}

export function getBpcProductBySku(sku: string): Product | undefined {
  const target = sku.trim().toUpperCase();
  return bpcProducts.find((p) => p.sku.toUpperCase() === target);
}

export function getBpcSummary() {
  return {
    ...validateBpcCatalog(bpcProducts),
    errorCount: bpcImportErrors.length,
    errors: bpcImportErrors.slice(0, 50),
  };
}

export interface BpcUpdatePayload {
  name?: string;
  brand?: string;
  subcategory?: string;
  description?: string;
  ingredients?: string;
  howToUse?: string;
  packSize?: string;
  b2cPrice?: number;
  b2bPrice?: number;
  mrp?: number;
  stockCount?: number;
  images?: string[];
  shades?: ProductShade[];
  publishStatus?: 'Draft' | 'Published' | 'Archived';
  imageRightsStatus?: 'Pending Verification' | 'Approved' | 'Rejected';
  variantVerificationStatus?: 'Verified' | 'Needs Shade Verification' | 'Needs Pack Verification' | 'Not Required';
}

export function updateBpcProduct(
  sku: string,
  updates: BpcUpdatePayload,
  actor = 'admin'
): { ok: true; product: Product } | { ok: false; status: number; error: string } {
  const idx = bpcProducts.findIndex((p) => p.sku.toUpperCase() === sku.trim().toUpperCase());
  if (idx === -1) {
    return { ok: false, status: 404, error: `SKU "${sku}" not found in Beauty & Personal Care.` };
  }

  const current = bpcProducts[idx];
  const next: Product = { ...current };

  if (typeof updates.name === 'string' && updates.name.trim()) next.name = updates.name.trim();
  if (typeof updates.brand === 'string' && updates.brand.trim()) next.brand = updates.brand.trim();
  if (typeof updates.subcategory === 'string' && updates.subcategory.trim()) next.subcategory = updates.subcategory.trim();
  if (typeof updates.description === 'string') next.description = updates.description.trim();
  if (typeof updates.ingredients === 'string') next.ingredients = updates.ingredients.trim();
  if (typeof updates.howToUse === 'string') next.howToUse = updates.howToUse.trim();
  if (typeof updates.packSize === 'string' && updates.packSize.trim()) {
    next.packSize = updates.packSize.trim();
    next.sizeVolume = updates.packSize.trim();
  }

  if (updates.b2cPrice !== undefined) {
    const val = Number(updates.b2cPrice);
    if (!Number.isFinite(val) || val <= 0) {
      return { ok: false, status: 400, error: 'B2C price must be a positive number.' };
    }
    next.b2cPrice = Math.round(val);
    next.price = Math.round(val);
    next.priceInr = Math.round(val);
  }

  if (updates.b2bPrice !== undefined) {
    const val = Number(updates.b2bPrice);
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, status: 400, error: 'B2B price must be non-negative.' };
    }
    next.b2bPrice = Math.round(val);
  }

  if (updates.mrp !== undefined) {
    const val = Number(updates.mrp);
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, status: 400, error: 'MRP must be non-negative.' };
    }
    next.mrp = Math.round(val);
    next.mrpInr = Math.round(val);
  }

  if (next.mrp > 0 && next.mrp > next.price) {
    next.compareAtPrice = next.mrp;
    next.discountPercent = Math.round(((next.mrp - next.price) / next.mrp) * 100);
  } else {
    next.compareAtPrice = undefined;
    next.discountPercent = 0;
  }

  if (updates.stockCount !== undefined) {
    const val = Number(updates.stockCount);
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, status: 400, error: 'Stock count must be 0 or greater.' };
    }
    next.stockCount = Math.floor(val);
    next.stockKnown = true;
    next.inStock = next.stockCount > 0;
  }

  if (Array.isArray(updates.images)) {
    const cleanImgs = updates.images.map((u) => String(u || '').trim()).filter(Boolean);
    next.images = cleanImgs;
    next.primaryImage = cleanImgs[0];
    next.gallery = cleanImgs;
    next.thumbnail = cleanImgs[0];
    const existingByUrl = new Map<string, ProductImageSource>();
    (current.imageSources || []).forEach((s) => existingByUrl.set(s.localUrl, s));
    next.imageSources = cleanImgs.map((url, i) => {
      const prev = existingByUrl.get(url);
      if (prev) return prev;
      return {
        file: `admin_image_${i + 1}`,
        localUrl: url,
        thumbUrl: url,
        sourceImageUrl: url,
        sourcePageUrl: '',
        width: 0,
        height: 0,
        rightsStatus: updates.imageRightsStatus || 'Pending Verification',
      };
    });
  }

  if (Array.isArray(updates.shades)) {
    next.shades = updates.shades;
  }

  if (updates.imageRightsStatus) {
    next.imageRightsStatus = updates.imageRightsStatus;
    next.imageSources = (next.imageSources || []).map((s) => ({
      ...s,
      rightsStatus: updates.imageRightsStatus!,
    }));
  }

  if (updates.variantVerificationStatus) {
    next.variantVerificationStatus = updates.variantVerificationStatus;
  }

  if (updates.publishStatus) {
    next.publishStatus = updates.publishStatus;
    next.isPublished = updates.publishStatus === 'Published';
    if (updates.publishStatus === 'Published') {
      next.status = next.stockCount > 0 ? 'Active' : 'Out of Stock';
    } else if (updates.publishStatus === 'Archived') {
      next.status = 'Discontinued';
    } else {
      next.status = 'Coming Soon';
    }
  }

  // Recompute incomplete fields & review flags cleanly
  const incomplete: string[] = [];
  if (next.mrp <= 0) incomplete.push('MRP');
  if (!next.stockKnown) incomplete.push('Stock Quantity');
  if (!next.ingredients) incomplete.push('Ingredients');
  if (!next.howToUse) incomplete.push('Usage Instructions');
  if (next.images.length === 0) incomplete.push('Product Images');
  if (next.variantVerificationStatus === 'Needs Shade Verification') incomplete.push('Confirmed Shade / Variant');
  next.incompleteFields = incomplete;

  next.needsReview =
    incomplete.length > 0 ||
    next.imageRightsStatus === 'Pending Verification' ||
    next.variantVerificationStatus === 'Needs Pack Verification' ||
    next.variantVerificationStatus === 'Needs Shade Verification';

  bpcProducts[idx] = next;
  logAuditAction(
    actor,
    'catalog_manager',
    'PRODUCT_UPDATE',
    'Product',
    next.sku,
    `Updated BPC item ${next.sku} (${next.publishStatus}, ₹${next.price}, stock ${next.stockCount}, rights: ${next.imageRightsStatus || 'N/A'})`
  );
  return { ok: true, product: next };
}

export function importBpcCatalogIdempotent(actor = 'admin') {
  bpcSnapshot = cloneCatalog(bpcProducts);
  const existing = new Set(bpcProducts.map((p) => p.sku.toUpperCase()));
  let inserted = 0;
  let skippedDuplicates = 0;

  for (const candidate of BEAUTY_PERSONAL_CARE_CATALOG) {
    const key = candidate.sku.toUpperCase();
    if (existing.has(key)) {
      skippedDuplicates++;
      continue;
    }
    bpcProducts.push(cloneCatalog([candidate])[0]);
    existing.add(key);
    inserted++;
  }

  logAuditAction(
    actor,
    'catalog_manager',
    'BULK_IMPORT_COMMIT',
    'BulkImport',
    'bpc-india-50',
    `Idempotent BPC import completed: ${inserted} inserted, ${skippedDuplicates} existing SKUs preserved.`
  );

  return {
    inserted,
    skippedDuplicates,
    totalProducts: bpcProducts.length,
    validation: getBpcSummary(),
  };
}

export function rollbackBpcImport(actor = 'admin') {
  bpcProducts = cloneCatalog(bpcSnapshot);
  logAuditAction(
    actor,
    'superadmin',
    'BULK_IMPORT_COMMIT',
    'BulkImport',
    'bpc-india-50-rollback',
    `Rolled back Beauty & Personal Care store to previous snapshot (${bpcProducts.length} SKUs).`
  );
  return {
    restoredCount: bpcProducts.length,
    validation: getBpcSummary(),
  };
}
