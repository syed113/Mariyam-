/**
 * Vercel Serverless Function entry point for all /api/* routes.
 * Reuses the exact Express 5 app exported by server.ts without starting a standalone listener.
 */
import app from '../server';

export default app;
