# AUM Quotation App (ระยะ 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เว็บแอปติดตั้งบนมือถือ Android ที่สร้างใบเสนอราคา AUM Electrical เป็น PDF A4 ได้ทั้งตอนมี/ไม่มีเน็ต และซิงก์ข้อมูลขึ้น Google Sheet + เก็บ PDF ใน Drive

**Architecture:** Static PWA (HTML + ES modules, no build step) hosted on GitHub Pages; data lives in IndexedDB on the phone with a dirty-queue; a Google Apps Script web app bound to the user's Sheet is the sync endpoint (upsert/pull/upload PDF), protected by a shared token. PDF = the A4 HTML template rendered per page with html2canvas → jsPDF (so Thai shaping is exactly what the browser draws).

**Tech Stack:** Vanilla JS (ES2020 modules), IndexedDB, Service Worker, html2canvas 1.4.1 + jsPDF 2.5.1 (vendored into `app/vendor/`), Google Apps Script (V8), Node 22 `node --test` for pure logic, Playwright (pre-installed) for browser tests.

**Spec:** `docs/superpowers/specs/2026-11-30-aum-quotation-app-design.md` · mockups: https://claude.ai/artifact/Upmt1YXt92RF11CTubSoxb (artboards Main, D3-QuickAdd, D4-LivePaper, D6-Payments, Quotation-A4, Quotation-A4-Deposit)

## Global Constraints

- Brand colors: navy `#0F2A44`, blue `#1F6FB2`, orange `#F5A623`; font Sarabun (vendored woff2, offline).
- Logo files: `app/assets/logo-full.png`, `app/assets/logo-icon.png` (crops of the user's logo already in scratchpad `qtcanvas/`).
- Header line on PDF: `โทร 094-480-3655, 088-138-3999` (no address / tax id of shop).
- Signature block: left "ผู้รับเงิน" + "วันที่ ____/____/______"; right "ขอแสดงความนับถือ" / "( นำโชค ผดุงนานนท์ )" / "วันที่ <วันที่ใบ>".
- Default payment terms `Payment 100% After Work`; default validity `30`; default note `งานติดตั้ง รับประกัน 1 ปี (ไม่รวมอุปกรณ์ที่ลูกค้าจัดหามาเอง)`; thank-you line `ขอขอบพระคุณที่ท่านให้ความสนใจในบริการของเรา`.
- Numbering: new = `QT` + 3-digit pad (`QT016`); revision = `QT015-R001`; initial `lastQtNo = 15`.
- Dates stored ISO `YYYY-MM-DD`, displayed `DD/MM/YYYY` in พ.ศ. (`30/11/2569`).
- Money handled as integer satang internally; displayed `10,185.00`.
- No VAT. Payment types: `มัดจำ`, `เบิกเงินล่วงหน้า`, `ชำระงวด`, `อื่นๆ` (free text label).
- Touch targets ≥ 44px; works at 360px width.
- PDF filename `<fullNo>_<customerName>.pdf`; Drive folder `AUM Quotations`.
- Sheet tabs & columns exactly as spec §7 (`Quotations`, `Items`, `Payments`, `Catalog`, `Settings`).
- No secrets in the repo: script URL + token are entered in the app's Settings screen.

## Review Focus

1. Long item descriptions (2–3 lines) and 40+ rows → rows wrap, page breaks never cut a row, header repeats, totals+signatures only on last page (Task 4 test `paginates long quotation`).
2. Offline when pressing "สร้าง PDF + บันทึก" → PDF still produced & shareable, record marked dirty, synced later (Task 9 test `issue works offline`, Task 10 test `queue flushes after reconnect`).
3. Number typed by hand as `16`, `qt16`, `QT 016` → normalized `QT016`; existing number → refused with Revise offer (Task 2 tests).
4. Amounts typed with commas/decimals (`3,000`, `1,250.50`, qty `2.5`) parse exactly; floating error never shows (`0.1+0.2`) (Task 1 tests).
5. Payments ≥ total → balance `0.00` or line `ชำระเกิน x` instead of a negative balance; payments follow a new Revise (Task 3 tests).

---

## File Structure

```
app/
  index.html               shell: header, <main id="view">, script type=module main.js
  manifest.webmanifest, sw.js
  assets/ logo-full.png logo-icon.png icon-192.png icon-512.png fonts/sarabun-*.woff2
  css/ app.css  a4.css
  vendor/ html2canvas.min.js jspdf.umd.min.js
  js/
    money.js      parseAmount, fmt, sum (satang ints)
    bahttext.js   bahtText(satang)
    date.js       toBE(iso), todayIso()
    numbering.js  normalizeQtNo, formatFullNo, nextQtNo, nextRev, checkManualQtNo
    model.js      newQuotation, reviseQuotation, canEditContent, totals, paymentSummary
    store.js      IndexedDB CRUD + dirty flags
    a4.js         renderA4Pages(container, quotation, payments) (DOM pagination)
    pdf.js        exportPdf(pagesEl, filename) -> Blob ; sharePdf(blob, filename)
    sync.js       SyncClient(push/pull/uploadPdf), flushQueue()
    catalog.js    searchCatalog, priceGuideLinks
    ui/ home.js step1.js step2.js step3.js settings.js components.js
    main.js       hash router + boot
apps-script/  appsscript.json  Code.gs (doPost dispatch)  Logic.gs (pure upsert/merge)
tests/  *.test.mjs (node)   e2e/*.spec.mjs (playwright, run by tests/e2e/run.mjs)
docs/ setup-th.md
```

---

### Task 1: Money, baht text, Buddhist dates

**Files:** Create `package.json` (`"type":"module"`, script `"test":"node --test tests/"`), `app/js/money.js`, `app/js/bahttext.js`, `app/js/date.js`, `tests/money.test.mjs`, `tests/bahttext.test.mjs`, `tests/date.test.mjs`

**Interfaces — Produces:**
- `parseAmount(str: string|number) -> number` (satang int; `NaN` if invalid) · `parseQty(str) -> number` (float, up to 3 decimals)
- `fmt(satang: number) -> string` (`"10,185.00"`, negative `"-3,000.00"`)
- `lineAmount(qty: number, unitPriceSatang: number) -> number` (rounded satang)
- `bahtText(satang: number) -> string`
- `toBE(iso: string) -> "DD/MM/YYYY+543"` · `todayIso() -> string` (local time)

- [ ] **Step 1: Write failing tests**
```js
assert.equal(parseAmount('3,000'), 300000); assert.equal(parseAmount('1,250.50'), 125050);
assert.equal(parseAmount(' 285 '), 28500); assert.ok(Number.isNaN(parseAmount('abc')));
assert.equal(parseQty('2.5'), 2.5);
assert.equal(lineAmount(15, 14500), 217500); assert.equal(lineAmount(0.1, 30), 3);
assert.equal(fmt(1018500), '10,185.00'); assert.equal(fmt(-300000), '-3,000.00');
assert.equal(bahtText(1018500), 'หนึ่งหมื่นหนึ่งร้อยแปดสิบห้าบาทถ้วน');
assert.equal(bahtText(2100), 'ยี่สิบเอ็ดบาทถ้วน'); assert.equal(bahtText(1100), 'สิบเอ็ดบาทถ้วน');
assert.equal(bahtText(125050), 'หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์');
assert.equal(bahtText(100000000), 'หนึ่งล้านบาทถ้วน'); assert.equal(bahtText(0), 'ศูนย์บาทถ้วน');
assert.equal(bahtText(1100000000), 'สิบเอ็ดล้านบาทถ้วน');
assert.equal(toBE('2026-11-30'), '30/11/2569');
```
- [ ] **Step 2:** `npm test` → FAIL (modules missing)
- [ ] **Step 3:** Implement the three modules (bahtText: standard Thai reading — `เอ็ด` for trailing 1 when number >1 in a group, `ยี่` for 2 in tens, recurse on ล้าน).
- [ ] **Step 4:** `npm test` → all PASS
- [ ] **Step 5:** `git add -A && git commit -m "feat: money, baht text and BE date helpers"` (also commit the spec + this plan in this first commit)

### Task 2: QT numbering

**Files:** Create `app/js/numbering.js`, `tests/numbering.test.mjs`

**Interfaces — Produces:**
- `normalizeQtNo(input: string) -> string|null` (`'16'|'qt16'|'QT 016'` → `'QT016'`; garbage → `null`)
- `formatFullNo(qtNo: string, rev: number) -> string`
- `nextQtNo(existingQtNos: string[], lastQtNo: number) -> string`
- `nextRev(quotations: {qtNo,rev}[], qtNo: string) -> number`
- `checkManualQtNo(input: string, existingQtNos: string[]) -> {ok:true, qtNo} | {ok:false, reason:'invalid'|'exists', qtNo?}`

- [ ] **Step 1: Failing tests**
```js
assert.equal(normalizeQtNo('16'), 'QT016'); assert.equal(normalizeQtNo('qt16'), 'QT016');
assert.equal(normalizeQtNo('QT 016'), 'QT016'); assert.equal(normalizeQtNo('QT1000'), 'QT1000');
assert.equal(normalizeQtNo('abc'), null);
assert.equal(formatFullNo('QT015', 0), 'QT015'); assert.equal(formatFullNo('QT015', 1), 'QT015-R001');
assert.equal(nextQtNo([], 15), 'QT016'); assert.equal(nextQtNo(['QT016','QT020'], 15), 'QT021');
assert.equal(nextRev([{qtNo:'QT015',rev:0},{qtNo:'QT015',rev:2}], 'QT015'), 3);
assert.deepEqual(checkManualQtNo('15', ['QT015']), {ok:false, reason:'exists', qtNo:'QT015'});
assert.deepEqual(checkManualQtNo('17', ['QT015']), {ok:true, qtNo:'QT017'});
```
- [ ] **Step 2:** `npm test` → FAIL · **Step 3:** implement · **Step 4:** PASS
- [ ] **Step 5:** commit `feat: QT numbering and revisions`

### Task 3: Quotation model rules

**Files:** Create `app/js/model.js`, `tests/model.test.mjs`

**Interfaces — Consumes:** Task 1, Task 2. **Produces:**
```
Quotation = { uid, qtNo, rev, fullNo, date, customer:{name,address,phone,taxId},
  paymentTerms, validityDays, note, items:Item[], status:'draft'|'sent'|'approved'|'rejected',
  issuedAt:null|string, pdfUrl:'', updatedAt, dirty:true }
Item = { type:'item'|'note', desc, qty, unit, unitPrice /*satang*/, highlight:false }
Payment = { id, qtNo, type, label, amount /*satang*/, date, note, updatedAt, dirty, deleted:false }
```
- `newQuotation({qtNo, date}) -> Quotation` (defaults from Global Constraints)
- `reviseQuotation(q: Quotation, rev: number) -> Quotation` (new uid, same qtNo, status draft, issuedAt null, deep-copied items)
- `canEditContent(q) -> boolean` (true only for `draft`)
- `totals(items) -> {total}` (note rows ignored)
- `paymentSummary(total, payments) -> {paid, balance, over}` (ignore `deleted`; `balance=max(total-paid,0)`, `over=max(paid-total,0)`)

- [ ] **Step 1: Failing tests** — QT015 fixture (9 items + 1 note row from the original PDF) gives `totals().total === 1018500`; payments 300000+200000 → `{paid:500000, balance:518500, over:0}`; payments 1100000 → `{balance:0, over:81500}`; `reviseQuotation(q,1)` has `fullNo 'QT015-R001'`, `status 'draft'`, different `uid`, and mutating its items doesn't change `q`; `canEditContent({status:'sent'}) === false`.
- [ ] **Step 2–4:** FAIL → implement → PASS
- [ ] **Step 5:** commit `feat: quotation model, totals and payments`

### Task 4: A4 renderer with pagination

**Files:** Create `app/css/a4.css`, `app/js/a4.js`, `app/a4-test.html` (loads fixture + renders, test-only), `tests/fixtures/qt015.js`, `tests/e2e/a4.spec.mjs`, `tests/e2e/run.mjs` (starts `python3 -m http.server` on `app/` root of repo, runs specs with Playwright, exits non-zero on fail), `package.json` script `"e2e":"node tests/e2e/run.mjs"`; copy logos into `app/assets/`; vendor Sarabun woff2 (400/600/700) into `app/assets/fonts/`.

**Interfaces — Consumes:** Tasks 1–3. **Produces:** `renderA4Pages(container: HTMLElement, q: Quotation, payments: Payment[]) -> HTMLElement[]` (one `.a4-page` per page, 794×1123 px).

Layout copies artboards `Quotation-A4` / `Quotation-A4-Deposit` exactly (header logo + phone, QUOTATION box, customer/QT boxes with rows ชื่อลูกค้า/ที่อยู่/เบอร์โทร/เลขผู้เสียภาษี and เลขที่ใบเสนอราคา/ฉบับ (`ต้นฉบับ` or `R001`)/วันที่/การชำระเงิน/ยืนราคา `N วัน`, table, totals box, optional payment lines `หัก <type|label> (<BE date>)` and `คงเหลือชำระ`, or `ชำระเกิน x`, note, thanks, signatures, footer `<fullNo> · หน้า n/N`). Pagination: append rows to the current page's table until `page.scrollHeight > 1123`; then move the row to a new page with repeated table header; the closing block (totals → signatures) must fit on the last page, otherwise it moves to a new page.

- [ ] **Step 1: Failing Playwright tests** in `a4.spec.mjs`:
  - `renders QT015 on one page`: 1 page; text includes `หนึ่งหมื่นหนึ่งร้อยแปดสิบห้าบาทถ้วน`, `10,185.00`, `โทร 094-480-3655, 088-138-3999`; rows 7–8 have background `rgb(255, 243, 176)`; no `คงเหลือชำระ`.
  - `shows payments block`: with 2 payments → contains `หัก มัดจำ (30/11/2569)`, `-3,000.00`, `คงเหลือชำระ`, `5,185.00`.
  - `paginates long quotation`: 45 items with 2-line descriptions → ≥2 pages; each page `scrollHeight <= 1123`; every page has a `thead`; signatures only on the last page; footer of page 1 reads `QT015 · หน้า 1/N`.
- [ ] **Step 2:** `npm run e2e` → FAIL · **Step 3:** implement · **Step 4:** PASS
- [ ] **Step 5:** commit `feat: A4 quotation renderer with pagination`

### Task 5: PDF export & share

**Files:** Create `app/js/pdf.js`, download `html2canvas@1.4.1` and `jspdf@2.5.1` UMD builds from cdnjs into `app/vendor/`, `tests/e2e/pdf.spec.mjs`

**Interfaces — Produces:** `exportPdf(pages: HTMLElement[], opts?:{scale:2}) -> Promise<Blob>` (A4 portrait, one image per page, JPEG 0.92) · `sharePdf(blob, filename) -> Promise<'shared'|'downloaded'>` (`navigator.canShare({files})` → share, else `<a download>`) · `pdfFilename(q) -> string` (strip `/\\:*?"<>|`).

- [ ] **Step 1: Failing test** — in `a4-test.html` export the long fixture: blob type `application/pdf`, size > 50 KB, and the PDF text (`%PDF` header; count of `/Type /Page` ≥ 2). `pdfFilename` for QT015-R001 → `QT015-R001_บ้านร้านค้า หมู่บ้านเสรี.pdf`.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: PDF export and share`

### Task 6: Store, app shell, home & settings

**Files:** Create `app/index.html`, `app/css/app.css`, `app/js/store.js`, `app/js/main.js`, `app/js/ui/components.js`, `app/js/ui/home.js`, `app/js/ui/settings.js`, `tests/e2e/home.spec.mjs`

**Interfaces — Produces:**
- store: `db.getAll(store)`, `db.get(store,key)`, `db.put(store,obj)`, `db.dirty(store)`; stores `quotations` (key `uid`), `payments` (key `id`), `catalog` (key `id`), `settings` (single key `'main'`: `{lastQtNo:15, scriptUrl:'', token:'', presets:{paymentTerms:[...], notes:[...], validity:[30]}, lastSync:null}`)
- router hashes: `#/` home, `#/new`, `#/q/<uid>/1|2|3`, `#/settings`
- Home: header with icon + "AUM Electrical", sync pill (`ซิงก์ล่าสุด hh:mm` / `รอซิงก์ n รายการ` / `ออฟไลน์`), search by name or QT, list cards (fullNo, R badge, customer, total, BE date, status chip, `คงเหลือ ฿x` when payments exist), FAB `+ ใบเสนอราคาใหม่`; tapping a card opens an action sheet: `แก้ไข` (draft only), `ทำ Revise → <next fullNo>`, `ใช้เป็นแม่แบบ → <nextQtNo>`, `เปิด PDF`, `เปลี่ยนสถานะ`.
- Settings: Script URL, token, lastQtNo, `ซิงก์ตอนนี้`, `กู้ข้อมูลจาก Sheet`.

- [ ] **Step 1: Failing e2e** — on fresh storage: home shows empty state + FAB; tapping FAB goes to `#/new` → creates draft `QT016` (route `#/q/<uid>/1`); back home lists `QT016`; action sheet on a `sent` quotation shows `ทำ Revise → QT016-R001` and no `แก้ไข`; at 360px viewport no horizontal scroll (`document.documentElement.scrollWidth <= 360`).
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: app shell, local store, home and settings`

### Task 7: Step 1 — customer & terms

**Files:** Create `app/js/ui/step1.js`, `tests/e2e/step1.spec.mjs`

Matches artboard `Main`: stepper (ลูกค้า / รายการ / PDF), segmented `ใบใหม่ | Revise ใบเดิม` (Revise lists existing QT numbers; picking one creates the next revision copy), QT number field (auto; editable — on blur runs `checkManualQtNo`; `exists` shows `QTxxx มีแล้ว — ทำเป็น Revise แทน?` button), date input (`type=date`, shows BE text beside), customer fields, payment-terms/validity/note as free-text inputs with preset chips under each and a `บันทึกเป็นตัวเลือก` link that appends to `settings.presets`. Autosave on input (debounce 400 ms). Disabled when `!canEditContent(q)` with banner `ใบนี้ออก PDF แล้ว — ทำ Revise เพื่อแก้`.

- [ ] **Step 1: Failing e2e** — typing `15` when QT015 exists shows the Revise prompt and keeps the old number; typing `20` sets `QT020`; selecting a preset chip fills the input; saving a custom term `มัดจำ 50% ก่อนเริ่มงาน` makes it a chip on a new quotation; reload keeps typed customer name.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: step 1 customer and terms`

### Task 8: Step 2 — items, catalog, price guide

**Files:** Create `app/js/catalog.js`, `app/js/ui/step2.js`, `tests/catalog.test.mjs`, `tests/e2e/step2.spec.mjs`

**Interfaces — Produces:** `searchCatalog(list, query) -> Catalog[]` (case-insensitive, Thai substring, sorted by `lastUsed` desc) · `priceGuideLinks(name) -> {thaiwatsadu: string, homepro: string}` (search URLs; verify the current search URL formats of both sites when implementing and pin them in a test) · `seedCatalog() -> Catalog[]` (the 9 QT015 items with their prices).

UI per artboard `D3-QuickAdd`: list of current lines (tap to edit, drag handle to reorder, swipe/`ลบ` button), `+ เพิ่มรายการ` opens bottom sheet: search, category chips, catalog cards with `+`, selected card shows qty stepper (−/+, +5, +10, typed qty), `แก้ราคา`, price-guide line `ไทวัสดุ ฿x · โฮมโปร ฿y · อัปเดต dd/mm` (or `ยังไม่มีราคาอ้างอิง`) with `เช็คราคาตอนนี้` opening both links; confirm button `เพิ่ม <qty> <unit> · <amount> บาท`. Also `+ บรรทัดหมายเหตุ`, `+ รายการใหม่ (พิมพ์เอง)` which offers `เก็บเข้าคลัง`. Highlight toggle per line. Sticky footer total.

- [ ] **Step 1: Failing tests** — node: `searchCatalog(seed,'สายไฟ')` returns the 2 THW items; `priceGuideLinks('ท่อร้อยสายไฟ 1 นิ้ว')` URL-encodes the query for both sites. e2e: add `สายไฟ THW 1*16 SQMM สีดำ` ×15 → line amount `2,175.00`, footer total updates; add note row → no amount shown; reorder moves row; typed qty `2.5` × `90` → `225.00`.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: step 2 items, catalog and price guide`

### Task 9: Step 3 — paper preview, payments, issue PDF

**Files:** Create `app/js/ui/step3.js`, `tests/e2e/step3.spec.mjs`

UI per artboards `D4-LivePaper` + `D6-Payments`: scaled A4 preview (`renderA4Pages` scaled to width), tap a row → jumps to step 2 editing that line; section `รับเงินแล้ว` with rows (select type of 4 options, `อื่นๆ` reveals text label; date; amount; delete) and `+ เพิ่มการรับเงิน`; summary `รับแล้วรวม` / `คงเหลือชำระ`; buttons `ดูกระดาษ` (fullscreen pages) and `สร้าง PDF + บันทึก` → `exportPdf` → set `status:'sent'` (if draft) + `issuedAt` → store blob in IndexedDB `pdfs` (key fullNo) → `sharePdf` → mark dirty → `flushQueue()` if online. Payments stay editable for any status; editing them re-enables `สร้าง PDF ใหม่`.

- [ ] **Step 1: Failing e2e** — `issue works offline`: with `context.setOffline(true)`, pressing the button produces a download named `QT016_<name>.pdf`, quotation status becomes `sent`, home shows `รอซิงก์`; adding a มัดจำ 3,000 payment on a sent quotation is allowed and the preview shows `คงเหลือชำระ`; the content fields are read-only after issue.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: step 3 preview, payments and PDF issue`

### Task 10: Apps Script backend + sync client

**Files:** Create `apps-script/appsscript.json`, `apps-script/Code.gs`, `apps-script/Logic.gs`, `app/js/sync.js`, `tests/logic.test.mjs` (loads `Logic.gs` via `vm.runInNewContext`), `tests/e2e/sync.spec.mjs` (mocks the endpoint with `page.route`)

**Interfaces — Produces:**
- HTTP: `POST <scriptUrl>` body `text/plain` JSON `{token, action, ...}`; actions `push {quotations, payments, catalog, settings}` → `{ok, conflicts:[{fullNo, reason:'exists'}], lastQtNo}`; `pull` → `{ok, quotations, payments, catalog, settings}`; `uploadPdf {fullNo, filename, base64}` → `{ok, url}`; bad token → `{ok:false, error:'auth'}`.
- `Quotations` rows also carry `paid_total` and `balance` (baht numbers, computed by the client with `paymentSummary` at push time).
- `Logic.gs` pure: `toRows(entity, objs) -> any[][]`, `fromRows(entity, rows) -> obj[]`, `mergeUpsert(existingRows, incoming, keyCol, updatedCol) -> {rows, conflicts}` (newer `updatedAt` wins; same `fullNo` with different `uid` → conflict, not written).
- `Code.gs`: `doPost(e)`, `setup()` (creates the 5 tabs with header rows, the Drive folder, and a random token stored in Script Properties, logs it), uses `LockService`.
- Client: `SyncClient(scriptUrl, token)` with `push()`, `pull()`, `uploadPdf()`; `flushQueue() -> {pushed, conflicts}` uploads pending PDFs first, then pushes dirty records, clears `dirty` on success, updates `settings.lastSync`; triggered on app start, `online` event and after issue.

- [ ] **Step 1: Failing tests** — node: QT015 round-trips `toRows`→`fromRows` with items in `Items` rows and amounts as baht numbers (`10185`); `mergeUpsert` keeps the newer row and reports a conflict for same `fullNo`/different `uid`. e2e: `queue flushes after reconnect` — offline issue, then online → mocked endpoint receives one `uploadPdf` and one `push` with the quotation, pill shows `ซิงก์ล่าสุด`; `auth` error shows `รหัสไม่ถูกต้อง — ตรวจในหน้าตั้งค่า`.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: Apps Script backend and sync`

### Task 11: PWA install, offline cache, setup guide

**Files:** Create `app/manifest.webmanifest` (name `AUM ใบเสนอราคา`, short_name `AUM QT`, theme `#0F2A44`, icons 192/512 from `logo-icon.png`), `app/sw.js` (cache-first for app shell + vendor + fonts, versioned cache name, network-only for script URL), `docs/setup-th.md`, `.github/workflows/pages.yml` (deploy `app/` to GitHub Pages), `tests/e2e/pwa.spec.mjs`

`setup-th.md` (Thai, numbered, with what to tap): create Google Sheet → Extensions › Apps Script → paste `Code.gs` + `Logic.gs` → run `setup` → copy token → Deploy › Web app (Execute as: Me, Who has access: Anyone) → copy URL; create GitHub repo, push, enable Pages; open site in Chrome Android → Add to Home screen → Settings: paste URL + token → `ซิงก์ตอนนี้`.

- [ ] **Step 1: Failing e2e** — after first load, service worker controls the page; with the context offline a reload still renders home; manifest is valid (name, icons, `display: standalone`).
- [ ] **Step 2–4:** FAIL → implement → PASS
- [ ] **Step 5:** full run `npm test && npm run e2e` → all PASS; commit `feat: installable offline PWA and setup guide`
