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
      const sheet = page.locator('.sheet');
      await sheet.waitFor();
      // the edit request is consumed, so back/reload never reopens a (possibly different) line
      await page.waitForURL(/#\/q\/d1\/2$/);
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
  {
    name: 'typing the last Excel number also warns',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/1');
      await page.locator('#f-no').fill('15');
      await page.locator('#f-no').blur();
      await page.getByText('เลขนี้เท่ากับเลขล่าสุด (QT015) อาจซ้ำกับใบสมัย Excel').waitFor();
      await ctx.close();
    },
  },
  {
    name: 'first preset saved on a fresh install survives reload',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.waitForURL(/#\/q\/[^/]+\/1$/);
      await page.getByLabel('เงื่อนไขการชำระเงิน').fill('จ่ายสดทันที');
      await page.getByRole('button', { name: 'บันทึกเงื่อนไขนี้เป็นตัวเลือก' }).click();
      await page.getByRole('button', { name: 'จ่ายสดทันที' }).waitFor();
      await page.waitForTimeout(300);
      const s = await page.evaluate(async () => (await import('./js/store.js')).get('kv', 'settings'));
      assert.ok(s?.presets?.paymentTerms?.includes('จ่ายสดทันที'), JSON.stringify(s?.presets));
      assert.equal(s.appSettingsDirty, true);
      const d = await page.evaluate(async () => (await import('./js/store.js')).DEFAULT_SETTINGS.presets.paymentTerms.length);
      assert.equal(d, 2);
      await ctx.close();
    },
  },
  {
    name: 'dragging to the screen edge scrolls the list',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base, { viewport: { width: 390, height: 600 } });
      await seed(page, { quotations: [draft()] });
      await at(page, base, '#/q/d1/2');
      const lines = page.locator('.line');
      const n = await lines.count();
      const last = (await lines.nth(n - 1).innerText()).split('\n')[0];
      const handle = lines.nth(n - 1).getByRole('button', { name: 'ลากเพื่อย้าย' });
      await handle.scrollIntoViewIfNeeded();
      const hb = await handle.boundingBox();
      await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
      await page.mouse.down();
      await page.mouse.move(hb.x + hb.width / 2, 20, { steps: 10 });
      await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 6000 });
      await page.mouse.move(hb.x + hb.width / 2, 22);
      await page.mouse.up();
      assert.equal((await lines.nth(0).innerText()).split('\n')[0], last);
      await ctx.close();
    },
  },
];
