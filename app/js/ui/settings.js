import { h } from '../dom.js';
import * as store from '../store.js';
import { topbar, field, toast } from './components.js';
import { PRICE_SITES, CATEGORIES } from '../catalog.js';
import { NO_MARKUP } from '../pricing.js';
import { flushQueue, pullAll, syncErrorText } from '../sync.js';

export async function renderSettings(root, status = '') {
  const s = await store.getSettings();
  const url = h('input', { type: 'url', value: s.scriptUrl, placeholder: 'https://script.google.com/macros/s/…/exec', id: 'set-url' });
  const token = h('input', { type: 'text', value: s.token, autocomplete: 'off', id: 'set-token' });
  const last = h('input', { type: 'number', inputmode: 'numeric', min: '0', value: String(s.lastQtNo), id: 'set-last' });
  const sites = { ...PRICE_SITES, ...(s.priceSites || {}) };
  const tw = h('input', { type: 'url', value: sites.thaiwatsadu });
  const hp = h('input', { type: 'url', value: sites.homepro });
  const num = (v, attrs = {}) => h('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: v ?? '', ...attrs });
  const pct = num(s.pricing.markupPct);
  const cats = CATEGORIES.filter((c) => c !== NO_MARKUP);
  const catIn = Object.fromEntries(cats.map((c) => [c, num(s.pricing.byCategory[c], { placeholder: 'ใช้ค่ารวม' })]));
  const stale = num(s.pricing.staleDays, { step: '1', min: '1' });
  const readPricing = () => {
    const n = (el) => { const v = parseFloat(el.value); return Number.isFinite(v) && v >= 0 ? v : null; };
    const byCategory = {};
    for (const c of cats) { const v = n(catIn[c]); if (v !== null) byCategory[c] = v; }
    const days = parseInt(stale.value, 10);
    return { markupPct: n(pct) ?? s.pricing.markupPct, byCategory, staleDays: days >= 1 ? days : s.pricing.staleDays };
  };
  let shownPricing = JSON.stringify(readPricing());
  const save = async () => {
    const site = (el, def) => (el.value.includes('{q}') ? el.value.trim() : def);
    const lastNo = Math.max(0, parseInt(last.value, 10) || 0);
    await store.saveSettings({ scriptUrl: url.value.trim(), token: token.value.trim(), ...(lastNo !== s.lastQtNo ? { lastQtNo: lastNo } : {}) });
    const priceSites = { thaiwatsadu: site(tw, PRICE_SITES.thaiwatsadu), homepro: site(hp, PRICE_SITES.homepro) };
    // compare with what the page showed, so pressing a button with untouched defaults never marks settings as edited
    const sitesChanged = priceSites.thaiwatsadu !== sites.thaiwatsadu || priceSites.homepro !== sites.homepro;
    const pricing = readPricing();
    const pricingChanged = JSON.stringify(pricing) !== shownPricing;
    await store.saveAppSettings({ ...(sitesChanged ? { priceSites } : {}), ...(pricingChanged ? { pricing } : {}) });
    shownPricing = JSON.stringify(pricing);
    Object.assign(sites, priceSites);
    toast('บันทึกแล้ว');
  };
  const msg = h('p', { class: 'field', role: 'status' }, status);
  const act = async (fn) => {
    await save();
    msg.textContent = 'กำลังทำงาน…';
    let text;
    try { text = await fn(); } catch (e) { msg.textContent = syncErrorText(e); return; }
    // redraw so every field shows what the sync/restore left in storage (never a stale form)
    await renderSettings(root, text);
  };
  root.replaceChildren(
    topbar({ title: h('b', {}, 'ตั้งค่า'), back: '#/' }),
    h('main', { class: 'view' },
      h('section', { class: 'card' }, h('h3', {}, 'เชื่อม Google Sheet'),
        field('Script URL', url), field('รหัสลับ (token)', token),
        h('p', { class: 'field' }, 'ดูวิธีได้จากคู่มือติดตั้ง (docs/setup-th.md)')),
      h('section', { class: 'card' }, h('h3', {}, 'เลขที่ใบเสนอราคา'),
        field('เลข QT ล่าสุด', last, h('span', { class: 'hint' }, 'ใบใหม่จะรันต่อจากเลขนี้ หรือจากเลขสูงสุดที่มีในแอป'))),
      h('section', { class: 'card' }, h('h3', {}, 'ตั้งราคาขาย'),
        field('% ค่าดำเนินการ (ทุกหมวด)', pct, h('span', { class: 'hint' }, 'ราคาแนะนำ = ราคาตลาด (ร้านที่แพงกว่า) + % นี้ ปัดขึ้นเป็นบาทเต็ม · ค่าแรงไม่บวก')),
        h('div', { class: 'cols2' }, ...cats.map((c) => field(`% ${c}`, catIn[c]))),
        field('ราคาเก่าเมื่อเกิน (วัน)', stale)),
      h('section', { class: 'card' }, h('h3', {}, 'ลิงก์ค้นหาราคา ({q} = ชื่อสินค้า)'),
        field('ไทวัสดุ', tw), field('โฮมโปร', hp),
        h('a', { class: 'btn', href: '#/prices' }, 'ไปหน้าอัปเดตราคา')),
      h('button', { class: 'btn primary', type: 'button', onClick: save }, 'บันทึก'),
      h('section', { class: 'card', id: 'sync-actions' }, h('h3', {}, 'ซิงก์และสำรองข้อมูล'), msg,
        h('div', { class: 'cols2' },
          h('button', { class: 'btn', type: 'button', onClick: () => act(async () => {
            const r = await flushQueue({ force: true });
            return r.conflicts?.length ? `${r.conflicts.join(', ')} ซ้ำกับใน Sheet — เปลี่ยนเลขที่ในขั้น 1` : `ซิงก์แล้ว ${r.pushed} รายการ`;
          }) }, 'ซิงก์ตอนนี้'),
          h('button', { class: 'btn', type: 'button', onClick: () => act(async () => `กู้ข้อมูลแล้ว ${await pullAll()} ใบ`) }, 'กู้ข้อมูลจาก Sheet')))));
}
