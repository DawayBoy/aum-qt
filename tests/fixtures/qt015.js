// Fixture: the user's real QT015 (30/11/2569). Amounts in satang.
const it = (desc, qty, unit, unitPrice, highlight = false) => ({ type: 'item', desc, qty, unit, unitPrice, highlight });

export function qt015() {
  return {
    uid: 'fixture-qt015', qtNo: 'QT015', rev: 0, fullNo: 'QT015', date: '2026-11-30',
    customer: { name: 'บ้านร้านค้า หมู่บ้านเสรี', address: '', phone: '', taxId: '' },
    paymentTerms: 'Payment 100% After Work', validityDays: 30,
    note: 'งานติดตั้ง รับประกัน 1 ปี (ไม่รวมอุปกรณ์ที่ลูกค้าจัดหามาเอง)',
    items: [
      it('ท่อร้อยสายไฟ 1"1/2 มม. สีขาวหรือสีเหลือง', 2, 'เส้น', 28500),
      it('คอนเน็คเตอร์ต่อตรงแฟล็กอ่อน 1"1/2 มม. สีขาวหรือสีเหลือง', 1, 'งาน', 40000),
      it('อุปกรณ์เข้าตู้ไฟ หางปลา ปลอกสี วายมาร์คสายไฟ', 1, 'งาน', 50000),
      it('หางปลาเสริมอะแดปเตอร์ยึดบาร์เทอร์มินอล', 1, 'ชิ้น', 18000),
      it('แคล้มป์ก้ามปู 1"1/2 มม. สีขาวหรือสีเหลือง', 10, 'ชิ้น', 2500),
      it('ค่าแรง รื้อสายเมนเก่า เจาะกำแพง เดินเมนใหม่ เข้าตู้ไฟใหม่แทนของเดิม 1 จุด', 1, 'งาน', 500000),
      it('สายไฟ THW 1*16 SQMM สีดำ', 15, 'เมตร', 14500, true),
      it('สายไฟ THW 1*10 SQMM กราวด์เขียวคาดเหลือง', 8, 'เมตร', 9000, true),
      it('ลูกย่อย 50A ชไนเดอร์ / ABB', 1, 'ชิ้น', 39000),
      { type: 'note', desc: 'ราคานี้รวมค่าใช้จ่ายในการรื้อปลดสายไฟใต้มิเตอร์ หรือผ่าฝ้าเพื่อทำงาน', qty: 0, unit: '', unitPrice: 0, highlight: false },
    ],
    status: 'draft', issuedAt: null, pdfUrl: '', updatedAt: '2026-11-30T10:00:00.000Z', dirty: true,
  };
}

export function qt015Payments() {
  return [
    { id: 'p1', qtNo: 'QT015', type: 'มัดจำ', label: '', amount: 300000, date: '2026-11-30', note: '', updatedAt: '2026-11-30T10:00:00.000Z', dirty: true, deleted: false },
    { id: 'p2', qtNo: 'QT015', type: 'เบิกเงินล่วงหน้า', label: '', amount: 200000, date: '2026-12-05', note: '', updatedAt: '2026-12-05T10:00:00.000Z', dirty: true, deleted: false },
  ];
}
