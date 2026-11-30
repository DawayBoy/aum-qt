import { assert, harness } from './helpers.mjs';

export const tests = [
  {
    name: 'exports long quotation as multi-page A4 PDF',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await harness(browser, base);
      const r = await page.evaluate(() => window.exportCase('long'));
      assert.equal(r.type, 'application/pdf');
      assert.ok(r.size > 50000, `size ${r.size}`);
      assert.ok(r.head.startsWith('%PDF'));
      assert.equal(r.pageObjs, r.domPages);
      assert.ok(r.pageObjs >= 2);
      const [, , w, h] = r.mediaBox.replace(/[^\d. ]/g, '').trim().split(/\s+/).map(Number);
      assert.equal(w.toFixed(2), '595.28'); assert.equal(h.toFixed(2), '841.89');
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
];
