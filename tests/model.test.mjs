import test from 'node:test';
import assert from 'node:assert/strict';
import { newQuotation, reviseQuotation, canEditContent, totals, paymentSummary } from '../app/js/model.js';
import { qt015, qt015Payments } from './fixtures/qt015.js';

test('totals of QT015 is 10,185.00 and ignores note rows', () => {
  assert.equal(totals(qt015().items).total, 1018500);
});
test('paymentSummary subtracts payments', () => {
  assert.deepEqual(paymentSummary(1018500, qt015Payments()), { paid: 500000, balance: 518500, over: 0 });
});
test('paymentSummary reports overpayment instead of negative balance', () => {
  assert.deepEqual(paymentSummary(1018500, [{ amount: 1100000 }]), { paid: 1100000, balance: 0, over: 81500 });
});
test('paymentSummary ignores deleted payments', () => {
  assert.equal(paymentSummary(1000, [{ amount: 500, deleted: true }]).paid, 0);
});
test('newQuotation uses spec defaults', () => {
  const q = newQuotation({ qtNo: 'QT016', date: '2026-12-01' });
  assert.equal(q.fullNo, 'QT016'); assert.equal(q.rev, 0); assert.equal(q.status, 'draft');
  assert.equal(q.paymentTerms, 'Payment 100% After Work'); assert.equal(q.validityDays, 30);
  assert.equal(q.note, 'งานติดตั้ง รับประกัน 1 ปี (ไม่รวมอุปกรณ์ที่ลูกค้าจัดหามาเอง)');
  assert.ok(q.uid); assert.deepEqual(q.items, []); assert.equal(q.dirty, true);
});
test('reviseQuotation makes an independent draft copy', () => {
  const q = { ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00Z' };
  const r = reviseQuotation(q, 1);
  assert.equal(r.fullNo, 'QT015-R001'); assert.equal(r.qtNo, 'QT015'); assert.equal(r.rev, 1);
  assert.equal(r.status, 'draft'); assert.equal(r.issuedAt, null); assert.notEqual(r.uid, q.uid);
  r.items[0].qty = 99;
  assert.equal(q.items[0].qty, 2);
});
test('a version that was ever issued stays locked even if set back to draft', () => {
  assert.equal(canEditContent({ status: 'draft', issuedAt: '2026-11-30T10:00:00Z' }), false);
  assert.equal(canEditContent({ status: 'draft', issuedAt: null }), true);
});
test('new records carry a fixed createdAt', () => {
  const q = newQuotation({ qtNo: 'QT016', date: '2026-12-01' });
  assert.ok(q.createdAt); assert.equal(q.createdAt, q.updatedAt);
});
test('only drafts can edit content', () => {
  assert.equal(canEditContent({ status: 'draft' }), true);
  assert.equal(canEditContent({ status: 'sent' }), false);
  assert.equal(canEditContent({ status: 'approved' }), false);
});
