import { h, icon } from '../dom.js';
import * as Q from '../quotes.js';
import { fmt } from '../money.js';
import { toBE } from '../date.js';
import { STATUS_LABEL, canEditContent } from '../model.js';
import { topbar, openSheet } from './components.js';
import { syncPill } from '../syncui.js';
import { staleCount } from './prices.js';

const revBadge = (q) => (q.rev ? h('span', { class: 'rev' }, `R${String(q.rev).padStart(3, '0')}`) : null);

async function pricesLink() {
  const n = await staleCount();
  return h('a', { class: 'iconbtn', href: '#/prices', 'aria-label': 'อัปเดตราคา' }, icon('tag'),
    n ? h('span', { class: 'badge', 'aria-hidden': 'true' }, String(n)) : null);
}

export async function renderHome(root) {
  const all = await Q.allQuotations();
  const latest = Q.latestPerNumber(all);
  const payments = new Map();
  for (const q of latest) payments.set(q.qtNo, await Q.paymentsFor(q.qtNo));

  const list = h('div', { class: 'list', style: 'display:flex;flex-direction:column;gap:8px' });
  const search = h('input', { type: 'search', placeholder: 'ค้นหาชื่อลูกค้า หรือเลข QT', 'aria-label': 'ค้นหา' });

  function card(q) {
    const s = Q.summary(q, payments.get(q.qtNo));
    const versions = all.filter((x) => x.qtNo === q.qtNo).length;
    return h('button', { class: 'qt-card', type: 'button', onClick: () => actions(q, all) },
      h('div', { class: 'row' }, h('b', {}, q.qtNo, revBadge(q)), h('span', { class: `status ${q.status}` }, STATUS_LABEL[q.status])),
      h('div', { class: 'row' }, h('span', { class: 'cust' }, q.customer.name || '(ยังไม่ใส่ชื่อลูกค้า)'), h('span', { class: 'amt' }, `฿${fmt(s.total)}`)),
      h('div', { class: 'row' },
        h('span', { class: 'meta' }, toBE(q.date), versions > 1 ? ` · มี ${versions} ฉบับ` : ''),
        s.paid ? h('span', { class: 'bal' }, s.over ? `ชำระเกิน ฿${fmt(s.over)}` : `คงเหลือ ฿${fmt(s.balance)}`) : null));
  }

  function draw() {
    const term = search.value.trim().toLowerCase().replace(/\s/g, '');
    const shown = latest.filter((q) => !term
      || q.customer.name.toLowerCase().replace(/\s/g, '').includes(term)
      || all.some((x) => x.qtNo === q.qtNo && x.fullNo.toLowerCase().includes(term)));
    list.replaceChildren(...(shown.length ? shown.map(card)
      : [h('p', { class: 'empty' }, latest.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีใบเสนอราคา — กดปุ่มด้านล่างเพื่อเริ่ม')]));
  }
  search.addEventListener('input', draw);
  draw();

  root.replaceChildren(
    topbar({
      title: h('b', {}, 'AUM ', h('span', {}, 'Electrical')),
      subtitle: 'ใบเสนอราคา',
      right: [await syncPill(), await pricesLink(), h('a', { class: 'iconbtn', href: '#/settings', 'aria-label': 'ตั้งค่า' }, icon('gear'))],
    }),
    h('main', { class: 'view' }, h('label', { class: 'search' }, icon('search', 18), search), list),
    h('button', { class: 'fab', type: 'button', onClick: async () => { const q = await Q.createNew(); location.hash = `#/q/${q.uid}/1`; } },
      icon('plus'), 'ใบเสนอราคาใหม่'));
}

async function actions(q, all) {
  const nextRev = await Q.upcomingRevNo(q.qtNo);
  const nextNo = await Q.upcomingQtNo();
  const older = all.filter((x) => x.qtNo === q.qtNo && x.uid !== q.uid).sort((a, b) => b.rev - a.rev);
  openSheet(`${q.fullNo} · ${q.customer.name || ''}`, (sheet, close) => {
    const go = (hash) => { close(); location.hash = hash; };
    if (canEditContent(q)) {
      sheet.append(h('button', { class: 'opt primary', type: 'button', onClick: () => go(`#/q/${q.uid}/1`) }, h('b', {}, 'แก้ไข')));
    } else {
      const label = `ทำ Revise → ${q.qtNo}-R${String(nextRev).padStart(3, '0')}`;
      sheet.append(h('button', { class: 'opt primary', type: 'button', onClick: async () => { const r = await Q.createRevision(q); go(`#/q/${r.uid}/1`); } },
        h('b', {}, label), h('small', {}, 'เลขเดิม ฉบับใหม่ · เก็บฉบับเก่าไว้ทั้งหมด')));
    }
    sheet.append(
      h('button', { class: 'opt', type: 'button', onClick: async () => { const t = await Q.createFromTemplate(q); go(`#/q/${t.uid}/1`); } },
        h('b', {}, `ใช้เป็นแม่แบบ → ${nextNo}`), h('small', {}, 'ลูกค้าใหม่ที่งานคล้ายกัน')),
      h('div', { class: 'grid' },
        h('button', { class: 'btn', type: 'button', onClick: () => go(`#/q/${q.uid}/3`) }, 'เปิด / รับเงิน'),
        h('button', { class: 'btn', type: 'button', onClick: () => { close(); statusSheet(q); } }, 'เปลี่ยนสถานะ')));
    if (!q.issuedAt) {
      sheet.append(h('button', { class: 'btn', type: 'button', style: 'color:var(--bad)', onClick: async () => {
        if (!window.confirm(`ลบใบร่าง ${q.fullNo}?`)) return;
        await Q.deleteDraft(q); close(); window.dispatchEvent(new HashChangeEvent('hashchange'));
      } }, 'ลบใบร่าง'));
    }
    if (older.length) {
      sheet.append(h('small', { style: 'color:var(--muted)' }, 'ฉบับก่อนหน้า'),
        ...older.map((o) => h('button', { class: 'opt', type: 'button', onClick: () => go(`#/q/${o.uid}/3`) }, `${o.fullNo} · ${toBE(o.date)}`)));
    }
  });
}

function statusSheet(q) {
  openSheet(`สถานะ ${q.fullNo}`, (sheet, close) => {
    for (const [k, label] of Object.entries(STATUS_LABEL)) {
      if (k === 'draft' && q.issuedAt) continue; // an issued version never goes back to editable
      sheet.append(h('button', {
        class: `opt${q.status === k ? ' primary' : ''}`, type: 'button',
        onClick: async () => { q.status = k; await Q.save(q); close(); window.dispatchEvent(new HashChangeEvent('hashchange')); },
      }, label));
    }
  });
}
