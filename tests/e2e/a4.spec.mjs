import { assert, harness } from './helpers.mjs';

export const tests = [
  {
    name: 'line breaks in notes survive onto the page',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await harness(browser, base);
      await page.evaluate(() => window.renderCase('multiline'));
      const note = await page.locator('.a4-notes span').first().innerText();
      assert.ok(note.includes('รับประกัน 1 ปี\nไม่รวมอุปกรณ์'), JSON.stringify(note));
      const row = await page.locator('.a4-row.note').last().innerText();
      assert.ok(row.includes('บรรทัดแรก\nบรรทัดสอง'), JSON.stringify(row));
      await ctx.close();
    },
  },
  {
    name: 'payments plus long rows never clip any page body',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await harness(browser, base);
      for (const n of [14, 15, 16, 17, 18, 19, 20, 21]) {
        const pages = await page.evaluate((n) => window.renderCase('rows', n), n);
        const fits = await page.$$eval('.a4-body', (bs) => bs.every((b) => b.scrollHeight <= b.clientHeight));
        assert.ok(fits, `rows=${n} pages=${pages}`);
      }
      await ctx.close();
    },
  },
  {
    name: 'renders QT015 on one page',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await harness(browser, base);
      const n = await page.evaluate(() => window.renderCase('qt015'));
      assert.equal(n, 1);
      const text = await page.locator('.a4-page').innerText();
      assert.ok(text.includes('หนึ่งหมื่นหนึ่งร้อยแปดสิบห้าบาทถ้วน'));
      assert.ok(text.includes('10,185.00'));
      assert.ok(text.includes('โทร 094-480-3655, 088-138-3999'));
      assert.ok(text.includes('30/11/2569'));
      assert.ok(text.includes('ผู้รับเงิน'));
      assert.ok(text.includes('( นำโชค ผดุงนานนท์ )'));
      assert.ok(!text.includes('คงเหลือชำระ'));
      const bg = await page.locator('.a4-row').nth(6).evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(bg, 'rgb(255, 243, 176)');
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'shows payments block',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await harness(browser, base);
      await page.evaluate(() => window.renderCase('qt015-payments'));
      const text = await page.locator('.a4-page').innerText();
      assert.ok(text.includes('หัก มัดจำ (30/11/2569)'));
      assert.ok(text.includes('-3,000.00'));
      assert.ok(text.includes('หัก เบิกเงินล่วงหน้า (05/12/2569)'));
      assert.ok(text.includes('คงเหลือชำระ'));
      assert.ok(text.includes('5,185.00'));
      await ctx.close();
    },
  },
  {
    name: 'shows overpayment instead of negative balance',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await harness(browser, base);
      await page.evaluate(() => window.renderCase('qt015-overpaid'));
      const text = await page.locator('.a4-page').innerText();
      assert.ok(text.includes('ชำระเกิน'));
      assert.ok(text.includes('815.00'));
      assert.ok(!text.includes('-815.00'));
      await ctx.close();
    },
  },
  {
    name: 'paginates long quotation',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await harness(browser, base);
      const n = await page.evaluate(() => window.renderCase('long'));
      assert.ok(n >= 2, `pages=${n}`);
      const info = await page.$$eval('.a4-page', (pages) => pages.map((p) => ({
        h: p.scrollHeight, head: !!p.querySelector('.a4-thead'), sig: !!p.querySelector('.a4-signatures'),
        foot: p.querySelector('.a4-footer-page').textContent, rows: p.querySelectorAll('.a4-row').length,
        bodyFits: p.querySelector('.a4-body').scrollHeight <= p.querySelector('.a4-body').clientHeight,
        bodyH: p.querySelector('.a4-body').scrollHeight, bodyClient: p.querySelector('.a4-body').clientHeight,
      })));
      info.forEach((p) => { assert.ok(p.h <= 1123, `height ${p.h}`); assert.ok(p.head); assert.ok(p.bodyFits, `clipped ${p.bodyH}>${p.bodyClient}`); });
      info.slice(0, -1).forEach((p) => assert.ok(!p.sig));
      assert.ok(info.at(-1).sig);
      assert.equal(info[0].foot, `QT015 · หน้า 1/${n}`);
      assert.equal(info.reduce((s, p) => s + p.rows, 0), 46);
      await ctx.close();
    },
  },
];
