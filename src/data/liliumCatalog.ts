import type { SyntheticEvent } from 'react';
import {
  LILIUM_BRAND_META,
  LILIUM_CATALOG_PAGES,
  LILIUM_PRODUCTS,
  liliumPageUrl,
  liliumThumbUrl,
} from './liliumCatalogData.js';

export interface LiliumAssetManifestEntry {
  page: number;
  title: string;
  category: string;
  url: string;
  width: number;
  height: number;
  alt: string;
  fallbackUrl: string;
  skus: string[];
  productNames: string[];
}

export interface LiliumThumbManifestEntry {
  sku: string;
  productId: string;
  name: string;
  sourcePage: number;
  url: string;
  pageFallbackUrl: string;
  finalFallbackUrl: string;
  width: number;
  height: number;
  alt: string;
}

export const LILIUM_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80';

export const LILIUM_PAGE_DIMENSIONS = { width: 900, height: 900 };
export const LILIUM_THUMB_DIMENSIONS = { width: 520, height: 520 };

export const LILIUM_PAGE_MANIFEST: LiliumAssetManifestEntry[] = LILIUM_CATALOG_PAGES.map((entry) => {
  const pageProducts = LILIUM_PRODUCTS.filter((p) => p.sourcePage === entry.page);
  return {
    page: entry.page,
    title: entry.title,
    category: entry.category,
    url: liliumPageUrl(entry.page),
    width: LILIUM_PAGE_DIMENSIONS.width,
    height: LILIUM_PAGE_DIMENSIONS.height,
    alt: `Lilium Official Catalogue Page ${entry.page}: ${entry.title}`,
    fallbackUrl: LILIUM_FALLBACK_IMAGE,
    skus: pageProducts.map((p) => p.sku),
    productNames: pageProducts.map((p) => p.name),
  };
});

export const LILIUM_THUMB_MANIFEST: LiliumThumbManifestEntry[] = LILIUM_PRODUCTS.map((product) => {
  const pageNum = product.sourcePage || 1;
  return {
    sku: product.sku,
    productId: product.id,
    name: product.name,
    sourcePage: pageNum,
    url: liliumThumbUrl(pageNum, product.sku),
    pageFallbackUrl: liliumPageUrl(pageNum),
    finalFallbackUrl: LILIUM_FALLBACK_IMAGE,
    width: LILIUM_THUMB_DIMENSIONS.width,
    height: LILIUM_THUMB_DIMENSIONS.height,
    alt: `${product.name} (${product.sizeVolume}) — Lilium Authorized Inventory`,
  };
});

export const LILIUM_CATALOG_MANIFEST = {
  brand: LILIUM_BRAND_META.brandName,
  totalPages: LILIUM_BRAND_META.totalPages,
  totalSkus: LILIUM_PRODUCTS.length,
  fallbackImage: LILIUM_FALLBACK_IMAGE,
  pages: LILIUM_PAGE_MANIFEST,
  thumbnails: LILIUM_THUMB_MANIFEST,
};

export function handleLiliumImageError(
  event: SyntheticEvent<HTMLImageElement>,
  fallbackUrl: string = LILIUM_FALLBACK_IMAGE
): void {
  const target = event.currentTarget;
  if (target.dataset.fallbackApplied === 'true') return;
  target.dataset.fallbackApplied = 'true';
  target.src = fallbackUrl;
}

export function getLiliumPageEntry(page: number): LiliumAssetManifestEntry {
  return LILIUM_PAGE_MANIFEST.find((entry) => entry.page === page) || LILIUM_PAGE_MANIFEST[0];
}
