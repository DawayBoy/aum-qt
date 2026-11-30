import { assert, openApp, seed } from './helpers.mjs';
import { qt015 } from '../fixtures/qt015.js';

async function newDraft(page) {
  await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
  await page.waitForURL(/#\/q\/[^/]+\/1$/);
  await page.getByLabel('เลขที่ใบเสนอราคา').waitFor();
}
async function reloadApp(page) { await page.reload(); await page.waitForFunction(() => window.appReady === true); }

export const tests = [
  {
    name: 'typing an existing number offers Revise and keeps old number',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [{ ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00.000Z' }] }); await reloadApp(page);
      await newDraft(page);
      const no = page.getByLabel('เลขที่ใบเสนอราคา');
      assert.equal(await no.inputValue(), 'QT016');
      await no.fill('15'); await no.blur();
      await page.getByText('QT015 มีแล้ว').waitFor();
      assert.equal(await no.inputValue(), 'QT016');
      await page.getByRole('button', { name: 'ทำเป็น Revise แทน' }).click();
      await page.getByText('QT015-R001').first().waitFor();
      await page.goto(base + '/app/index.html#/');
      await page.locator('.qt-card').first().waitFor();
      assert.equal(await page.locator('.qt-card').count(), 1); // empty QT016 draft removed
      await ctx.close();
    },
  },
  {
    name: 'typing a free number normalizes it',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await newDraft(page);
      const no = page.getByLabel('เลขที่ใบเสนอราคา');
      await no.fill('qt20'); await no.blur();
      await page.waitForFunction(() => document.querySelector('.topbar .title b').textContent === 'QT020');
      assert.equal(await no.inputValue(), 'QT020');
      await ctx.close();
    },
  },
  {
    name: 'preset chips fill terms and custom terms can be saved',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await newDraft(page);
      const terms = page.getByLabel('เงื่อนไขการชำระเงิน');
      await page.getByRole('button', { name: 'มัดจำ 50% ก่อนเริ่มงาน ส่วนที่เหลือชำระหลังเสร็จงาน' }).click();
      assert.equal(await terms.inputValue(), 'มัดจำ 50% ก่อนเริ่มงาน ส่วนที่เหลือชำระหลังเสร็จงาน');
      await terms.fill('มัดจำ 30% วันเริ่มงาน');
      await page.getByRole('button', { name: 'บันทึกเงื่อนไขนี้เป็นตัวเลือก' }).click();
      await page.goto(base + '/app/index.html#/');
      await newDraft(page);
      await page.getByRole('button', { name: 'มัดจำ 30% วันเริ่มงาน' }).waitFor();
      await ctx.close();
    },
  },
  {
    name: 'customer data autosaves across reload',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await newDraft(page);
      await page.getByLabel('ชื่อลูกค้า').fill('คุณสมชาย ใจดี');
      await page.getByLabel('เบอร์โทร').fill('0812345678');
      await page.getByLabel('ยืนราคา (วัน)').fill('15');
      await page.waitForTimeout(700);
      await reloadApp(page);
      assert.equal(await page.getByLabel('ชื่อลูกค้า').inputValue(), 'คุณสมชาย ใจดี');
      assert.equal(await page.getByLabel('ยืนราคา (วัน)').inputValue(), '15');
      assert.equal(await page.locator('.topbar .title small').innerText(), 'คุณสมชาย ใจดี');
      await ctx.close();
    },
  },
  {
    name: 'issued quotation is read-only with Revise banner',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [{ ...qt015(), status: 'sent', issuedAt: '2026-11-30T11:00:00.000Z' }] });
      await page.goto(base + '/app/index.html#/q/fixture-qt015/1'); await reloadApp(page);
      await page.getByText('ใบนี้ออก PDF แล้ว').waitFor();
      assert.ok(await page.getByLabel('ชื่อลูกค้า').isDisabled());
      assert.ok(await page.getByLabel('เงื่อนไขการชำระเงิน').isDisabled());
      await ctx.close();
    },
  },
];
