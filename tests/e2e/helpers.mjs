import assert from 'node:assert/strict';
export { assert };

export async function harness(browser, base, viewport = { width: 1000, height: 1400 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/tests/e2e/harness.html');
  await page.waitForFunction(() => window.harnessReady === true);
  return { ctx, page, errors };
}
