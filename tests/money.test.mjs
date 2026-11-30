import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, parseQty, fmt, lineAmount } from '../app/js/money.js';

test('parseAmount handles commas, decimals, spaces and junk', () => {
  assert.equal(parseAmount('3,000'), 300000);
  assert.equal(parseAmount('1,250.50'), 125050);
  assert.equal(parseAmount(' 285 '), 28500);
  assert.equal(parseAmount(90), 9000);
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('')));
});
test('parseQty keeps decimals', () => {
  assert.equal(parseQty('2.5'), 2.5);
  assert.equal(parseQty('1,000'), 1000);
  assert.ok(Number.isNaN(parseQty('x')));
});
test('lineAmount rounds to satang without float error', () => {
  assert.equal(lineAmount(15, 14500), 217500);
  assert.equal(lineAmount(0.1, 30), 3);
  assert.equal(lineAmount(2.5, 9000), 22500);
});
test('fmt formats with thousands and 2 decimals', () => {
  assert.equal(fmt(1018500), '10,185.00');
  assert.equal(fmt(-300000), '-3,000.00');
  assert.equal(fmt(5), '0.05');
});
