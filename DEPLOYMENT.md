# Deployment Guide - Mariyam Maquillage

This project runs both a React/Vite frontend (`dist/`) and an Express API server (`server.ts`). Choose either the **single-server target** (recommended) or a **split Vercel + backend API deployment**.

## Option A: Single-Server Deployment (Recommended: Cloud Run / Railway / Render / VPS)

Both static assets and `/api/*` routes run on one origin with zero CORS complexity.

1. Set environment variables (`NODE_ENV=production`, `PORT=3000`, `GEMINI_API_KEY`, `DATABASE_URL`, `ADMIN_HUB_KEY`, and optionally `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`).
2. Apply PostgreSQL migration idempotently:
   ```bash
   psql "$DATABASE_URL" -f db/migrations/001_ai_hub_schema.sql
   ```
3. Build and start:
   ```bash
   npm ci
   npm run build
   npm run start
   ```
   `server.ts` serves `/api/*` endpoints first, then static files from `dist/`, and finally falls back to `dist/index.html` for client routes (`/`, `/shop`, `/ai-hub`, `/ai-hub/join`, `/ai-hub/consent`, `/admin/ai-hub`, etc.).

## Option B: Split Deployment (Vercel Static Frontend + Hosted Express API)

Because `vercel.json` serves only static assets from `dist/`, it does **not** run `server.ts`.

1. Host `server.ts` (`npm run start`) on a persistent Node host (Cloud Run, Render, Railway, or Fly.io) with `DATABASE_URL`, `ADMIN_HUB_KEY`, `GEMINI_API_KEY`, and `ALLOWED_ORIGINS=https://your-vercel-domain.vercel.app`.
2. In `vercel.json`, add a rewrite rule **above** the SPA fallback that proxies `/api/:path*` to your backend origin:
   ```json
   { "source": "/api/:path*", "destination": "https://your-api-origin.example.com/api/:path*" }
   ```
3. Keep the SPA fallback rewrite excluding `/api/`, `/assets/`, and static file extensions so API requests and compiled assets are never shadowed by `index.html`.
4. Note that when `/api/*` is absent on Vercel without step 2, API requests return `404` instead of silently returning `index.html`.

## Verification Checklist Before Release

```bash
# 1. Type check
npm run type-check

# 2. Lint check (zero warnings)
npm run lint

# 3. Automated test suite
npm run test

# 4. Production build
npm run build

# 5. Idempotent DB migration check (run twice on a staging DB)
psql "$DATABASE_URL" -f db/migrations/001_ai_hub_schema.sql
psql "$DATABASE_URL" -f db/migrations/001_ai_hub_schema.sql

# 6. Smoke checks against running server
curl -sf http://localhost:3000/api/health
curl -sf http://localhost:3000/api/ai-hub/hubs-public
curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/admin/products   # expect 401
curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/admin/ai-hub/hubs # expect 401
```
