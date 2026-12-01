import { assert, openApp } from './helpers.mjs';

async function openRefForm(page) {
  await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
  await page.waitForURL(/#\/q\/[^/]+\/1$/);
  await page.getByRole('button', { name: 'ถัดไป: ใส่รายการ' }).click();
  await page.waitForURL(/#\/q\/[^/]+\/2$/);
  await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
  const sheet = page.locator('.sheet');
  await sheet.getByRole('searchbox').fill('16 SQMM');
  await sheet.getByRole('button', { name: /สายไฟ THW 1\*16 SQMM สีดำ/ }).click();
  await sheet.getByRole('button', { name: 'ใส่ราคาอ้างอิง' }).click();
  const form = page.locator('.sheet').last();
  await form.getByRole('button', { name: 'บันทึกราคา' }).waitFor();
  return form;
}
const wire = (page) => page.evaluate(async () => {
  const store = await import('./js/store.js');
  return (await store.getAll('catalog')).find((c) => c.name === 'สายไฟ THW 1*16 SQMM สีดำ');
});
const today = (page) => page.evaluate(async () => (await import('./js/date.js')).todayIso());

export const tests = [
  {
    name: 'typing market prices shows live suggestion and sets my price',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      const form = await openRefForm(page);
      assert.equal(await form.locator('.suggest').innerText(), 'ยังไม่มีราคาแนะนำ');
      await form.getByLabel('ไทวัสดุ (บาท)').fill('128');
      await form.getByLabel('โฮมโปร (บาท)').fill('135');
      assert.equal(await form.locator('.suggest').innerText(), 'ราคาแนะนำ ฿153.00 (ตลาด ฿135.00 โฮมโปร + 13%)');
      assert.ok(await form.getByLabel('ตั้งราคาของเราเป็นราคาแนะนำ').isChecked());
      assert.equal(await form.getByRole('link', { name: 'เปิดโฮมโปร' }).getAttribute('target'), '_blank');
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      const c = await wire(page);
      assert.equal(c.myPrice, 15300); assert.equal(c.hpPrice, 13500); assert.equal(c.twPrice, 12800);
      assert.equal(c.refUpdated, await today(page));
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'unticked keeps my price',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const form = await openRefForm(page);
      await form.getByLabel('ไทวัสดุ (บาท)').fill('128');
      await form.getByLabel('ตั้งราคาของเราเป็นราคาแนะนำ').uncheck();
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      const c = await wire(page);
      assert.equal(c.myPrice, 14500); assert.equal(c.twPrice, 12800);
      await ctx.close();
    },
  },
  {
    name: 'clearing both prices keeps my price',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const form = await openRefForm(page);
      await form.getByLabel('ไทวัสดุ (บาท)').fill('');
      await form.getByLabel('โฮมโปร (บาท)').fill('');
      assert.equal(await form.locator('.suggest').innerText(), 'ยังไม่มีราคาแนะนำ');
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      const c = await wire(page);
      assert.equal(c.myPrice, 14500); assert.equal(c.twPrice, 0); assert.equal(c.hpPrice, 0);
      await ctx.close();
    },
  },
];
