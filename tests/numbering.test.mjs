import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQtNo, formatFullNo, nextQtNo, nextRev, checkManualQtNo, isBelowLast } from '../app/js/numbering.js';

test('normalizeQtNo accepts loose input', () => {
  assert.equal(normalizeQtNo('16'), 'QT016');
  assert.equal(normalizeQtNo('qt16'), 'QT016');
  assert.equal(normalizeQtNo('QT 016'), 'QT016');
  assert.equal(normalizeQtNo(' QT-16 '), 'QT016');
  assert.equal(normalizeQtNo('QT1000'), 'QT1000');
  assert.equal(normalizeQtNo('abc'), null);
  assert.equal(normalizeQtNo('0'), null);
  assert.equal(normalizeQtNo(''), null);
});
test('formatFullNo adds revision suffix', () => {
  assert.equal(formatFullNo('QT015', 0), 'QT015');
  assert.equal(formatFullNo('QT015', 1), 'QT015-R001');
  assert.equal(formatFullNo('QT015', 12), 'QT015-R012');
});
test('nextQtNo continues after max of settings and existing', () => {
  assert.equal(nextQtNo([], 15), 'QT016');
  assert.equal(nextQtNo(['QT016', 'QT020'], 15), 'QT021');
  assert.equal(nextQtNo(['QT003'], 15), 'QT016');
});
test('nextRev is max rev + 1 for that number', () => {
  assert.equal(nextRev([{ qtNo: 'QT015', rev: 0 }, { qtNo: 'QT015', rev: 2 }, { qtNo: 'QT016', rev: 5 }], 'QT015'), 3);
  assert.equal(nextRev([], 'QT015'), 1);
});
test('checkManualQtNo refuses duplicates and junk', () => {
  assert.deepEqual(checkManualQtNo('15', ['QT015']), { ok: false, reason: 'exists', qtNo: 'QT015' });
  assert.deepEqual(checkManualQtNo('17', ['QT015']), { ok: true, qtNo: 'QT017' });
  assert.deepEqual(checkManualQtNo('xx', ['QT015']), { ok: false, reason: 'invalid' });
});

test('isBelowLast flags numbers under the last issued one', () => {
  assert.equal(isBelowLast('QT010', 15), true);
  assert.equal(isBelowLast('QT016', 15), false);
  assert.equal(isBelowLast('QT015', 15), false);
});
