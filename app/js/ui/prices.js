// "อัปเดตราคา" page: walk through materials whose market price is missing or old.
import { h } from '../dom.js';
import * as store from '../store.js';
import { fmt } from '../money.js';
import { toBE, todayIso } from '../date.js';
import { PRICE_SITES, seedCatalog } from '../catalog.js';
import { loadCatalog } from '../catalog-store.js';
import { isStale, ageDays, markupFor, marketBase } from '../pricing.js';
import { topbar, toast } from './components.js';
import { priceForm } from './priceform.js';

export const materials = (catalog, pricing) => catalog.filter((c) => !c.deleted && markupFor(c.category || '', pricing) !== null);

// No market price first, then oldest update → newest.
export function priceOrder(list) {
  const key = (c) => (marketBase(c) ? (c.refUpdated || '0000') : '');
  return [...list].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name, 'th'));
}

export async function staleCount() {
  const { pricing, catalogSeeded } = await store.getSettings();
  const today = todayIso();
  // Read-only: the home screen must not seed (and so dirty) the catalog.
  const catalog = catalogSeeded ? await store.getAll('catalog') : seedCatalog();
  return materials(catalog, pricing).filter((c) => isStale(c, pricing, today)).length;
}

export async function renderPrices(root) {
  const settings = await store.getSettings();
  const { pricing } = settings;
  const sites = { ...PRICE_SITES, ...(settings.priceSites || {}) };
  const catalog = materials(await loadCatalog(), pricing);
  const today = todayIso();
  let openId = null;

  const onlyStale = h('input', { type: 'checkbox', checked: true });
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });

  function refs(c) {
    const parts = [];
    if (c.twPrice) parts.push(`ไทวัสดุ ฿${fmt(c.twPrice)}`);
    if (c.hpPrice) parts.push(`โฮมโปร ฿${fmt(c.hpPrice)}`);
    if (!parts.length) return '⚠ ยังไม่มีราคาตลาด';
    const age = ageDays(c.refUpdated, today);
    const when = c.refUpdated ? ` · อัปเดต ${toBE(c.refUpdated).slice(0, 5)}` : '';
    const old = isStale(c, pricing, today) ? ` ⚠ เก่า ${age ?? '?'} วัน` : '';
    return parts.join(' · ') + when + old;
  }

  function card(c) {
    const head = h('button', { class: 'price-head', type: 'button', 'aria-expanded': String(openId === c.id),
      onClick: () => { openId = openId === c.id ? null : c.id; draw(); } },
    h('div', { class: 'row' }, h('b', {}, c.name), h('span', { class: 'muted' }, `${fmt(c.myPrice)} / ${c.unit}`)),
    h('span', { class: `meta${isStale(c, pricing, today) ? ' warn' : ''}` }, refs(c)));
    return h('article', { class: `price-item card${openId === c.id ? ' on' : ''}` }, head,
      openId === c.id ? priceForm(c, { pricing, sites, onSaved: () => { openId = null; toast('บันทึกราคาแล้ว'); draw(); } }) : null);
  }

  function draw() {
    const shown = priceOrder(catalog.filter((c) => !onlyStale.checked || isStale(c, pricing, today) || c.id === openId));
    list.replaceChildren(...(shown.length ? shown.map(card)
      : [h('p', { class: 'empty' }, onlyStale.checked ? 'ราคาทุกรายการยังใหม่อยู่ 👍' : 'ยังไม่มีรายการวัสดุในคลัง')]));
  }
  onlyStale.addEventListener('change', draw);
  draw();

  root.replaceChildren(
    topbar({ title: h('b', {}, 'อัปเดตราคา'), subtitle: `ราคาเก่ากว่า ${pricing.staleDays} วันถือว่าต้องอัปเดต`, back: '#/' }),
    h('main', { class: 'view' },
      h('label', { class: 'check' }, onlyStale, 'เฉพาะที่ต้องอัปเดต'),
      list));
}
