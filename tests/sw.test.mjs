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
