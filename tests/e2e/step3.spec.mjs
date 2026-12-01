import { assert, openApp, seed } from './helpers.mjs';
import { qt015 } from '../fixtures/qt015.js';

const draft = () => ({ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016', customer: { name: 'คุณสมชาย', address: '', phone: '', taxId: '' } });
async function at(page, base, hash) {
  await page.goto(base + '/app/index.html' + hash);
  await page.reload(); await page.waitForFunction(() => window.appReady === true);
}
const getQ = (page, uid) => page.evaluate(async (uid) => (await import('./js/store.js')).get('quotations', uid), uid);

export const tests = [
  {
    name: 'issue works offline: PDF downloaded, status sent, stored, still dirty',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/3');
      await page.locator('.preview .a4-page').first().waitFor();
      await ctx.setOffline(true);
      const dl = page.waitForEvent('download');
      await page.getByRole('button', { name: 'สร้าง PDF + บันทึก' }).click();
      const file = await dl;
      assert.equal(file.suggestedFilename(), 'QT016_คุณสมชาย.pdf');
      const q = await getQ(page, 'd1');
      assert.equal(q.status, 'sent'); assert.ok(q.issuedAt); assert.equal(q.dirty, true);
      const stored = await page.evaluate(async () => { const b = await (await import('./js/store.js')).get('pdfs', 'QT016'); return b && b.size; });
      assert.ok(stored > 10000);
      await page.getByRole('button', { name: 'สร้าง PDF ใหม่' }).waitFor();
      await ctx.setOffline(false);
      await at(page, base, '#/q/d1/1');
      await page.getByText('ใบนี้ออก PDF แล้ว').waitFor();
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'payments on a sent quotation update preview and summary',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [{ ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00.000Z' }] });
      await at(page, base, '#/q/fixture-qt015/3');
      await page.getByRole('button', { name: '+ เพิ่มการรับเงิน' }).click();
      const row = page.locator('.pay-row').first();
      assert.equal(await row.getByLabel('ประเภท', { exact: true }).inputValue(), 'มัดจำ');
      await row.getByLabel('จำนวนเงิน (บาท)').fill('3,000');
      await page.locator('.preview', { hasText: 'คงเหลือชำระ' }).waitFor();
      assert.ok((await page.locator('.preview').innerText()).includes('7,185.00'));
      assert.ok((await page.locator('.pay-summary').innerText()).includes('7,185.00'));
      await page.getByRole('button', { name: '+ เพิ่มการรับเงิน' }).click();
      const r2 = page.locator('.pay-row').nth(1);
      await r2.getByLabel('ประเภท', { exact: true }).selectOption('อื่นๆ');
      await r2.getByLabel('ระบุประเภท').fill('ค่าของล่วงหน้า');
      await r2.getByLabel('จำนวนเงิน (บาท)').fill('1000');
      await page.locator('.preview', { hasText: 'หัก ค่าของล่วงหน้า' }).waitFor();
      await page.waitForTimeout(600);
      const pays = await page.evaluate(async () => (await (await import('./js/store.js')).getAll('payments')));
      assert.equal(pays.length, 2);
      assert.deepEqual(pays.map((p) => p.amount).sort(), [100000, 300000]);
      await row.getByRole('button', { name: 'ลบการรับเงิน' }).click();
      await page.waitForFunction(() => !document.querySelector('.preview').innerText.includes('-3,000.00'));
      await ctx.close();
    },
  },
  {
    name: 'tapping a preview row jumps to items',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/3');
      await page.locator('.preview .a4-row').first().click();
      await page.locator('.sheet').waitFor();
      await page.waitForURL(/#\/q\/d1\/2$/);
      await ctx.close();
    },
  },
];
