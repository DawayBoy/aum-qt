import { assert, openApp } from './helpers.mjs';

export const tests = [
  {
    name: 'service worker makes the app open offline',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('no service worker')), 5000))]));
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
      await ctx.setOffline(true);
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
      await page.waitForURL(/#\/q\/[^/]+\/1$/);
      await page.goto(page.url().replace(/\/1$/, '/3'));
      await page.locator('.preview .a4-page').waitFor();
      const fontsOk = await page.evaluate(() => document.fonts.check('16px Sarabun', 'ใบเสนอราคา'));
      assert.ok(fontsOk);
      await ctx.close();
    },
  },
];
