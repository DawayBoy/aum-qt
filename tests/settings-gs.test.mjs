// Code.gs Settings helpers against a fake Sheet (Apps Script can't run here).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function fakeSettingsSheet(rows) {
  const formats = [];
  const sh = {
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: (a, c) => {
      if (typeof a === 'string') return { setNumberFormat: (f) => formats.push([a, f]) };
      return { setValue: (v) => { rows[a - 1][c - 1] = v; }, setNumberFormat: (f) => formats.push([`R${a}C${c}`, f]) };
    },
    appendRow: (r) => rows.push(r.slice()),
  };
  return { sh, rows, formats };
}
function load(sheetObj) {
  const G = { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheetObj }) } };
  vm.createContext(G);
  for (const f of ['Logic.gs', 'Code.gs']) vm.runInContext(fs.readFileSync(new URL(`../apps-script/${f}`, import.meta.url), 'utf8'), G);
  return G;
}

test('app_settings is stored as text in its own cell only; last_qt_no stays a number', () => {
  const f = fakeSettingsSheet([['key', 'value'], ['last_qt_no', 15]]);
  const G = load(f.sh);
  G.setSetting('app_settings', '{"a":1}', true);
  G.setLastQtNo(16);
  assert.deepEqual(JSON.parse(JSON.stringify(f.rows)), [['key', 'value'], ['last_qt_no', 16], ['app_settings', '{"a":1}']]);
  assert.deepEqual(f.formats, [['R3C2', '@']]);
  assert.equal(G.getLastQtNo(), 16);
  // updating an existing app_settings row re-applies text format to that cell only
  G.setSetting('app_settings', '{"a":2}', true);
  assert.deepEqual(f.formats, [['R3C2', '@'], ['R3C2', '@']]);
  assert.equal(G.getSetting('app_settings'), '{"a":2}');
});
