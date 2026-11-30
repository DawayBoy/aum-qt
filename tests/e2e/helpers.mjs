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

// Opens the real app with fresh storage. Returns page + helpers.
export async function openApp(browser, base, { viewport = { width: 390, height: 844 }, offline = false } = {}) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/app/index.html#/');
  await page.waitForFunction(() => window.appReady === true);
  if (offline) await ctx.setOffline(true);
  return { ctx, page, errors };
}

// Put records straight into IndexedDB through the app's store module.
export async function seed(page, { quotations = [], payments = [], settings } = {}) {
  await page.evaluate(async ({ quotations, payments, settings }) => {
    const store = await import('./js/store.js');
    for (const q of quotations) await store.put('quotations', q);
    for (const p of payments) await store.put('payments', p);
    if (settings) await store.saveSettings(settings);
  }, { quotations, payments, settings });
}
