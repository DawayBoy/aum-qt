import { fmt } from './money.js';
import { bahtText } from './bahttext.js';
import { toBE } from './date.js';
import { totals, paymentSummary, itemAmount } from './model.js';
import { h } from './dom.js';

const ASSET = new URL('../assets/', import.meta.url).href;
export const SHOP = {
  phone: 'โทร 094-480-3655, 088-138-3999',
  signer: 'นำโชค ผดุงนานนท์',
  footer: 'AUM Electrical · ช่างอั้ม POWER & AIR SOLUTION',
  thanks: 'ขอขอบพระคุณที่ท่านให้ความสนใจในบริการของเรา',
};

const val = (v) => (v ? h('span', {}, v) : h('span', { class: 'muted' }, '—'));
const qtyText = (q) => (Number.isInteger(q) ? String(q) : String(q));

function fullHeader(q) {
  const rev = q.rev > 0 ? `R${String(q.rev).padStart(3, '0')}` : 'ต้นฉบับ';
  return [
    h('div', { class: 'a4-header' },
      h('div', { class: 'a4-brand' },
        h('img', { src: ASSET + 'logo-full.png', alt: 'AUM Electrical' }),
        h('span', { class: 'a4-phone' }, SHOP.phone)),
      h('div', { class: 'a4-title' }, h('b', {}, 'ใบเสนอราคา'), h('span', {}, 'QUOTATION'))),
    h('div', { class: 'a4-rule' }),
    h('div', { class: 'a4-info' },
      h('div', { class: 'a4-box' },
        h('b', {}, 'ชื่อลูกค้า'), val(q.customer.name),
        h('b', {}, 'ที่อยู่'), val(q.customer.address),
        h('b', {}, 'เบอร์โทร'), val(q.customer.phone),
        h('b', {}, 'เลขผู้เสียภาษี'), val(q.customer.taxId)),
      h('div', { class: 'a4-box', style: 'grid-template-columns: 122px 1fr' },
        h('b', {}, 'เลขที่ใบเสนอราคา'), h('span', { class: 'a4-qtno' }, q.qtNo),
        h('b', {}, 'ฉบับ'), h('span', {}, rev),
        h('b', {}, 'วันที่'), h('span', {}, toBE(q.date)),
        h('b', {}, 'การชำระเงิน'), val(q.paymentTerms),
        h('b', {}, 'ยืนราคา'), val(q.validityDays ? `${q.validityDays} วัน` : ''))),
  ];
}

function contHeader(q) {
  return h('div', { class: 'a4-cont' },
    h('img', { src: ASSET + 'logo-full.png', alt: 'AUM Electrical' }),
    h('b', {}, `ใบเสนอราคา ${q.fullNo} (ต่อ)`));
}

function tableHead() {
  return h('div', { class: 'a4-thead' },
    h('span', { class: 'c' }, 'ลำดับ'), h('span', {}, 'รายละเอียด'), h('span', { class: 'c' }, 'จำนวน'),
    h('span', { class: 'c' }, 'หน่วย'), h('span', { class: 'r' }, 'ราคา/หน่วย'), h('span', { class: 'r' }, 'จำนวนเงิน'));
}

function rows(items) {
  let n = 0;
  return items.map((it, i) => {
    if (it.type === 'note') {
      return h('div', { class: `a4-row note${it.highlight ? ' hl' : i % 2 ? ' zebra' : ''}`, 'data-index': i }, h('span', {}), h('span', {}, it.desc));
    }
    n++;
    return h('div', { class: `a4-row${it.highlight ? ' hl' : i % 2 ? ' zebra' : ''}`, 'data-index': i },
      h('span', { class: 'c' }, n), h('span', {}, it.desc), h('span', { class: 'c' }, qtyText(it.qty)),
      h('span', { class: 'c' }, it.unit), h('span', { class: 'r' }, fmt(it.unitPrice)), h('span', { class: 'r' }, fmt(itemAmount(it))));
  });
}

function closing(q, payments) {
  const { total } = totals(q.items);
  const live = payments.filter((p) => !p.deleted && p.amount);
  const sum = paymentSummary(total, live);
  const box = h('div', { class: 'a4-totals' },
    h('div', {}, h('span', {}, 'รวมเงิน'), h('span', {}, fmt(total))),
    h('div', { class: `grand${live.length ? '' : ' only'}` }, h('span', {}, 'รวมราคาทั้งสิ้น'), h('span', {}, fmt(total))));
  for (const p of live) {
    const name = p.type === 'อื่นๆ' && p.label ? p.label : p.type;
    box.append(h('div', { class: 'pay' }, h('span', {}, `หัก ${name}${p.date ? ` (${toBE(p.date)})` : ''}`), h('span', {}, fmt(-p.amount))));
  }
  if (live.length) {
    box.append(sum.over
      ? h('div', { class: 'bal' }, h('span', {}, 'ชำระเกิน'), h('span', {}, fmt(sum.over)))
      : h('div', { class: 'bal' }, h('span', {}, 'คงเหลือชำระ'), h('span', {}, fmt(sum.balance))));
  }
  return h('div', { class: 'a4-closing' },
    h('div', { class: 'a4-sum' },
      h('div', { class: 'a4-words' }, h('small', {}, 'ตัวอักษร'), h('b', {}, `(${bahtText(total)})`)),
      box),
    h('div', { class: 'a4-notes' },
      q.note ? h('span', {}, h('u', {}, 'หมายเหตุ'), q.note) : null,
      h('span', { class: 'thanks' }, SHOP.thanks)),
    h('div', { class: 'a4-signatures' },
      h('div', {}, h('span', { class: 'space' }), h('span', { class: 'line' }), h('span', {}, 'ผู้รับเงิน'), h('span', { class: 'muted blank-date' }, 'วันที่ ', h('i'), '/', h('i'), '/', h('i', { class: 'y' }))),
      h('div', {}),
      h('div', {}, h('span', { class: 'space' }, 'ขอแสดงความนับถือ'), h('span', { class: 'line' }),
        h('span', {}, `( ${SHOP.signer} )`), h('span', { class: 'muted' }, `วันที่ ${toBE(q.date)}`))));
}

let ready = null;
/** Load the Sarabun weights and the logo before measuring, or pagination uses fallback metrics. */
export function ensureA4Ready() {
  ready ??= Promise.all([
    ...['400', '600', '700'].map((w) => document.fonts.load(`${w} 15px Sarabun`, 'ใบเสนอราคา AUM 0123')),
    new Promise((resolve) => { const i = new Image(); i.onload = i.onerror = resolve; i.src = ASSET + 'logo-full.png'; }),
  ]).catch(() => {});
  return ready;
}

function newPage(container, q, first) {
  const table = h('div', { class: 'a4-table' }, tableHead());
  const body = h('div', { class: 'a4-body' }, first ? fullHeader(q) : contHeader(q), table);
  const pageNo = h('span', { class: 'a4-footer-page' });
  const page = h('section', { class: 'a4-page' }, body, h('div', { class: 'a4-footer' }, h('span', {}, SHOP.footer), pageNo));
  container.append(page);
  return { page, body, table, pageNo };
}
const overflows = (p) => p.body.scrollHeight > p.body.clientHeight + 0.5;

export function renderA4Pages(container, q, payments = []) {
  container.replaceChildren();
  const pages = [newPage(container, q, true)];
  let cur = pages[0];
  for (const row of rows(q.items)) {
    cur.table.append(row);
    if (overflows(cur) && cur.table.children.length > 2) {
      row.remove();
      cur = newPage(container, q, false);
      pages.push(cur);
      cur.table.append(row);
    }
  }
  const end = closing(q, payments);
  cur.body.append(end);
  if (overflows(cur)) {
    end.remove();
    const prev = cur;
    cur = newPage(container, q, false);
    pages.push(cur);
    const rowsOnPrev = prev.table.querySelectorAll('.a4-row');
    if (rowsOnPrev.length > 1) cur.table.append(rowsOnPrev[rowsOnPrev.length - 1]);
    cur.body.append(end);
  }
  pages.forEach((p, i) => { p.pageNo.textContent = `${q.fullNo} · หน้า ${i + 1}/${pages.length}`; });
  return pages.map((p) => p.page);
}
