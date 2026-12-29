/**
 * Vercel Serverless Function entry point for all /api/* routes.
 * Imports the Express 5 API app directly with explicit ESM resolution and zero Vite dev-server imports.
 */
import app from '../src/server/app.js';

export default app;
