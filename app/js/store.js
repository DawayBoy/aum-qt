import { DEFAULTS } from './model.js';

const DB = 'aum-qt';
const VERSION = 1;
let dbp = null;

function open() {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('quotations', { keyPath: 'uid' });
      d.createObjectStore('payments', { keyPath: 'id' });
      d.createObjectStore('catalog', { keyPath: 'id' });
      d.createObjectStore('kv');
      d.createObjectStore('pdfs');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function run(store, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const get = (store, key) => run(store, 'readonly', (s) => s.get(key));
export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const put = (store, obj, key) => run(store, 'readwrite', (s) => (key === undefined ? s.put(obj) : s.put(obj, key)));
export const del = (store, key) => run(store, 'readwrite', (s) => s.delete(key));
export const dirty = async (store) => (await getAll(store)).filter((x) => x.dirty);

export const DEFAULT_SETTINGS = {
  lastQtNo: 15,
  scriptUrl: '',
  token: '',
  lastSync: null,
  presets: {
    paymentTerms: [DEFAULTS.paymentTerms, 'มัดจำ 50% ก่อนเริ่มงาน ส่วนที่เหลือชำระหลังเสร็จงาน'],
    validity: [7, 15, 30],
    notes: [DEFAULTS.note],
  },
  pricing: { markupPct: 13, byCategory: {}, staleDays: 60 },
};

export async function getSettings() {
  const s = (await get('kv', 'settings')) || {};
  return { ...structuredClone(DEFAULT_SETTINGS), ...s, presets: { ...structuredClone(DEFAULT_SETTINGS.presets), ...structuredClone(s.presets || {}) }, pricing: { ...DEFAULT_SETTINGS.pricing, ...(s.pricing || {}), byCategory: { ...(s.pricing?.byCategory || {}) } } };
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await put('kv', next, 'settings');
  return next;
}

// Settings that follow the user to a new phone (synced to the Sheet as one JSON value).
export const APP_SETTING_KEYS = ['presets', 'priceSites', 'pricing'];

/** Save presets / price sites / pricing; marks them for upload only when something actually changed. */
export async function saveAppSettings(patch) {
  const cur = await getSettings();
  const changed = APP_SETTING_KEYS.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(cur[k]));
  if (!changed) return cur;
  return saveSettings({ ...patch, appSettingsDirty: true, appSettingsUpdatedAt: new Date().toISOString() });
}
