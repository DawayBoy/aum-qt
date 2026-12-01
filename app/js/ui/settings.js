import { h } from '../dom.js';
import * as store from '../store.js';
import { topbar, field, toast } from './components.js';
import { PRICE_SITES } from '../catalog.js';
import { flushQueue, pullAll, syncErrorText } from '../sync.js';

export async function renderSettings(root) {
  const s = await store.getSettings();
  const url = h('input', { type: 'url', value: s.scriptUrl, placeholder: 'https://script.google.com/macros/s/…/exec', id: 'set-url' });
  const token = h('input', { type: 'text', value: s.token, autocomplete: 'off', id: 'set-token' });
  const last = h('input', { type: 'number', inputmode: 'numeric', min: '0', value: String(s.lastQtNo), id: 'set-last' });
  const sites = { ...PRICE_SITES, ...(s.priceSites || {}) };
  const tw = h('input', { type: 'url', value: sites.thaiwatsadu });
  const hp = h('input', { type: 'url', value: sites.homepro });
  const save = async () => {
    const site = (el, def) => (el.value.includes('{q}') ? el.value.trim() : def);
    const lastNo = Math.max(0, parseInt(last.value, 10) || 0);
    await store.saveSettings({ scriptUrl: url.value.trim(), token: token.value.trim(), ...(lastNo !== s.lastQtNo ? { lastQtNo: lastNo } : {}),
      priceSites: { thaiwatsadu: site(tw, PRICE_SITES.thaiwatsadu), homepro: site(hp, PRICE_SITES.homepro) } });
    toast('บันทึกแล้ว');
  };
  const msg = h('p', { class: 'field', role: 'status' });
  const act = async (fn) => {
    await save();
    msg.textContent = 'กำลังทำงาน…';
    try { msg.textContent = await fn(); } catch (e) { msg.textContent = syncErrorText(e); }
  };
  root.replaceChildren(
    topbar({ title: h('b', {}, 'ตั้งค่า'), back: '#/' }),
    h('main', { class: 'view' },
      h('section', { class: 'card' }, h('h3', {}, 'เชื่อม Google Sheet'),
        field('Script URL', url), field('รหัสลับ (token)', token),
        h('p', { class: 'field' }, 'ดูวิธีได้จากคู่มือติดตั้ง (docs/setup-th.md)')),
      h('section', { class: 'card' }, h('h3', {}, 'เลขที่ใบเสนอราคา'),
        field('เลข QT ล่าสุด', last, h('span', { class: 'hint' }, 'ใบใหม่จะรันต่อจากเลขนี้ หรือจากเลขสูงสุดที่มีในแอป'))),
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
