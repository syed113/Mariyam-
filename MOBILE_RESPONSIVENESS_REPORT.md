# Mobile & Responsive Verification Report — Mariyam Maquillage

**Verification Date:** 2026-12-28  
**Tooling:** Python Playwright (headless Chromium) + Browser Subagent live verification on https://mariyam-phi.vercel.app/  
**Test Routes:** `/`, `/shop`, `/product/royal-silk-luminous-foundation`, `/checkout` (plus 19 routes checked at `1440×900` and `375×812` in baseline).

## 1. Viewport Matrix (All 11 Required Sizes)
| Viewport | `/` Home | `/shop` | `/product/:slug` | `/checkout` | Horizontal Overflow | Blank Side Gap |
|---|---|---|---|---|---|---|
| `320×568` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `360×740` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `375×812` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `390×844` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `414×896` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `430×932` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `768×1024` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `1024×768` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `1280×800` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `1440×900` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |
| `1920×1080` | PASS | PASS | PASS | PASS | `0 px` | `0 px` |

Total viewport checks: **44/44 PASS** (`overflowPx = 0`, `gap = 0`).

## 2. Browser Zoom Matrix (All 6 Required Levels)
Simulated effective CSS viewport scaling (`base_width / zoom_factor`):

| Base Viewport | Zoom | Effective CSS Viewport | Overflow | Gap | Result |
|---|---|---|---|---|---|
| `1440×900` | `80%` | `1800×1125` | `0 px` | `0 px` | PASS |
| `1440×900` | `90%` | `1600×1000` | `0 px` | `0 px` | PASS |
| `1440×900` | `100%` | `1440×900` | `0 px` | `0 px` | PASS |
| `1440×900` | `110%` | `1309×818` | `0 px` | `0 px` | PASS |
| `1440×900` | `125%` | `1152×720` | `0 px` | `0 px` | PASS |
| `1440×900` | `150%` | `960×600` | `0 px` | `0 px` | PASS |
| `390×844` | `80%` | `488×1055` | `0 px` | `0 px` | PASS |
| `390×844` | `90%` | `433×938` | `0 px` | `0 px` | PASS |
| `390×844` | `100%` | `390×844` | `0 px` | `0 px` | PASS |
| `390×844` | `110%` | `355×767` | `0 px` | `0 px` | PASS |
| `390×844` | `125%` | `312×675` | `0 px` | `0 px` | PASS |
| `390×844` | `150%` | `260×563` | `0 px` | `0 px` | PASS |

Total zoom checks: **12/12 PASS**.

## 3. Specific Mobile & Desktop Visual Fixes Applied
- **Floating AI Chatbot (`BeautyAdvisorChatbot.tsx`)**: Replaced wide desktop pill that occluded *"Clean, Cruelty-Free Actives"*, footer SSL text, and PDP pincode `Check` button with a sleek circular avatar trigger (`36px` mobile / `42px` desktop avatar inside thin gold border, `bottom: 70px` mobile / `20px` desktop, `right: 10px` mobile / `18px` desktop).
- **PDP Pincode Checker (`ProductDetailPage.tsx`)**: Constrained 6-digit pincode `TextField` to `flex: { xs: 1, sm: '0 1 240px' }` so the `Check` button stays compact and completely clear of the floating AI avatar.
- **Hero Promo Badge (`HomePage.tsx`)**: Changed mobile (`xs`) positioning from `absolute` (`bottom: -15px`, hanging past card border) to clean in-flow `relative` with `mt: 1.5`.
- **Category Grid Symmetry (`visualAssets.ts`, `HomePage.tsx`)**: Added 8th `Lilium Professional` card (`/lilium`) so desktop renders a balanced `4×2` grid with zero blank orphan slot.
- **AI Suite Mobile CTA (`HomePage.tsx`)**: Centered multi-line `"OPEN LIVE CHAT ADVISOR"` label on narrow phones.
- **Footer Clearance (`Footer.tsx`)**: Increased bottom padding (`pb: { xs: 11, md: 9 }`) to keep copyright/payment badges unobstructed above mobile bottom nav and compact AI button.
- **App Shell Height (`App.tsx`)**: Updated `minHeight: '100vh'` → `'100dvh'` for accurate mobile browser toolbar sizing.
- **Dead Mobile Bottom Nav Search (`App.tsx`, `Navbar.tsx`)**: Mounted `<SearchOverlay />` so tapping **Search** on mobile bottom nav opens the search dialog cleanly.
- **Notes**: `lilium/catalog` pages 21–40 use `loading="lazy"` intentionally; all 40 `.webp` page files are verified present on disk in `public/images/products/lilium/pages/`.
