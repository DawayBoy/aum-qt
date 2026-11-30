import { h, icon } from '../dom.js';

export function topbar({ title, subtitle, back, right = [] }) {
  return h('header', { class: 'topbar' },
    back
      ? h('a', { class: 'iconbtn', href: back, 'aria-label': 'กลับ' }, icon('back'))
      : h('img', { class: 'logo', src: 'assets/logo-icon.png', alt: '' }),
    h('div', { class: `title${back ? '' : ' brand'}` }, title, subtitle ? h('small', {}, subtitle) : null),
    right);
}

export function openSheet(title, build) {
  const close = () => scrim.remove();
  const sheet = h('section', { class: 'sheet', role: 'dialog', 'aria-label': title },
    h('div', { class: 'grip' }), h('h2', {}, title));
  const scrim = h('div', { class: 'scrim', onClick: (e) => { if (e.target === scrim) close(); } }, sheet);
  build(sheet, close);
  document.body.append(scrim);
  return close;
}

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

export function field(label, input, hint) {
  return h('div', { class: 'field' }, h('label', { class: 'field' }, label, input), hint || null);
}
