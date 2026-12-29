# Mobile & Desktop Responsiveness Report — Mariyam Maquillage

**Audit Date:** 2026-12-29  
**Browser Engine:** Playwright Chromium (headless) against built production bundle (`npm run build` + `NODE_ENV=production tsx server.ts`)  
**Total Viewport/Route Checks:** **`65`**  
**Horizontal Overflow Failures (`scrollWidth > innerWidth + 1`):** **`0`**  
**Blank Page Failures (`bodyTextLen < 40`):** **`0`**  
**Broken Images (`naturalWidth === 0`):** **`0`**  
**Uncaught JS `pageerror`s:** **`0`**  
**Interactive E2E (`Add to Bag` → `/checkout` at `390x844`):** **PASS**

---

## 1. Viewports & Routes Matrix

| Viewport | Size | Routes Audited | Horizontal Overflow | Blank Pages | Broken Images |
|---|---|---|---|---|---|
| Extra-small mobile | `320x740` | `/`, `/shop`, `/product/royal-silk-luminous-foundation`, `/beauty-personal-care`, `/lilium`, `/quiz`, `/checkout`, `/account`, `/admin` | `0` | `0` | `0` |
| Small Android | `360x780` | `/`, `/shop`, `/product/royal-silk-luminous-foundation`, `/account`, `/checkout` | `0` | `0` | `0` |
| iPhone SE/Mini | `375x812` | All 9 routes | `0` | `0` | `0` |
| Modern mobile | `390x844` | All 5 core routes + E2E add-to-bag/checkout | `0` | `0` | `0` |
| Large mobile | `430x932` | `/`, `/shop`, `/product/royal-silk-luminous-foundation`, `/account`, `/checkout` | `0` | `0` | `0` |
| Tablet portrait | `768x1024` | All 9 routes | `0` | `0` | `0` |
| Tablet landscape / small laptop | `1024x768` | `/`, `/shop`, `/product/royal-silk-luminous-foundation`, `/account`, `/checkout` | `0` | `0` | `0` |
| Standard laptop | `1366x768` | All 9 routes | `0` | `0` | `0` |
| Full HD desktop | `1920x1080` | All 9 routes | `0` | `0` | `0` |

*(Note: Console logged `65` occurrences of `net::ERR_CERT_AUTHORITY_INVALID` — 1 per route load — caused by the remote VM sandbox proxy CA certificate intercepting an external CDN/font origin in headless Chromium, not by application JavaScript errors. Zero `pageerror` exceptions occurred.)*

---

## 2. Visual Screenshot Inspection Findings

Screenshots were captured and directly inspected for `home_320.png`, `home_768.png`, `home_1366.png`, `home_1920.png`, `shop_375.png`, `pdp_375.png`, `checkout_375.png`, `account_375.png`, and `admin_1366.png`:

- **`home_1366.png`, `home_1920.png`, `home_768.png`:** Balanced luxury hero layout, crisp typography, no unexplained blank regions, floating AI advisor clear of hero CTAs and bottom nav bar.
- **`home_320.png`:** Clean zero-overflow layout. Minor expected narrow-screen behavior: navbar brand truncates smoothly with ellipsis (`MARIYAM MAQUIL...`) at `320px` (renders in full at `375px+`), and the fixed bottom-right floating AI Beauty Advisor bubble slightly overlaps the right edge of the `TAKE 60-SEC BEAUTY QUIZ` button at initial scroll position (`scrollY = 0`). Scrolling clears the button cleanly.
- **`checkout_375.png`:** Clean empty-bag state with clear `RETURN TO SHOP` button and unobstructed bottom nav bar.
- **`account_375.png`:** Displays honest **`Preview Profile`** pill badge alongside `SIGN IN` / `CREATE ACCOUNT` controls when `DATABASE_URL` is not configured.
- **`pdp_375.png`:** Clean non-overlapping thumbnail gallery, legible `24% OFF` and `ATELIER EXCLUSIVE` badges, **confirms open content defect** that `mm-prod-1` (*Royal Silk Luminous Foundation SPF 25*) uses stock bottle imagery showing shampoo/conditioner bottles (`Repair & Protect`) — tracked in `CATALOGUE_INTEGRITY_REPORT.md` and `FINAL_LAUNCH_BLOCKERS.md`.
- **`shop_375.png`:** Capture occurred mid-lazy-load spinner (`700ms` wait before chunk finished decoding on first hit); DOM metrics verified zero overflow and non-empty render across all viewports.
- **`admin_1366.png`:** Renders cleanly with zero overflow; **UX observation logged**: unauthenticated `/admin` shows a static demo overview (`Aanya Sen (Sign in for Server Ops)`) before login, though all `/api/admin/*` routes strictly enforce `401` server-side.

---

## 3. Prior PR #4 Fixes Preserved

All responsive fixes merged in PR #4 (`21d60b1`) — `minHeight: '100dvh'`, `overflowX: 'clip'` on the root shell, `minWidth: 0` on flex main, responsive hero/grid/card sizing, and `object-fit: contain` on product imagery — remain intact and verified.
