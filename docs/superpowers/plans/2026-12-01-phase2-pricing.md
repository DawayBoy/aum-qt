# Phase 2 — Market-based Pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suggest a selling price (market price + 13%, rounded up to whole baht) from manually entered Thaiwatsadu/HomePro prices, add a fast "อัปเดตราคา" screen, sync app settings to the Sheet, and close the Phase 1 leftovers.

**Architecture:** One new pure module `app/js/pricing.js` holds every pricing rule; UI pieces (shared price form, step 2 card, new prices page, settings) only call it. App settings that must survive a reinstall travel to the Sheet as one JSON value under key `app_settings` in the existing `Settings` tab.

**Tech Stack:** unchanged (vanilla ES modules, IndexedDB, Apps Script, `node --test`, Playwright mini-runner `npm run e2e`).

**Spec:** `docs/superpowers/specs/2026-12-01-phase2-pricing-design.md` (Phase 1 spec and code are the base).

## Global Constraints

- Market base = the **higher** of `twPrice` and `hpPrice` among the non-zero ones; only one → that one; none → no suggestion.
- Suggested price = base × (1 + pct/100), **rounded up to whole baht** (satang multiple of 100). Example: tw 12800, hp 13500 → base 13500 (โฮมโปร) → 152.55 → **15300**.
- pct default **13** for every category except **`ค่าแรง` (no suggestion)**; per-category overrides; items with no category use the default.
- Stale = no market price, or `refUpdated` older than **60** days (setting).
- Saving market prices with "ตั้งราคาของเราเป็นราคาแนะนำ" ticked (default **ticked**) sets `myPrice` = suggested price.
- Quotation lines keep the price they were added with — catalog changes never touch existing quotations.
- Touch targets ≥ 44 px. Money stays integer satang.
- After every change to `app/`, `app/sw.js` precache list must still equal shipped files (`tests/sw.test.mjs`).

## Review Focus

1. Only one shop price typed, or a price cleared to blank → suggestion uses the remaining shop; both blank → no suggestion and `myPrice` untouched (Task 1 `suggestedPrice` tests, Task 2 test `clearing both prices keeps my price`).
2. pct with decimals (12.5) and bases that land exactly on a baht (10000 × 1.13 = 11300) → no off-by-one from float rounding (Task 1 test `exact baht is not bumped`).
3. Hash with a query (`#/q/<uid>/2?edit=3`) must still route to step 2, not step 1 (Task 6 test).
4. Pull on a new phone restores settings but must not overwrite settings changed locally and not yet pushed (Task 5 test `pull keeps unpushed local settings`).
5. Dragging a line must not block page scrolling — drag starts only from the handle (Task 6 test drags by handle; list still scrolls by wheel).

---

### Task 1: Pricing rules

**Files:** Create `app/js/pricing.js`, `tests/pricing.test.mjs`; Modify `app/js/store.js` (DEFAULT_SETTINGS gains `pricing: { markupPct: 13, byCategory: {}, staleDays: 60 }`, merged like `presets`).

**Interfaces — Produces:**
- `marketBase(c) -> { base: number, shop: 'ไทวัสดุ'|'โฮมโปร' } | null`
- `markupFor(category: string, pricing) -> number | null` (`null` for `'ค่าแรง'`)
- `suggestedPrice(c, pricing) -> { base, shop, pct, price } | null`
- `ageDays(isoDate: string, todayIso: string) -> number | null` · `isStale(c, pricing, todayIso) -> boolean`
- `suggestionText(s) -> string` → `'ราคาแนะนำ ฿153.00 (ตลาด ฿135.00 โฮมโปร + 13%)'`

- [ ] **Step 1: Failing tests** (`P = { markupPct: 13, byCategory: {}, staleDays: 60 }`)
```js
assert.deepEqual(suggestedPrice({ twPrice: 12800, hpPrice: 13500, category: 'สายไฟ' }, P), { base: 13500, shop: 'โฮมโปร', pct: 13, price: 15300 });
assert.equal(suggestedPrice({ twPrice: 12800, hpPrice: 0, category: '' }, P).price, 14500);   // 144.64 → 145
assert.equal(suggestedPrice({ twPrice: 0, hpPrice: 0, category: 'สายไฟ' }, P), null);
assert.equal(suggestedPrice({ twPrice: 50000, hpPrice: 0, category: 'ค่าแรง' }, P), null);
// exact baht is not bumped
assert.equal(suggestedPrice({ twPrice: 10000, hpPrice: 0, category: 'อุปกรณ์' }, P).price, 11300);
assert.equal(suggestedPrice({ twPrice: 10000, hpPrice: 0, category: 'เบรกเกอร์' }, { ...P, byCategory: { 'เบรกเกอร์': 12.5 } }).price, 11300); // 112.50 → 113
assert.equal(ageDays('2026-10-01', '2026-12-01'), 61);
assert.equal(isStale({ twPrice: 100, refUpdated: '2026-10-01' }, P, '2026-12-01'), true);
assert.equal(isStale({ twPrice: 100, refUpdated: '2026-11-01' }, P, '2026-12-01'), false);
assert.equal(isStale({ twPrice: 0, hpPrice: 0, refUpdated: '' }, P, '2026-12-01'), true);
assert.equal(suggestionText(suggestedPrice({ twPrice: 12800, hpPrice: 13500 }, P)), 'ราคาแนะนำ ฿153.00 (ตลาด ฿135.00 โฮมโปร + 13%)');
```
- [ ] **Step 2:** `npm test` → FAIL (module missing) · **Step 3:** implement (round with `Math.ceil(raw / 100 - 1e-9) * 100` on integer-satang math) · **Step 4:** PASS
- [ ] **Step 5:** commit `feat: pricing rules (market + markup, round up)`

### Task 2: Shared price form

**Files:** Create `app/js/ui/priceform.js`, `tests/e2e/pricing.spec.mjs`; Modify `app/js/ui/step2.js` (`editRef` uses the form), move `loadCatalog`/`saveCatalog` from step2 into `app/js/catalog-store.js` (exports both) so Task 4 can reuse them.

**Interfaces — Produces:** `priceForm(c, { pricing, sites, onSaved }) -> HTMLElement` with labelled fields `ไทวัสดุ (บาท)`, `โฮมโปร (บาท)`, `ลิงก์ไทวัสดุ`, `ลิงก์โฮมโปร`, `ราคาของเรา / หน่วย`, links `เปิดไทวัสดุ` / `เปิดโฮมโปร` (product URL else search URL, `target=_blank`), live line `.suggest` with `suggestionText` (or `ยังไม่มีราคาแนะนำ`), checkbox `ตั้งราคาของเราเป็นราคาแนะนำ` (checked), button `บันทึกราคา`. Save sets `refUpdated = todayIso()`, and `myPrice = suggested.price` when ticked and a suggestion exists.

- [ ] **Step 1: Failing e2e** (open step 2 → `+ เพิ่มรายการ` → pick `สายไฟ THW 1*16` → `ใส่ราคาอ้างอิง`):
  - `typing market prices shows live suggestion and sets my price`: fill ไทวัสดุ `128`, โฮมโปร `135` → `.suggest` reads `ราคาแนะนำ ฿153.00 (ตลาด ฿135.00 โฮมโปร + 13%)`; save → catalog item in IndexedDB has `myPrice 15300`, `hpPrice 13500`, `refUpdated` = today.
  - `unticked keeps my price`: untick, save → `myPrice` stays `14500`.
  - `clearing both prices keeps my price`: both blank, save → no suggestion, `myPrice 14500`.
- [ ] **Step 2–4:** FAIL → implement → PASS (`npm run e2e pricing`)
- [ ] **Step 5:** commit `feat: shared market-price form with live suggestion`

### Task 3: Suggestion on the add-item card

**Files:** Modify `app/js/ui/step2.js` (expanded catalog card), `tests/e2e/pricing.spec.mjs`

Card shows `suggestionText` + button `ใช้ราคานี้` (fills ราคา/หน่วย and updates the confirm label), and under the guide line a warning `⚠ ราคาเก่า N วัน` or `⚠ ยังไม่มีราคาตลาด` when `isStale`.

- [ ] **Step 1: Failing e2e** `card offers suggested price`: seed catalog item tw 12800 / hp 13500 / refUpdated 75 days ago → card shows `ราคาแนะนำ ฿153.00` and `⚠ ราคาเก่า 75 วัน`; tap `ใช้ราคานี้` → confirm button reads `เพิ่ม 1 เมตร · 153.00 บาท`; adding it does not change existing lines' prices.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: suggested price on add-item card`

### Task 4: "อัปเดตราคา" page

**Files:** Create `app/js/ui/prices.js`, `tests/e2e/prices.spec.mjs`; Modify `app/js/main.js` (route `#/prices`), `app/js/ui/home.js` (topbar link `aria-label="อัปเดตราคา"` with badge count of stale items), `app/js/ui/settings.js` (link), `app/sw.js` (precache `js/ui/prices.js`, `js/pricing.js`, `js/ui/priceform.js`, `js/catalog-store.js`).

Page: toggle `เฉพาะที่ต้องอัปเดต` (on by default); list excludes `ค่าแรง` and deleted; order = no market price → oldest `refUpdated` → newest; each item is a collapsible card (`.price-item`) showing name, current refs, age, and when opened the Task 2 `priceForm`. After save the item leaves the filtered list and a toast `บันทึกราคาแล้ว` shows.

- [ ] **Step 1: Failing e2e** `stale items listed first and disappear after update`: seed 3 items (no price; 90 days old; 5 days old) → filtered list shows 2 in that order; open first, fill ไทวัสดุ `100`, save → list shows 1; toggle filter off → 3 items; home topbar badge showed `2` before.
- [ ] **Step 2–4:** FAIL → implement → PASS (`npm test` too for the precache test) · **Step 5:** commit `feat: price update page`

### Task 5: Pricing settings + settings sync

**Files:** Modify `app/js/ui/settings.js`, `app/js/store.js`, `app/js/sync.js`, `apps-script/Code.gs`, `apps-script/Logic.gs`, `tests/logic.test.mjs`, `tests/e2e/sync.spec.mjs`

- Settings UI: `% ค่าดำเนินการ (ทุกหมวด)` number, per-category inputs for `CATEGORIES` minus `ค่าแรง` (blank = use default), `ราคาเก่าเมื่อเกิน (วัน)`.
- `store.saveSettings` gets a helper `saveAppSettings(patch)` that writes `presets`/`priceSites`/`pricing` and sets `appSettingsDirty: true, appSettingsUpdatedAt: now`. Step 1 "บันทึกเป็นตัวเลือก" and the settings page use it.
- Push sends `appSettings: { presets, priceSites, pricing, updatedAt }` when dirty; on success clear `appSettingsDirty`. Pull returns `appSettings`; client applies it only if `!appSettingsDirty` and server `updatedAt` is newer.
- `Logic.gs`: `packAppSettings(obj) -> string`, `unpackAppSettings(str) -> object|null` (bad JSON → null). `Code.gs` stores it under Settings key `app_settings` (generalise get/set of a Settings key: `getSetting(key)`, `setSetting(key, value)`).

- [ ] **Step 1: Failing tests** — node: `unpackAppSettings(packAppSettings(x))` deep-equals `x`; `unpackAppSettings('{bad')` is `null`. e2e: `settings travel to the Sheet`: change % to `15` → mock push receives `appSettings.pricing.markupPct === 15`; `pull restores settings on a new phone`: mock pull returns pricing 10 → settings page shows `10`; `pull keeps unpushed local settings`: set 15 offline (dirty) then pull with 10 → still 15.
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** commit `feat: pricing settings and settings sync`

### Task 6: Phase 1 leftovers

**Files:** Modify `app/js/main.js` (strip `?query` from the step part; pass `URLSearchParams` to editor), `app/js/ui/editor.js` (ctx.params), `app/js/ui/step2.js` (drag handle + `?edit=<index>` opens `editLine`), `app/js/ui/step3.js` (row tap → `ctx.go('2?edit=' + index)`; `a4.js` rows get `data-index` of the item), `app/js/numbering.js` (`isBelowLast(qtNo, lastQtNo) -> boolean`), `app/js/ui/step1.js` (warning), `app/css/app.css` (44 px), tests: `tests/numbering.test.mjs`, `tests/e2e/leftovers.spec.mjs`.

- Drag: a `.drag` handle button (`aria-label="ลากเพื่อย้าย"`) per line; pointer events move the line; drop reorders `q.items` and saves. Up/down buttons stay.
- Low-number warning in step 1 hint: `เลขนี้ต่ำกว่าเลขล่าสุด (QT015) อาจซ้ำกับใบสมัย Excel` — number is still accepted.
- 44 px: `.chip`, `.seg button`, `.mini`, `.pill` min-height 44.

- [ ] **Step 1: Failing tests** — node: `isBelowLast('QT010', 15) === true`, `isBelowLast('QT016', 15) === false`. e2e: `preview row opens that line` (step 3 tap row 7 → URL `#/q/<uid>/2?edit=6`, edit sheet shows `สายไฟ THW 1*16 SQMM สีดำ`); `drag handle reorders` (drag line 3 handle above line 1 → first line is item 3; persisted after reload); `low number warns but is accepted` (type `10` → hint text above, title becomes `QT010`); `touch targets are at least 44px` (every `.chip, .seg button, .mini, .pill` on home/step1/step2 has `getBoundingClientRect().height >= 44`).
- [ ] **Step 2–4:** FAIL → implement → PASS · **Step 5:** full `npm test && npm run e2e` → all PASS; commit `feat: phase 1 leftovers (drag, row edit, low-number warning, 44px targets)`
