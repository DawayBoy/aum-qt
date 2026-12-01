import { h } from '../dom.js';
import * as Q from '../quotes.js';
import * as store from '../store.js';
import { canEditContent } from '../model.js';
import { formatFullNo, checkManualQtNo, isBelowLast } from '../numbering.js';
import { toBE } from '../date.js';
import { field } from './components.js';

export async function render(ctx) {
  const { q, body } = ctx;
  const settings = await store.getSettings();
  const locked = !canEditContent(q);
  let discarded = false;
  const save = Q.debounce(async () => { if (discarded) return; await Q.save(q); ctx.refreshTitle(); });
  window.addEventListener('hashchange', () => save.flush(), { once: true });
  const onHide = () => { if (document.visibilityState === 'hidden') save.flush(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('hashchange', () => document.removeEventListener('visibilitychange', onHide), { once: true });
  const conflicted = (settings.conflictUids || []).includes(q.uid);

  if (conflicted) {
    body.append(h('div', { class: 'banner' }, `${q.qtNo} ซ้ำกับใน Sheet — ใส่เลขที่ใหม่ด้านล่าง`));
  }
  if (locked) {
    body.append(h('div', { class: 'banner' }, h('span', {}, 'ใบนี้ออก PDF แล้ว — ทำ Revise เพื่อแก้'),
      h('button', { class: 'btn', type: 'button', onClick: async () => { const r = await Q.createRevision(q); location.hash = `#/q/${r.uid}/1`; } }, 'ทำ Revise')));
  }

  // --- number & date
  const others = (await Q.existingQtNos()).filter((n) => n !== q.qtNo);
  const numHint = h('span', { class: 'hint' });
  const num = h('input', { type: 'text', value: conflicted ? q.qtNo : q.fullNo, id: 'f-no', disabled: !conflicted && (locked || q.rev > 0), autocapitalize: 'characters' });
  num.addEventListener('blur', async () => {
    if (num.value === q.fullNo) return;
    const r = checkManualQtNo(num.value, others);
    if (r.ok && conflicted) {
      const old = q.qtNo;
      await Q.renumber(old, r.qtNo);
      await store.saveSettings({ conflictUids: (settings.conflictUids || []).filter((u) => u !== q.uid) });
      const fresh = await store.get('quotations', q.uid);
      Object.assign(q, fresh); num.value = q.fullNo; num.disabled = locked || q.rev > 0; ctx.refreshTitle();
      numHint.className = 'hint ok'; numHint.replaceChildren(`เปลี่ยนเป็น ${q.qtNo} แล้ว — จะซิงก์ใหม่อัตโนมัติ`);
      return;
    }
    if (r.ok) {
      q.qtNo = r.qtNo; q.fullNo = formatFullNo(r.qtNo, q.rev); num.value = q.fullNo;
      const lastNo = `QT${String(settings.lastQtNo).padStart(3, '0')}`;
      if (isBelowLast(r.qtNo, settings.lastQtNo) || r.qtNo === lastNo) {
        numHint.className = 'hint warn';
        numHint.replaceChildren(`เลขนี้${r.qtNo === lastNo ? 'เท่ากับ' : 'ต่ำกว่า'}เลขล่าสุด (${lastNo}) อาจซ้ำกับใบสมัย Excel`);
      } else { numHint.className = 'hint ok'; numHint.replaceChildren('ไม่ซ้ำกับใบเก่า'); }
      save(); await save.flush();
    } else {
      num.value = q.fullNo;
      numHint.className = 'hint err';
      numHint.replaceChildren(...(r.reason === 'exists'
        ? [`${r.qtNo} มีแล้ว — `, h('button', { class: 'link', type: 'button', onClick: () => toRevision(r.qtNo) }, 'ทำเป็น Revise แทน')]
        : ['เลขไม่ถูกต้อง ใช้ตัวเลข เช่น 16 หรือ QT016']));
    }
  });
  async function toRevision(qtNo) {
    discarded = Q.isUntouched(q);
    const r = await Q.switchToRevision(q, qtNo);
    location.hash = `#/q/${r.uid}/1`;
  }
  const dateBE = h('span', { class: 'hint' }, `พ.ศ. ${toBE(q.date)}`);
  const date = h('input', { type: 'date', value: q.date, id: 'f-date', disabled: locked,
    onInput: () => { if (date.value) { q.date = date.value; dateBE.textContent = `พ.ศ. ${toBE(q.date)}`; save(); } } });

  const numCard = h('section', { class: 'card' }, h('h3', {}, 'เลขที่และวันที่'));
  if (Q.isUntouched(q) && others.length) {
    const picker = h('div', { class: 'chips', hidden: true },
      others.sort().reverse().map((n) => h('button', { class: 'chip', type: 'button', onClick: () => toRevision(n) }, n)));
    const bNew = h('button', { class: 'on', type: 'button' }, 'ใบใหม่');
    const bRev = h('button', { type: 'button' }, 'Revise ใบเดิม');
    bNew.onclick = () => { bNew.className = 'on'; bRev.className = ''; picker.hidden = true; };
    bRev.onclick = () => { bRev.className = 'on'; bNew.className = ''; picker.hidden = false; };
    numCard.append(h('div', { class: 'seg' }, bNew, bRev), picker);
  }
  numCard.append(h('div', { class: 'cols2' },
    field('เลขที่ใบเสนอราคา', num, numHint), field('วันที่', date, dateBE)));

  // --- customer
  const text = (label, key, type = 'text', extra = {}) => {
    const el = h('input', { type, value: q.customer[key], disabled: locked, ...extra,
      onInput: () => { q.customer[key] = el.value; save(); } });
    return field(label, el);
  };
  const custCard = h('section', { class: 'card' }, h('h3', {}, 'ข้อมูลลูกค้า'),
    text('ชื่อลูกค้า', 'name'),
    text('ที่อยู่', 'address', 'text', { placeholder: 'ไม่บังคับ' }),
    h('div', { class: 'cols2' }, text('เบอร์โทร', 'phone', 'tel'), text('เลขผู้เสียภาษี', 'taxId', 'text', { inputmode: 'numeric' })));

  // --- terms with presets
  function presetField({ label, key, presetKey, multiline, saveLabel, fmtChip = (v) => v, parse = (v) => v, inputType = 'text' }) {
    const input = multiline
      ? h('textarea', { disabled: locked, rows: '2' }, q[key] ?? '')
      : h('input', { type: inputType, value: String(q[key] ?? ''), disabled: locked, inputmode: inputType === 'number' ? 'numeric' : null });
    input.addEventListener('input', () => { q[key] = parse(input.value); save(); });
    const chips = h('div', { class: 'chips' });
    const drawChips = () => chips.replaceChildren(...settings.presets[presetKey].map((v) =>
      h('button', { class: `chip${String(v) === String(q[key]) ? ' on' : ''}`, type: 'button', disabled: locked,
        onClick: () => { q[key] = v; input.value = String(v); drawChips(); save(); } }, fmtChip(v))));
    drawChips();
    const parts = [field(label, input), chips];
    if (saveLabel && !locked) {
      parts.push(h('button', { class: 'link', type: 'button', onClick: async () => {
        const v = parse(input.value);
        if (v === '' || settings.presets[presetKey].includes(v)) return;
        settings.presets[presetKey].push(v);
        await store.saveAppSettings({ presets: structuredClone(settings.presets) });
        drawChips();
      } }, saveLabel));
    }
    return parts;
  }
  const termsCard = h('section', { class: 'card' }, h('h3', {}, 'เงื่อนไข (แก้ได้ทุกใบ)'),
    presetField({ label: 'เงื่อนไขการชำระเงิน', key: 'paymentTerms', presetKey: 'paymentTerms', saveLabel: 'บันทึกเงื่อนไขนี้เป็นตัวเลือก' }),
    presetField({ label: 'ยืนราคา (วัน)', key: 'validityDays', presetKey: 'validity', inputType: 'number',
      fmtChip: (v) => `${v} วัน`, parse: (v) => (v === '' ? '' : Math.max(0, parseInt(v, 10) || 0)) }),
    presetField({ label: 'หมายเหตุท้ายใบ', key: 'note', presetKey: 'notes', multiline: true, saveLabel: 'บันทึกหมายเหตุนี้เป็นตัวเลือก' }));

  body.append(numCard, custCard, termsCard,
    h('div', { class: 'footbar' }, h('div', { class: 'inner' },
      h('button', { class: 'btn primary', type: 'button', onClick: async () => { await save.flush(); ctx.go(2); } }, 'ถัดไป: ใส่รายการ'))));
}
