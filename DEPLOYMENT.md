# Deployment Guide - Mariyam Maquillage

This project runs both a React/Vite frontend (`dist/`) and an Express 5 API server (`server.ts`) backed by PostgreSQL (`pg`) when `DATABASE_URL` is configured.

## Option A: Single-Server Deployment (Recommended: Cloud Run / Railway / Render / VPS)

Both static assets and `/api/*` routes run on one origin with zero CORS complexity.

1. Set environment variables (see `ENVIRONMENT.md`):
   - `NODE_ENV=production`
   - `PORT=3000`
   - `DATABASE_URL=postgresql://...` (required for multi-instance durability, customer accounts, transactional stock locking, and payment records)
   - `ADMIN_HUB_KEY=<strong-random-passcode>` (required in production — runtime setup route is disabled when `NODE_ENV=production`)
   - `GEMINI_API_KEY=<key>` (optional; falls back transparently to catalog engine)
   - `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (optional; falls back explicitly to `isSandbox: true`)
2. Migrations apply automatically and idempotently on server boot when `DATABASE_URL` is set (`db/migrations/001_ai_hub_schema.sql` and `002_commerce_schema.sql`). You may also run them explicitly:
   ```bash
   psql "$DATABASE_URL" -f db/migrations/001_ai_hub_schema.sql
   psql "$DATABASE_URL" -f db/migrations/002_commerce_schema.sql
   ```
3. Build and start:
   ```bash
   npm install
   npm run build
   npm run start
   ```
   `server.ts` serves `/api/*` first (with JSON `404` for unknown API paths), then `dist/` static assets (`public/assets/aistudio/` is automatically excluded during build and `sourcemap: false`), and finally `dist/index.html` for SPA routes.

## Option B: Split Deployment (Vercel Static Frontend + Hosted Express API)

Because `vercel.json` serves static assets from `dist/` only, it does **not** run `server.ts`.

1. Deploy `server.ts` (`npm run start`) on a persistent Node host with `DATABASE_URL`, `ADMIN_HUB_KEY`, `GEMINI_API_KEY`, and `ALLOWED_ORIGINS=https://your-vercel-domain.vercel.app`.
2. In `vercel.json`, add a rewrite rule **above** the SPA fallback:
   ```json
   { "source": "/api/:path*", "destination": "https://your-api-origin.example.com/api/:path*" }
   ```
3. Keep the existing SPA fallback excluding `/api/`, `/assets/`, and static extensions.
4. Security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`) are pre-configured in both `vercel.json` and `server.ts`.

## Verification Checklist Before Release

```bash
npm run type-check
npm run lint
npm run test
npm run test:security
DATABASE_URL="postgresql://..." npm run test:db
npx vitest run
npm run build
```

Smoke checks against running server:
```bash
curl -sf http://localhost:3000/api/health
curl -sf http://localhost:3000/api/ai-hub/hubs-public
curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/admin/products        # expect 401
curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/orders/me             # expect 401
curl -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/admin/ai-hub/setup # expect 403 in prod
curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/does-not-exist        # expect 404
```
