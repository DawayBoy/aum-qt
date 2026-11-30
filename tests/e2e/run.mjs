// Minimal e2e runner: serves the repo root, runs every tests/e2e/*.spec.mjs.
// Each spec exports `tests`: [{ name, fn: async ({ browser, base }) => {} }].
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire('/opt/node-tools/');
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const port = 8000 + Math.floor(Math.random() * 900);
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { await fetch(base + '/package.json'); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
}

const filter = process.argv[2];
let failed = 0, passed = 0;
try {
  await waitForServer();
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const dir = path.join(root, 'tests/e2e');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.spec.mjs')).sort()) {
    if (filter && !f.includes(filter)) continue;
    const { tests } = await import(pathToFileURL(path.join(dir, f)));
    for (const t of tests) {
      try { await t.fn({ browser, base }); passed++; console.log(`ok - ${f} › ${t.name}`); }
      catch (e) { failed++; console.log(`not ok - ${f} › ${t.name}\n  ${String(e.stack || e).split('\n').slice(0, 4).join('\n  ')}`); }
    }
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(`# pass ${passed}\n# fail ${failed}`);
process.exit(failed ? 1 : 0);
