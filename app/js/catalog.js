import { fmt } from './money.js';

// Search pages of the two reference shops. Editable in Settings in case a site changes.
export const PRICE_SITES = {
  thaiwatsadu: 'https://www.thaiwatsadu.com/th/search/{q}',
  homepro: 'https://www.homepro.co.th/search?q={q}',
};
export const CATEGORIES = ['สายไฟ', 'ท่อ/ข้อต่อ', 'เบรกเกอร์', 'อุปกรณ์', 'ค่าแรง'];

const seed = (n, name, unit, myPrice, category) => ({
  id: `seed-${n}`, name, unit, myPrice, category, twPrice: 0, hpPrice: 0, refUpdated: '',
  twUrl: '', hpUrl: '', lastUsed: '', updatedAt: '', dirty: true,
});

export function seedCatalog() {
  return [
    seed(1, 'ท่อร้อยสายไฟ 1"1/2 มม. สีขาวหรือสีเหลือง', 'เส้น', 28500, 'ท่อ/ข้อต่อ'),
    seed(2, 'คอนเน็คเตอร์ต่อตรงแฟล็กอ่อน 1"1/2 มม. สีขาวหรือสีเหลือง', 'งาน', 40000, 'ท่อ/ข้อต่อ'),
    seed(3, 'อุปกรณ์เข้าตู้ไฟ หางปลา ปลอกสี วายมาร์คสายไฟ', 'งาน', 50000, 'อุปกรณ์'),
    seed(4, 'หางปลาเสริมอะแดปเตอร์ยึดบาร์เทอร์มินอล', 'ชิ้น', 18000, 'อุปกรณ์'),
    seed(5, 'แคล้มป์ก้ามปู 1"1/2 มม. สีขาวหรือสีเหลือง', 'ชิ้น', 2500, 'ท่อ/ข้อต่อ'),
    seed(6, 'ค่าแรง รื้อสายเมนเก่า เจาะกำแพง เดินเมนใหม่ เข้าตู้ไฟใหม่แทนของเดิม 1 จุด', 'งาน', 500000, 'ค่าแรง'),
    seed(7, 'สายไฟ THW 1*16 SQMM สีดำ', 'เมตร', 14500, 'สายไฟ'),
    seed(8, 'สายไฟ THW 1*10 SQMM กราวด์เขียวคาดเหลือง', 'เมตร', 9000, 'สายไฟ'),
    seed(9, 'ลูกย่อย 50A ชไนเดอร์ / ABB', 'ชิ้น', 39000, 'เบรกเกอร์'),
  ];
}

export function searchCatalog(list, query, category = '') {
  const tokens = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter((c) => !c.deleted && (!category || c.category === category))
    .filter((c) => tokens.every((t) => c.name.toLowerCase().includes(t)))
    .sort((a, b) => (b.lastUsed || '').localeCompare(a.lastUsed || '') || a.name.localeCompare(b.name, 'th'));
}

export function priceGuideLinks(name, sites = PRICE_SITES) {
  const q = encodeURIComponent(name);
  return { thaiwatsadu: sites.thaiwatsadu.replace('{q}', q), homepro: sites.homepro.replace('{q}', q) };
}

export function guideText(c) {
  const parts = [];
  if (c.twPrice) parts.push(`ไทวัสดุ ฿${fmt(c.twPrice)}`);
  if (c.hpPrice) parts.push(`โฮมโปร ฿${fmt(c.hpPrice)}`);
  if (!parts.length) return 'ยังไม่มีราคาอ้างอิง';
  if (c.refUpdated) { const [, m, d] = c.refUpdated.split('-'); parts.push(`อัปเดต ${d}/${m}`); }
  return parts.join(' · ');
}
