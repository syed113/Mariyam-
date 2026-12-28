# Environment Variables Specification - Mariyam Maquillage

Separate Development, Preview, and Production values in your hosting dashboard. Never commit `.env` files or secrets to GitHub.

## Server-Only Variables (Never expose to browser)

| Variable | Required in Prod | Description |
| :--- | :--- | :--- |
| `PORT` | Optional (default `3000`) | Express listening port. |
| `NODE_ENV` | Yes (`production`) | Enables strict CORS, error redaction, static `dist/` serving, and disables runtime `/api/admin/ai-hub/setup`. |
| `DATABASE_URL` | **Yes** (multi-instance) | PostgreSQL 14+/16+ connection string (`pg`). Enables persistent accounts, hashed sessions, transactional concurrent-safe orders, payment records, and audit logs. When unset, server falls back to local file/memory mode (`storageMode: "file-fallback"`). |
| `DATABASE_SSL` | Optional | Set `true` to force SSL (auto-enabled in production for non-localhost DB URLs). |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Optional | Defaults to `true`. Set `false` only for self-signed staging DBs. |
| `DATABASE_POOL_MAX` | Optional (default `10`) | Max PostgreSQL pool connections per instance. |
| `ADMIN_HUB_KEY` | **Yes** | Shared admin key protecting `/api/admin/*`. Overrides any fallback. |
| `ALLOW_RUNTIME_ADMIN_SETUP` | Do **not** set in prod | Must be `'true'` to permit `/api/admin/ai-hub/setup` when `NODE_ENV=production`. |
| `GEMINI_API_KEY` | Optional (live AI) | Enables live Gemini responses on `/api/ai/advisor`. When omitted, returns `source: "catalog-engine"`. |
| `RAZORPAY_KEY_ID` | Optional (live pay) | Razorpay Merchant Key ID. |
| `RAZORPAY_KEY_SECRET` | Optional (live pay) | Enables strict 64-hex HMAC-SHA256 verification. When omitted, returns `isSandbox: true`. |
| `ALLOWED_ORIGINS` | Split deploy only | Comma-separated allowed browser origins for `/api/*` CORS (same-origin `Host` matches are allowed automatically). |

## Client-Exposed Variables (`VITE_` prefix)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_SITE_URL` | `https://www.mariyammaquillage.com` | Canonical public URL; also added to server CORS allowlist. |
| `VITE_APP_TITLE` | `Mariyam Maquillage \| Luxury Indian Beauty & AI Shade Studio` | Public app title. |
| `VITE_APP_ENVIRONMENT` | `production` | Public environment label. |
