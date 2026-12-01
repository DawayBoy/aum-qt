// Sync with the Google Apps Script endpoint: upload pending PDFs, push dirty records, pull for restore.
import * as store from './store.js';
import { totals, paymentSummary } from './model.js';
import { pdfFilename } from './pdf.js';
import { isUntouched } from './quotes.js';

export class SyncError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export const SYNC_MESSAGES = {
  auth: 'รหัสไม่ถูกต้อง — ตรวจในหน้าตั้งค่า',
  network: 'เชื่อมต่อไม่ได้ จะลองใหม่เมื่อมีเน็ต',
  nourl: 'ยังไม่ได้ใส่ Script URL ในหน้าตั้งค่า',
};

export function client(url, token) {
  return async function post(action, payload = {}) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token, action, ...payload }) });
    } catch { throw new SyncError('network'); }
    let data;
    try { data = await res.json(); } catch { throw new SyncError('network'); }
    if (!data.ok) throw new SyncError(data.error || 'server');
    return data;
  };
}

export async function queuePdf(fullNo, uid) {
  const q = ((await store.get('kv', 'pdfQueue')) || []).filter((x) => x.fullNo !== fullNo);
  q.push({ fullNo, uid });
  await store.put('kv', q, 'pdfQueue');
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const maxNo = (list) => Math.max(0, ...list.map((q) => Number((/^QT(\d+)$/.exec(q.qtNo) || [])[1]) || 0));
let running = null;

/** Upload queued PDFs then push dirty records. Resolves to { pushed, conflicts } or { skipped }. */
export async function flushQueue({ force = false } = {}) {
  if (running && force) await running.catch(() => {});
  running ??= doFlush(force).finally(() => { running = null; });
  return running;
}

async function doFlush(force) {
  const s = await store.getSettings();
  if (!s.scriptUrl) { if (force) throw new SyncError('nourl'); return { skipped: true }; }
  if (!navigator.onLine && !force) return { skipped: true };
  const post = client(s.scriptUrl, s.token);

  // 0) a phone that never synced pulls first, so it cannot overwrite or clash with the Sheet blindly
  if (!s.lastSync) await pullAll();

  // 1) PDFs first, so the pushed rows carry their Drive links. One failing PDF must not block the records.
  let pdfFailed = 0;
  for (const item of (await store.get('kv', 'pdfQueue')) || []) {
    const blob = await store.get('pdfs', item.fullNo);
    const q = await store.get('quotations', item.uid);
    if (blob && q) {
      try {
        const r = await post('uploadPdf', { fullNo: item.fullNo, filename: pdfFilename(q), base64: await blobToBase64(blob) });
        q.pdfUrl = r.url; q.updatedAt = new Date().toISOString(); q.dirty = true;
        await store.put('quotations', q);
        await store.del('pdfs', item.fullNo);
      } catch (e) {
        if (e.code === 'auth') throw e;
        pdfFailed++;
        continue;
      }
    }
    const rest = ((await store.get('kv', 'pdfQueue')) || []).filter((x) => x.fullNo !== item.fullNo);
    await store.put('kv', rest, 'pdfQueue');
  }

  // 2) records
  const allQ = await store.getAll('quotations');
  const allP = await store.getAll('payments');
  const deletedUids = allQ.filter((q) => q.deleted && q.dirty).map((q) => q.uid);
  const quotations = allQ.filter((q) => q.dirty && !q.deleted && !isUntouched(q)).map((q) => {
    const { total } = totals(q.items);
    const sum = paymentSummary(total, allP.filter((p) => p.qtNo === q.qtNo));
    return { ...q, total, paidTotal: sum.paid, balance: sum.balance };
  });
  const payments = allP.filter((p) => p.dirty);
  const catalog = (await store.getAll('catalog')).filter((c) => c.dirty);
  // only issued quotations consume numbers; a draft (or a typo in one) must not move the counter
  const lastQtNo = Math.max(s.lastQtNo, maxNo(allQ.filter((q) => q.issuedAt && !q.deleted)));
  const appSettings = s.appSettingsDirty
    ? { presets: s.presets, priceSites: s.priceSites || {}, pricing: s.pricing, updatedAt: s.appSettingsUpdatedAt }
    : undefined;
  const res = await post('push', { quotations, payments, catalog, lastQtNo, deletedUids, appSettings });

  const refused = new Set((res.conflicts || []).map((c) => c.key));
  const refusedNos = new Set(quotations.filter((q) => refused.has(q.uid)).map((q) => q.qtNo));
  const clean = async (name, sent, key) => {
    for (const x of sent) {
      if (refused.has(x[key]) || (name === 'payments' && refusedNos.has(x.qtNo))) continue;
      const cur = await store.get(name, x[key]);
      if (cur && cur.updatedAt === x.updatedAt) { cur.dirty = false; await store.put(name, cur); }
    }
  };
  await clean('quotations', quotations, 'uid');
  await clean('payments', payments, 'id');
  await clean('catalog', catalog, 'id');
  for (const uid of deletedUids) await store.del('quotations', uid);
  // settings edited again while uploading stay dirty for the next round
  const settingsSent = !!appSettings && (await store.getSettings()).appSettingsUpdatedAt === appSettings.updatedAt;
  if (settingsSent) await store.saveSettings({ appSettingsDirty: false });
  await store.saveSettings({ lastSync: new Date().toISOString(), lastQtNo: Math.max(lastQtNo, res.lastQtNo || 0),
    conflictUids: [...refused], pdfFailed });
  const conflicts = (res.conflicts || []).map((c) => c.fullNo);
  const result = { pushed: quotations.length + payments.length + catalog.length + deletedUids.length + (settingsSent ? 1 : 0), conflicts, pdfFailed };
  window.lastSyncResult = result;
  window.dispatchEvent(new Event('aum:synced'));
  return result;
}

/** Restore from the Sheet: records not edited on this phone are replaced by the Sheet's copy. */
export async function pullAll() {
  const s = await store.getSettings();
  if (!s.scriptUrl) throw new SyncError('nourl');
  const res = await client(s.scriptUrl, s.token)('pull');
  const merge = async (name, list, key) => {
    for (const x of list || []) {
      const cur = await store.get(name, x[key]);
      if (!cur || !cur.dirty) await store.put(name, { ...x, dirty: false });
    }
  };
  await merge('quotations', res.quotations, 'uid');
  await merge('payments', res.payments, 'id');
  await merge('catalog', res.catalog, 'id');
  await applyAppSettings(res.appSettings);
  await store.saveSettings({ lastQtNo: Math.max(s.lastQtNo, res.lastQtNo || 0), catalogSeeded: s.catalogSeeded || !!(res.catalog || []).length });
  window.dispatchEvent(new Event('aum:synced'));
  return (res.quotations || []).length;
}

/** Take the Sheet's settings unless this phone has unpushed changes or a newer copy. */
async function applyAppSettings(remote) {
  if (!remote || typeof remote !== 'object') return;
  const cur = await store.getSettings();
  if (cur.appSettingsDirty) return;
  if (cur.appSettingsUpdatedAt && String(remote.updatedAt || '') <= cur.appSettingsUpdatedAt) return;
  const patch = {};
  for (const k of store.APP_SETTING_KEYS) if (remote[k] && typeof remote[k] === 'object') patch[k] = remote[k];
  await store.saveSettings({ ...patch, appSettingsUpdatedAt: remote.updatedAt || new Date().toISOString() });
}

export function syncErrorText(e) {
  return SYNC_MESSAGES[e?.code] || `ซิงก์ไม่สำเร็จ: ${e?.message || e}`;
}
