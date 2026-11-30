// Regression tests for the final review findings.
import { assert, openApp, seed } from './helpers.mjs';
import { qt015 } from '../fixtures/qt015.js';

const URL_ = 'https://script.google.com/macros/s/TEST/exec';
const settings = { scriptUrl: URL_, token: 'tok', lastSync: '2026-11-30T00:00:00.000Z' };
const issued = (extra = {}) => ({ ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00.000Z', dirty: false, ...extra });
async function mock(page, reply = () => null) {
  const calls = [];
  await page.route(URL_, async (route) => {
    const body = JSON.parse(route.request().postData());
    calls.push(body);
    const r = reply(body) || (body.action === 'uploadPdf' ? { ok: true, url: 'https://drive/x' }
      : body.action === 'push' ? { ok: true, conflicts: [], lastQtNo: 15 } : { ok: true, quotations: [], payments: [], catalog: [], lastQtNo: 15 });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) });
  });
  return calls;
}
async function at(page, base, hash) { await page.goto(base + '/app/index.html' + hash); await page.reload(); await page.waitForFunction(() => window.appReady === true); }
const lastPush = (calls) => calls.filter((c) => c.action === 'push').at(-1);

export const tests = [
  {
    name: 'recording a payment re-sends the quotation with new paid/balance',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page);
      await seed(page, { quotations: [issued()], settings });
      await at(page, base, '#/q/fixture-qt015/3');
      await page.getByRole('button', { name: '+ เพิ่มการรับเงิน' }).click();
      await page.locator('.pay-row').first().getByLabel('จำนวนเงิน (บาท)').fill('3,000');
      await page.waitForFunction(() => window.lastSyncResult?.pushed >= 2, null, { timeout: 10000 });
      const q = lastPush(calls).quotations.find((x) => x.uid === 'fixture-qt015');
      assert.equal(q.paidTotal, 300000); assert.equal(q.balance, 718500);
      await ctx.close();
    },
  },
  {
    name: 'ordinary edits sync automatically while online',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page);
      await seed(page, { quotations: [{ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016', dirty: false }], settings });
      await at(page, base, '#/q/d1/1');
      await page.getByLabel('ชื่อลูกค้า').fill('คุณสมศรี');
      await page.waitForFunction(() => window.lastSyncResult?.pushed >= 1, null, { timeout: 10000 });
      assert.equal(lastPush(calls).quotations.find((x) => x.uid === 'd1').customer.name, 'คุณสมศรี');
      await ctx.close();
    },
  },
  {
    name: 'setting an issued version back to draft keeps it locked',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [issued()] });
      await at(page, base, '#/');
      await page.locator('.qt-card').click();
      await page.getByRole('button', { name: 'เปลี่ยนสถานะ' }).click();
      assert.equal(await page.locator('.sheet').getByRole('button', { name: 'ร่าง', exact: true }).count(), 0);
      await ctx.close();
    },
  },
  {
    name: 'an abandoned draft can be deleted and does not count as waiting to sync',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await mock(page);
      await seed(page, { settings });
      await at(page, base, '#/');
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.waitForURL(/#\/q\/[^/]+\/1$/);
      await at(page, base, '#/');
      assert.equal(await page.getByText(/รอซิงก์/).count(), 0);
      await page.locator('.qt-card', { hasText: 'QT016' }).click();
      page.once('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'ลบใบร่าง' }).click();
      await page.getByText('ยังไม่มีใบเสนอราคา').waitFor();
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.getByText('QT016', { exact: true }).first().waitFor();
      await ctx.close();
    },
  },
  {
    name: 'a draft with content is deleted from the Sheet too',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page);
      await seed(page, { quotations: [{ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016', dirty: false }], settings });
      await at(page, base, '#/');
      await page.waitForFunction(() => window.lastSyncResult, null, { timeout: 10000 });
      await page.evaluate(() => { window.lastSyncResult = null; });
      await page.locator('.qt-card', { hasText: 'QT016' }).click();
      page.once('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'ลบใบร่าง' }).click();
      await page.waitForFunction(() => window.lastSyncResult, null, { timeout: 10000 });
      assert.deepEqual(lastPush(calls).deletedUids, ['d1']);
      const left = await page.evaluate(async () => (await import('./js/store.js')).get('quotations', 'd1'));
      assert.equal(left, undefined);
      await ctx.close();
    },
  },
  {
    name: 'a failing PDF upload does not block record sync',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const calls = await mock(page, (b) => (b.action === 'uploadPdf' ? { ok: false, error: 'drive' } : null));
      await seed(page, { quotations: [{ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016' }], settings });
      await at(page, base, '#/q/d1/3');
      const dl = page.waitForEvent('download');
      await page.getByRole('button', { name: 'สร้าง PDF + บันทึก' }).click();
      await dl;
      await page.waitForFunction(() => window.lastSyncResult?.pdfFailed >= 1, null, { timeout: 10000 });
      assert.ok(lastPush(calls).quotations.some((q) => q.uid === 'd1' && q.status === 'sent'));
      const queue = await page.evaluate(async () => (await import('./js/store.js')).get('kv', 'pdfQueue'));
      assert.equal(queue.length, 1);
      await at(page, base, '#/');
      await page.getByText('PDF ยังไม่ขึ้น Drive').waitFor();
      await ctx.close();
    },
  },
  {
    name: 'conflicted issued quotation can be renumbered and its payments wait',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      let conflict = true;
      const calls = await mock(page, (b) => (b.action === 'push' && conflict ? { ok: true, conflicts: [{ key: 'fixture-qt015', fullNo: 'QT015', reason: 'exists' }], lastQtNo: 30 } : null));
      await seed(page, { quotations: [issued({ dirty: true })],
        payments: [{ id: 'p1', qtNo: 'QT015', type: 'มัดจำ', label: '', amount: 300000, date: '2026-11-30', note: '', updatedAt: 'x', dirty: true, deleted: false }], settings });
      await at(page, base, '#/settings');
      await page.getByRole('button', { name: 'ซิงก์ตอนนี้' }).click();
      await page.getByText('QT015 ซ้ำกับใน Sheet').waitFor();
      const p1 = await page.evaluate(async () => (await import('./js/store.js')).get('payments', 'p1'));
      assert.equal(p1.dirty, true);
      conflict = false;
      await at(page, base, '#/q/fixture-qt015/1');
      const no = page.getByLabel('เลขที่ใบเสนอราคา');
      assert.ok(await no.isEnabled());
      await no.fill('31'); await no.blur();
      await page.waitForFunction(() => document.querySelector('.topbar .title b').textContent === 'QT031');
      const moved = await page.evaluate(async () => (await import('./js/store.js')).get('payments', 'p1'));
      assert.equal(moved.qtNo, 'QT031');
      await ctx.close();
    },
  },
  {
    name: 'after issuing, a separate share button shares the stored PDF',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [{ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016' }] });
      await at(page, base, '#/q/d1/3');
      const first = page.waitForEvent('download');
      await page.getByRole('button', { name: 'สร้าง PDF + บันทึก' }).click();
      await first;
      const again = page.waitForEvent('download');
      await page.getByRole('button', { name: 'แชร์ PDF' }).click();
      assert.equal((await again).suggestedFilename(), 'QT016_บ้านร้านค้า หมู่บ้านเสรี.pdf');
      await ctx.close();
    },
  },
];
