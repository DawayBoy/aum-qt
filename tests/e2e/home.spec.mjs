import { assert, openApp, seed } from './helpers.mjs';
import { qt015, qt015Payments } from '../fixtures/qt015.js';

export const tests = [
  {
    name: 'empty home shows FAB; new quotation gets QT016',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await page.getByText('ยังไม่มีใบเสนอราคา').waitFor();
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.waitForURL(/#\/q\/[^/]+\/1$/);
      await page.getByText('QT016', { exact: true }).first().waitFor();
      await page.goto(base + '/app/index.html#/');
      await page.locator('.qt-card', { hasText: 'QT016' }).waitFor();
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'sent quotation offers Revise, not edit; shows balance',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [{ ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00.000Z' }], payments: qt015Payments() });
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      const card = page.locator('.qt-card', { hasText: 'QT015' });
      await card.waitFor();
      assert.ok((await card.innerText()).includes('คงเหลือ ฿5,185.00'));
      assert.ok((await card.innerText()).includes('ส่งแล้ว'));
      await card.click();
      const sheet = page.locator('.sheet');
      await sheet.getByText('ทำ Revise → QT015-R001').waitFor();
      assert.equal(await sheet.getByRole('button', { name: 'แก้ไข', exact: true }).count(), 0);
      assert.ok((await sheet.innerText()).includes('ใช้เป็นแม่แบบ → QT016'));
      await sheet.getByText('ทำ Revise → QT015-R001').click();
      await page.waitForURL(/#\/q\/[^/]+\/1$/);
      await page.getByText('QT015-R001').first().waitFor();
      await ctx.close();
    },
  },
  {
    name: 'search filters by customer or number',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const other = { ...qt015(), uid: 'x2', qtNo: 'QT016', fullNo: 'QT016', customer: { name: 'คุณสมชาย', address: '', phone: '', taxId: '' } };
      await seed(page, { quotations: [qt015(), other] });
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      await page.getByRole('searchbox').fill('สมชาย');
      assert.equal(await page.locator('.qt-card').count(), 1);
      await page.getByRole('searchbox').fill('qt015');
      assert.equal(await page.locator('.qt-card').count(), 1);
      await ctx.close();
    },
  },
  {
    name: 'settings saves script URL and last number',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await page.goto(base + '/app/index.html#/settings');
      await page.getByLabel('Script URL').fill('https://script.google.com/macros/s/abc/exec');
      await page.getByLabel('เลข QT ล่าสุด').fill('20');
      await page.getByRole('button', { name: 'บันทึก' }).click();
      await page.goto(base + '/app/index.html#/');
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.getByText('QT021', { exact: true }).first().waitFor();
      await ctx.close();
    },
  },
  {
    name: 'no horizontal scroll at 360px',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base, { viewport: { width: 360, height: 740 } });
      await seed(page, { quotations: [qt015()] });
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      await page.locator('.qt-card').first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 360));
      await ctx.close();
    },
  },
];
