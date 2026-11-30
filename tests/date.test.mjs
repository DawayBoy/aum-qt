import test from 'node:test';
import assert from 'node:assert/strict';
import { toBE, todayIso } from '../app/js/date.js';

test('toBE converts ISO to Buddhist DD/MM/YYYY', () => {
  assert.equal(toBE('2026-11-30'), '30/11/2569');
  assert.equal(toBE('2026-01-05'), '05/01/2569');
  assert.equal(toBE(''), '');
});
test('todayIso returns YYYY-MM-DD', () => {
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});
