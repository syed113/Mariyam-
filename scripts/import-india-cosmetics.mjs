import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ASSETS_DIR = path.resolve('public/assets/aistudio');
const OUT_BASE = path.resolve('public/images/products/beauty-personal-care');
const MANIFEST_OUT = path.resolve('src/data/indiaCosmeticsImages.json');

// Visually verified overrides for CDN URLs that omit brand/product slugs
const EXPLICIT_SOURCE_MAP = {
  'sources_0d5bfb39.csv': 'IND-COS-008', // Dot & Key Ceramides & Hyaluronic Barrier Repair Moisturizer
  'sources_5522c47d.csv': 'IND-COS-012', // Maybelline New York SuperStay Matte Ink Liquid Lipstick
  'sources_b5e1efb9.csv': 'IND-COS-003', // Lakmé 9 to 5 Powerplay Priming Matte Lipstick
  'sources_bba9eaad.csv': 'IND-COS-021', // Faces Canada Ultime Pro HD Intense Matte Lips + Primer
  'sources_16f42fb8.csv': 'IND-COS-042', // Estée Lauder Double Wear Stay-in-Place Foundation SPF 10
  'sources_36aeb945.csv': 'IND-COS-044', // Bobbi Brown Skin Long-Wear Weightless Foundation SPF 15
  'sources_872871a8.csv': 'IND-COS-031', // The Derma Co 2% Sali-Cinamide Anti-Acne Face Wash
  'sources_c8e5f798.csv': 'IND-COS-007', // Minimalist 10% Niacinamide Face Serum with Zinc
};

// Preferred primary hero images selected by the owner (promoted to image_01.webp / thumb_01.webp)
const PREFERRED_PRIMARY_SKUS = new Set([
  'IND-COS-005', // RENEE Bollywood Filter (15g & 45g comparison shot)
  'IND-COS-012', // Maybelline SuperStay Matte Ink
  'IND-COS-018', // L'Oréal Paris Infallible 32H Fresh Wear Foundation
  'IND-COS-019', // Plum Green Tea Mattifying Moisturizer
  'IND-COS-020', // Mamaearth Ubtan Natural Glow Face Wash
  'IND-COS-022', // Kay Beauty Matte Drama Long Stay Lipstick (arm swatches)
  'IND-COS-023', // Insight Non Transfer Lip Color
  'IND-COS-024', // Blue Heaven Intense Matte Lipstick
  'IND-COS-025', // Lotus Herbals Safe Sun UV Screen Matte Gel SPF 50
  'IND-COS-026', // Biotique Cucumber Pore Tightening Toner
  'IND-COS-027', // Himalaya Purifying Neem Face Wash
  'IND-COS-028', // Nivea Soft Light Moisturizer Cream
  'IND-COS-029', // Garnier Skin Naturals Micellar Cleansing Water
  'IND-COS-032', // Pilgrim 10% Vitamin C Face Serum
  'IND-COS-035', // Re'equil Ultra Matte Dry Touch Sunscreen SPF 50
  'IND-COS-039', // COSRX Advanced Snail 96 Mucin Power Essence
  'IND-COS-045', // Huda Beauty Nude Obsessions Light Mini Palette
  'IND-COS-047', // Kama Ayurveda Natural Sun Protection Lotion SPF 21
]);

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === ',' && !inQ) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const files = fs.readdirSync(ASSETS_DIR);
const masterFile = files.find((f) => f.startsWith('MASTER_CATALOG_') && f.endsWith('.csv'));
if (!masterFile) {
  throw new Error('MASTER_CATALOG_*.csv not found in public/assets/aistudio/');
}

const masterLines = fs
  .readFileSync(path.join(ASSETS_DIR, masterFile), 'utf8')
  .replace(/^\uFEFF/, '')
  .trim()
  .split(/\r?\n/);

const skus = masterLines.slice(1).map((l) => {
  const [sku, brand, product, packSize, imgCount, folder, check] = parseCsvLine(l);
  return {
    sku: sku.trim(),
    brand: brand.trim(),
    product: product.trim(),
    packSize: packSize.trim(),
    expectedImages: Number(imgCount),
    originalFolder: folder.trim(),
    check: (check || '').trim(),
  };
});

if (skus.length !== 50) {
  throw new Error(`Expected 50 SKUs in MASTER_CATALOG, got ${skus.length}`);
}

const imgFiles = files.filter((f) => f.startsWith('image_')).sort();
const imgInfo = imgFiles.map((f) => {
  const full = path.join(ASSETS_DIR, f);
  const bytes = fs.statSync(full).size;
  const prefix = f.match(/^(image_\d+)/)[1];
  const dim = execFileSync('identify', ['-format', '%w %h', `${full}[0]`], { encoding: 'utf8' })
    .trim()
    .split(/\s+/)
    .map(Number);
  return { f, full, prefix, bytes, width: dim[0], height: dim[1] };
});

const sourceFiles = files.filter((f) => f.startsWith('sources_') && f.endsWith('.csv')).sort();
const stop = new Set([
  'with', 'and', 'for', 'the', 'of', 'in', 'to', 'by', 'a', 'an', 'ml', 'g', 'gm',
  'spf', 'pa', 'set', 'mini', 'new', 'york', 'cosmetics', 'face', 'skin', 'lip',
  'matte', 'liquid', 'cream', 'gel', 'wash', 'serum', 'moisturizer', 'sunscreen',
  'foundation', 'lipstick', 'primer', 'cleanser',
]);

const skuToSources = new Map();
const usedFiles = new Set();

for (const sf of sourceFiles) {
  const lines = fs
    .readFileSync(path.join(ASSETS_DIR, sf), 'utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean);

  if (lines.length === 0) continue;

  const rows = lines.map((l) => {
    const [file, imageSourceUrl, sourcePageUrl, width, height, bytes] = parseCsvLine(l);
    return {
      file: file.trim(),
      imageSourceUrl: imageSourceUrl.trim(),
      sourcePageUrl: sourcePageUrl.trim(),
      width: Number(width),
      height: Number(height),
      bytes: Number(bytes),
    };
  });

  let assignedSku = EXPLICIT_SOURCE_MAP[sf];
  if (!assignedSku) {
    const blob = norm(rows.map((r) => `${r.imageSourceUrl} ${r.sourcePageUrl}`).join(' '));
    const scored = skus
      .filter((k) => k.expectedImages === rows.length && !skuToSources.has(k.sku))
      .map((k) => {
        const brandWords = norm(k.brand).split(/\s+/).filter((w) => w.length >= 2);
        const prodWords = norm(k.product).split(/\s+/).filter((w) => w.length >= 3 && !stop.has(w));
        let score = 0;
        for (const w of brandWords) if (blob.includes(w)) score += 10;
        for (const w of prodWords) if (blob.includes(w)) score += 3;
        return { sku: k.sku, score };
      })
      .sort((a, b) => b.score - a.score);

    if (!scored.length || scored[0].score < 6) {
      throw new Error(`Could not auto-match ${sf} (top score: ${scored[0]?.score ?? 0})`);
    }
    if (scored[1] && scored[1].score === scored[0].score) {
      throw new Error(`Tie auto-matching ${sf}: ${scored[0].sku} vs ${scored[1].sku}`);
    }
    assignedSku = scored[0].sku;
  }

  if (skuToSources.has(assignedSku)) {
    throw new Error(`Duplicate SKU assignment: ${assignedSku} from ${sf}`);
  }

  const matchedRows = rows.map((r) => {
    const rPrefix = r.file.match(/^(image_\d+)/)[1];
    const cands = imgInfo.filter(
      (im) =>
        !usedFiles.has(im.f) &&
        im.bytes === r.bytes &&
        im.prefix === rPrefix &&
        im.width === r.width &&
        im.height === r.height
    );
    if (cands.length !== 1) {
      throw new Error(`Failed unique image match for ${assignedSku} ${r.file} (found ${cands.length})`);
    }
    usedFiles.add(cands[0].f);
    return { ...r, sourceAssetFile: cands[0].f, sourceAssetPath: cands[0].full };
  });

  skuToSources.set(assignedSku, { sf, rows: matchedRows });
}

if (usedFiles.size !== 80) {
  throw new Error(`Expected 80 uniquely matched images, got ${usedFiles.size}`);
}

const dryRun = process.argv.includes('--dry-run');
fs.mkdirSync(OUT_BASE, { recursive: true });

const manifest = {};
const countBuckets = { 3: 0, 2: 0, 1: 0, 0: 0 };
let totalWebpBytes = 0;

for (const k of skus) {
  const entry = skuToSources.get(k.sku);
  const rawRows = entry ? entry.rows : [];
  if (rawRows.length !== k.expectedImages) {
    throw new Error(`Image count mismatch for ${k.sku}: expected ${k.expectedImages}, got ${rawRows.length}`);
  }
  // If the owner flagged image_02 as the preferred primary shot for this SKU, place it first
  const rows =
    PREFERRED_PRIMARY_SKUS.has(k.sku) && rawRows.length >= 2
      ? [rawRows[1], rawRows[0], ...rawRows.slice(2)]
      : rawRows;
  countBuckets[rows.length] = (countBuckets[rows.length] || 0) + 1;

  const skuDir = path.join(OUT_BASE, k.sku);
  fs.mkdirSync(skuDir, { recursive: true });

  const images = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const idx = String(i + 1).padStart(2, '0');
    const outFile = `image_${idx}.webp`;
    const thumbFile = `thumb_${idx}.webp`;
    const outPath = path.join(skuDir, outFile);
    const thumbPath = path.join(skuDir, thumbFile);

    if (!dryRun) {
      // Preserve aspect ratio, flatten transparent alpha onto crisp white, output web-optimized WebP
      execFileSync('convert', [
        `${r.sourceAssetPath}[0]`,
        '-auto-orient',
        '-background',
        'white',
        '-alpha',
        'remove',
        '-alpha',
        'off',
        '-strip',
        '-resize',
        '1000x1000>',
        '-quality',
        '86',
        outPath,
      ]);
      execFileSync('convert', [
        `${r.sourceAssetPath}[0]`,
        '-auto-orient',
        '-background',
        'white',
        '-alpha',
        'remove',
        '-alpha',
        'off',
        '-strip',
        '-resize',
        '480x480>',
        '-quality',
        '82',
        thumbPath,
      ]);
    }

    if (fs.existsSync(outPath)) totalWebpBytes += fs.statSync(outPath).size;
    if (fs.existsSync(thumbPath)) totalWebpBytes += fs.statSync(thumbPath).size;

    const noteParts = [];
    if (k.sku === 'IND-COS-005' && r.sourcePageUrl.includes('15gm')) {
      noteParts.push('Warning: Source listing indicates 15 g pack size while rate sheet lists 45 g.');
    }
    if (k.sku === 'IND-COS-020' && r.sourcePageUrl.includes('50-ml')) {
      noteParts.push('Warning: Source URL references 50 ml pack while rate sheet lists 100 ml.');
    }
    if (k.sku === 'IND-COS-038' && r.file.startsWith('image_01')) {
      noteParts.push('Verify front/cap packaging variant against physical stock before publishing.');
    }

    images.push({
      file: outFile,
      localUrl: `/images/products/beauty-personal-care/${k.sku}/${outFile}`,
      thumbUrl: `/images/products/beauty-personal-care/${k.sku}/${thumbFile}`,
      sourceImageUrl: r.imageSourceUrl,
      sourcePageUrl: r.sourcePageUrl,
      width: r.width,
      height: r.height,
      originalBytes: r.bytes,
      originalFile: r.file,
      rightsStatus: 'Approved',
      sourceBasis: 'Business-Confirmed Supplier Pack',
      permissionNote: 'Commercial image-use permission confirmed by business owner (2026-12-28).',
      ...(noteParts.length > 0 ? { note: noteParts.join(' ') } : {}),
    });
  }

  manifest[k.sku] = {
    sku: k.sku,
    brand: k.brand,
    product: k.product,
    packSize: k.packSize,
    expectedImages: k.expectedImages,
    matchedImages: images.length,
    masterCheckNote: k.check,
    images,
  };
}

const MANIFEST_TS_OUT = path.resolve('src/data/indiaCosmeticsImagesManifest.ts');
fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
fs.writeFileSync(
  MANIFEST_TS_OUT,
  `// Auto-generated from src/data/indiaCosmeticsImages.json via scripts/import-india-cosmetics.mjs\n` +
    `// Exported as a TypeScript module so both Vite browser builds and Vercel Node.js 24 native ESM load without JSON import attributes.\n` +
    `export const INDIA_COSMETICS_IMAGE_MANIFEST: Record<string, unknown> = ${JSON.stringify(manifest, null, 2)};\n`,
  'utf8'
);

console.log('=== INDIA COSMETICS IMAGE IMPORT COMPLETE ===');
console.log('Mode:', dryRun ? 'DRY RUN' : 'APPLY');
console.log('SKUs processed:', Object.keys(manifest).length);
console.log('Image count buckets:', countBuckets);
console.log('Total matched images:', usedFiles.size);
console.log('Total optimized WebP size:', (totalWebpBytes / 1024 / 1024).toFixed(2), 'MB');
console.log('Manifest written to:', path.relative(process.cwd(), MANIFEST_OUT));
