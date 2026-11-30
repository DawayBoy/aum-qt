import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const appDir = new URL('../app/', import.meta.url).pathname;
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.relative(appDir, path.join(dir, d.name))]);
}

test('service worker precaches every shipped app file', () => {
  const sw = fs.readFileSync(path.join(appDir, 'sw.js'), 'utf8');
  const list = JSON.parse(/const ASSETS = (\[[\s\S]*?\]);/.exec(sw)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  const shipped = walk(appDir).filter((f) => f !== 'sw.js' && !/\.(LICENSE|txt)$/.test(f)).sort();
  assert.deepEqual([...list].filter((f) => f !== './').sort(), shipped);
});
test('manifest is installable', () => {
  const m = JSON.parse(fs.readFileSync(path.join(appDir, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.name, 'AUM ใบเสนอราคา'); assert.equal(m.short_name, 'AUM QT');
  assert.equal(m.display, 'standalone'); assert.equal(m.theme_color, '#0F2A44'); assert.equal(m.start_url, './');
  const sizes = m.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(appDir, i.src)), i.src);
});

test('navigation is served from cache first so a dead connection cannot hang the app', async () => {
  const vm = await import('node:vm');
  const handlers = {};
  const cached = { cached: true };
  const ctx = {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, location: { origin: 'https://x.github.io' } },
    caches: { match: async () => cached, open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [] },
    fetch: () => new Promise(() => {}), URL,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, 'sw.js'), 'utf8'), ctx);
  let responded;
  handlers.fetch({ request: { url: 'https://x.github.io/aum-qt/', method: 'GET', mode: 'navigate' }, respondWith: (p) => { responded = p; }, waitUntil: () => {} });
  const res = await Promise.race([responded, new Promise((r) => setTimeout(() => r('timeout'), 500))]);
  assert.equal(res, cached);
});
test('service worker does not force-activate under a running page', () => {
  const sw = fs.readFileSync(path.join(appDir, 'sw.js'), 'utf8');
  assert.ok(!sw.includes('skipWaiting'));
});
test('deploy workflow stamps the cache version with the commit', () => {
  const wf = fs.readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(wf, /sed -i .*aum-qt-v1.*github\.sha.*app\/sw\.js/);
});
