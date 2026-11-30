// App-level operations on quotations (store + model + numbering).
import * as store from './store.js';
import { newQuotation, reviseQuotation, uid, totals, paymentSummary } from './model.js';
import { nextQtNo, nextRev } from './numbering.js';
import { todayIso } from './date.js';

const now = () => new Date().toISOString();

export async function allQuotations() {
  return (await store.getAll('quotations')).filter((q) => !q.deleted);
}

export async function existingQtNos() {
  return [...new Set((await allQuotations()).map((q) => q.qtNo))];
}

export async function upcomingQtNo() {
  const s = await store.getSettings();
  return nextQtNo(await existingQtNos(), s.lastQtNo);
}

export async function save(q) {
  q.updatedAt = now();
  q.dirty = true;
  await store.put('quotations', q);
  return q;
}

export async function createNew() {
  return save(newQuotation({ qtNo: await upcomingQtNo(), date: todayIso() }));
}

export async function upcomingRevNo(qtNo) {
  return nextRev(await allQuotations(), qtNo);
}

export async function createRevision(q) {
  const r = reviseQuotation(q, await upcomingRevNo(q.qtNo));
  r.date = todayIso();
  return save(r);
}

export async function createFromTemplate(q) {
  const t = newQuotation({ qtNo: await upcomingQtNo(), date: todayIso() });
  Object.assign(t, {
    items: structuredClone(q.items), paymentTerms: q.paymentTerms, validityDays: q.validityDays, note: q.note,
  });
  return save(t);
}

/** Latest revision of each QT number, newest number first. */
export function latestPerNumber(list) {
  const by = new Map();
  for (const q of list) if (!by.has(q.qtNo) || by.get(q.qtNo).rev < q.rev) by.set(q.qtNo, q);
  return [...by.values()].sort((a, b) => b.qtNo.localeCompare(a.qtNo, 'en', { numeric: true }));
}

export async function paymentsFor(qtNo) {
  return (await store.getAll('payments')).filter((p) => p.qtNo === qtNo && !p.deleted);
}

export async function savePayment(p) {
  p.updatedAt = now();
  p.dirty = true;
  await store.put('payments', p);
  return p;
}

export function summary(q, payments) {
  const { total } = totals(q.items);
  return { total, ...paymentSummary(total, payments) };
}

export { uid };
