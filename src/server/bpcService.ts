import fs from 'node:fs';
import path from 'node:path';
import {
  BEAUTY_PERSONAL_CARE_CATALOG,
  BUSINESS_AUTH_DATE,
  validateBpcCatalog,
} from '../data/beautyPersonalCareData.js';
import {
  BusinessAuthorizationRecord,
  Product,
  ProductImageSource,
  ProductShade,
  SupplierDocumentRef,
} from '../types/index.js';
import { logAuditAction } from './adminService.js';

function cloneCatalog(items: Product[]): Product[] {
  return JSON.parse(JSON.stringify(items)) as Product[];
}

function isSafeAssetUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface PersistedBpcStore {
  version: 1;
  updatedAt: string;
  products: Product[];
  snapshot: Product[];
  importErrors: { sku: string; reason: string; timestamp: string }[];
}

const BPC_STORE_DIR = process.env.VERCEL
  ? path.join('/tmp', 'mm-data')
  : path.resolve(process.cwd(), 'data');
const BPC_STORE_FILE = path.join(BPC_STORE_DIR, 'bpc_store.json');

function loadBpcStore(): {
  products: Product[];
  snapshot: Product[];
  importErrors: { sku: string; reason: string; timestamp: string }[];
} {
  try {
    if (fs.existsSync(BPC_STORE_FILE)) {
      const raw = fs.readFileSync(BPC_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedBpcStore>;
      if (Array.isArray(parsed.products) && parsed.products.length > 0) {
        return {
          products: cloneCatalog(parsed.products),
          snapshot:
            Array.isArray(parsed.snapshot) && parsed.snapshot.length > 0
              ? cloneCatalog(parsed.snapshot)
              : cloneCatalog(parsed.products),
          importErrors: Array.isArray(parsed.importErrors) ? parsed.importErrors : [],
        };
      }
    }
  } catch (err) {
    console.warn('[bpcService] Failed to read persisted BPC store, falling back to baseline catalog:', err);
  }
  return {
    products: cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG),
    snapshot: cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG),
    importErrors: [],
  };
}

function persistBpcStore(): void {
  try {
    fs.mkdirSync(BPC_STORE_DIR, { recursive: true });
    const payload: PersistedBpcStore = {
      version: 1,
      updatedAt: new Date().toISOString(),
      products: bpcProducts,
      snapshot: bpcSnapshot,
      importErrors: bpcImportErrors.slice(0, 100),
    };
    const tmpFile = `${BPC_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpFile, BPC_STORE_FILE);
  } catch (err) {
    console.error('[bpcService] Failed to persist BPC store:', err);
  }
}

export function getBpcStoreFilePath(): string {
  return BPC_STORE_FILE;
}

// Isolated disk-persisted store for Beauty & Personal Care (50 verified SKUs).
// Kept separate from MASTER_PRODUCTS_CATALOG so consumer /shop and checkout remain clean until admin publishes.
const initialStore = loadBpcStore();
let bpcProducts: Product[] = initialStore.products;
let bpcSnapshot: Product[] = initialStore.snapshot;
const bpcImportErrors: { sku: string; reason: string; timestamp: string }[] = initialStore.importErrors;

export function reloadBpcStoreFromDisk(): number {
  const loaded = loadBpcStore();
  bpcProducts = loaded.products;
  bpcSnapshot = loaded.snapshot;
  bpcImportErrors.length = 0;
  bpcImportErrors.push(...loaded.importErrors);
  return bpcProducts.length;
}

export function sanitizePublicBpcProduct(product: Product): Product {
  const copy = cloneCatalog([product])[0];
  delete copy.b2bPrice;
  delete copy.tradeMarginPercent;
  delete copy.gstInfo;
  delete copy.reviewFlags;
  delete copy.incompleteFields;
  delete copy.supplierDocuments;
  if (copy.imageSources) {
    copy.imageSources = copy.imageSources.map((src) => ({
      file: src.file,
      localUrl: src.localUrl,
      thumbUrl: src.thumbUrl,
      sourceImageUrl: src.localUrl,
      sourcePageUrl: '',
      width: src.width,
      height: src.height,
      rightsStatus: src.rightsStatus,
      sourceBasis: src.sourceBasis,
    }));
  }
  return copy;
}

export function getBpcProducts(options?: { includeDrafts?: boolean }): Product[] {
  const includeDrafts = Boolean(options?.includeDrafts);
  if (includeDrafts) return bpcProducts;
  return bpcProducts.filter((p) => p.publishStatus === 'Published' && Boolean(p.isPublished));
}

export function getBpcProductBySku(sku: string): Product | undefined {
  const target = sku.trim().toUpperCase();
  return bpcProducts.find((p) => p.sku.toUpperCase() === target);
}

export function getBpcProductByIdOrSku(idOrSku: string): Product | undefined {
  const raw = String(idOrSku || '').trim();
  if (!raw) return undefined;
  const upper = raw.toUpperCase();
  return bpcProducts.find(
    (p) => p.id === raw || p.sku.toUpperCase() === upper || p.slug === raw
  );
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
  authorizationRecord?: Partial<BusinessAuthorizationRecord>;
  supplierDocuments?: SupplierDocumentRef[];
}

function recomputeReviewState(next: Product) {
  const incomplete: string[] = [];
  if (next.mrp <= 0) incomplete.push('MRP');
  if (!next.stockKnown) incomplete.push('Stock Quantity');
  if (!next.ingredients) incomplete.push('Ingredients');
  if (!next.howToUse) incomplete.push('Usage Instructions');
  if (next.images.length === 0) incomplete.push('Product Images');
  if (next.variantVerificationStatus === 'Needs Shade Verification') {
    incomplete.push('Confirmed Shade / Variant');
  }
  next.incompleteFields = incomplete;

  next.needsReview =
    incomplete.length > 0 ||
    next.images.length === 0 ||
    next.variantVerificationStatus === 'Needs Pack Verification' ||
    next.variantVerificationStatus === 'Needs Shade Verification';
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

  if (next.mrp > 0 && next.price > next.mrp) {
    return {
      ok: false,
      status: 400,
      error: `Selling price (₹${next.price}) cannot exceed verified printed MRP (₹${next.mrp}).`,
    };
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
    const unsafeImg = cleanImgs.find((u) => !isSafeAssetUrl(u));
    if (unsafeImg) {
      return { ok: false, status: 400, error: 'Image URLs must use https://, http://, or a relative / path.' };
    }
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
        rightsStatus: updates.imageRightsStatus || 'Approved',
        sourceBasis: 'Admin-Approved Supplier Asset',
        permissionNote: `Added via Admin Dashboard (${actor}).`,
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

  if (updates.authorizationRecord) {
    next.authorizationRecord = {
      authenticityConfirmed: Boolean(
        updates.authorizationRecord.authenticityConfirmed ??
          current.authorizationRecord?.authenticityConfirmed ??
          true
      ),
      supplierAuthorized: Boolean(
        updates.authorizationRecord.supplierAuthorized ??
          current.authorizationRecord?.supplierAuthorized ??
          true
      ),
      imageUseConfirmed: Boolean(
        updates.authorizationRecord.imageUseConfirmed ??
          current.authorizationRecord?.imageUseConfirmed ??
          next.images.length > 0
      ),
      confirmedBy:
        updates.authorizationRecord.confirmedBy ||
        current.authorizationRecord?.confirmedBy ||
        actor,
      confirmedAt:
        updates.authorizationRecord.confirmedAt ||
        current.authorizationRecord?.confirmedAt ||
        BUSINESS_AUTH_DATE,
      sourceBasis:
        updates.authorizationRecord.sourceBasis ||
        current.authorizationRecord?.sourceBasis ||
        'Business-Confirmed Supplier Authorisation',
      notes: updates.authorizationRecord.notes ?? current.authorizationRecord?.notes,
    };
  }

  if (Array.isArray(updates.supplierDocuments)) {
    next.supplierDocuments = updates.supplierDocuments;
  }

  if (updates.variantVerificationStatus) {
    next.variantVerificationStatus = updates.variantVerificationStatus;
  }

  if (updates.publishStatus) {
    if (updates.publishStatus === 'Published') {
      const blockers: string[] = [];
      if (next.mrp <= 0) blockers.push('verified MRP (> ₹0)');
      if (!next.stockKnown) blockers.push('verified stock quantity');
      if (next.images.length === 0) blockers.push('at least one approved product image');
      if (next.imageRightsStatus !== 'Approved') blockers.push('approved image rights status');
      if (next.variantVerificationStatus === 'Needs Shade Verification') {
        blockers.push('resolved shade verification');
      }
      if (next.variantVerificationStatus === 'Needs Pack Verification') {
        blockers.push('resolved pack verification');
      }
      if (blockers.length > 0) {
        return {
          ok: false,
          status: 422,
          error: `Cannot publish "${next.sku}" until the following are verified: ${blockers.join(', ')}.`,
        };
      }
    }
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

  recomputeReviewState(next);

  bpcProducts[idx] = next;
  persistBpcStore();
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

export interface LinkDriveAssetPayload {
  driveFileId: string;
  driveFileName: string;
  mimeType: string;
  webViewLink?: string;
  docType: 'supplier_authorization' | 'rate_sheet' | 'catalog_sheet' | 'approved_image' | 'supporting_doc';
  approvedImageUrl?: string;
  notes?: string;
}

export function linkDriveAssetToBpcSku(
  sku: string,
  payload: LinkDriveAssetPayload,
  actor = 'admin'
): { ok: true; product: Product } | { ok: false; status: number; error: string } {
  const idx = bpcProducts.findIndex((p) => p.sku.toUpperCase() === sku.trim().toUpperCase());
  if (idx === -1) {
    return { ok: false, status: 404, error: `SKU "${sku}" not found in Beauty & Personal Care.` };
  }

  const fileId = String(payload.driveFileId || '').trim();
  const fileName = String(payload.driveFileName || '').trim();
  const mimeType = String(payload.mimeType || '').trim();
  if (!fileId || !fileName || !mimeType) {
    return { ok: false, status: 400, error: 'driveFileId, driveFileName, and mimeType are required.' };
  }
  if (payload.webViewLink && !isSafeAssetUrl(payload.webViewLink)) {
    return { ok: false, status: 400, error: 'webViewLink must use https:// or http://.' };
  }
  if (payload.approvedImageUrl && !isSafeAssetUrl(payload.approvedImageUrl)) {
    return { ok: false, status: 400, error: 'approvedImageUrl must use https://, http://, or a relative / path.' };
  }

  const now = new Date().toISOString().slice(0, 10);
  const current = bpcProducts[idx];
  const next: Product = cloneCatalog([current])[0];

  const docRef: SupplierDocumentRef = {
    fileId,
    fileName,
    mimeType,
    webViewLink: payload.webViewLink?.trim() || undefined,
    source: 'google_drive',
    docType: payload.docType,
    matchedSku: next.sku,
    verifiedByBusiness: true,
    linkedAt: now,
    linkedBy: actor,
    notes: payload.notes?.trim() || 'Linked from connected Google Drive (read-only verification).',
  };

  const existingDocs = next.supplierDocuments || [];
  const docIdx = existingDocs.findIndex((d) => d.fileId === fileId);
  if (docIdx >= 0) {
    existingDocs[docIdx] = docRef;
    next.supplierDocuments = [...existingDocs];
  } else {
    next.supplierDocuments = [...existingDocs, docRef];
  }

  if (payload.docType === 'approved_image') {
    const cleanImgUrl = payload.approvedImageUrl?.trim();
    const imgSources = [...(next.imageSources || [])];
    const existingSrcIdx = imgSources.findIndex((s) => s.driveFileId === fileId);
    const sourceRecord: ProductImageSource = {
      file: fileName,
      localUrl: cleanImgUrl || '',
      thumbUrl: cleanImgUrl || '',
      sourceImageUrl: payload.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`,
      sourcePageUrl: payload.webViewLink || '',
      width: 0,
      height: 0,
      rightsStatus: 'Approved',
      sourceBasis: 'Google Drive (Business Confirmed)',
      permissionNote: `Approved Google Drive asset linked on ${now} by ${actor}.`,
      driveFileId: fileId,
      driveFileName: fileName,
      driveMimeType: mimeType,
      driveWebViewLink: payload.webViewLink?.trim() || undefined,
      linkedAt: now,
      linkedBy: actor,
      note: payload.notes?.trim() || undefined,
    };

    if (cleanImgUrl && !next.images.includes(cleanImgUrl)) {
      next.images = [...next.images, cleanImgUrl];
      next.primaryImage = next.primaryImage || cleanImgUrl;
      next.thumbnail = next.thumbnail || cleanImgUrl;
      next.gallery = [...next.images];
    }

    if (existingSrcIdx >= 0) {
      imgSources[existingSrcIdx] = sourceRecord;
    } else {
      imgSources.push(sourceRecord);
    }
    next.imageSources = imgSources;
    next.imageRightsStatus = 'Approved';

    // Clear missing image review flag only when an actual renderable image URL is attached
    if (next.images.length > 0) {
      next.reviewFlags = (next.reviewFlags || []).filter(
        (flag) => !flag.toLowerCase().includes('missing supplier/product image')
      );
    }

    next.authorizationRecord = {
      authenticityConfirmed: true,
      supplierAuthorized: true,
      imageUseConfirmed: true,
      confirmedBy: next.authorizationRecord?.confirmedBy || actor,
      confirmedAt: now,
      sourceBasis: 'Google Drive Approved Asset & Business Authorisation',
      notes: payload.notes?.trim() || next.authorizationRecord?.notes,
    };
  } else if (payload.docType === 'supplier_authorization') {
    next.authorizationRecord = {
      authenticityConfirmed: true,
      supplierAuthorized: true,
      imageUseConfirmed: next.authorizationRecord?.imageUseConfirmed ?? next.images.length > 0,
      confirmedBy: next.authorizationRecord?.confirmedBy || actor,
      confirmedAt: now,
      sourceBasis: `Google Drive: ${fileName}`,
      notes: payload.notes?.trim() || 'Authorised supplier document linked from Google Drive.',
    };
  }

  recomputeReviewState(next);
  bpcProducts[idx] = next;
  persistBpcStore();

  logAuditAction(
    actor,
    'catalog_manager',
    'PRODUCT_UPDATE',
    'Product',
    next.sku,
    `Linked Google Drive ${payload.docType} "${fileName}" (${fileId}) to ${next.sku}`
  );

  return { ok: true, product: next };
}

export function confirmAllBpcAuthorizations(actor = 'admin', notes?: string) {
  const now = new Date().toISOString().slice(0, 10);
  let updatedCount = 0;

  bpcProducts = bpcProducts.map((p) => {
    const next = cloneCatalog([p])[0];
    next.authorizationRecord = {
      authenticityConfirmed: true,
      supplierAuthorized: true,
      imageUseConfirmed: next.images.length > 0,
      confirmedBy: actor,
      confirmedAt: now,
      sourceBasis: 'Business-Confirmed Supplier Authorisation & Google Drive Assets',
      notes:
        notes?.trim() ||
        (next.images.length > 0
          ? 'Commercial image-use permission and supplier authenticity confirmed.'
          : 'Authenticity confirmed; product image still flagged for matching.'),
    };
    if (next.images.length > 0) {
      next.imageRightsStatus = 'Approved';
      next.imageSources = (next.imageSources || []).map((s) => ({
        ...s,
        rightsStatus: 'Approved',
        permissionNote: s.permissionNote || `Business-confirmed permission (${now}).`,
      }));
    }
    next.reviewFlags = (next.reviewFlags || []).filter(
      (f) => !f.toLowerCase().includes('reuse rights pending')
    );
    recomputeReviewState(next);
    updatedCount++;
    return next;
  });

  persistBpcStore();
  logAuditAction(
    actor,
    'superadmin',
    'PRODUCT_UPDATE',
    'Product',
    'bpc-india-50-auth',
    `Confirmed business-authorised supplier & image permissions across ${updatedCount} BPC SKUs.`
  );

  return { updatedCount, summary: getBpcSummary() };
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

  persistBpcStore();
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
  persistBpcStore();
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

export function resetBpcStoreToBaseline(): void {
  bpcProducts = cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG);
  bpcSnapshot = cloneCatalog(BEAUTY_PERSONAL_CARE_CATALOG);
  bpcImportErrors.length = 0;
  try {
    if (fs.existsSync(BPC_STORE_FILE)) {
      fs.unlinkSync(BPC_STORE_FILE);
    }
  } catch {
    // ignore cleanup failure
  }
}
