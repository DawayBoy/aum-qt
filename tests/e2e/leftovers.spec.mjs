import { assert, openApp, seed } from './helpers.mjs';
import { qt015 } from '../fixtures/qt015.js';

const draft = () => ({ ...qt015(), uid: 'd1', qtNo: 'QT016', fullNo: 'QT016', status: 'draft', issuedAt: null });
async function at(page, base, hash) { await page.goto(base + '/app/index.html' + hash); await page.reload(); await page.waitForFunction(() => window.appReady === true); }

export const tests = [
  {
    name: 'preview row opens that line',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/3');
      await page.locator('.preview .a4-row[data-index="6"]').first().click({ force: true });
      await page.waitForURL(/#\/q\/d1\/2\?edit=6$/);
      const sheet = page.locator('.sheet');
      await sheet.waitFor();
      const items = qt015().items;
      assert.equal(await sheet.getByLabel('รายละเอียด').inputValue(), items[6].desc);
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'drag handle reorders',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/2');
      const lines = page.locator('.line');
      const third = (await lines.nth(2).innerText()).split('\n')[0];
      const handle = lines.nth(2).getByRole('button', { name: 'ลากเพื่อย้าย' });
      const hb = await handle.boundingBox();
      const target = await lines.nth(0).boundingBox();
      await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
      await page.mouse.down();
      await page.mouse.move(hb.x + hb.width / 2, target.y + 5, { steps: 12 });
      await page.mouse.up();
      assert.equal((await lines.nth(0).innerText()).split('\n')[0], third);
      await page.waitForTimeout(1800);
      await at(page, base, '#/q/d1/2');
      assert.equal((await page.locator('.line').nth(0).innerText()).split('\n')[0], third);
      await ctx.close();
    },
  },
  {
    name: 'low number warns but is accepted',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/1');
      const num = page.locator('#f-no');
      await num.fill('10');
      await num.blur();
      await page.getByText('เลขนี้ต่ำกว่าเลขล่าสุด (QT015) อาจซ้ำกับใบสมัย Excel').waitFor();
      assert.equal(await page.locator('.topbar .title b').innerText(), 'QT010');
      await ctx.close();
    },
  },
  {
    name: 'touch targets are at least 44px',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [draft()], settings: { scriptUrl: 'https://x.invalid/exec', token: 't', lastSync: '2026-11-30T00:00:00.000Z' } });
      const small = async () => page.evaluate(() => [...document.querySelectorAll('.chip, .seg button, .mini, .pill')]
        .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 44)
        .map((e) => `${e.className}:${e.textContent.trim().slice(0, 20)}:${e.getBoundingClientRect().height}`));
      for (const hash of ['#/', '#/q/d1/1', '#/q/d1/2']) {
        await at(page, base, hash);
        assert.deepEqual(await small(), [], hash);
      }
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      await page.locator('.sheet .chip').first().waitFor();
      assert.deepEqual(await small(), [], 'catalog sheet');
      await ctx.close();
    },
  },
];
