// AUM Quotation sync endpoint. Bound to the Google Sheet (Extensions › Apps Script).
// 1) Run setup() once and copy the token from the log.  2) Deploy › Web app (Execute as: Me, Access: Anyone).

var FOLDER_NAME = 'AUM Quotations';

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var st = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (st.getLastRow() === 0) st.getRange(1, 1, 2, 2).setValues([['key', 'value'], ['last_qt_no', 15]]);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('FOLDER_ID')) props.setProperty('FOLDER_ID', DriveApp.createFolder(FOLDER_NAME).getId());
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  Logger.log('TOKEN (ใส่ในหน้าตั้งค่าของแอป): ' + props.getProperty('TOKEN'));
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'bad_json' }); }
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || req.token !== token) return json({ ok: false, error: 'auth' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json({ ok: false, error: 'busy' });
  try {
    if (req.action === 'push') return json(push(req));
    if (req.action === 'pull') return json(pull());
    if (req.action === 'uploadPdf') return json(uploadPdf(req));
    return json({ ok: false, error: 'unknown_action' });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sheet(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }

function readRows(name) {
  var sh = sheet(name);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var range = sh.getRange(2, 1, n, SCHEMA[name].length);
  var values = range.getValues();
  var shown = range.getDisplayValues();
  return shown.map(function (row, i) {
    return row.map(function (cell, j) { return NUMERIC[SCHEMA[name][j]] ? values[i][j] : cell; });
  });
}

function writeRows(name, rows) {
  var sh = sheet(name);
  var width = SCHEMA[name].length;
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, width).clearContent();
  if (!rows.length) return;
  SCHEMA[name].forEach(function (col, j) {
    sh.getRange(2, j + 1, rows.length, 1).setNumberFormat(NUMERIC[col] ? (col === 'revision' || col === 'line_no' || col === 'validity_days' ? '0' : '#,##0.00') : '@');
  });
  sh.getRange(2, 1, rows.length, width).setValues(rows);
}

function getSetting(key) {
  var vals = sheet('Settings').getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) if (vals[i][0] === key) return vals[i][1];
  return null;
}

/** asText: keep the cell as plain text (so JSON is never turned into a number or date). */
function setSetting(key, value, asText) {
  var sh = sheet('Settings');
  var vals = sh.getDataRange().getValues();
  var row = 0;
  for (var i = 1; i < vals.length; i++) if (vals[i][0] === key) { row = i + 1; break; }
  if (!row) { sh.appendRow([key, '']); row = vals.length + 1; }
  var cell = sh.getRange(row, 2);
  if (asText) cell.setNumberFormat('@');
  cell.setValue(value);
}

function getLastQtNo() { return Number(getSetting('last_qt_no')) || 0; }
function setLastQtNo(n) { setSetting('last_qt_no', n); }

function push(req) {
  var conflicts = [];
  var deleted = (req.deletedUids || []);
  if (deleted.length) {
    writeRows('Quotations', withoutUids(readRows('Quotations'), deleted));
    writeRows('Items', withoutUids(readRows('Items'), deleted));
  }
  var qs = req.quotations || [];
  if (qs.length) {
    var r = mergeUpsert(SCHEMA.Quotations, readRows('Quotations'), toRows('Quotations', qs), 'uid', 'updated_at', 'full_no');
    conflicts = r.conflicts;
    writeRows('Quotations', r.rows);
    var refused = {};
    conflicts.forEach(function (c) { refused[c.key] = true; });
    var accepted = qs.filter(function (q) { return !refused[q.uid]; });
    var uids = {};
    accepted.forEach(function (q) { uids[q.uid] = true; });
    var keep = readRows('Items').filter(function (row) { return !uids[row[0]]; });
    writeRows('Items', keep.concat(toRows('Items', accepted)));
  }
  var pays = acceptedPayments(req.payments, qs, conflicts);
  if (pays.length) {
    writeRows('Payments', mergeUpsert(SCHEMA.Payments, readRows('Payments'), toRows('Payments', pays), 'id', 'updated_at').rows);
  }
  if ((req.catalog || []).length) {
    writeRows('Catalog', mergeUpsert(SCHEMA.Catalog, readRows('Catalog'), toRows('Catalog', req.catalog), 'id', 'updated_at').rows);
  }
  if (req.appSettings) {
    var stored = unpackAppSettings(getSetting('app_settings'));
    if (!stored || String(req.appSettings.updatedAt || '') >= String(stored.updatedAt || '')) {
      setSetting('app_settings', packAppSettings(req.appSettings), true);
    }
  }
  var last = Math.max(getLastQtNo(), Number(req.lastQtNo) || 0);
  setLastQtNo(last);
  return { ok: true, conflicts: conflicts, lastQtNo: last };
}

function pull() {
  return {
    ok: true,
    quotations: fromRows('Quotations', readRows('Quotations'), readRows('Items')),
    payments: fromRows('Payments', readRows('Payments')),
    catalog: fromRows('Catalog', readRows('Catalog')),
    lastQtNo: getLastQtNo(),
    appSettings: unpackAppSettings(getSetting('app_settings')),
  };
}

function uploadPdf(req) {
  var folder = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  var old = folder.getFilesByName(req.filename);
  while (old.hasNext()) old.next().setTrashed(true);
  var blob = Utilities.newBlob(Utilities.base64Decode(req.base64), 'application/pdf', req.filename);
  var file = folder.createFile(blob);
  return { ok: true, url: file.getUrl() };
}
