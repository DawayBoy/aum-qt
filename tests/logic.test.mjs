import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { qt015, qt015Payments } from './fixtures/qt015.js';

const L = {};
vm.createContext(L);
vm.runInContext(fs.readFileSync(new URL('../apps-script/Logic.gs', import.meta.url), 'utf8'), L);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('SCHEMA has spec tabs and key columns', () => {
  assert.deepEqual(Object.keys(L.SCHEMA), ['Quotations', 'Items', 'Payments', 'Catalog']);
  for (const c of ['qt_no', 'revision', 'full_no', 'customer_name', 'total', 'paid_total', 'balance', 'status', 'pdf_url'])
    assert.ok(L.SCHEMA.Quotations.includes(c), c);
});
test('quotation round-trips through rows with baht amounts', () => {
  const q = { ...qt015(), total: 1018500, paidTotal: 500000, balance: 518500 };
  const qRows = L.toRows('Quotations', [q]);
  const iRows = L.toRows('Items', [q]);
  const col = (name) => L.SCHEMA.Quotations.indexOf(name);
  assert.equal(qRows[0][col('total')], 10185);
  assert.equal(qRows[0][col('balance')], 5185);
  assert.equal(qRows[0][col('full_no')], 'QT015');
  assert.equal(iRows.length, 10);
  assert.equal(iRows[6][L.SCHEMA.Items.indexOf('amount')], 2175);
  assert.equal(iRows[6][L.SCHEMA.Items.indexOf('highlight')], true);
  const back = plain(L.fromRows('Quotations', qRows, iRows))[0];
  const orig = qt015();
  assert.deepEqual(back.items, orig.items);
  assert.deepEqual(back.customer, orig.customer);
  assert.equal(back.uid, orig.uid); assert.equal(back.rev, 0); assert.equal(back.validityDays, 30);
});
test('payments and catalog round-trip', () => {
  const p = qt015Payments();
  const back = plain(L.fromRows('Payments', L.toRows('Payments', p)));
  assert.equal(back[0].amount, 300000); assert.equal(back[1].type, 'เบิกเงินล่วงหน้า'); assert.equal(back[0].deleted, false);
  const c = [{ id: 'c1', name: 'สาย', unit: 'เมตร', myPrice: 14550, twPrice: 13900, hpPrice: 0, refUpdated: '2026-11-28', twUrl: '', hpUrl: '', category: 'สายไฟ', lastUsed: '', updatedAt: 'x', deleted: false }];
  const cb = plain(L.fromRows('Catalog', L.toRows('Catalog', c)))[0];
  assert.equal(cb.myPrice, 14550); assert.equal(cb.twPrice, 13900); assert.equal(cb.name, 'สาย');
});
test('mergeUpsert: newer wins, older ignored, new appended', () => {
  const header = ['id', 'v', 'updated_at'];
  const existing = [['a', 1, '2026-01-02'], ['b', 1, '2026-01-02']];
  const incoming = [['a', 2, '2026-01-03'], ['b', 9, '2026-01-01'], ['c', 3, '2026-01-01']];
  const r = L.mergeUpsert(header, existing, incoming, 'id', 'updated_at');
  assert.deepEqual(plain(r.rows), [['a', 2, '2026-01-03'], ['b', 1, '2026-01-02'], ['c', 3, '2026-01-01']]);
  assert.deepEqual(plain(r.conflicts), []);
});
test('mergeUpsert reports same full_no with a different uid as conflict', () => {
  const header = ['uid', 'full_no', 'updated_at'];
  const r = L.mergeUpsert(header, [['u1', 'QT016', '2026-01-01']], [['u2', 'QT016', '2026-01-02']], 'uid', 'updated_at', 'full_no');
  assert.deepEqual(plain(r.rows), [['u1', 'QT016', '2026-01-01']]);
  assert.deepEqual(plain(r.conflicts), [{ key: 'u2', fullNo: 'QT016', reason: 'exists' }]);
});

test('status is stored in Thai in the Sheet and read back as code', () => {
  const q = { ...qt015(), status: 'approved', total: 0, paidTotal: 0, balance: 0 };
  const row = L.toRows('Quotations', [q])[0];
  assert.equal(row[L.SCHEMA.Quotations.indexOf('status')], 'อนุมัติ');
  assert.equal(plain(L.fromRows('Quotations', [row], []))[0].status, 'approved');
});
test('payments of refused quotation numbers are held back', () => {
  const pays = [{ qtNo: 'QT016', id: 'a' }, { qtNo: 'QT015', id: 'b' }];
  const qs = [{ uid: 'u1', qtNo: 'QT016' }, { uid: 'u2', qtNo: 'QT015' }];
  assert.deepEqual(plain(L.acceptedPayments(pays, qs, [{ key: 'u1' }])).map((p) => p.id), ['b']);
});
test('deleted quotations are removed from rows', () => {
  const header = L.SCHEMA.Quotations;
  const row = (uid) => header.map((h) => (h === 'uid' ? uid : ''));
  assert.deepEqual(plain(L.withoutUids([row('a'), row('b')], ['a'])).map((r) => r[0]), ['b']);
});

test('app settings pack/unpack round-trips and rejects bad JSON', () => {
  const x = { presets: { validity: [7, 30] }, priceSites: { homepro: 'https://h/{q}' }, pricing: { markupPct: 15, byCategory: { 'สายไฟ': 12.5 }, staleDays: 45 }, updatedAt: '2026-12-01T00:00:00.000Z' };
  assert.deepEqual(plain(L.unpackAppSettings(L.packAppSettings(x))), x);
  assert.equal(L.unpackAppSettings('{bad'), null);
  assert.equal(L.unpackAppSettings(''), null);
});
