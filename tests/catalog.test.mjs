import test from 'node:test';
import assert from 'node:assert/strict';
import { searchCatalog, priceGuideLinks, seedCatalog, PRICE_SITES, guideText } from '../app/js/catalog.js';

test('seedCatalog has the 9 QT015 items with prices', () => {
  const s = seedCatalog();
  assert.equal(s.length, 9);
  const wire = s.find((c) => c.name === 'สายไฟ THW 1*16 SQMM สีดำ');
  assert.equal(wire.myPrice, 14500); assert.equal(wire.unit, 'เมตร'); assert.equal(wire.category, 'สายไฟ');
});
test('searchCatalog matches Thai substrings, case-insensitive, recent first', () => {
  const s = seedCatalog();
  s.find((c) => c.name.includes('1*10')).lastUsed = '2026-11-30T00:00:00Z';
  const r = searchCatalog(s, 'สายไฟ thw');
  assert.equal(r.length, 2);
  assert.ok(r[0].name.includes('1*10'));
  assert.equal(searchCatalog(s, '').length, 9);
});
test('priceGuideLinks fills URL templates with the encoded name', () => {
  const l = priceGuideLinks('ท่อร้อยสายไฟ 1 นิ้ว');
  const enc = encodeURIComponent('ท่อร้อยสายไฟ 1 นิ้ว');
  assert.equal(l.thaiwatsadu, PRICE_SITES.thaiwatsadu.replace('{q}', enc));
  assert.equal(l.homepro, PRICE_SITES.homepro.replace('{q}', enc));
  assert.ok(l.thaiwatsadu.startsWith('https://www.thaiwatsadu.com/'));
  assert.ok(l.homepro.startsWith('https://www.homepro.co.th/'));
  const custom = priceGuideLinks('x', { thaiwatsadu: 'https://a/{q}', homepro: 'https://b?q={q}' });
  assert.deepEqual(custom, { thaiwatsadu: 'https://a/x', homepro: 'https://b?q=x' });
});
test('guideText summarizes reference prices', () => {
  assert.equal(guideText({ twPrice: 13900, hpPrice: 14900, refUpdated: '2026-11-28' }), 'ไทวัสดุ ฿139.00 · โฮมโปร ฿149.00 · อัปเดต 28/11');
  assert.equal(guideText({ twPrice: 0, hpPrice: 0 }), 'ยังไม่มีราคาอ้างอิง');
  assert.equal(guideText({ twPrice: 13900, hpPrice: 0, refUpdated: '' }), 'ไทวัสดุ ฿139.00');
});
