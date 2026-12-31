/**
 * Regression suite reproducing Vercel @vercel/node TypeScript compilation + native Node ESM execution.
 * Fails if api/index.ts emits extensionless relative imports, bare JSON ESM imports, Vite dev traces,
 * or crashes on cold-start without tsx.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';

let passed = 0;
let failed = 0;

function check(cond: boolean, label: string) {
  if (cond) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ ${label}`);
    failed++;
  }
}

function collectStaticImportSpecifiers(sourceText: string): string[] {
  const specs: string[] = [];
  const sf = ts.createSourceFile('file.js', sourceText, ts.ScriptTarget.ES2020, true, ts.ScriptKind.JS);
  const visit = (node: ts.Node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
      specs.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return specs;
}

function compileVercelTree(repoRoot: string, outRoot: string): { compiledFiles: string[]; specifiers: Array<{ file: string; spec: string }> } {
  const cfgPath = path.join(repoRoot, 'tsconfig.json');
  const rawCfg = ts.readConfigFile(cfgPath, ts.sys.readFile).config;
  rawCfg.files = [];
  rawCfg.include = [];
  rawCfg.compilerOptions = Object.assign({}, rawCfg.compilerOptions, {
    sourceMap: true,
    inlineSourceMap: false,
    inlineSources: true,
    declaration: false,
    noEmit: false,
  });
  const parsed = ts.parseJsonConfigFileContent(rawCfg, ts.sys, repoRoot, undefined, cfgPath);

  const visited = new Set<string>();
  const compiledFiles: string[] = [];
  const specifiers: Array<{ file: string; spec: string }> = [];

  const queue: string[] = [path.join(repoRoot, 'api', 'index.ts')];
  while (queue.length > 0) {
    const absTs = queue.shift()!;
    if (visited.has(absTs)) continue;
    visited.add(absTs);

    const srcText = fs.readFileSync(absTs, 'utf8');
    const emitted = ts.transpileModule(srcText, { fileName: absTs, compilerOptions: parsed.options }).outputText;
    const relTs = path.relative(repoRoot, absTs);
    const relJs = relTs.replace(/\.ts$/, '.js');
    const outJs = path.join(outRoot, relJs);
    fs.mkdirSync(path.dirname(outJs), { recursive: true });
    fs.writeFileSync(outJs, emitted, 'utf8');
    compiledFiles.push(relJs);

    for (const spec of collectStaticImportSpecifiers(emitted)) {
      specifiers.push({ file: relJs, spec });
      if (spec.startsWith('.')) {
        const targetJs = path.resolve(path.dirname(absTs), spec);
        const targetTs = targetJs.replace(/\.js$/, '.ts');
        if (spec.endsWith('.js') && fs.existsSync(targetTs)) {
          queue.push(targetTs);
        }
      }
    }
  }

  fs.copyFileSync(path.join(repoRoot, 'package.json'), path.join(outRoot, 'package.json'));
  fs.cpSync(path.join(repoRoot, 'db', 'migrations'), path.join(outRoot, 'db', 'migrations'), { recursive: true });
  fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(outRoot, 'node_modules'), 'dir');

  return { compiledFiles, specifiers };
}

function runNativeNodeProbe(outRoot: string, envOverrides: Record<string, string | undefined>, probeScript: string): string {
  const cleanEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) cleanEnv[k] = v;
  }
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined) delete cleanEnv[k];
    else cleanEnv[k] = v;
  }
  return execFileSync(process.execPath, ['--input-type=module', '-e', probeScript], {
    cwd: outRoot,
    env: cleanEnv,
    encoding: 'utf8',
    timeout: 20_000,
  });
}

async function run() {
  console.log('\n======================================================');
  console.log(' MARIYAM MAQUILLAGE — VERCEL SERVERLESS ESM SUITE');
  console.log('======================================================\n');

  const repoRoot = process.cwd();
  const outRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-vercel-serverless-'));

  try {
    const { compiledFiles, specifiers } = compileVercelTree(repoRoot, outRoot);

    const badRelatives = specifiers.filter(
      ({ spec }) => spec.startsWith('.') && !spec.endsWith('.js')
    );
    check(
      badRelatives.length === 0,
      `Zero extensionless/JSON relative imports remain in @vercel/node compiled output (found ${badRelatives.length})`
    );
    check(
      !compiledFiles.includes('server.js'),
      'api/index.ts compiles without pulling standalone server.js'
    );
    check(
      !specifiers.some(({ spec }) => spec === 'vite' || spec.startsWith('vite/')),
      'api/index.ts closure excludes vite devDependency'
    );

    // Scenario A: Vercel Preview runtime without optional DB / Gemini / Razorpay secrets
    const noSecretsOut = runNativeNodeProbe(
      outRoot,
      {
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        NODE_ENV: 'production',
        DATABASE_URL: undefined,
        GEMINI_API_KEY: undefined,
        RAZORPAY_KEY_ID: undefined,
        RAZORPAY_KEY_SECRET: undefined,
        ENABLE_LIVE_PAYMENTS: 'false',
      },
      `
        import assert from 'node:assert/strict';
        import http from 'node:http';
        import app from './api/index.js';

        const srv = http.createServer(app);
        await new Promise((r) => srv.listen(0, '127.0.0.1', r));
        const { port } = srv.address();
        const base = 'http://127.0.0.1:' + port;

        const healthRes = await fetch(base + '/api/health');
        assert.equal(healthRes.headers.get('x-powered-by'), null);
        const health = await healthRes.json();
        assert.equal(health.status, 'healthy');
        assert.equal(health.environment, 'preview');
        assert.equal(health.environmentSource, 'vercel_env');
        assert.equal(health.databaseInitPolicy.autoMigrate, true);
        assert.equal(health.databaseInitPolicy.autoSeed, false);
        assert.equal(health.runtime, 'vercel-serverless');
        assert.equal(health.storageMode, 'ephemeral-serverless');

        const webhookRes = await fetch(base + '/api/webhooks/razorpay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'payment.captured' }),
        });
        assert.equal(webhookRes.status, 503);

        const cfg = await (await fetch(base + '/api/config/public')).json();
        assert.equal(cfg.environment, 'preview');
        assert.equal(cfg.databaseConfigured, false);
        assert.equal(cfg.paymentsEnabled, false);
        assert.equal(cfg.previewMode, true);

        const prods = await (await fetch(base + '/api/products')).json();
        assert.equal(prods.total, 100);
        for (const p of prods.products) {
          assert.equal('b2bPrice' in p, false);
          assert.equal('tradeMarginPercent' in p, false);
          assert.equal('gstInfo' in p, false);
        }

        const single = await fetch(base + '/api/products/LIL-SHV-01');
        assert.equal(single.status, 200);
        const singleBody = await single.json();
        assert.equal(singleBody.product.sku, 'LIL-SHV-01');

        const missing = await fetch(base + '/api/products/non-existent-sku');
        assert.equal(missing.status, 404);

        const couponOk = await fetch(base + '/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: 'LUXE20', subtotal: 1899 }),
        });
        assert.equal(couponOk.status, 200);
        assert.equal((await couponOk.json()).discountAmount, 380);

        const couponLow = await fetch(base + '/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: 'LUXE20', subtotal: 70 }),
        });
        assert.equal(couponLow.status, 400);

        // Missing DATABASE_URL must refuse fallback file writes on checkout create-order
        const noDbOrder = await fetch(base + '/api/checkout/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [{ productId: 'mm-prod-1', quantity: 1 }],
            paymentMethod: 'Cash on Delivery',
            shippingAddress: {
              fullName: 'Test Buyer',
              phone: '+919845099999',
              addressLine1: '100 Feet Road, Indiranagar',
              city: 'Bengaluru',
              state: 'Karnataka',
              postalCode: '560038',
              country: 'India',
            },
          }),
        });
        assert.equal(noDbOrder.status, 503);

        const payVerify = await fetch(base + '/api/payment/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: 'ord-test', paymentMethod: 'Razorpay' }),
        });
        assert.equal(payVerify.status, 503);

        const reg503 = await fetch(base + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'a@b.com', password: 'StrongPassword!123', name: 'Test' }),
        });
        assert.equal(reg503.status, 503);

        const notFound = await fetch(base + '/api/no-such-route');
        assert.equal(notFound.status, 404);

        srv.close();
        console.log('SCENARIO_A_OK');
      `
    );
    check(noSecretsOut.includes('SCENARIO_A_OK'), 'Preview ESM handler reports environment=preview, blocks auto-seed & checkout file fallback without DATABASE_URL');

    // Scenario B: Vercel Production runtime with unreachable DATABASE_URL disables auto-init & returns degraded JSON
    const degradedOut = runNativeNodeProbe(
      outRoot,
      {
        VERCEL: '1',
        VERCEL_ENV: 'production',
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@127.0.0.1:59999/unavailable',
        GEMINI_API_KEY: undefined,
        RAZORPAY_KEY_SECRET: undefined,
      },
      `
        import assert from 'node:assert/strict';
        import http from 'node:http';
        import app from './api/index.js';

        const srv = http.createServer(app);
        await new Promise((r) => srv.listen(0, '127.0.0.1', r));
        const { port } = srv.address();
        const base = 'http://127.0.0.1:' + port;

        const healthRes = await fetch(base + '/api/health');
        assert.equal(healthRes.status, 200);
        const health = await healthRes.json();
        assert.equal(health.environment, 'production');
        assert.equal(health.databaseInitPolicy.autoMigrate, false);
        assert.equal(health.databaseInitPolicy.autoSeed, false);
        assert.equal(health.storageMode, 'postgres-degraded');
        assert.equal(health.database.configured, true);
        assert.equal(health.database.connected, false);
        assert.equal(health.database.urlFormatValid, true);
        assert.equal(health.database.errorCode, 'CONNECTION_REFUSED');
        assert.equal(JSON.stringify(health).includes('pass@'), false);

        const prodsRes = await fetch(base + '/api/products');
        assert.equal(prodsRes.status, 200);
        assert.equal((await prodsRes.json()).total, 100);

        const regRes = await fetch(base + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'degraded@b.com', password: 'StrongPassword!123', name: 'Test' }),
        });
        assert.equal(regRes.status, 500);
        const regJson = await regRes.json();
        assert.ok(typeof regJson.error === 'string');

        srv.close();
        console.log('SCENARIO_B_OK');
      `
    );
    check(degradedOut.includes('SCENARIO_B_OK'), 'Production ESM handler disables auto-init/auto-seed and survives unreachable DATABASE_URL cleanly');

    // Scenario B2: Ambiguous Vercel runtime (VERCEL=1 without VERCEL_ENV) fails closed
    const ambiguousOut = runNativeNodeProbe(
      outRoot,
      {
        VERCEL: '1',
        VERCEL_ENV: undefined,
        APP_ENV: undefined,
        MARIYAM_ENV: undefined,
        NODE_ENV: 'production',
        DATABASE_URL: undefined,
      },
      `
        import assert from 'node:assert/strict';
        import http from 'node:http';
        import app from './api/index.js';

        const srv = http.createServer(app);
        await new Promise((r) => srv.listen(0, '127.0.0.1', r));
        const { port } = srv.address();
        const base = 'http://127.0.0.1:' + port;

        const health = await (await fetch(base + '/api/health')).json();
        assert.equal(health.environment, 'ambiguous');
        assert.equal(health.databaseInitPolicy.autoMigrate, false);
        assert.equal(health.databaseInitPolicy.autoSeed, false);
        assert.equal(health.databaseInitPolicy.failClosed, true);

        srv.close();
        console.log('SCENARIO_AMBIGUOUS_OK');
      `
    );
    check(ambiguousOut.includes('SCENARIO_AMBIGUOUS_OK'), 'Ambiguous Vercel runtime (missing VERCEL_ENV) fails closed with autoMigrate=false and autoSeed=false');

    // Scenario C (when DATABASE_URL is available in CI or test environment): verify Preview Postgres persistence via compiled ESM entrypoint
    if ((process.env.DATABASE_URL || '').trim()) {
      const dbOut = runNativeNodeProbe(
        outRoot,
        {
          VERCEL: '1',
          VERCEL_ENV: 'preview',
          NODE_ENV: 'production',
          RAZORPAY_KEY_ID: undefined,
          RAZORPAY_KEY_SECRET: undefined,
          ENABLE_LIVE_PAYMENTS: 'false',
        },
        `
          import assert from 'node:assert/strict';
          import http from 'node:http';
          import app from './api/index.js';
          import { closeDatabasePool } from './src/server/db.js';

          const srv = http.createServer(app);
          await new Promise((r) => srv.listen(0, '127.0.0.1', r));
          const { port } = srv.address();
          const base = 'http://127.0.0.1:' + port;

          const health = await (await fetch(base + '/api/health')).json();
          assert.equal(health.status, 'healthy');
          assert.equal(health.environment, 'preview');
          assert.equal(health.databaseInitPolicy.autoMigrate, true);
          assert.equal(health.databaseInitPolicy.autoSeed, false);
          assert.equal(health.storageMode, 'postgres');

          const cfg = await (await fetch(base + '/api/config/public')).json();
          assert.equal(cfg.environment, 'preview');
          assert.equal(cfg.databaseConfigured, true);
          assert.equal(cfg.paymentsEnabled, false);

          const regEmail = 'vercel-esm-' + Date.now() + '@example.com';
          const regRes = await fetch(base + '/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: regEmail, password: 'StrongPassword!123', name: 'Serverless Tester' }),
          });
          assert.equal(regRes.status, 201);
          const regData = await regRes.json();
          assert.ok(regData.token);

          const meRes = await fetch(base + '/api/auth/me', {
            headers: { Authorization: 'Bearer ' + regData.token },
          });
          assert.equal(meRes.status, 200);
          assert.equal((await meRes.json()).user.email, regEmail);

          await closeDatabasePool();
          srv.close();
          console.log('SCENARIO_C_OK');
        `
      );
      check(dbOut.includes('SCENARIO_C_OK'), 'Preview ESM handler executes migrations (no auto-seed) and Postgres auth end-to-end');
    } else {
      console.log('  - Skipping Scenario C (DATABASE_URL not set in current shell)');
    }

    assert.ok(failed === 0);
  } finally {
    fs.rmSync(outRoot, { recursive: true, force: true });
  }

  console.log('\n======================================================');
  console.log(` SERVERLESS RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal serverless test error:', err);
  process.exit(1);
});
