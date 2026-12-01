// Market-price form: two shop prices + links, live suggested price, optional "set my price".
import { h } from '../dom.js';
import { fmt, parseAmount } from '../money.js';
import { priceGuideLinks } from '../catalog.js';
import { suggestedPrice, suggestionText } from '../pricing.js';
import { todayIso } from '../date.js';
import { saveCatalog } from '../catalog-store.js';
import { field } from './components.js';

// blank → 0 (no price from that shop); unreadable or negative → NaN
const amountOrZero = (el) => {
  if (!el.value.trim()) return 0;
  const v = parseAmount(el.value);
  return Number.isNaN(v) || v < 0 ? NaN : v;
};

export function priceForm(c, { pricing, sites, onSaved }) {
  const money = (v) => h('input', { type: 'text', inputmode: 'decimal', value: v ? fmt(v) : '' });
  const tw = money(c.twPrice); const hp = money(c.hpPrice);
  const twUrl = h('input', { type: 'url', value: c.twUrl || '', placeholder: 'วางลิงก์หน้าสินค้า (ไม่บังคับ)' });
  const hpUrl = h('input', { type: 'url', value: c.hpUrl || '', placeholder: 'วางลิงก์หน้าสินค้า (ไม่บังคับ)' });
  const my = h('input', { type: 'text', inputmode: 'decimal', value: fmt(c.myPrice || 0) });
  const useSuggest = h('input', { type: 'checkbox', checked: true });
  const suggest = h('p', { class: 'suggest' });
  const search = priceGuideLinks(c.name, sites);
  const twLink = h('a', { class: 'btn small', target: '_blank', rel: 'noopener' }, 'เปิดไทวัสดุ');
  const hpLink = h('a', { class: 'btn small', target: '_blank', rel: 'noopener' }, 'เปิดโฮมโปร');

  const current = () => ({ ...c, twPrice: amountOrZero(tw) || 0, hpPrice: amountOrZero(hp) || 0 });
  // typing a shop price (even the same one) confirms it is current; editing only links or my price does not
  let confirmed = false;
  for (const el of [tw, hp]) el.addEventListener('input', () => { confirmed = true; });
  const err = h('span', { class: 'hint err', role: 'alert' });
  const refresh = () => {
    suggest.textContent = suggestionText(suggestedPrice(current(), pricing));
    twLink.href = twUrl.value.trim() || search.thaiwatsadu;
    hpLink.href = hpUrl.value.trim() || search.homepro;
  };
  for (const el of [tw, hp, twUrl, hpUrl]) el.addEventListener('input', refresh);
  // a price typed by hand wins over the suggestion
  my.addEventListener('input', () => { useSuggest.checked = false; });
  refresh();

  const save = h('button', { class: 'btn primary', type: 'button', onClick: async () => {
    const twv = amountOrZero(tw); const hpv = amountOrZero(hp); const myVal = parseAmount(my.value);
    const bad = [[twv, 'ไทวัสดุ'], [hpv, 'โฮมโปร'], [!useSuggest.checked && (Number.isNaN(myVal) || myVal < 0) ? NaN : 0, 'ราคาของเรา']]
      .filter(([v]) => Number.isNaN(v)).map(([, n]) => n);
    if (bad.length) { err.textContent = `ราคาไม่ถูกต้อง: ${bad.join(', ')} — ใส่ตัวเลข เช่น 128 หรือ 1,250.50`; return; }
    err.textContent = '';
    const next = current();
    const s = suggestedPrice(next, pricing);
    Object.assign(c, {
      twPrice: next.twPrice, hpPrice: next.hpPrice,
      twUrl: twUrl.value.trim(), hpUrl: hpUrl.value.trim(),
      myPrice: useSuggest.checked && s ? s.price : (Number.isNaN(myVal) ? c.myPrice : myVal),
      refUpdated: confirmed ? todayIso() : (c.refUpdated || ''),
    });
    await saveCatalog(c);
    onSaved?.(c);
  } }, 'บันทึกราคา');

  return h('div', { class: 'price-form' },
    h('div', { class: 'row links' }, twLink, hpLink),
    h('div', { class: 'cols2' }, field('ไทวัสดุ (บาท)', tw), field('โฮมโปร (บาท)', hp)),
    suggest,
    h('label', { class: 'check' }, useSuggest, 'ตั้งราคาของเราเป็นราคาแนะนำ'),
    field('ราคาของเรา / หน่วย', my),
    field('ลิงก์ไทวัสดุ', twUrl), field('ลิงก์โฮมโปร', hpUrl),
    err, save);
}
