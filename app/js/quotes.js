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

let changedTimer;
/** Ask the app to sync soon (debounced) after any local change. */
export function notifyChanged() {
  clearTimeout(changedTimer);
  changedTimer = setTimeout(() => window.dispatchEvent(new Event('aum:changed')), 1500);
}

export async function save(q) {
  q.updatedAt = now();
  q.dirty = true;
  await store.put('quotations', q);
  notifyChanged();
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
  // the quotation rows carry paid_total / balance, so they must be re-sent too
  for (const q of await allQuotations()) {
    if (q.qtNo === p.qtNo) { q.updatedAt = now(); q.dirty = true; await store.put('quotations', q); }
  }
  notifyChanged();
  return p;
}

/** Delete a never-issued draft. Untouched ones vanish; others are removed from the Sheet on next sync. */
export async function deleteDraft(q) {
  if (q.issuedAt) throw new Error('issued versions cannot be deleted');
  const siblings = (await allQuotations()).filter((x) => x.qtNo === q.qtNo && x.uid !== q.uid);
  if (!siblings.length) {
    for (const p of await paymentsFor(q.qtNo)) { p.deleted = true; await savePayment(p); }
  }
  if (isUntouched(q)) { await store.del('quotations', q.uid); return; }
  q.deleted = true; q.updatedAt = now(); q.dirty = true;
  await store.put('quotations', q);
  notifyChanged();
}

/** Give a quotation number (all its local versions and payments) a new number. Used to resolve Sheet conflicts. */
export async function renumber(oldQtNo, newQtNo) {
  const { formatFullNo } = await import('./numbering.js');
  for (const x of await allQuotations()) {
    if (x.qtNo !== oldQtNo) continue;
    x.qtNo = newQtNo; x.fullNo = formatFullNo(newQtNo, x.rev); x.updatedAt = now(); x.dirty = true;
    await store.put('quotations', x);
  }
  for (const p of await store.getAll('payments')) {
    if (p.qtNo !== oldQtNo) continue;
    p.qtNo = newQtNo; p.updatedAt = now(); p.dirty = true;
    await store.put('payments', p);
  }
  notifyChanged();
}

export function summary(q, payments) {
  const { total } = totals(q.items);
  return { total, ...paymentSummary(total, payments) };
}

export { uid };

export const isUntouched = (q) => q.rev === 0 && q.status === 'draft' && !q.customer.name && !q.items.length;

/** Turn an untouched new draft into a Revise of an existing number. */
export async function switchToRevision(draft, qtNo) {
  const versions = (await allQuotations()).filter((x) => x.qtNo === qtNo);
  const latest = versions.sort((a, b) => b.rev - a.rev)[0];
  const r = await createRevision(latest);
  if (isUntouched(draft)) await store.del('quotations', draft.uid);
  return r;
}

export function debounce(fn, ms = 400) {
  let t = null;
  let last = [];
  const d = (...a) => { last = a; clearTimeout(t); t = setTimeout(() => { t = null; fn(...last); }, ms); };
  d.flush = () => { const pending = t !== null; clearTimeout(t); t = null; return pending ? fn(...last) : undefined; };
  return d;
}
