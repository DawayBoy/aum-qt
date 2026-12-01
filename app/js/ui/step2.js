import { h, icon } from '../dom.js';
import * as Q from '../quotes.js';
import * as store from '../store.js';
import { canEditContent, itemAmount, totals, uid } from '../model.js';
import { fmt, parseAmount, parseQty, lineAmount } from '../money.js';
import { searchCatalog, priceGuideLinks, guideText, seedCatalog, CATEGORIES, PRICE_SITES } from '../catalog.js';
import { field, openSheet, toast } from './components.js';
import { loadCatalog, saveCatalog } from '../catalog-store.js';
import { priceForm } from './priceform.js';
import { suggestedPrice, suggestionText, staleLabel } from '../pricing.js';
import { todayIso } from '../date.js';

const qtyText = (n) => String(n);

export async function render(ctx) {
  const { q, body } = ctx;
  const locked = !canEditContent(q);
  const settings = await store.getSettings();
  const sites = { ...PRICE_SITES, ...(settings.priceSites || {}) };
  const list = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  const totalEl = h('b', {});
  const commit = () => { draw(); return Q.save(q); };

  function lineEl(it, i) {
    const amount = it.type === 'item' ? fmt(itemAmount(it)) : '';
    const actions = locked ? null : h('div', { class: 'line-actions' },
      h('button', { class: 'mini drag', type: 'button', 'aria-label': 'ลากเพื่อย้าย', onPointerdown: (e) => startDrag(e, i) }, icon('grip', 18)),
      h('button', { class: 'mini', type: 'button', 'aria-label': 'เลื่อนขึ้น', disabled: i === 0, onClick: () => move(i, -1) }, icon('up', 18)),
      h('button', { class: 'mini', type: 'button', 'aria-label': 'เลื่อนลง', disabled: i === q.items.length - 1, onClick: () => move(i, 1) }, icon('down', 18)),
      h('button', { class: `mini${it.highlight ? ' on' : ''}`, type: 'button', 'aria-label': 'ไฮไลต์', 'aria-pressed': String(!!it.highlight),
        onClick: () => { it.highlight = !it.highlight; commit(); } }, h('span', { class: 'hlmark' })),
      h('button', { class: 'mini', type: 'button', 'aria-label': 'แก้ไข', onClick: () => editLine(it) }, icon('edit', 18)),
      h('button', { class: 'mini', type: 'button', 'aria-label': 'ลบ', onClick: () => { q.items.splice(i, 1); commit(); } }, icon('trash', 18)));
    return h('article', { class: `line${it.highlight ? ' hl' : ''}${it.type === 'note' ? ' note' : ''}` },
      h('div', { class: 'line-main' },
        h('span', { class: 'desc' }, it.desc),
        amount ? h('b', { class: 'amt' }, amount) : null),
      it.type === 'item' ? h('span', { class: 'sub' }, `${qtyText(it.qty)} ${it.unit} × ${fmt(it.unitPrice)}`) : h('span', { class: 'sub' }, 'บรรทัดหมายเหตุ (ไม่มีราคา)'),
      actions);
  }
  // Drag starts only from the handle, so the rest of the list still scrolls normally.
  // Near the top/bottom edge the page scrolls by itself so a line can travel past the visible screen.
  function startDrag(e, i) {
    if (e.button > 0) return;
    e.preventDefault();
    const el = e.currentTarget.closest('.line');
    const sy0 = window.scrollY;
    const mids = [...list.children].map((c) => { const r = c.getBoundingClientRect(); return r.top + sy0 + r.height / 2; });
    const y0 = e.clientY;
    let y = e.clientY; let to = i; let raf = 0;
    el.classList.add('dragging');
    const place = () => {
      el.style.transform = `translateY(${y - y0 + window.scrollY - sy0}px)`;
      const docY = y + window.scrollY;
      to = mids.filter((m, j) => j !== i && m < docY).length;
    };
    const edges = () => {
      const top = (document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0) + 40;
      const bottom = (document.querySelector('.footbar')?.getBoundingClientRect().top || window.innerHeight) - 40;
      return { top, bottom };
    };
    const tick = () => {
      const { top, bottom } = edges();
      const step = y < top ? -Math.min(24, (top - y) / 2 + 6) : y > bottom ? Math.min(24, (y - bottom) / 2 + 6) : 0;
      if (step) { window.scrollBy(0, step); place(); }
      raf = requestAnimationFrame(tick);
    };
    const onMove = (ev) => { y = ev.clientY; place(); };
    const onEnd = (ev) => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      el.classList.remove('dragging'); el.style.transform = '';
      if (ev.type === 'pointerup' && to !== i) { const [x] = q.items.splice(i, 1); q.items.splice(to, 0, x); commit(); }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    raf = requestAnimationFrame(tick);
  }
  function move(i, d) {
    const [x] = q.items.splice(i, 1);
    q.items.splice(i + d, 0, x);
    commit();
  }
  function draw() {
    list.replaceChildren(...(q.items.length ? q.items.map(lineEl) : [h('p', { class: 'empty' }, 'ยังไม่มีรายการ')]));
    totalEl.textContent = `฿${fmt(totals(q.items).total)}`;
  }

  // ---------- line editor (custom / note / edit)
  function editLine(existing, type = existing?.type || 'item') {
    openSheet(existing ? 'แก้ไขรายการ' : type === 'note' ? 'บรรทัดหมายเหตุ' : 'รายการใหม่', (sheet, close) => {
      const it = existing ? { ...existing } : { type, desc: '', qty: 1, unit: '', unitPrice: 0, highlight: false };
      const err = h('span', { class: 'hint err' });
      let keep;
      let after = null;
      if (type === 'note') {
        const t = h('textarea', { rows: '3' }, it.desc);
        sheet.append(field('ข้อความหมายเหตุ', t));
        keep = () => { it.desc = t.value.trim(); return !!it.desc; };
      } else {
        const desc = h('input', { type: 'text', value: it.desc });
        const qty = h('input', { type: 'text', inputmode: 'decimal', value: qtyText(it.qty) });
        const unit = h('input', { type: 'text', value: it.unit, list: 'units' });
        const price = h('input', { type: 'text', inputmode: 'decimal', value: it.unitPrice ? fmt(it.unitPrice) : '' });
        const toCat = h('input', { type: 'checkbox' });
        sheet.append(field('รายละเอียด', desc),
          h('div', { class: 'cols3' }, field('จำนวน', qty), field('หน่วย', unit), field('ราคา/หน่วย', price)),
          h('datalist', { id: 'units' }, ['เมตร', 'เส้น', 'ชิ้น', 'ตัว', 'ชุด', 'งาน', 'จุด', 'ม้วน'].map((u) => h('option', { value: u }))));
        if (!existing) sheet.append(h('label', { class: 'check' }, toCat, 'เก็บเข้าคลังรายการ'));
        keep = () => {
          const qn = parseQty(qty.value); const pr = price.value.trim() === '' ? 0 : parseAmount(price.value);
          if (!desc.value.trim()) return 'ใส่รายละเอียด';
          if (!(qn > 0)) return 'จำนวนต้องมากกว่า 0';
          if (Number.isNaN(pr) || pr < 0) return 'ราคาไม่ถูกต้อง';
          Object.assign(it, { desc: desc.value.trim(), qty: qn, unit: unit.value.trim(), unitPrice: pr });
          if (toCat.checked) {
            after = () => saveCatalog({ ...seedCatalog()[0], id: uid(), name: it.desc, unit: it.unit, myPrice: pr, category: '', lastUsed: new Date().toISOString() });
          }
          return true;
        };
      }
      sheet.append(err, h('button', { class: 'btn primary', type: 'button', onClick: async () => {
        const ok = keep();
        if (ok !== true) { err.textContent = ok || 'ใส่ข้อความ'; return; }
        if (existing) Object.assign(existing, it); else q.items.push(it);
        close(); commit();
        if (after) await after();
      } }, 'บันทึกรายการ'));
    });
  }

  // ---------- catalog picker
  async function addFromCatalog() {
    const catalog = await loadCatalog();
    openSheet('เพิ่มรายการ', (sheet, close) => {
      const search = h('input', { type: 'search', placeholder: 'ค้นหารายการที่เคยใช้', 'aria-label': 'ค้นหารายการ' });
      let cat = ''; let selected = null; let qty = 1; let price = 0;
      const chips = h('div', { class: 'chips' });
      const results = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
      const drawChips = () => chips.replaceChildren(...['', ...CATEGORIES].map((c) =>
        h('button', { class: `chip${cat === c ? ' on' : ''}`, type: 'button', onClick: () => { cat = c; drawChips(); drawResults(); } }, c || 'ทั้งหมด')));
      function expanded(c) {
        const links = priceGuideLinks(c.name, sites);
        const qtyIn = h('input', { type: 'text', inputmode: 'decimal', value: qtyText(qty), 'aria-label': 'จำนวน', class: 'qty-in' });
        const priceIn = h('input', { type: 'text', inputmode: 'decimal', value: fmt(price), 'aria-label': 'ราคาต่อหน่วย' });
        const confirm = h('button', { class: 'btn primary', type: 'button' });
        const sync = () => { confirm.textContent = `เพิ่ม ${qtyText(qty)} ${c.unit} · ${fmt(lineAmount(qty, price))} บาท`; confirm.disabled = !(qty > 0); };
        const setQty = (v) => { qty = Math.max(0, Math.round(v * 1000) / 1000); qtyIn.value = qtyText(qty); sync(); };
        qtyIn.addEventListener('input', () => { const v = parseQty(qtyIn.value); if (!Number.isNaN(v)) { qty = v; sync(); } });
        priceIn.addEventListener('input', () => { const v = parseAmount(priceIn.value); if (!Number.isNaN(v)) { price = v; sync(); } });
        confirm.addEventListener('click', async () => {
          q.items.push({ type: 'item', desc: c.name, qty, unit: c.unit, unitPrice: price, highlight: false });
          c.lastUsed = new Date().toISOString();
          await saveCatalog(c);
          close(); commit(); toast(`เพิ่ม ${c.name}`);
        });
        sync();
        const sug = suggestedPrice(c, settings.pricing);
        const suggestRow = sug ? h('div', { class: 'suggest row' }, h('span', {}, suggestionText(sug)),
          h('button', { class: 'btn small', type: 'button', onClick: () => { price = sug.price; priceIn.value = fmt(price); sync(); } }, 'ใช้ราคานี้')) : null;
        const label = staleLabel(c, settings.pricing, todayIso());
        const warn = label ? h('span', { class: 'warn' }, label) : null;
        requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
        const card = h('div', { class: 'cat-card on' },
          h('div', { class: 'row' }, h('b', {}, c.name), h('span', { class: 'muted' }, `${fmt(c.myPrice)} / ${c.unit}`)),
          h('div', { class: 'stepper-q' },
            h('button', { class: 'qbtn', type: 'button', 'aria-label': 'ลดจำนวน', onClick: () => setQty(qty - 1) }, '−'),
            qtyIn, h('span', { class: 'muted' }, c.unit),
            h('button', { class: 'qbtn primary', type: 'button', 'aria-label': 'เพิ่มจำนวน', onClick: () => setQty(qty + 1) }, '+')),
          h('div', { class: 'chips' },
            h('button', { class: 'chip', type: 'button', onClick: () => setQty(qty + 5) }, '+5'),
            h('button', { class: 'chip', type: 'button', onClick: () => setQty(qty + 10) }, '+10')),
          field('ราคา/หน่วย (แก้ได้)', priceIn),
          suggestRow,
          h('div', { class: 'guide' },
            h('span', {}, guideText(c)), warn,
            h('span', { class: 'guide-links' }, 'เช็คราคาตอนนี้: ',
              h('a', { href: c.twUrl || links.thaiwatsadu, target: '_blank', rel: 'noopener' }, 'ไทวัสดุ'), ' · ',
              h('a', { href: c.hpUrl || links.homepro, target: '_blank', rel: 'noopener' }, 'โฮมโปร'),
              ' · ', h('button', { class: 'link', type: 'button', onClick: () => editRef(c, () => drawResults()) }, 'ใส่ราคาอ้างอิง'))),
          confirm);
        return card;
      }
      function drawResults() {
        const found = searchCatalog(catalog, search.value, cat).slice(0, 30);
        results.replaceChildren(...found.map((c) => (selected === c ? expanded(c)
          : h('button', { class: 'cat-card', type: 'button', onClick: () => { selected = c; qty = 1; price = c.myPrice; drawResults(); } },
            h('div', { class: 'row' }, h('span', {}, c.name), h('span', { class: 'muted' }, `${fmt(c.myPrice)} / ${c.unit}`))))),
        found.length ? null : h('p', { class: 'empty' }, 'ไม่พบ — กด "รายการใหม่ (พิมพ์เอง)"'));
      }
      search.addEventListener('input', () => { selected = null; drawResults(); });
      drawChips(); drawResults();
      sheet.append(
        h('button', { class: 'btn dashed', type: 'button', onClick: () => { close(); editLine(null, 'item'); } }, '+ รายการใหม่ (พิมพ์เอง)'),
        h('label', { class: 'search' }, icon('search', 18), search), chips, results);
    });
  }

  function editRef(c, done) {
    openSheet(`ราคาอ้างอิง · ${c.name}`, (sheet, close) => {
      sheet.append(priceForm(c, { pricing: settings.pricing, sites, onSaved: () => { close(); done(); } }));
    });
  }

  if (locked) body.append(h('div', { class: 'banner' }, 'ใบนี้ออก PDF แล้ว — ทำ Revise เพื่อแก้รายการ'));
  body.append(list);
  if (!locked) {
    body.append(h('div', { class: 'cols2' },
      h('button', { class: 'btn dashed', type: 'button', onClick: addFromCatalog }, '+ เพิ่มรายการ'),
      h('button', { class: 'btn dashed', type: 'button', onClick: () => editLine(null, 'note') }, '+ บรรทัดหมายเหตุ')));
  }
  body.append(h('div', { class: 'footbar' }, h('div', { class: 'inner' },
    h('div', { class: 'total' }, h('small', {}, 'รวมราคาทั้งสิ้น'), totalEl),
    h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.go(3) }, 'ถัดไป: ตรวจ & PDF'))));
  draw();
  const editIndex = ctx.params?.get('edit');
  if (editIndex !== null && editIndex !== undefined) {
    history.replaceState(null, '', `#/q/${q.uid}/2`);
    if (!locked && q.items[Number(editIndex)]) editLine(q.items[Number(editIndex)]);
  }
}
