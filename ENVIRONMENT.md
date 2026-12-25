# Environment Variables Specification - Mariyam Maquillage

This document defines all environment variables used across local development, preview deployments, and production releases.

## Server-Only Variables (Never expose to browser)

### `PORT`
- **Default**: `3000`
- **Description**: Port on which the Express server (`server.ts`) listens for API requests and static `dist/` assets.

### `NODE_ENV`
- **Allowed Values**: `development`, `test`, `production`
- **Description**: Controls Express static serving mode, CORS strictness, and error detail redaction.

### `GEMINI_API_KEY`
- **Required**: Yes for live Gemini responses (curated catalog fallback works when omitted)
- **Description**: API key used by `src/server/aiService.ts` for the AI Beauty Advisor.

### `RAZORPAY_KEY_ID`
- **Required**: Optional in sandbox, required for live payments
- **Description**: Razorpay Merchant Key ID.

### `RAZORPAY_KEY_SECRET`
- **Required**: Optional in sandbox, required for live signature verification
- **Description**: Used by `src/server/checkoutService.ts` to verify Razorpay payment signatures via constant-time HMAC-SHA256.

### `DATABASE_URL`
- **Required**: Required for production PostgreSQL persistence (Neon, Supabase, or Cloud SQL)
- **Description**: PostgreSQL connection string for running `db/migrations/001_ai_hub_schema.sql`.

### `ADMIN_HUB_KEY`
- **Required**: Strongly recommended for production
- **Description**: Shared admin passcode protecting all `/api/admin/*` and `/admin/ai-hub` backend operations. Overrides any first-run preview passcode once set.

### `ALLOWED_ORIGINS`
- **Required**: Optional (needed only when the frontend is hosted on a separate origin from `server.ts`)
- **Description**: Comma-separated list of allowed browser origins for production CORS (e.g. `https://www.mariyammaquillage.com,https://mariyam-m.vercel.app`).

## Client-Exposed Variables (`VITE_` prefix)

### `VITE_SITE_URL`
- **Default**: `https://www.mariyammaquillage.com`
- **Description**: Canonical public base URL used for SEO metadata and allowed as a CORS origin on the server.

### `VITE_APP_TITLE`
- **Default**: `Mariyam Maquillage | Luxury Indian Beauty & AI Shade Studio`
- **Description**: Public application title.

### `VITE_APP_ENVIRONMENT`
- **Default**: `production`
- **Description**: Client environment label.
