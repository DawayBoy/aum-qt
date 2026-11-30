const DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const PLACES = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

// reads 0 < n < 1,000,000
function readGroup(n) {
  const s = String(n);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]);
    const place = s.length - i - 1;
    if (d === 0) continue;
    if (place === 1 && d === 1) out += 'สิบ';
    else if (place === 1 && d === 2) out += 'ยี่สิบ';
    else if (place === 0 && d === 1 && s.length > 1) out += 'เอ็ด';
    else out += DIGITS[d] + PLACES[place];
  }
  return out;
}

function readNumber(n) {
  if (n === 0) return '';
  if (n < 1000000) return readGroup(n);
  const high = Math.floor(n / 1000000);
  const low = n % 1000000;
  return readNumber(high) + 'ล้าน' + (low ? readGroup(low) : '');
}

export function bahtText(satang) {
  const total = Math.round(Math.abs(satang));
  const baht = Math.floor(total / 100);
  const st = total % 100;
  if (baht === 0 && st === 0) return 'ศูนย์บาทถ้วน';
  let out = baht ? readNumber(baht) + 'บาท' : '';
  out += st ? readGroup(st) + 'สตางค์' : 'ถ้วน';
  return out;
}
