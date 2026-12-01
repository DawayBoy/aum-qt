import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestedPrice, ageDays, isStale, suggestionText, marketBase, markupFor, staleLabel } from '../app/js/pricing.js';

const P = { markupPct: 13, byCategory: {}, staleDays: 60 };

test('suggestedPrice uses the higher shop and rounds up to whole baht', () => {
  assert.deepEqual(suggestedPrice({ twPrice: 12800, hpPrice: 13500, category: 'สายไฟ' }, P), { base: 13500, shop: 'โฮมโปร', pct: 13, price: 15300 });
  assert.equal(suggestedPrice({ twPrice: 12800, hpPrice: 0, category: '' }, P).price, 14500);
});
test('no market price or labor → no suggestion', () => {
  assert.equal(suggestedPrice({ twPrice: 0, hpPrice: 0, category: 'สายไฟ' }, P), null);
  assert.equal(suggestedPrice({ twPrice: 50000, hpPrice: 0, category: 'ค่าแรง' }, P), null);
  assert.equal(marketBase({}), null);
  assert.equal(markupFor('ค่าแรง', P), null);
});
test('exact baht is not bumped', () => {
  assert.equal(suggestedPrice({ twPrice: 10000, hpPrice: 0, category: 'อุปกรณ์' }, P).price, 11300);
  assert.equal(suggestedPrice({ twPrice: 10000, hpPrice: 0, category: 'เบรกเกอร์' }, { ...P, byCategory: { 'เบรกเกอร์': 12.5 } }).price, 11300);
});
test('ageDays and isStale', () => {
  assert.equal(ageDays('2026-10-01', '2026-12-01'), 61);
  assert.equal(ageDays('', '2026-12-01'), null);
  assert.equal(isStale({ twPrice: 100, refUpdated: '2026-10-01' }, P, '2026-12-01'), true);
  assert.equal(isStale({ twPrice: 100, refUpdated: '2026-11-01' }, P, '2026-12-01'), false);
  assert.equal(isStale({ twPrice: 0, hpPrice: 0, refUpdated: '' }, P, '2026-12-01'), true);
});
test('suggestionText', () => {
  assert.equal(suggestionText(suggestedPrice({ twPrice: 12800, hpPrice: 13500 }, P)), 'ราคาแนะนำ ฿153.00 (ตลาด ฿135.00 โฮมโปร + 13%)');
});

test('staleLabel names why a price needs updating', () => {
  const T = '2026-12-01';
  assert.equal(staleLabel({ twPrice: 0, hpPrice: 0, category: 'สายไฟ' }, P, T), '⚠ ยังไม่มีราคาตลาด');
  assert.equal(staleLabel({ twPrice: 100, refUpdated: '', category: 'สายไฟ' }, P, T), '⚠ ไม่ทราบวันที่อัปเดตราคา');
  assert.equal(staleLabel({ twPrice: 100, refUpdated: '2026-09-17', category: 'สายไฟ' }, P, T), '⚠ ราคาเก่า 75 วัน');
  assert.equal(staleLabel({ twPrice: 100, refUpdated: '2026-11-20', category: 'สายไฟ' }, P, T), null);
  assert.equal(staleLabel({ twPrice: 0, category: 'ค่าแรง' }, P, T), null);
});
