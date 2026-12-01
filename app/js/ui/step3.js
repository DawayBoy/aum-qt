import { h, icon } from '../dom.js';
import * as Q from '../quotes.js';
import * as store from '../store.js';
import { newPayment, PAYMENT_TYPES } from '../model.js';
import { fmt, parseAmount } from '../money.js';
import { todayIso } from '../date.js';
import { renderA4Pages, ensureA4Ready } from '../a4.js';
import { exportPdf, sharePdf, pdfFilename } from '../pdf.js';
import { field, toast } from './components.js';
import { queuePdf } from '../sync.js';

const A4W = 794;
const A4H = 1123;

export async function render(ctx) {
  const { q, body } = ctx;
  await ensureA4Ready();
  let payments = await Q.paymentsFor(q.qtNo);

  // ---------- scaled live preview
  const pagesBox = h('div', { class: 'pages' });
  const preview = h('section', { class: 'preview', 'aria-label': 'ตัวอย่างใบเสนอราคา' }, pagesBox);
  function drawPreview() {
    const scale = Math.min(1, (preview.clientWidth || 360) / A4W);
    const pages = renderA4Pages(pagesBox, q, payments);
    pagesBox.style.transform = `scale(${scale})`;
    preview.style.height = `${pages.length * (A4H + 24) * scale}px`;
  }
  pagesBox.addEventListener('click', (e) => {
    const row = e.target.closest('.a4-row');
    if (row) ctx.go(row.dataset.index != null ? `2?edit=${row.dataset.index}` : 2);
  });

  // ---------- payments
  const rows = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const sum = h('div', { class: 'pay-summary' });
  function changed(p) { drawPreview(); drawSummary(); Q.savePayment(p); }
  function drawSummary() {
    const s = Q.summary(q, payments);
    sum.hidden = !payments.length;
    sum.replaceChildren(
      h('div', { class: 'row' }, h('span', {}, 'รับแล้วรวม'), h('span', {}, fmt(s.paid))),
      s.over ? h('div', { class: 'row big' }, h('span', {}, 'ชำระเกิน'), h('span', {}, fmt(s.over)))
        : h('div', { class: 'row big' }, h('span', {}, 'คงเหลือชำระ'), h('span', {}, fmt(s.balance))));
  }
  function payRow(p) {
    const label = h('input', { type: 'text', value: p.label, placeholder: 'เช่น ค่าของล่วงหน้า' });
    const labelField = field('ระบุประเภท', label);
    labelField.hidden = p.type !== 'อื่นๆ';
    const type = h('select', { 'aria-label': 'ประเภท' }, PAYMENT_TYPES.map((t) => h('option', { value: t, selected: t === p.type }, t)));
    const date = h('input', { type: 'date', value: p.date });
    const amount = h('input', { type: 'text', inputmode: 'decimal', value: p.amount ? fmt(p.amount) : '', placeholder: '0.00' });
    type.addEventListener('change', () => { p.type = type.value; labelField.hidden = p.type !== 'อื่นๆ'; changed(p); });
    label.addEventListener('input', () => { p.label = label.value; changed(p); });
    date.addEventListener('input', () => { p.date = date.value; changed(p); });
    amount.addEventListener('input', () => { const v = parseAmount(amount.value || '0'); if (!Number.isNaN(v)) { p.amount = v; changed(p); } });
    return h('div', { class: 'pay-row' },
      h('div', { class: 'cols2' }, field('ประเภท', type), field('วันที่', date)),
      labelField,
      h('div', { class: 'pay-amount' }, field('จำนวนเงิน (บาท)', amount),
        h('button', { class: 'mini', type: 'button', 'aria-label': 'ลบการรับเงิน', onClick: async () => {
          p.deleted = true; await Q.savePayment(p);
          payments = payments.filter((x) => x !== p); drawPayments();
        } }, icon('trash', 18))));
  }
  function drawPayments() {
    rows.replaceChildren(...payments.map(payRow));
    drawPreview(); drawSummary();
  }

  // ---------- issue
  const issueBtn = h('button', { class: 'btn primary', type: 'button' });
  const setIssueLabel = () => { issueBtn.textContent = q.issuedAt ? 'สร้าง PDF ใหม่' : 'สร้าง PDF + บันทึก'; };
  issueBtn.addEventListener('click', async () => {
    if (!q.items.length) { toast('ยังไม่มีรายการ'); return; }
    issueBtn.disabled = true; issueBtn.textContent = 'กำลังสร้าง PDF…';
    const off = h('div', { class: 'offscreen' });
    try {
      document.body.append(off);
      const pages = renderA4Pages(off, q, payments);
      const blob = await exportPdf(pages);
      if (!q.issuedAt) { q.status = 'sent'; q.issuedAt = new Date().toISOString(); }
      await Q.save(q);
      await store.put('pdfs', blob, q.fullNo);
      await queuePdf(q.fullNo, q.uid);
      await store.put('kv', blob, `lastpdf:${q.uid}`);
      shareBtn.hidden = false;
      const how = await sharePdf(blob, pdfFilename(q));
      toast(how === 'shared' ? 'แชร์แล้ว · บันทึกแล้ว' : 'บันทึก PDF แล้ว — กด "แชร์ PDF" เพื่อส่ง LINE');
      window.dispatchEvent(new Event('aum:changed'));
    } catch (e) {
      toast(`สร้าง PDF ไม่สำเร็จ: ${e.message}`);
    } finally {
      off.remove();
      issueBtn.disabled = false; setIssueLabel();
    }
  });
  setIssueLabel();
  // Sharing needs a fresh tap: building a PDF can outlast the browser's permission window.
  const shareBtn = h('button', { class: 'btn', type: 'button', hidden: true, onClick: async () => {
    const blob = await store.get('kv', `lastpdf:${q.uid}`);
    if (blob) await sharePdf(blob, pdfFilename(q));
  } }, icon('share', 18), ' แชร์ PDF');
  if (await store.get('kv', `lastpdf:${q.uid}`)) shareBtn.hidden = false;

  body.append(
    preview,
    h('section', { class: 'card' },
      h('div', { class: 'row-between' }, h('h3', {}, 'รับเงินแล้ว'), h('small', { class: 'muted' }, 'ไม่ใส่ = PDF ปกติ')),
      rows,
      h('button', { class: 'btn dashed', type: 'button', onClick: () => {
        const p = newPayment(q.qtNo, PAYMENT_TYPES[0], todayIso());
        payments.push(p); drawPayments();
      } }, '+ เพิ่มการรับเงิน'),
      sum),
    h('div', { class: 'footbar' }, h('div', { class: 'inner' },
      h('button', { class: 'btn', type: 'button', onClick: () => openFull(q, payments) }, 'ดูเต็มจอ'),
      shareBtn, issueBtn)));
  drawPayments();
}

function openFull(q, payments) {
  const box = h('div', { class: 'pages' });
  const close = h('button', { class: 'iconbtn full-close', type: 'button', 'aria-label': 'ปิด', onClick: () => wrap.remove() }, icon('close'));
  const wrap = h('div', { class: 'fullview' }, close, box);
  document.body.append(wrap);
  const pages = renderA4Pages(box, q, payments);
  const scale = Math.min(1, (window.innerWidth - 16) / A4W);
  box.style.transform = `scale(${scale})`;
  box.style.height = `${pages.length * (A4H + 24) * scale}px`;
}
