import { assert, openApp, seed } from './helpers.mjs';
import { qt015 } from '../fixtures/qt015.js';

const URL_ = 'https://script.google.com/macros/s/TEST/exec';
const settings = { scriptUrl: URL_, token: 'tok' };
const draft = () => ({ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016', customer: { name: 'คุณสมชาย', address: '', phone: '', taxId: '' } });

async function mock(page, reply) {
  const calls = [];
  await page.route(URL_, async (route) => {
    const body = JSON.parse(route.request().postData());
    calls.push(body);
    const r = await reply(body);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) });
  });
  return calls;
}
const okReply = (b) => (b.action === 'uploadPdf' ? { ok: true, url: 'https://drive.google.com/file/d/X/view' }
  : b.action === 'push' ? { ok: true, conflicts: [], lastQtNo: 16 } : { ok: true, quotations: [], payments: [], catalog: [], lastQtNo: 15 });
async function at(page, base, hash) { await page.goto(base + '/app/index.html' + hash); await page.reload(); await page.waitForFunction(() => window.appReady === true); }

export const tests = [
  {
    name: 'queue flushes after reconnect: PDF uploaded then records pushed',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page, okReply);
      await seed(page, { quotations: [draft()], settings });
      await at(page, base, '#/q/d1/3');
      await page.waitForTimeout(300);
      calls.length = 0;
      await page.evaluate(() => { window.lastSyncResult = null; });
      await ctx.setOffline(true);
      const dl = page.waitForEvent('download');
      await page.getByRole('button', { name: 'สร้าง PDF + บันทึก' }).click();
      await dl;
      assert.equal(calls.length, 0);
      await ctx.setOffline(false);
      await page.waitForFunction(() => window.lastSyncResult && window.lastSyncResult.pushed > 0, null, { timeout: 8000 });
      const up = calls.find((c) => c.action === 'uploadPdf');
      assert.equal(up.filename, 'QT016_คุณสมชาย.pdf'); assert.equal(up.token, 'tok'); assert.ok(up.base64.length > 1000);
      const push = calls.filter((c) => c.action === 'push').at(-1);
      const q = push.quotations.find((x) => x.uid === 'd1');
      assert.equal(q.status, 'sent'); assert.equal(q.total, 1018500); assert.equal(q.pdfUrl, 'https://drive.google.com/file/d/X/view');
      assert.ok(calls.indexOf(up) < calls.indexOf(push));
      const stored = await page.evaluate(async () => (await import('./js/store.js')).get('quotations', 'd1'));
      assert.equal(stored.dirty, false);
      await at(page, base, '#/');
      await page.getByText(/ซิงก์ล่าสุด/).waitFor();
      await ctx.close();
    },
  },
  {
    name: 'untouched drafts are not pushed; conflicts stay dirty and are reported',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page, (b) => (b.action === 'push' ? { ok: true, conflicts: [{ key: 'd1', fullNo: 'QT016', reason: 'exists' }], lastQtNo: 20 } : okReply(b)));
      const empty = { ...draft(), uid: 'e1', qtNo: 'QT017', fullNo: 'QT017', items: [], customer: { name: '', address: '', phone: '', taxId: '' } };
      await seed(page, { quotations: [draft(), empty], settings });
      await at(page, base, '#/settings');
      await page.getByRole('button', { name: 'ซิงก์ตอนนี้' }).click();
      await page.getByText('QT016 ซ้ำกับใน Sheet').waitFor();
      const push = calls.filter((c) => c.action === 'push').at(-1);
      assert.deepEqual(push.quotations.map((q) => q.uid), ['d1']);
      const st = await page.evaluate(async () => { const s = await import('./js/store.js'); return [(await s.get('quotations', 'd1')).dirty, (await s.getSettings()).lastQtNo]; });
      assert.deepEqual(st, [true, 20]);
      await ctx.close();
    },
  },
  {
    name: 'wrong token shows a clear message',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await mock(page, () => ({ ok: false, error: 'auth' }));
      await seed(page, { quotations: [draft()], settings });
      await at(page, base, '#/settings');
      await page.getByRole('button', { name: 'ซิงก์ตอนนี้' }).click();
      await page.getByText('รหัสไม่ถูกต้อง — ตรวจในหน้าตั้งค่า').waitFor();
      await ctx.close();
    },
  },
  {
    name: 'restore from Sheet fills an empty phone',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await mock(page, (b) => (b.action === 'pull'
        ? { ok: true, quotations: [{ ...qt015(), status: 'approved', dirty: false }], payments: [], catalog: [], lastQtNo: 15 } : okReply(b)));
      await seed(page, { settings });
      await at(page, base, '#/settings');
      await page.getByRole('button', { name: 'กู้ข้อมูลจาก Sheet' }).click();
      await page.getByText('กู้ข้อมูลแล้ว 1 ใบ').waitFor();
      await at(page, base, '#/');
      await page.locator('.qt-card', { hasText: 'QT015' }).waitFor();
      await ctx.close();
    },
  },
];
