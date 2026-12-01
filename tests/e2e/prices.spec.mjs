import { assert, openApp } from './helpers.mjs';

const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const item = (id, name, extra) => ({ id, name, unit: 'ชิ้น', myPrice: 10000, category: 'อุปกรณ์', twPrice: 0, hpPrice: 0, refUpdated: '', twUrl: '', hpUrl: '', ...extra });

export const tests = [
  {
    name: 'stale items listed first and disappear after update',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await page.evaluate(async (items) => {
        const store = await import('./js/store.js');
        for (const c of await store.getAll('catalog')) await store.del('catalog', c.id);
        for (const c of items) await store.put('catalog', c);
        await store.saveSettings({ catalogSeeded: true });
      }, [
        item('a', 'ปลั๊กกราวด์คู่', { twPrice: 9000, refUpdated: daysAgo(5) }),
        item('b', 'สวิตช์ทางเดียว', { twPrice: 5000, refUpdated: daysAgo(90) }),
        item('c', 'หลอด LED 9W', {}),
        item('d', 'ค่าแรงเดินสาย', { category: 'ค่าแรง', myPrice: 50000 }),
      ]);
      await page.evaluate(() => { location.hash = '#/settings'; });
      await page.evaluate(() => { location.hash = '#/'; });
      const link = page.getByRole('link', { name: 'อัปเดตราคา' });
      await link.waitFor();
      assert.equal(await link.locator('.badge').innerText(), '2');
      await link.click();
      await page.waitForURL(/#\/prices$/);
      const items = page.locator('.price-item');
      await items.first().waitFor();
      assert.equal(await items.count(), 2);
      assert.ok((await items.nth(0).innerText()).includes('หลอด LED 9W'));
      assert.ok((await items.nth(1).innerText()).includes('สวิตช์ทางเดียว'));
      await items.nth(0).getByRole('button', { name: /หลอด LED 9W/ }).click();
      await items.nth(0).getByLabel('ไทวัสดุ (บาท)').fill('100');
      await items.nth(0).getByRole('button', { name: 'บันทึกราคา' }).click();
      await page.locator('#toast', { hasText: 'บันทึกราคาแล้ว' }).waitFor();
      await page.waitForFunction(() => document.querySelectorAll('.price-item').length === 1);
      const led = await page.evaluate(async () => (await (await import('./js/store.js')).get('catalog', 'c')));
      assert.equal(led.myPrice, 11300);
      await page.getByLabel('เฉพาะที่ต้องอัปเดต').uncheck();
      await page.waitForFunction(() => document.querySelectorAll('.price-item').length === 3);
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
];
