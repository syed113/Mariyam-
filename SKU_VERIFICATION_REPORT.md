# Master SKU Verification Report — Mariyam Maquillage

**Final Status: BLOCKED — VERIFICATION REQUIRED**

> **Missing Source File Notice:** `Mariyam_Maquillage_India_Pricing_Rate_Sheet_Dec_2026.xlsx` was **not found** in the repository, Git history, or uploads directory. No observed market prices, verified printed MRPs, proposed site prices, or target-margin max buy costs have been fabricated. All pricing references below are extracted strictly from `public/assets/aistudio/India_Cosmetics_50_Products_B2B_B2C_Rate_Sheet_69440d98.pdf` and `MASTER_CATALOG_6ee5a465.csv`.

## Summary Metrics
1. **Total products inspected**: **50** BPC SKUs (plus 540 main catalog records; **440 remain Quarantined Synthetic**)
2. **Active BPC images verified on disk**: **79** active WebP gallery files across **47** SKUs (**0 MD5 binary duplicates across BPC SKUs**; 1 quarantined comparison image preserved on disk for IND-COS-005)
3. **Images still requiring upload/verification**: **3** missing-image SKUs (**IND-COS-002**, **IND-COS-006**, **IND-COS-041**) + **17** unresolved shade-variant checks + **1** pack check (**IND-COS-020**)
4. **Descriptions verified from packaging**: **1** (**IND-COS-038** — Sebamed Multi Protect Sun Lotion SPF 50+, Germany); **49** awaiting verified description/howToUse; **50** awaiting full INCI declaration from outer carton
5. **Pricing corrections completed**: MRP-ceiling guard added (`price > mrp` rejected with HTTP `400`); exact discount % computed when MRP is supplied; mandatory exception holds flagged on **IND-COS-004**, **IND-COS-020**, **IND-COS-040**, **IND-COS-045**
6. **Pricing conflicts / gaps remaining**: **50/50** missing verified printed MRP & physical stock; **4** mandatory exception holds; missing Excel workbook
7. **Duplicate images removed / quarantined**: **0** BPC duplicates (clean); **IND-COS-005** comparison graphic excluded from public gallery; Lilium catalogue thumbnail duplicates documented in `IMAGE_CORRECTION_LOG.md`
8. **Layout problems corrected**: **7** `object-fit: cover` → `contain` fixes on product pack photography (Checkout, Account, PDP, QuickView, Lilium modal, Routine Builder, Content Hub) + mobile 320px ProductCard badge constraint + mobile chatbot pill overlap fix
9. **Tests passed**: See `npm run validate:catalogue` & `npm run test:catalogue` (plus existing `test`, `test:security`, `test:db`, `vitest`, `build`)
10. **Products remaining in Draft**: **50 / 50** (0 eligible for publication until verified data is supplied)

## Complete 50-SKU Verification Matrix

| SKU | Brand | Product Name | Pack | PDF B2C | MRP | Imgs | Image Status | Desc Status | Price Status | Pack Status | Shade Status | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| IND-COS-001 | Maybelline New York | Maybelline New York Fit Me Matte + Poreless Liquid Foundation | 30 ml | ₹329 | UNVERIFIED | 3 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-002 | Maybelline New York | Maybelline New York Lash Sensational Sky High Waterproof Mascara | 6 ml | ₹599 | UNVERIFIED | 0 | Missing Image | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-003 | Lakmé | Lakmé 9 to 5 Powerplay Priming Matte Lipstick | 3.6 g | ₹390 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-004 | MAC Cosmetics | MAC Cosmetics MACximal / Retro Matte Lipstick - Ruby Woo | 3 g | ₹2300 | UNVERIFIED | 1 | Verified | Needs Verification | Conflict — Hold | Verified | Verified | Draft |
| IND-COS-005 | RENEE Cosmetics | RENEE Cosmetics Bollywood Filter Face Primer | 45 g | ₹649 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Verified | Draft |
| IND-COS-006 | Cetaphil | Cetaphil Gentle Skin Cleanser | 125 ml | ₹367 | UNVERIFIED | 0 | Missing Image | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-007 | Minimalist | Minimalist 10% Niacinamide Face Serum with Zinc | 30 ml | ₹599 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-008 | Dot & Key | Dot & Key Ceramides & Hyaluronic Barrier Repair Moisturizer | 100 g | ₹336 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-009 | Simple | Simple Kind to Skin Refreshing Facial Wash | 150 ml | ₹252 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-010 | Vaseline | Vaseline Gluta-Hya Dewy Radiance Serum-in-Lotion | 200 ml | ₹349 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-011 | Lakmé | Lakmé Eyeconic Kajal - Deep Black | 0.35 g | ₹190 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Verified | Draft |
| IND-COS-012 | Maybelline New York | Maybelline New York SuperStay Matte Ink Liquid Lipstick | 5 ml | ₹561 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-013 | SUGAR Cosmetics | SUGAR Cosmetics Contour De Force Mini Blush | 4 g | ₹338 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-014 | Swiss Beauty | Swiss Beauty Liquid Light Weight Concealer | 6 g | ₹174 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-015 | MARS Cosmetics | MARS Cosmetics Matte Lipsticks Box - Set of 3 | 3 x 3.2 g | ₹499 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-016 | Nykaa Cosmetics | Nykaa Cosmetics So Creme! Creamy Matte Lipstick | 4.2 g | ₹165 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-017 | Colorbar | Colorbar Velvet Matte Lipstick | 4.2 g | ₹367 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-018 | L'Oréal Paris | L'Oréal Paris Infallible 32H Fresh Wear Foundation SPF 25 | 30 ml | ₹989 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-019 | Plum | Plum Green Tea Mattifying Moisturizer | 50 ml | ₹376 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-020 | Mamaearth | Mamaearth Ubtan Natural Glow Face Wash | 100 ml | ₹249 | UNVERIFIED | 2 | Verified | Needs Verification | Conflict — Hold | Needs Pack Verification | Not Required | Draft |
| IND-COS-021 | Faces Canada | Faces Canada Ultime Pro HD Intense Matte Lips + Primer | 1.4 g | ₹809 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-022 | Kay Beauty | Kay Beauty Matte Drama Long Stay Lipstick | 4.2 g | ₹649 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-023 | Insight Cosmetics | Insight Cosmetics Non Transfer Lip Color | 4 ml | ₹130 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-024 | Blue Heaven | Blue Heaven Intense Matte Lipstick | 4 g | ₹89 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-025 | Lotus Herbals | Lotus Herbals Safe Sun UV Screen Matte Gel SPF 50 PA+++ | 50 g | ₹360 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-026 | Biotique | Biotique Cucumber Pore Tightening Refreshing Toner | 120 ml | ₹201 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-027 | Himalaya Wellness | Himalaya Wellness Purifying Neem Face Wash | 150 ml | ₹138 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-028 | Nivea | Nivea Soft Light Moisturizer Cream with Vitamin E | 100 ml | ₹217 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-029 | Garnier | Garnier Skin Naturals Micellar Cleansing Water | 125 ml | ₹270 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-030 | Pond's | Pond's Super Light Gel Oil-Free Moisturizer | 100 g | ₹263 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-031 | The Derma Co | The Derma Co 2% Sali-Cinamide Anti-Acne Face Wash | 200 ml | ₹489 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-032 | Pilgrim | Pilgrim 10% Vitamin C Face Serum with 5% Niacinamide | 30 ml | ₹493 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-033 | Aqualogica | Aqualogica Radiance+ Oil-Free Moisturizer with Watermelon | 100 g | ₹351 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-034 | Foxtale | Foxtale The Daily Duet Hydrating Cleanser | 100 ml | ₹314 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-035 | Re'equil | Re'equil Ultra Matte Dry Touch Sunscreen SPF 50 PA++++ | 50 g | ₹645 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-036 | Bioderma | Bioderma Sébium Hydra Moisturising Cream | 40 ml | ₹1075 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-037 | Neutrogena | Neutrogena Ultra Sheer Dry-Touch Sunblock SPF 50+ | 88 ml | ₹579 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-038 | Sebamed | Sebamed Multi Protect Sun Lotion SPF 50+ | 150 ml | ₹1450 | UNVERIFIED | 2 | Verified | Partial | Needs MRP & Cost Verification | Verified | Verified | Draft |
| IND-COS-039 | COSRX | COSRX Advanced Snail 96 Mucin Power Essence | 100 ml | ₹1038 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-040 | Dove | Dove 6% Hydrating Serum Hydration Boost Body Wash | 300 ml | ₹280 | UNVERIFIED | 1 | Verified | Needs Verification | Conflict — Hold | Verified | Not Required | Draft |
| IND-COS-041 | Clinique | Clinique Almost Lipstick - Black Honey | 1.9 g | ₹2400 | UNVERIFIED | 0 | Missing Image | Needs Verification | Needs MRP & Cost Verification | Verified | Verified | Draft |
| IND-COS-042 | Estée Lauder | Estée Lauder Double Wear Stay-in-Place Foundation SPF 10 | 30 ml | ₹4600 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-043 | Charlotte Tilbury | Charlotte Tilbury Hollywood Flawless Filter Complexion Booster | 30 ml | ₹4600 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-044 | Bobbi Brown | Bobbi Brown Skin Long-Wear Weightless Foundation SPF 15 | 30 ml | ₹4840 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Needs Shade Verification | Draft |
| IND-COS-045 | Huda Beauty | Huda Beauty Nude Obsessions Mini Eyeshadow Palette | 7.02 g (9 Shades) | ₹2041 | UNVERIFIED | 2 | Verified | Needs Verification | Conflict — Hold | Verified | Needs Shade Verification | Draft |
| IND-COS-046 | Forest Essentials | Forest Essentials Delicate Facial Cleanser Kashmiri Saffron & Neem | 130 ml | ₹1395 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-047 | Kama Ayurveda | Kama Ayurveda Natural Sun Protection Lotion SPF 21 | 60 g | ₹1640 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-048 | Innisfree | Innisfree Green Tea Hyaluronic Moist Sun Serum SPF 50+ PA++++ | 50 ml | ₹1116 | UNVERIFIED | 1 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-049 | Olay | Olay Regenerist Revitalising Night Cream | 50 g | ₹1039 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
| IND-COS-050 | WishCare | WishCare Hair Growth Serum Concentrate (Redensyl + Anagain) | 30 ml | ₹683 | UNVERIFIED | 2 | Verified | Needs Verification | Needs MRP & Cost Verification | Verified | Not Required | Draft |
