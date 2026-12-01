const pad3 = (n) => String(n).padStart(3, '0');

function numberOf(qtNo) {
  const m = /^QT(\d+)$/.exec(qtNo || '');
  return m ? Number(m[1]) : 0;
}

export function normalizeQtNo(input) {
  const s = String(input ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  const m = /^(?:QT)?(\d+)$/.exec(s);
  if (!m || Number(m[1]) === 0) return null;
  return 'QT' + pad3(Number(m[1]));
}

export function formatFullNo(qtNo, rev) {
  return rev > 0 ? `${qtNo}-R${pad3(rev)}` : qtNo;
}

export function nextQtNo(existingQtNos, lastQtNo) {
  const max = Math.max(lastQtNo || 0, ...existingQtNos.map(numberOf));
  return 'QT' + pad3(max + 1);
}

export function nextRev(quotations, qtNo) {
  const revs = quotations.filter((q) => q.qtNo === qtNo).map((q) => q.rev);
  return revs.length ? Math.max(...revs) + 1 : 1;
}

export function checkManualQtNo(input, existingQtNos) {
  const qtNo = normalizeQtNo(input);
  if (!qtNo) return { ok: false, reason: 'invalid' };
  if (existingQtNos.includes(qtNo)) return { ok: false, reason: 'exists', qtNo };
  return { ok: true, qtNo };
}

/** True when a typed number is below the last issued one (may clash with old Excel quotations). */
export function isBelowLast(qtNo, lastQtNo) {
  return numberOf(qtNo) > 0 && numberOf(qtNo) < (Number(lastQtNo) || 0);
}
