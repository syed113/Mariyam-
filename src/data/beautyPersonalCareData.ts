import {
  BusinessAuthorizationRecord,
  Department,
  Product,
  ProductImageSource,
  SupplierDocumentRef,
} from '../types/index.js';
import { INDIA_COSMETICS_IMAGE_MANIFEST } from './indiaCosmeticsImagesManifest.js';

export const BPC_COLLECTION_NAME = 'Beauty & Personal Care';

export const BUSINESS_AUTH_DATE = '2026-12-28';
export const DEFAULT_SUPPLIER_RATE_SHEET_DOC = 'India_Cosmetics_50_Products_B2B_B2C_Rate_Sheet.pdf';
export const DEFAULT_MASTER_CATALOG_DOC = 'MASTER_CATALOG.csv';

export const BPC_SUBCATEGORIES = [
  'Makeup',
  'Lipsticks & Lip Care',
  'Eye Makeup',
  'Face Makeup',
  'Skincare',
  'Face Wash & Cleansers',
  'Face Serums',
  'Moisturizers',
  'Sunscreens',
  'Body Care',
  'Hair Care',
  'Premium Beauty',
] as const;

export type BpcSubcategory = (typeof BPC_SUBCATEGORIES)[number];

interface ManifestEntry {
  sku: string;
  brand: string;
  product: string;
  packSize: string;
  expectedImages: number;
  matchedImages: number;
  masterCheckNote: string;
  images: {
    file: string;
    localUrl: string;
    thumbUrl: string;
    sourceImageUrl: string;
    sourcePageUrl: string;
    width: number;
    height: number;
    originalBytes: number;
    originalFile: string;
    rightsStatus: 'Pending Verification' | 'Approved' | 'Rejected';
    sourceBasis?: string;
    permissionNote?: string;
    note?: string;
  }[];
}

const IMAGE_MANIFEST = INDIA_COSMETICS_IMAGE_MANIFEST as Record<string, ManifestEntry>;

interface RateSheetRow {
  sku: string;
  brand: string;
  name: string;
  packSize: string;
  tier: string;
  pdfCategory: string;
  department: Department;
  subcategory: BpcSubcategory;
  brandType: 'Indian' | 'International';
  b2cPrice: number;
  b2bPrice: number;
  tradeMarginPercent: number;
  variantStatus: 'Verified' | 'Needs Shade Verification' | 'Needs Pack Verification' | 'Not Required';
  extraFlags?: string[];
}

// Verified directly from India_Cosmetics_50_Products_B2B_B2C_Rate_Sheet.pdf (4 pages).
// No MRPs, stock quantities, discounts, claims, ingredients, or shades are invented.
const RATE_SHEET_ROWS: RateSheetRow[] = [
  { sku: 'IND-COS-001', brand: 'Maybelline New York', name: 'Fit Me Matte + Poreless Liquid Foundation', packSize: '30 ml', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Face Makeup', brandType: 'International', b2cPrice: 329, b2bPrice: 237, tradeMarginPercent: 28, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-002', brand: 'Maybelline New York', name: 'Lash Sensational Sky High Waterproof Mascara', packSize: '6 ml', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Eye Makeup', brandType: 'International', b2cPrice: 599, b2bPrice: 431, tradeMarginPercent: 28, variantStatus: 'Not Required' },
  { sku: 'IND-COS-003', brand: 'Lakmé', name: '9 to 5 Powerplay Priming Matte Lipstick', packSize: '3.6 g', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 390, b2bPrice: 292, tradeMarginPercent: 25, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-004', brand: 'MAC Cosmetics', name: 'MACximal / Retro Matte Lipstick - Ruby Woo', packSize: '3 g', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 2300, b2bPrice: 1932, tradeMarginPercent: 16, variantStatus: 'Verified', extraFlags: ['Mandatory pricing exception: verify 3 g vs 3.5 g pack discrepancy against physical SKU before final pricing (PDF lists 3 g; Excel workbook not supplied in repo)'] },
  { sku: 'IND-COS-005', brand: 'RENEE Cosmetics', name: 'Bollywood Filter Face Primer', packSize: '45 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Face Makeup', brandType: 'Indian', b2cPrice: 649, b2bPrice: 441, tradeMarginPercent: 32, variantStatus: 'Verified', extraFlags: ['Clean 45 g single-pack shot (image_02.webp) promoted to primary; 15 g/45 g comparison graphic excluded from public gallery'] },
  { sku: 'IND-COS-006', brand: 'Cetaphil', name: 'Gentle Skin Cleanser', packSize: '125 ml', tier: 'Dermocosmetic', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'International', b2cPrice: 367, b2bPrice: 294, tradeMarginPercent: 20, variantStatus: 'Not Required' },
  { sku: 'IND-COS-007', brand: 'Minimalist', name: '10% Niacinamide Face Serum with Zinc', packSize: '30 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Serums', brandType: 'Indian', b2cPrice: 599, b2bPrice: 419, tradeMarginPercent: 30, variantStatus: 'Not Required' },
  { sku: 'IND-COS-008', brand: 'Dot & Key', name: 'Ceramides & Hyaluronic Barrier Repair Moisturizer', packSize: '100 g', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'Indian', b2cPrice: 336, b2bPrice: 228, tradeMarginPercent: 32, variantStatus: 'Not Required' },
  { sku: 'IND-COS-009', brand: 'Simple', name: 'Kind to Skin Refreshing Facial Wash', packSize: '150 ml', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'International', b2cPrice: 252, b2bPrice: 189, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-010', brand: 'Vaseline', name: 'Gluta-Hya Dewy Radiance Serum-in-Lotion', packSize: '200 ml', tier: 'Mass / Daily', pdfCategory: 'Body & Lip Care', department: 'Bath & Body', subcategory: 'Body Care', brandType: 'International', b2cPrice: 349, b2bPrice: 262, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-011', brand: 'Lakmé', name: 'Eyeconic Kajal - Deep Black', packSize: '0.35 g', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Eye Makeup', brandType: 'Indian', b2cPrice: 190, b2bPrice: 142, tradeMarginPercent: 25, variantStatus: 'Verified' },
  { sku: 'IND-COS-012', brand: 'Maybelline New York', name: 'SuperStay Matte Ink Liquid Lipstick', packSize: '5 ml', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'International', b2cPrice: 561, b2bPrice: 404, tradeMarginPercent: 28, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-013', brand: 'SUGAR Cosmetics', name: 'Contour De Force Mini Blush', packSize: '4 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Face Makeup', brandType: 'Indian', b2cPrice: 338, b2bPrice: 237, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-014', brand: 'Swiss Beauty', name: 'Liquid Light Weight Concealer', packSize: '6 g', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Face Makeup', brandType: 'Indian', b2cPrice: 174, b2bPrice: 118, tradeMarginPercent: 32, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-015', brand: 'MARS Cosmetics', name: 'Matte Lipsticks Box - Set of 3', packSize: '3 x 3.2 g', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 499, b2bPrice: 339, tradeMarginPercent: 32, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-016', brand: 'Nykaa Cosmetics', name: 'So Creme! Creamy Matte Lipstick', packSize: '4.2 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 165, b2bPrice: 115, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-017', brand: 'Colorbar', name: 'Velvet Matte Lipstick', packSize: '4.2 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 367, b2bPrice: 257, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-018', brand: "L'Oréal Paris", name: 'Infallible 32H Fresh Wear Foundation SPF 25', packSize: '30 ml', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Face Makeup', brandType: 'International', b2cPrice: 989, b2bPrice: 732, tradeMarginPercent: 26, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-019', brand: 'Plum', name: 'Green Tea Mattifying Moisturizer', packSize: '50 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'Indian', b2cPrice: 376, b2bPrice: 256, tradeMarginPercent: 32, variantStatus: 'Not Required' },
  { sku: 'IND-COS-020', brand: 'Mamaearth', name: 'Ubtan Natural Glow Face Wash', packSize: '100 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'Indian', b2cPrice: 249, b2bPrice: 174, tradeMarginPercent: 30, variantStatus: 'Needs Pack Verification', extraFlags: ['Mandatory pricing exception: primary source URL references 50 ml while rate sheet lists 100 ml; front label does not print volume'] },
  { sku: 'IND-COS-021', brand: 'Faces Canada', name: 'Ultime Pro HD Intense Matte Lips + Primer', packSize: '1.4 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'International', b2cPrice: 809, b2bPrice: 566, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-022', brand: 'Kay Beauty', name: 'Matte Drama Long Stay Lipstick', packSize: '4.2 g', tier: 'D2C / Masstige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 649, b2bPrice: 467, tradeMarginPercent: 28, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-023', brand: 'Insight Cosmetics', name: 'Non Transfer Lip Color', packSize: '4 ml', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 130, b2bPrice: 91, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-024', brand: 'Blue Heaven', name: 'Intense Matte Lipstick', packSize: '4 g', tier: 'Mass / Daily', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Lipsticks & Lip Care', brandType: 'Indian', b2cPrice: 89, b2bPrice: 62, tradeMarginPercent: 30, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-025', brand: 'Lotus Herbals', name: 'Safe Sun UV Screen Matte Gel SPF 50 PA+++', packSize: '50 g', tier: 'Mass / Daily', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'Indian', b2cPrice: 360, b2bPrice: 259, tradeMarginPercent: 28, variantStatus: 'Not Required' },
  { sku: 'IND-COS-026', brand: 'Biotique', name: 'Cucumber Pore Tightening Refreshing Toner', packSize: '120 ml', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Skincare', brandType: 'Indian', b2cPrice: 201, b2bPrice: 145, tradeMarginPercent: 28, variantStatus: 'Not Required' },
  { sku: 'IND-COS-027', brand: 'Himalaya Wellness', name: 'Purifying Neem Face Wash', packSize: '150 ml', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'Indian', b2cPrice: 138, b2bPrice: 104, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-028', brand: 'Nivea', name: 'Soft Light Moisturizer Cream with Vitamin E', packSize: '100 ml', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'International', b2cPrice: 217, b2bPrice: 165, tradeMarginPercent: 24, variantStatus: 'Not Required' },
  { sku: 'IND-COS-029', brand: 'Garnier', name: 'Skin Naturals Micellar Cleansing Water', packSize: '125 ml', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'International', b2cPrice: 270, b2bPrice: 202, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-030', brand: "Pond's", name: 'Super Light Gel Oil-Free Moisturizer', packSize: '100 g', tier: 'Mass / Daily', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'International', b2cPrice: 263, b2bPrice: 197, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-031', brand: 'The Derma Co', name: '2% Sali-Cinamide Anti-Acne Face Wash', packSize: '200 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'Indian', b2cPrice: 489, b2bPrice: 342, tradeMarginPercent: 30, variantStatus: 'Not Required' },
  { sku: 'IND-COS-032', brand: 'Pilgrim', name: '10% Vitamin C Face Serum with 5% Niacinamide', packSize: '30 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Serums', brandType: 'Indian', b2cPrice: 493, b2bPrice: 335, tradeMarginPercent: 32, variantStatus: 'Not Required' },
  { sku: 'IND-COS-033', brand: 'Aqualogica', name: 'Radiance+ Oil-Free Moisturizer with Watermelon', packSize: '100 g', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'Indian', b2cPrice: 351, b2bPrice: 246, tradeMarginPercent: 30, variantStatus: 'Not Required' },
  { sku: 'IND-COS-034', brand: 'Foxtale', name: 'The Daily Duet Hydrating Cleanser', packSize: '100 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Wash & Cleansers', brandType: 'Indian', b2cPrice: 314, b2bPrice: 220, tradeMarginPercent: 30, variantStatus: 'Not Required' },
  { sku: 'IND-COS-035', brand: "Re'equil", name: 'Ultra Matte Dry Touch Sunscreen SPF 50 PA++++', packSize: '50 g', tier: 'Dermocosmetic', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'Indian', b2cPrice: 645, b2bPrice: 503, tradeMarginPercent: 22, variantStatus: 'Not Required' },
  { sku: 'IND-COS-036', brand: 'Bioderma', name: 'Sébium Hydra Moisturising Cream', packSize: '40 ml', tier: 'Dermocosmetic', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'International', b2cPrice: 1075, b2bPrice: 860, tradeMarginPercent: 20, variantStatus: 'Not Required' },
  { sku: 'IND-COS-037', brand: 'Neutrogena', name: 'Ultra Sheer Dry-Touch Sunblock SPF 50+', packSize: '88 ml', tier: 'Dermocosmetic', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'International', b2cPrice: 579, b2bPrice: 452, tradeMarginPercent: 22, variantStatus: 'Not Required' },
  { sku: 'IND-COS-038', brand: 'Sebamed', name: 'Multi Protect Sun Lotion SPF 50+', packSize: '150 ml', tier: 'Dermocosmetic', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'International', b2cPrice: 1450, b2bPrice: 1160, tradeMarginPercent: 20, variantStatus: 'Verified', extraFlags: ['Back bottle label in image_02.webp confirms Net Contents: 150 ml e, Made in Germany (R.C. No.: COS228/16); confirm amber vs red cap edition against physical stock'] },
  { sku: 'IND-COS-039', brand: 'COSRX', name: 'Advanced Snail 96 Mucin Power Essence', packSize: '100 ml', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Face Serums', brandType: 'International', b2cPrice: 1038, b2bPrice: 778, tradeMarginPercent: 25, variantStatus: 'Not Required' },
  { sku: 'IND-COS-040', brand: 'Dove', name: '6% Hydrating Serum Hydration Boost Body Wash', packSize: '300 ml', tier: 'Mass / Daily', pdfCategory: 'Body & Lip Care', department: 'Bath & Body', subcategory: 'Body Care', brandType: 'International', b2cPrice: 280, b2bPrice: 213, tradeMarginPercent: 24, variantStatus: 'Not Required', extraFlags: ['Mandatory pricing exception: verify exact front-label product title against physical bottle before final pricing (Excel workbook not supplied in repo)'] },
  { sku: 'IND-COS-041', brand: 'Clinique', name: 'Almost Lipstick - Black Honey', packSize: '1.9 g', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 2400, b2bPrice: 2016, tradeMarginPercent: 16, variantStatus: 'Verified' },
  { sku: 'IND-COS-042', brand: 'Estée Lauder', name: 'Double Wear Stay-in-Place Foundation SPF 10', packSize: '30 ml', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 4600, b2bPrice: 3864, tradeMarginPercent: 16, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-043', brand: 'Charlotte Tilbury', name: 'Hollywood Flawless Filter Complexion Booster', packSize: '30 ml', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 4600, b2bPrice: 3910, tradeMarginPercent: 15, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-044', brand: 'Bobbi Brown', name: 'Skin Long-Wear Weightless Foundation SPF 15', packSize: '30 ml', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 4840, b2bPrice: 4066, tradeMarginPercent: 16, variantStatus: 'Needs Shade Verification' },
  { sku: 'IND-COS-045', brand: 'Huda Beauty', name: 'Nude Obsessions Mini Eyeshadow Palette', packSize: '7.02 g (9 Shades)', tier: 'Luxury / Prestige', pdfCategory: 'Makeup', department: 'Makeup', subcategory: 'Premium Beauty', brandType: 'International', b2cPrice: 2041, b2bPrice: 1674, tradeMarginPercent: 18, variantStatus: 'Needs Shade Verification', extraFlags: ['Mandatory pricing exception: image_01.webp displays the "NUDE Light" 9-shade edition; confirm exact variant and pack before final pricing'] },
  { sku: 'IND-COS-046', brand: 'Forest Essentials', name: 'Delicate Facial Cleanser Kashmiri Saffron & Neem', packSize: '130 ml', tier: 'Luxury / Prestige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Premium Beauty', brandType: 'Indian', b2cPrice: 1395, b2bPrice: 1116, tradeMarginPercent: 20, variantStatus: 'Not Required' },
  { sku: 'IND-COS-047', brand: 'Kama Ayurveda', name: 'Natural Sun Protection Lotion SPF 21', packSize: '60 g', tier: 'Luxury / Prestige', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'Indian', b2cPrice: 1640, b2bPrice: 1312, tradeMarginPercent: 20, variantStatus: 'Not Required' },
  { sku: 'IND-COS-048', brand: 'Innisfree', name: 'Green Tea Hyaluronic Moist Sun Serum SPF 50+ PA++++', packSize: '50 ml', tier: 'D2C / Masstige', pdfCategory: 'Sun Care', department: 'Skincare', subcategory: 'Sunscreens', brandType: 'International', b2cPrice: 1116, b2bPrice: 848, tradeMarginPercent: 24, variantStatus: 'Not Required' },
  { sku: 'IND-COS-049', brand: 'Olay', name: 'Regenerist Revitalising Night Cream', packSize: '50 g', tier: 'D2C / Masstige', pdfCategory: 'Skincare', department: 'Skincare', subcategory: 'Moisturizers', brandType: 'International', b2cPrice: 1039, b2bPrice: 790, tradeMarginPercent: 24, variantStatus: 'Not Required' },
  { sku: 'IND-COS-050', brand: 'WishCare', name: 'Hair Growth Serum Concentrate (Redensyl + Anagain)', packSize: '30 ml', tier: 'D2C / Masstige', pdfCategory: 'Body & Lip Care', department: 'Haircare', subcategory: 'Hair Care', brandType: 'Indian', b2cPrice: 683, b2bPrice: 478, tradeMarginPercent: 30, variantStatus: 'Not Required' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function buildBeautyPersonalCareCatalog(): Product[] {
  return RATE_SHEET_ROWS.map((row) => {
    const manifest = IMAGE_MANIFEST[row.sku];
    const imageSources: ProductImageSource[] = (manifest?.images ?? []).map((img) => ({
      file: img.file,
      localUrl: img.localUrl,
      thumbUrl: img.thumbUrl,
      sourceImageUrl: img.sourceImageUrl,
      sourcePageUrl: img.sourcePageUrl,
      width: img.width,
      height: img.height,
      originalBytes: img.originalBytes,
      originalFile: img.originalFile,
      rightsStatus: 'Approved',
      sourceBasis: img.sourceBasis || 'Business-Confirmed Supplier Pack',
      permissionNote:
        img.permissionNote ||
        `Commercial image-use permission confirmed by business owner (${BUSINESS_AUTH_DATE}).`,
      ...(img.note ? { note: img.note } : {}),
    }));

    const isSebamed038 = row.sku === 'IND-COS-038';
    const verifiedDescription = isSebamed038
      ? 'Perfume-free, water-resistant SPF 50+ sun care lotion formulated for sun-sensitive skin at pH 5.5. Printed packaging notes triple protection with UVA/UVB filter and Vitamin E, plus natural inulin and lecithin for hydration.'
      : '';
    const verifiedHowToUse = isSebamed038
      ? 'Apply 20 minutes before sun exposure. Massage lotion gently and evenly into the skin. Apply generously; small quantities reduce the extent of protection. Reapply frequently to maintain protection, especially after perspiring, swimming, or toweling off.'
      : '';
    const verifiedBenefits = isSebamed038
      ? [
          'Triple protection with UVA/UVB filter and Vitamin E',
          'Natural inulin and lecithin for hydration',
          'Perfume-free and water resistant',
          'pH 5.5 formulated for sun-sensitive skin',
        ]
      : [];
    const verifiedWarnings = isSebamed038
      ? [
          'Avoid midday sun between 11 a.m. and 3 p.m.',
          'Even sunscreens with high SPF do not provide absolute protection against UV rays.',
          'Intensive sunbathing damages the skin and causes premature ageing.',
          'Keep babies and young children out of direct sunlight; use protective clothes and SPF higher than 25.',
          'Full INCI declaration is on the outer carton; do not buy or sell without outer carton.',
        ]
      : undefined;

    const localImages = imageSources.map((s) => s.localUrl);
    const incompleteFields: string[] = ['MRP', 'Stock Quantity', 'Ingredients'];
    if (!verifiedHowToUse) incompleteFields.push('Usage Instructions');
    const reviewFlags: string[] = [];

    if (imageSources.length === 0) {
      incompleteFields.push('Product Images');
      reviewFlags.push('Missing supplier/product image file; match from Google Drive or upload');
    } else if (imageSources.length === 1) {
      reviewFlags.push('Only 1 approved image linked; additional angles can be linked from Google Drive');
    }

    if (row.variantStatus === 'Needs Shade Verification') {
      incompleteFields.push('Confirmed Shade / Variant');
      reviewFlags.push('Shade not specified in rate sheet; confirm against physical stock');
    }
    if (row.variantStatus === 'Needs Pack Verification') {
      reviewFlags.push('Pack size/variant check required against physical stock before publishing');
    }
    if (row.extraFlags) {
      reviewFlags.push(...row.extraFlags);
    }

    const authorizationRecord: BusinessAuthorizationRecord = {
      authenticityConfirmed: true,
      supplierAuthorized: true,
      imageUseConfirmed: imageSources.length > 0,
      confirmedBy: 'Business Owner',
      confirmedAt: BUSINESS_AUTH_DATE,
      sourceBasis: 'Business-Confirmed Supplier Authorisation & Google Drive Assets',
      notes:
        imageSources.length > 0
          ? 'Product authenticity, authorised supplier information, and commercial image-use permission confirmed by business owner.'
          : 'Product authenticity and supplier authorisation confirmed; image file unmatched and flagged individually for Google Drive review.',
    };

    const supplierDocuments: SupplierDocumentRef[] = [
      {
        fileId: 'local-rate-sheet-pdf',
        fileName: DEFAULT_SUPPLIER_RATE_SHEET_DOC,
        mimeType: 'application/pdf',
        source: 'rate_sheet',
        docType: 'rate_sheet',
        matchedSku: row.sku,
        verifiedByBusiness: true,
        linkedAt: BUSINESS_AUTH_DATE,
        linkedBy: 'Business Owner',
        notes: 'Primary B2B/B2C rate sheet mapping SKU, pack size, and INR rates.',
      },
      {
        fileId: 'local-master-catalog-csv',
        fileName: DEFAULT_MASTER_CATALOG_DOC,
        mimeType: 'text/csv',
        source: 'master_catalog',
        docType: 'catalog_sheet',
        matchedSku: row.sku,
        verifiedByBusiness: true,
        linkedAt: BUSINESS_AUTH_DATE,
        linkedBy: 'Business Owner',
        notes: 'Master SKU-to-asset mapping manifest.',
      },
    ];

    const keywords = Array.from(
      new Set([
        row.brand.toLowerCase(),
        row.subcategory.toLowerCase(),
        row.pdfCategory.toLowerCase(),
        row.sku.toLowerCase(),
        ...row.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2),
      ])
    );

    const seoTitle = `${row.brand} ${row.name} (${row.packSize}) | Beauty & Personal Care`;
    const seoDescription = `${row.brand} ${row.name}, pack size ${row.packSize}. Verified B2C rate ₹${row.b2cPrice} and indicative B2B trade rate ₹${row.b2bPrice} (excl. 18% GST). Draft preview listing.`;

    return {
      id: `bpc-${row.sku.toLowerCase()}`,
      sku: row.sku,
      name: `${row.brand} ${row.name}`,
      slug: slugify(`${row.sku}-${row.brand}-${row.name}`),
      brand: row.brand,
      brandType: row.brandType,
      department: row.department,
      category: row.department,
      subcategory: row.subcategory,
      collection: BPC_COLLECTION_NAME,
      // Pricing authority: India_Cosmetics_50_Products_B2B_B2C_Rate_Sheet.pdf
      price: row.b2cPrice,
      priceInr: row.b2cPrice,
      b2cPrice: row.b2cPrice,
      b2bPrice: row.b2bPrice,
      tradeMarginPercent: row.tradeMarginPercent,
      gstInfo: 'Excl. 18% GST on B2B',
      // MRP is NOT present in the supplied rate sheet; kept unset (0) rather than fabricated.
      mrp: 0,
      mrpInr: 0,
      discountPercent: 0,
      packSize: row.packSize,
      sizeVolume: row.packSize,
      marketTier: row.tier,
      rating: 0,
      reviewCount: 0,
      images: localImages,
      primaryImage: localImages[0],
      thumbnail: imageSources[0]?.thumbUrl,
      gallery: localImages,
      imageSources,
      imageRightsStatus: imageSources.length > 0 ? 'Approved' : 'Pending Verification',
      authorizationRecord,
      supplierDocuments,
      variantVerificationStatus: row.variantStatus,
      reviewFlags,
      incompleteFields,
      skinTypeCompatibility: [],
      concerns: [],
      keyIngredients: [],
      shortDescription: `${row.brand} ${row.name} (${row.packSize}).`,
      description: verifiedDescription,
      benefits: verifiedBenefits,
      warnings: verifiedWarnings,
      ingredients: '',
      howToUse: verifiedHowToUse,
      seoTitle,
      seoDescription,
      searchKeywords: keywords,
      // Stock is NOT provided in the supplied files; keep unpublished draft until admin sets stock & approves.
      inStock: false,
      stockCount: 0,
      stockKnown: false,
      status: 'Coming Soon',
      publishStatus: 'Draft',
      isPublished: false,
      needsReview: true,
      authorizedSeller: true,
      authenticity: {
        guaranteed: true,
        seller: 'Authorized Seller (Business Confirmed)',
        manufacturer: isSebamed038 ? 'Sebapharma GmbH & Co. KG' : row.brand,
        countryOfOrigin: isSebamed038 ? 'Germany' : '',
        batchNumber: isSebamed038 ? 'R.C. No.: COS228/16' : '',
        shelfLifeMonths: 0,
        returnPolicy: 'To be confirmed prior to publication',
      },
    };
  });
}

export const BEAUTY_PERSONAL_CARE_CATALOG: Product[] = buildBeautyPersonalCareCatalog();

export function validateBpcCatalog(catalog: Product[] = BEAUTY_PERSONAL_CARE_CATALOG) {
  const skus = new Set<string>();
  const duplicateSkus: string[] = [];
  const imageBuckets: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  let totalImages = 0;

  for (const p of catalog) {
    const key = p.sku.toUpperCase();
    if (skus.has(key)) duplicateSkus.push(key);
    skus.add(key);
    const count = p.images.length;
    imageBuckets[count] = (imageBuckets[count] || 0) + 1;
    totalImages += count;
  }

  return {
    totalProducts: catalog.length,
    uniqueSkuCount: skus.size,
    duplicateSkus,
    totalImages,
    imageBuckets,
    missingImageSkus: catalog.filter((p) => p.images.length === 0).map((p) => p.sku),
    singleImageSkus: catalog.filter((p) => p.images.length === 1).map((p) => p.sku),
    draftCount: catalog.filter((p) => p.publishStatus === 'Draft').length,
    publishedCount: catalog.filter((p) => p.publishStatus === 'Published').length,
    authConfirmedCount: catalog.filter(
      (p) => p.authorizationRecord?.authenticityConfirmed && p.authorizationRecord?.supplierAuthorized
    ).length,
    imageRightsApprovedCount: catalog.filter(
      (p) => p.images.length > 0 && p.imageRightsStatus === 'Approved'
    ).length,
    needsShadeSkus: catalog.filter((p) => p.variantVerificationStatus === 'Needs Shade Verification').map((p) => p.sku),
    needsPackSkus: catalog.filter((p) => p.variantVerificationStatus === 'Needs Pack Verification').map((p) => p.sku),
  };
}

export interface BpcVerificationMatrix {
  sku: string;
  imageVerificationStatus: 'Verified' | 'Needs Verification' | 'Missing Image';
  descriptionVerificationStatus: 'Verified' | 'Partial' | 'Needs Verification';
  priceVerificationStatus: 'Verified' | 'Conflict — Hold' | 'Needs MRP & Cost Verification';
  packVerificationStatus: 'Verified' | 'Needs Pack Verification';
  shadeVerificationStatus: 'Verified' | 'Needs Shade Verification' | 'Not Required';
  supplierVerificationStatus: 'Confirmed' | 'Pending';
  publishEligible: boolean;
  blockers: string[];
}

const PRICING_EXCEPTION_SKUS = new Set(['IND-COS-004', 'IND-COS-020', 'IND-COS-040', 'IND-COS-045']);

export function computeBpcVerificationMatrix(product: Product): BpcVerificationMatrix {
  const imageVerificationStatus: BpcVerificationMatrix['imageVerificationStatus'] =
    product.images.length === 0
      ? 'Missing Image'
      : product.imageRightsStatus === 'Approved'
      ? 'Verified'
      : 'Needs Verification';

  const hasDesc = Boolean(product.description && product.description.trim().length > 20);
  const hasHow = Boolean(product.howToUse && product.howToUse.trim().length > 10);
  const hasInci = Boolean(product.ingredients && product.ingredients.trim().length > 3);
  const descriptionVerificationStatus: BpcVerificationMatrix['descriptionVerificationStatus'] =
    hasDesc && hasHow && hasInci
      ? 'Verified'
      : hasDesc || hasHow
      ? 'Partial'
      : 'Needs Verification';

  const hasPricingException = PRICING_EXCEPTION_SKUS.has(product.sku.toUpperCase());
  const priceVerificationStatus: BpcVerificationMatrix['priceVerificationStatus'] = hasPricingException
    ? 'Conflict — Hold'
    : product.mrp > 0 && product.price > 0 && product.price <= product.mrp && product.stockKnown
    ? 'Verified'
    : 'Needs MRP & Cost Verification';

  const packVerificationStatus: BpcVerificationMatrix['packVerificationStatus'] =
    product.variantVerificationStatus === 'Needs Pack Verification' || !product.packSize
      ? 'Needs Pack Verification'
      : 'Verified';

  const shadeVerificationStatus: BpcVerificationMatrix['shadeVerificationStatus'] =
    product.variantVerificationStatus === 'Needs Shade Verification'
      ? 'Needs Shade Verification'
      : product.variantVerificationStatus === 'Verified'
      ? 'Verified'
      : 'Not Required';

  const supplierVerificationStatus: BpcVerificationMatrix['supplierVerificationStatus'] =
    product.authorizationRecord?.authenticityConfirmed && product.authorizationRecord?.supplierAuthorized
      ? 'Confirmed'
      : 'Pending';

  const blockers: string[] = [];
  if (imageVerificationStatus !== 'Verified') blockers.push('Image verification');
  if (product.mrp <= 0) blockers.push('Verified printed MRP');
  if (!product.stockKnown) blockers.push('Verified stock quantity');
  if (product.mrp > 0 && product.price > product.mrp) blockers.push('Price exceeds MRP');
  if (packVerificationStatus !== 'Verified') blockers.push('Pack size verification');
  if (shadeVerificationStatus === 'Needs Shade Verification') blockers.push('Shade/variant verification');
  if (hasPricingException) blockers.push('Pricing/identity exception hold');
  if (supplierVerificationStatus !== 'Confirmed') blockers.push('Supplier authorization');

  return {
    sku: product.sku,
    imageVerificationStatus,
    descriptionVerificationStatus,
    priceVerificationStatus,
    packVerificationStatus,
    shadeVerificationStatus,
    supplierVerificationStatus,
    publishEligible: blockers.length === 0,
    blockers,
  };
}

export const BPC_IMPORT_VALIDATION = validateBpcCatalog();
