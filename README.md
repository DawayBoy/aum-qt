# AUM Electrical — แอปใบเสนอราคา

NP Electrical Power Quotation

Mobile-first PWA for creating AUM Electrical quotations (A4 PDF) on an Android phone, offline-capable, synced to Google Sheets + Drive via Apps Script.

- App: `app/` (static, no build step) — deployed to GitHub Pages by `.github/workflows/pages.yml`
- Sync endpoint: `apps-script/` (paste into the Sheet's Apps Script)
- Setup guide (Thai): `docs/setup-th.md`
- Tests: `npm test` (unit, Node 22) · `npm run e2e` (Playwright, browser flows)
- When app files change, bump `VERSION` in `app/sw.js` so phones pick up the update.
