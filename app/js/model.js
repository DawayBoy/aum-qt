import { lineAmount } from './money.js';
import { formatFullNo } from './numbering.js';

export const DEFAULTS = {
  paymentTerms: 'Payment 100% After Work',
  validityDays: 30,
  note: 'งานติดตั้ง รับประกัน 1 ปี (ไม่รวมอุปกรณ์ที่ลูกค้าจัดหามาเอง)',
};
export const PAYMENT_TYPES = ['มัดจำ', 'เบิกเงินล่วงหน้า', 'ชำระงวด', 'อื่นๆ'];
export const STATUS_LABEL = { draft: 'ร่าง', sent: 'ส่งแล้ว', approved: 'อนุมัติ', rejected: 'ไม่ผ่าน' };

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
const now = () => new Date().toISOString();

export function newQuotation({ qtNo, date }) {
  const q = {
    uid: uid(), qtNo, rev: 0, fullNo: formatFullNo(qtNo, 0), date,
    customer: { name: '', address: '', phone: '', taxId: '' },
    paymentTerms: DEFAULTS.paymentTerms, validityDays: DEFAULTS.validityDays, note: DEFAULTS.note,
    items: [], status: 'draft', issuedAt: null, pdfUrl: '', createdAt: '', updatedAt: '', dirty: true,
  };
  q.createdAt = q.updatedAt = now();
  return q;
}

export function reviseQuotation(q, rev) {
  const copy = structuredClone(q);
  return {
    ...copy, uid: uid(), rev, fullNo: formatFullNo(q.qtNo, rev),
    status: 'draft', issuedAt: null, pdfUrl: '', createdAt: now(), updatedAt: now(), dirty: true,
  };
}

export function newPayment(qtNo, type = PAYMENT_TYPES[0], date = '') {
  const t = now();
  return { id: uid(), qtNo, type, label: '', amount: 0, date, note: '', createdAt: t, updatedAt: t, dirty: true, deleted: false };
}

export const canEditContent = (q) => q.status === 'draft' && !q.issuedAt;

export function itemAmount(item) {
  return item.type === 'item' ? lineAmount(item.qty || 0, item.unitPrice || 0) : 0;
}

export function totals(items) {
  return { total: items.reduce((s, i) => s + itemAmount(i), 0) };
}

export function paymentSummary(total, payments) {
  const paid = payments.filter((p) => !p.deleted).reduce((s, p) => s + (p.amount || 0), 0);
  return { paid, balance: Math.max(total - paid, 0), over: Math.max(paid - total, 0) };
}
