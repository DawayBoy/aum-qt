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
async function seedWire(page, extra) {
  await page.evaluate(async (extra) => {
    const store = await import('./js/store.js');
    const { seedCatalog } = await import('./js/catalog.js');
    for (const c of seedCatalog()) {
      if (c.name === 'สายไฟ THW 1*16 SQMM สีดำ') Object.assign(c, extra);
      await store.put('catalog', c);
    }
    await store.saveSettings({ catalogSeeded: true });
  }, extra);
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
  {
    name: 'card offers suggested price',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await page.evaluate(async () => {
        const store = await import('./js/store.js');
        const { seedCatalog } = await import('./js/catalog.js');
        const d = new Date(); d.setDate(d.getDate() - 75);
        const ref = d.toISOString().slice(0, 10);
        for (const c of seedCatalog()) {
          if (c.name === 'สายไฟ THW 1*16 SQMM สีดำ') Object.assign(c, { twPrice: 12800, hpPrice: 13500, refUpdated: ref });
          await store.put('catalog', c);
        }
        await store.saveSettings({ catalogSeeded: true });
      });
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.getByRole('button', { name: 'ถัดไป: ใส่รายการ' }).click();
      await page.waitForURL(/#\/q\/[^/]+\/2$/);
      const sheet = page.locator('.sheet');
      const pick = async (q, name) => {
        await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
        await sheet.getByRole('searchbox').fill(q);
        await sheet.getByRole('button', { name }).click();
      };
      // first: add at the old own price
      await pick('16 SQMM', /สายไฟ THW 1\*16 SQMM สีดำ/);
      await sheet.getByRole('button', { name: /^เพิ่ม 1 เมตร · 145.00 บาท$/ }).click();
      await page.locator('.line').first().waitFor();
      // second: use the suggested price
      await pick('16 SQMM', /สายไฟ THW 1\*16 SQMM สีดำ/);
      const card = sheet.locator('.cat-card.on');
      assert.ok((await card.innerText()).includes('ราคาแนะนำ ฿153.00'));
      assert.ok((await card.innerText()).includes('⚠ ราคาเก่า 75 วัน'));
      await card.getByRole('button', { name: 'ใช้ราคานี้' }).click();
      await sheet.getByRole('button', { name: /^เพิ่ม 1 เมตร · 153.00 บาท$/ }).click();
      await page.locator('.line').nth(1).waitFor();
      assert.ok((await page.locator('.line').nth(0).innerText()).includes('145.00'));
      assert.ok((await page.locator('.line').nth(1).innerText()).includes('153.00'));
      // item with no market price warns; labor does not
      await pick('ท่อร้อย', /^ท่อร้อยสายไฟ/);
      assert.ok((await sheet.locator('.cat-card.on').innerText()).includes('⚠ ยังไม่มีราคาตลาด'));
      await sheet.getByRole('searchbox').fill('ค่าแรง');
      await sheet.getByRole('button', { name: /^ค่าแรง รื้อ/ }).click();
      const labor = await sheet.locator('.cat-card.on').innerText();
      assert.ok(!labor.includes('⚠') && !labor.includes('ราคาแนะนำ'), labor);
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'typing my own price is what gets saved',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      const form = await openRefForm(page);
      await form.getByLabel('ไทวัสดุ (บาท)').fill('128');
      await form.getByLabel('โฮมโปร (บาท)').fill('135');
      await form.getByLabel('ราคาของเรา / หน่วย').fill('160');
      assert.equal(await form.getByLabel('ตั้งราคาของเราเป็นราคาแนะนำ').isChecked(), false);
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      assert.equal((await wire(page)).myPrice, 16000);
      await ctx.close();
    },
  },
  {
    name: 'editing only my price keeps the market date; retyping a shop price re-confirms it',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seedWire(page, { twPrice: 12800, refUpdated: '2026-01-01' });
      let form = await openRefForm(page);
      await form.getByLabel('ราคาของเรา / หน่วย').fill('150');
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      let c = await wire(page);
      assert.equal(c.myPrice, 15000); assert.equal(c.refUpdated, '2026-01-01');
      await page.locator('.sheet').getByRole('button', { name: 'ใส่ราคาอ้างอิง' }).click();
      form = page.locator('.sheet').last();
      await form.getByLabel('ไทวัสดุ (บาท)').fill('128.00');
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
      c = await wire(page);
      assert.equal(c.refUpdated, await today(page));
      await ctx.close();
    },
  },
  {
    name: 'invalid shop price shows an error and saves nothing',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seedWire(page, { twPrice: 12800, refUpdated: '2026-01-01' });
      const form = await openRefForm(page);
      await form.getByLabel('ไทวัสดุ (บาท)').fill('12x');
      await form.getByRole('button', { name: 'บันทึกราคา' }).click();
      await form.getByText('ราคาไม่ถูกต้อง').first().waitFor();
      assert.equal(await page.locator('.sheet').count(), 2);
      const c = await wire(page);
      assert.equal(c.twPrice, 12800); assert.equal(c.refUpdated, '2026-01-01');
      await ctx.close();
    },
  },
  {
    name: 'market price without a date is labelled as unknown date',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seedWire(page, { twPrice: 12800, refUpdated: '' });
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.getByRole('button', { name: 'ถัดไป: ใส่รายการ' }).click();
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      const sheet = page.locator('.sheet');
      await sheet.getByRole('searchbox').fill('16 SQMM');
      await sheet.getByRole('button', { name: /สายไฟ THW 1\*16 SQMM สีดำ/ }).click();
      const t = await sheet.locator('.cat-card.on').innerText();
      assert.ok(t.includes('⚠ ไม่ทราบวันที่อัปเดตราคา') && !t.includes('ยังไม่มีราคาตลาด'), t);
      await ctx.close();
    },
  },
];
