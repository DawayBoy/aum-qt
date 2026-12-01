// Frame for the 3 steps of a quotation: top bar + stepper + step body.
import { h } from '../dom.js';
import * as store from '../store.js';
import { topbar } from './components.js';

const STEPS = ['ลูกค้า', 'รายการ', 'PDF'];
const loaders = {
  1: () => import('./step1.js'),
  2: () => import('./step2.js'),
  3: () => import('./step3.js'),
};

export async function renderEditor(root, uid, step, params = new URLSearchParams()) {
  const q = await store.get('quotations', uid);
  if (!q) { location.hash = '#/'; return; }
  const n = Number(step) || 1;
  const stepper = h('nav', { class: 'stepper', 'aria-label': 'ขั้นตอน' },
    STEPS.flatMap((label, i) => [
      i ? h('span', { class: 'bar' }) : null,
      h('a', { href: `#/q/${uid}/${i + 1}`, class: i + 1 === n ? 'on' : '', 'aria-current': i + 1 === n ? 'step' : null },
        h('span', { class: 'n' }, i + 1), label),
    ]));
  const title = h('b', {}, q.fullNo);
  const subtitle = h('small', {}, q.customer.name || 'ใบเสนอราคา');
  const body = h('main', { class: 'view' });
  root.replaceChildren(topbar({ title: [title, subtitle], back: '#/' }), stepper, body);
  const ctx = {
    q, body, root, params,
    refreshTitle() { title.textContent = q.fullNo; subtitle.textContent = q.customer.name || 'ใบเสนอราคา'; },
    go(s) { location.hash = `#/q/${q.uid}/${s}`; },
  };
  const mod = await loaders[n]();
  await mod.render(ctx);
}
