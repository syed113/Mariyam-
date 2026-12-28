# Live Website Audit — Mariyam Maquillage

**Audit Date:** 2026-12-28  
**Live Preview URL:** https://mariyam-phi.vercel.app/  
**GitHub Repository:** https://github.com/syed113/Mariyam-  
**Baseline `main` Commit (at audit start):** `2cd9829` (includes PR #1, PR #2, and PR #3 merged)

## 1. Does Deployed Preview Match GitHub `main`?
**YES — frontend matches `2cd9829` (`origin/main`), backend API is NOT connected on Vercel.**

- Lilium pricing on the live site matches PR #3 (`2cd9829`):
  - `LIL-SHV-01` (*Lilium Lemon Shaving Cream 110g*) renders **₹70** (official MRP from `MP_SUPER_PRICE_LIST.pdf` row 60).
  - `LIL-WAX-600` (*Lilium Hair Removing Hot Wax 600ml*) renders **₹220** (capped official MRP from row 58).
- **Backend Disconnect (Confirmed Live):** `POST https://mariyam-phi.vercel.app/api/ai/advisor` returned **HTTP `404`**. `vercel.json` builds and serves static `dist/` only — there is no `api/` directory and no `/api/:path*` rewrite proxy pointing to a hosted `server.ts` instance.

## 2. Live Console & Network Findings
| Resource / Endpoint | Status Observed Live | Root Cause & Disposition |
|---|---|---|
| `https://mariyam-phi.vercel.app/` | HTTP `200` | OK — SPA shell served properly. |
| `POST /api/ai/advisor` | HTTP `404` | Vercel serves static `dist/` only (`server.ts` is not deployed there). Widget falls back honestly to `Offline Fallback`. **Blocker documented in `RELEASE_BLOCKERS.md`.** |
| `https://fonts.googleapis.com/css2` | `ERR_TUNNEL_CONNECTION_FAILED` | Sandbox browser tunnel limitation (not a Vercel defect); system fallback fonts rendered. |
| `photo-1608248597359-00994f17fa39` | Broken image icon | Dead/unreachable stock URL on `Bath & Body Luxury` card & `24K Micro-Mist`. **FIXED** in `visualAssets.ts` and `catalogData.ts`. |
| `photo-1516972810927-80185027ca84` | Off-theme photo (hammer & paintbrushes) | Used on Beauty Journal *"Decoding Indian Undertones"* and `mm-prod-1` swatch/gallery. **FIXED** — replaced with verified beauty palette imagery. |
| `photo-1522337360788-8b13dee7a37e` | Off-theme photo (woman's hair from behind) | Used on `Artisanal Tools`, `24K Micro-Mist`, and Article 3. **FIXED** on `HERO_ASSETS`, `CATEGORY_ASSETS`, `mm-prod-3`, and `SearchOverlay` fallback. |

## 3. Defects Found Live & Remediated on `fix/preview-polish`
1. **P0/P1 Data Leak — Internal Wholesale Costs in Public PDP Description:**  
   Live Lilium PDPs printed `MP_SUPER_PRICE_LIST.pdf`, distributor rates (`₹104.90`, `₹111.45`), and developer notes (`"Split SKUs by tier."`) inside customer-facing `product.description`. **FIXED** — stripped from public descriptions; retained strictly inside `LILIUM_PRICE_LIST_BY_SKU` and `reviewFlags`.
2. **P1 Stale Local Cache for Returning Visitors:**  
   `StoreContext.tsx` kept cached `mm_products` Lilium prices from before PR #3. **FIXED** — added `LILIUM_PRICE_REV = 'mp-super-2026-12-v2'` migration.
3. **P1 Hidden Luxury Products on `/shop`:**  
   `ProductsPage.tsx` defaulted `priceRange` slider ceiling to `₹5,000`, hiding 2 luxury SKUs (`HUDA-EMPOWER` ₹5,900 and `CT-MAGIC-CRM` ₹7,800) so `/shop` showed 98 instead of 100 products. **FIXED** — raised ceiling to `₹10,000`.
4. **P1 Dead Mobile Bottom Nav Search:**  
   `MobileBottomNav` called `setIsSearchOpen(true)`, but `<SearchOverlay />` was never mounted in `App.tsx`. **FIXED** — mounted `<SearchOverlay />` and wired Navbar Search icon to it.
5. **P1 Missing / 404 Client-Side Routes:**  
   `/cart`, `/login`, `/register`, `/ai-beauty-suite` rendered 404 on live Preview. **FIXED** — added clean aliases in `App.tsx`.
6. **P1 Checkout Shipping & Payment Honesty Bugs:**  
   - Standard Delivery radio printed `FREE` even when subtotal `< ₹999` while Order Summary charged `₹99`. **FIXED**.
   - Local preview `createOrder` marked non-COD orders `Confirmed` / `Paid` with prefilled fake card numbers (`4242`). **FIXED** — starts `Processing` / `Pending`, clears card fields, displays explicit **Preview Mode** banner.
   - `StoreContext.applyPromo` ignored server `minOrder` rules (`LUXE20` ₹999, `GLAM15` ₹499). **FIXED**.
7. **P1 Unpriced Blank Row 21 SKUs (`LIL-FK60-01..04`):**  
   PDP and QuickView still allowed clicking `Add to Bag · ₹0`. **FIXED** — disabled Add to Bag with `Price TBA` across `ProductCard`, `QuickViewModal`, `ProductDetailPage`, `SearchOverlay`, and `StoreContext.addToCart`.
8. **P1 Floating AI Chatbot Overlaps:**  
   Wide desktop pill covered *"Clean, Cruelty-Free Actives"*, footer SSL text, and PDP pincode `Check` button. **FIXED** — compacted trigger to circular avatar across viewports, tightened PDP pincode input width (`maxWidth: 240px`), and added footer bottom clearance.
9. **P2 Storefront Polish & Honesty:**  
   - Removed `Admin` from customer top Navbar (moved to subtle footer link & mobile drawer bottom).
   - Removed `"Inspired by Nykaa & Sephora."`, `"4.9/5 from 4,500+ Verified Reviews"`, and `"Beauty & Personal Care (Draft)"` from public chrome.
   - Harmonized conflicting US address (`450 Madison Ave`, `+1 (212) 555-GLAM`) to consistent `Bengaluru & Bhopal, India` (no fabricated street address or phone number).
   - Added 8th category card (`Lilium Professional`) for a balanced 4×2 desktop grid.
   - Stopped `SeoHead.tsx` from emitting `reviewCount: 1` when `reviewCount === 0`.
   - Fixed dead filter brands (`Dior`, `NARS`, `Lakmé`, `Laneige`) in `ProductsPage` & `SearchOverlay`, added SKU search (`LIL-SHV-01`, `LIL-WAX-600`), and fixed `/lilium` → `/shop` brand-filter persistence.
   - Fixed `ProductDetailPage` unknown slug silent fallback (`products[0]` → clean `"Product Not Found"`), shade/review reset on slug change, and `verifiedPurchase: false` on local review submissions.
   - Added missing `aria-label`s on `CartDrawer`, `QuickViewModal`, `ProductDetailPage`, and `Navbar` drawer buttons.
   - Fixed `BeautyAdvisorChatbot` offline shade names (`Warm Almond 35W` → `128 Warm Sand, 220 Golden Beige, 230 Natural Olive`).
   - Added `React.lazy` + `<Suspense>` route code-splitting + Vite `manualChunks`: initial app chunk reduced from **1,496 kB** (`396 kB` gzip) to **248 kB** (`66 kB` gzip).

## 4. Remaining Items Requiring Owner Action
- Deploy `server.ts` + PostgreSQL 16 (or wire Vercel `/api/:path*` rewrite proxy) so live `/api/*` endpoints return `200` instead of `404`.
- Supply authentic flagship studio pack photography (current `mm-prod-1` foundation uses Unsplash editorial shampoo/hair imagery as placeholder) and Lilium row 21 / `LIL-WAX-600` variant split confirmation.
- Confirm official street address, customer care phone number, and social media URLs.
- Keep all 50 `IND-COS-*` SKUs in **`Draft`** and all 440 synthetic items **`Quarantined Synthetic`**.
