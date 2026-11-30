// Sync status pill; refreshes itself after each sync.
import { h, icon } from './dom.js';
import * as store from './store.js';
import { isUntouched } from './quotes.js';

export async function pendingCount() {
  return (await store.dirty('quotations')).filter((q) => !isUntouched(q)).length + (await store.dirty('payments')).length;
}

export async function syncPill() {
  const el = await buildPill();
  const update = async () => { if (!el.isConnected) return window.removeEventListener('aum:synced', update); el.replaceWith(await syncPill()); window.removeEventListener('aum:synced', update); };
  window.addEventListener('aum:synced', update);
  return el;
}

async function buildPill() {
  const s = await store.getSettings();
  const n = await pendingCount();
  if (!navigator.onLine) return h('span', { class: 'pill warn' }, 'ออฟไลน์');
  if (!s.scriptUrl) return h('a', { class: 'pill warn', href: '#/settings' }, 'ยังไม่ตั้งค่า Sheet');
  if (n) return h('span', { class: 'pill warn' }, icon('sync', 14), `รอซิงก์ ${n} รายการ`);
  if (s.pdfFailed && ((await store.get('kv', 'pdfQueue')) || []).length) return h('a', { class: 'pill warn', href: '#/settings' }, 'PDF ยังไม่ขึ้น Drive');
  const t = s.lastSync ? new Date(s.lastSync).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '-';
  return h('span', { class: 'pill ok' }, icon('check', 14), `ซิงก์ล่าสุด ${t}`);
}
