import { h } from '../dom.js';
import * as store from '../store.js';
import { topbar, field, toast } from './components.js';

export async function renderSettings(root) {
  const s = await store.getSettings();
  const url = h('input', { type: 'url', value: s.scriptUrl, placeholder: 'https://script.google.com/macros/s/…/exec', id: 'set-url' });
  const token = h('input', { type: 'text', value: s.token, autocomplete: 'off', id: 'set-token' });
  const last = h('input', { type: 'number', inputmode: 'numeric', min: '0', value: String(s.lastQtNo), id: 'set-last' });
  const save = async () => {
    await store.saveSettings({ scriptUrl: url.value.trim(), token: token.value.trim(), lastQtNo: Math.max(0, parseInt(last.value, 10) || 0) });
    toast('บันทึกแล้ว');
  };
  root.replaceChildren(
    topbar({ title: h('b', {}, 'ตั้งค่า'), back: '#/' }),
    h('main', { class: 'view' },
      h('section', { class: 'card' }, h('h3', {}, 'เชื่อม Google Sheet'),
        field('Script URL', url), field('รหัสลับ (token)', token),
        h('p', { class: 'field' }, 'ดูวิธีได้จากคู่มือติดตั้ง (docs/setup-th.md)')),
      h('section', { class: 'card' }, h('h3', {}, 'เลขที่ใบเสนอราคา'),
        field('เลข QT ล่าสุด', last, h('span', { class: 'hint' }, 'ใบใหม่จะรันต่อจากเลขนี้ หรือจากเลขสูงสุดที่มีในแอป'))),
      h('button', { class: 'btn primary', type: 'button', onClick: save }, 'บันทึก'),
      h('section', { class: 'card', id: 'sync-actions' })));
}
