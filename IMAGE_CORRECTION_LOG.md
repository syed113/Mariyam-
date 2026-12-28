# Image Correction & Layout Log — Mariyam Maquillage

## 1. BPC Image Audit Results (50 SKUs)
- **Disk Integrity**: All **79 active WebP gallery files** exist under `public/images/products/beauty-personal-care/<SKU>/`. Zero broken local paths, zero unsafe URL schemes, zero cross-SKU path mismatches.
- **Duplicate Binary Check (MD5)**: **0 duplicate MD5 hashes** across all 80 full-size `image_*.webp` BPC files.
- **Excluded / Quarantined Graphic**: `IND-COS-005/image_01.webp` (15 g vs 45 g comparison graphic) remains excluded from public gallery; clean 45 g pack shot `image_02.webp` is promoted as primary.
- **Missing Official Images (Unresolved — Marked NEEDS VERIFICATION, zero placeholders/AI packs substituted)**:
  - **IND-COS-002** — Maybelline New York Lash Sensational Sky High Waterproof Mascara, 6 ml
  - **IND-COS-006** — Cetaphil Gentle Skin Cleanser, 125 ml
  - **IND-COS-041** — Clinique Almost Lipstick - Black Honey, 1.9 g
- **Shade / Pack Image Checks Required Against Physical Stock**:
  - **17 shade checks**: IND-COS-001, 003, 012–018, 021–024, 042–045 (including IND-COS-045 showing "NUDE Light").
  - **1 pack check**: IND-COS-020 (Mamaearth Ubtan Face Wash — source URL references 50 ml vs PDF 100 ml).

## 2. Lilium Catalogue Duplicate Thumbnails (Audit Finding)
MD5 scanning of `public/images/products/lilium/thumbs/*.webp` identified shared thumbnails across multi-variant SKUs (e.g., `lilium-lil-lot-04..07`, `lilium-lil-moi-01..04`, `lilium-lil-spf-45/60/70`, `lilium-lil-fk60-01..04`, `lilium-lil-fwp-01..04`, `lilium-lil-hrc-01..03`, `lilium-lil-fs-01..03`, `lilium-lil-sct-01..03`, `lilium-lil-cm-01..03`). These are derived from shared Lilium PDF catalogue pages and were left untouched pending individual variant pack photography from the supplier.

## 3. Product Image Layout Fixes Applied (`object-fit: cover` → `contain`)
1. `src/pages/CheckoutPage.tsx` — Order summary item pack thumbnails (added white padded frame + `flexShrink: 0`).
2. `src/pages/AccountPage.tsx` — Order history item pack thumbnails (added white padded frame + `flexShrink: 0`).
3. `src/pages/ProductDetailPage.tsx` — Gallery thumbnail strip (prevents cropping bottle caps/labels).
4. `src/components/product/QuickViewModal.tsx` — Quick view gallery thumbnails.
5. `src/components/product/LiliumCatalogModal.tsx` — Lilium modal gallery thumbnails.
6. `src/pages/RoutineBuilderPage.tsx` — Recommended step product thumbnails.
7. `src/pages/ContentHubPage.tsx` — Related product card thumbnails.
