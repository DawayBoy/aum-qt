// All money is integer satang (1 baht = 100 satang).
function clean(str) {
  return String(str ?? '').replace(/[,\s฿]/g, '');
}

export function parseQty(str) {
  const s = clean(str);
  if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
  return Math.round(Number(s) * 1000) / 1000;
}

export function parseAmount(str) {
  const s = clean(str);
  if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
  const [whole, frac = ''] = s.replace('-', '').split('.');
  const satang = Number(whole || '0') * 100 + Math.round(Number((frac + '000').slice(0, 3)) / 10);
  return s.startsWith('-') ? -satang : satang;
}

export function lineAmount(qty, unitPriceSatang) {
  // qty has <= 3 decimals: scale to integer to avoid float error
  return Math.round((Math.round(qty * 1000) * unitPriceSatang) / 1000);
}

export function fmt(satang) {
  const neg = satang < 0;
  const abs = Math.abs(Math.round(satang));
  const baht = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const st = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}${baht}.${st}`;
}
