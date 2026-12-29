# Catalogue Integrity Report — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Automated Validation:** `npm run validate:catalogue` → **`0` errors, `269` warnings** (warnings represent genuinely missing supplier/workbook data — nothing fabricated).  
**Catalogue Test Suite:** `npm run test:catalogue` → **`22/22 PASSED`**.  
**Live Production API Check:** `GET /api/products` → `total: 100`, `hasLeakedB2b: false`; `GET /api/bpc-products` → `[]`.

---

## 1. Inventory Breakdown

| Catalog Segment | Total Records | Published / Consumer Visible | Draft / Quarantined | Notes |
|---|---:|---:|---:|---|
| Flagship & Curated Consumer | 17 | 17 | 0 | Verified in `VERIFIED_CONSUMER_CATALOG` |
| Lilium (`MP_SUPER_PRICE_LIST.pdf`) | 83 | 79 | 4 | 79 priced accurately (0 above MRP); blank PDF row 21 (`LIL-FK60-01..04`) held `Draft` / `Price TBA` / out-of-stock |
| Beauty & Personal Care (`IND-COS-*`) | 50 | 0 | 50 | **All 50 strictly in `Draft`**; blocked at checkout (`400`) & server publish gate (`422`) |
| Synthetic Master Catalog Entries | 440 | 0 | 440 | **All 440 tagged `Quarantined Synthetic`**; blocked at checkout (`400`) |
| **Total DB-Seeded Records** | **590** | **96–100 consumer active** | **494 Draft / Quarantined** | `seedCatalogIfEmpty()` preserves exact Draft/Quarantined state |

*(Note: `VERIFIED_CONSUMER_CATALOG` contains exactly `100` active non-quarantined items.)*

---

## 2. Unresolved Beauty & Personal Care Exceptions (All 50 Held in `Draft`)

- **Missing authorized product images (3 SKUs):** `IND-COS-002`, `IND-COS-006`, `IND-COS-041`.
- **Unresolved shade verification (17 SKUs):** `IND-COS-001`, `IND-COS-003`, `IND-COS-012`–`018`, `IND-COS-021`–`024`, `IND-COS-042`–`045`.
- **Pack / title / pricing exceptions (4 SKUs):**
  - `IND-COS-004` — *MAC Ruby Woo* (`3 g` vs `3.5 g` pack discrepancy)
  - `IND-COS-020` — *Mamaearth Ubtan Natural Glow Face Wash* (`100 ml` vs `50 ml` conflict)
  - `IND-COS-040` — *Dove* front-label product title inconsistency
  - `IND-COS-045` — *Huda Beauty Nude Obsessions* edition/pack verification
- **Additional flagged records:** `6` extra review flags recorded in `PRODUCT_IMAGE_AUDIT.csv` / `PRODUCT_PRICING_AUDIT.csv` / `SKU_VERIFICATION_REPORT.md`.
- **Missing pricing workbook:** `Mariyam_Maquillage_India_Pricing_Rate_Sheet_Dec_2026.xlsx` has not been supplied; `ingredients`, `howToUse`, `description`, `mrp`, and `stockKnown` remain marked incomplete where unverified.
- **Image hygiene:** `79` active WebP gallery files wired (`3/2/1/0` bucket breakdown: `1/30/16/3`); `80` full-size and `80` thumbnails preserved on disk; `0` duplicate MD5 hashes, `0` unsafe URLs. `IND-COS-005` uses clean `45 g` `image_02.webp` as sole primary while retaining quarantined comparison `image_01.webp` on disk.

---

## 3. Lilium Pricing Audit (`MP_SUPER_PRICE_LIST.pdf`)

- `79` SKUs priced directly from PDF with `0` SKUs exceeding printed MRP.
- Blank row 21 (`LIL-FK60-01..04`, *Facial Kit In Pouch 60 GM*) remains unpriced (`Price TBA`, `Draft`, out-of-stock) in both frontend catalog and PostgreSQL seeding.
- Row 58/59 (`LIL-WAX-600`, *Hot Wax 600 GM*) currently capped at **₹220** (Aloe/Honey tier); owner approval needed before splitting Chocolate/Gold/D-Tan/White Chocolate (`₹250` tier) into a separate SKU.
- Row 12 (`LIL-MC-250`) PDF GST-column typo (`164.46` vs true `254.24`) and weight mismatches (`LIL-FK11`, `LIL-FK7-01`, `LIL-HG-01`, `LIL-SHF`, `LIL-WAX-600`) documented in `LILIUM_PRICING_AUDIT.csv`.

---

## 4. Flagship Photography & Public Sanitization

- **Visual defect confirmed during Playwright screenshot inspection (`pdp_375.png`):** `mm-prod-1` (*Royal Silk Luminous Foundation SPF 25*) displays stock bottle photography depicting a shampoo/conditioner trio (`Repair & Protect`). Replace with authentic studio product photography before commercial launch.
- **Synthetic/placeholder review counts:** Pre-existing `reviewCount` values on flagship/Lilium catalog seeds should be audited or reset before launching verified customer reviews.
- **Zero wholesale/internal data leaks:** Public API sanitizer strips `b2bPrice`, `tradeMarginPercent`, `gstInfo`, `reviewFlags`, `incompleteFields`, and `supplierDocuments` (`GET /api/products/LIL-SHV-01` verified live returning `price: 70, mrp: 70, b2cPrice: 70` only).

---

## 5. Detailed SKU Audit Spreadsheets

- [`PRODUCT_IMAGE_AUDIT.csv`](./PRODUCT_IMAGE_AUDIT.csv)
- [`PRODUCT_DESCRIPTION_AUDIT.csv`](./PRODUCT_DESCRIPTION_AUDIT.csv)
- [`PRODUCT_PRICING_AUDIT.csv`](./PRODUCT_PRICING_AUDIT.csv)
- [`LILIUM_PRICING_AUDIT.csv`](./LILIUM_PRICING_AUDIT.csv)
- [`SKU_VERIFICATION_REPORT.md`](./SKU_VERIFICATION_REPORT.md)
- [`IMAGE_CORRECTION_LOG.md`](./IMAGE_CORRECTION_LOG.md)
