import express, { Request, Response } from 'express';
import path from 'path';
import { createApiApp, ensureDatabaseInitialized } from './src/server/app.js';
import { isDatabaseConfigured } from './src/server/db.js';
import { resolveDeploymentEnvironment } from './src/server/envPolicy.js';

export { createApiApp };

const envInfo = resolveDeploymentEnvironment();
const PORT = parseInt(process.env.PORT || '3000', 10);

const defaultApp = createApiApp();
export default defaultApp;

async function startServer() {
  const app = defaultApp;

  // ==========================================
  // FRONTEND INTEGRATION (Vite dev or Static dist)
  // ==========================================
  if (envInfo.environment === 'development' || envInfo.environment === 'test') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), 'dist')));
    app.use((req: Request, res: Response) => {
      if (req.method === 'GET' || req.method === 'HEAD') {
        res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
      } else {
        res.status(404).json({ error: 'Not found.' });
      }
    });
  }

  if (isDatabaseConfigured()) {
    try {
      const initResult = await ensureDatabaseInitialized();
      if (!initResult.ran) {
        console.log(
          `[Mariyam Maquillage DB] Boot auto-init skipped (env=${envInfo.environment}, reason=${initResult.reason}).`
        );
      }
    } catch (err) {
      console.error('[Mariyam Maquillage DB] Migration error on boot:', err instanceof Error ? err.message : 'error');
      if (envInfo.isStrictSecurity && process.env.ALLOW_DEGRADED_DB_BOOT !== 'true') {
        throw err;
      }
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Mariyam Maquillage Server] Running on http://0.0.0.0:${PORT} (env: ${envInfo.environment}, db: ${isDatabaseConfigured() ? 'postgres' : 'file-fallback'})`
    );
  });
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  !process.env.VERCEL &&
  (process.argv[1].endsWith('/server.ts') || process.argv[1].endsWith('/server.js') || process.argv[1] === 'server.ts');

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
