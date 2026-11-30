// Pure helpers shared by Code.gs. No Apps Script services here (unit-tested in Node).
// Money inside the app is integer satang; the Sheet stores baht numbers.

var SCHEMA = {
  Quotations: ['uid', 'qt_no', 'revision', 'full_no', 'date', 'customer_name', 'address', 'phone', 'tax_id',
    'payment_terms', 'validity_days', 'note', 'total', 'paid_total', 'balance', 'status', 'issued_at', 'pdf_url',
    'created_at', 'updated_at'],
  Items: ['quotation_uid', 'full_no', 'line_no', 'type', 'description', 'qty', 'unit', 'unit_price', 'amount', 'highlight'],
  Payments: ['id', 'qt_no', 'type', 'label', 'amount', 'date', 'note', 'deleted', 'created_at', 'updated_at'],
  Catalog: ['id', 'name', 'unit', 'my_price', 'thaiwatsadu_price', 'homepro_price', 'ref_updated', 'thaiwatsadu_url',
    'homepro_url', 'category', 'last_used', 'deleted', 'updated_at'],
};

// Columns stored as real numbers in the Sheet (others are stored as plain text).
var NUMERIC = { revision: 1, validity_days: 1, total: 1, paid_total: 1, balance: 1, line_no: 1, qty: 1, unit_price: 1,
  amount: 1, my_price: 1, thaiwatsadu_price: 1, homepro_price: 1 };

function toBaht(satang) { return Math.round(satang || 0) / 100; }
function toSatang(baht) { return Math.round(Number(baht || 0) * 100); }
function str(v) { return v == null ? '' : String(v); }
function bool(v) { return v === true || v === 'TRUE' || v === 'true'; }
function lineAmountSatang(it) { return it.type === 'item' ? Math.round((Math.round(it.qty * 1000) * it.unitPrice) / 1000) : 0; }

function toRows(entity, objs) {
  if (entity === 'Quotations') {
    return objs.map(function (q) {
      return [q.uid, q.qtNo, q.rev, q.fullNo, q.date, q.customer.name, q.customer.address, q.customer.phone, q.customer.taxId,
        q.paymentTerms, q.validityDays, q.note, toBaht(q.total), toBaht(q.paidTotal), toBaht(q.balance), q.status,
        str(q.issuedAt), str(q.pdfUrl), str(q.createdAt || q.updatedAt), str(q.updatedAt)];
    });
  }
  if (entity === 'Items') {
    var rows = [];
    objs.forEach(function (q) {
      q.items.forEach(function (it, i) {
        rows.push([q.uid, q.fullNo, i + 1, it.type, it.desc, it.qty, it.unit, toBaht(it.unitPrice), toBaht(lineAmountSatang(it)), !!it.highlight]);
      });
    });
    return rows;
  }
  if (entity === 'Payments') {
    return objs.map(function (p) {
      return [p.id, p.qtNo, p.type, str(p.label), toBaht(p.amount), str(p.date), str(p.note), !!p.deleted, str(p.createdAt || p.updatedAt), str(p.updatedAt)];
    });
  }
  if (entity === 'Catalog') {
    return objs.map(function (c) {
      return [c.id, c.name, c.unit, toBaht(c.myPrice), toBaht(c.twPrice), toBaht(c.hpPrice), str(c.refUpdated), str(c.twUrl),
        str(c.hpUrl), str(c.category), str(c.lastUsed), !!c.deleted, str(c.updatedAt)];
    });
  }
  throw new Error('unknown entity ' + entity);
}

function rowObj(header, row) {
  var o = {};
  header.forEach(function (h, i) { o[h] = row[i]; });
  return o;
}

function fromRows(entity, rows, itemRows) {
  var H = SCHEMA[entity];
  if (entity === 'Quotations') {
    var items = {};
    (itemRows || []).map(function (r) { return rowObj(SCHEMA.Items, r); })
      .sort(function (a, b) { return Number(a.line_no) - Number(b.line_no); })
      .forEach(function (r) {
        (items[r.quotation_uid] = items[r.quotation_uid] || []).push({
          type: str(r.type), desc: str(r.description), qty: Number(r.qty) || 0, unit: str(r.unit),
          unitPrice: toSatang(r.unit_price), highlight: bool(r.highlight),
        });
      });
    return rows.map(function (row) {
      var r = rowObj(H, row);
      return {
        uid: str(r.uid), qtNo: str(r.qt_no), rev: Number(r.revision) || 0, fullNo: str(r.full_no), date: str(r.date),
        customer: { name: str(r.customer_name), address: str(r.address), phone: str(r.phone), taxId: str(r.tax_id) },
        paymentTerms: str(r.payment_terms), validityDays: r.validity_days === '' ? '' : Number(r.validity_days), note: str(r.note),
        items: items[r.uid] || [], status: str(r.status) || 'draft', issuedAt: str(r.issued_at) || null, pdfUrl: str(r.pdf_url),
        createdAt: str(r.created_at), updatedAt: str(r.updated_at), dirty: false,
      };
    });
  }
  if (entity === 'Payments') {
    return rows.map(function (row) {
      var r = rowObj(H, row);
      return { id: str(r.id), qtNo: str(r.qt_no), type: str(r.type), label: str(r.label), amount: toSatang(r.amount), date: str(r.date),
        note: str(r.note), deleted: bool(r.deleted), createdAt: str(r.created_at), updatedAt: str(r.updated_at), dirty: false };
    });
  }
  if (entity === 'Catalog') {
    return rows.map(function (row) {
      var r = rowObj(H, row);
      return { id: str(r.id), name: str(r.name), unit: str(r.unit), myPrice: toSatang(r.my_price), twPrice: toSatang(r.thaiwatsadu_price),
        hpPrice: toSatang(r.homepro_price), refUpdated: str(r.ref_updated), twUrl: str(r.thaiwatsadu_url), hpUrl: str(r.homepro_url),
        category: str(r.category), lastUsed: str(r.last_used), deleted: bool(r.deleted), updatedAt: str(r.updated_at), dirty: false };
    });
  }
  throw new Error('unknown entity ' + entity);
}

/**
 * Upsert incoming rows into existing rows by `keyCol`; the newer `updatedCol` wins.
 * With `uniqueCol`, an incoming row whose unique value already belongs to another key is refused as a conflict.
 */
function mergeUpsert(header, existing, incoming, keyCol, updatedCol, uniqueCol) {
  var k = header.indexOf(keyCol), u = header.indexOf(updatedCol), uq = uniqueCol ? header.indexOf(uniqueCol) : -1;
  var rows = existing.map(function (r) { return r.slice(); });
  var index = {};
  rows.forEach(function (r, i) { index[String(r[k])] = i; });
  var conflicts = [];
  incoming.forEach(function (r) {
    var key = String(r[k]);
    if (uq >= 0) {
      var clash = rows.some(function (x) { return String(x[uq]) === String(r[uq]) && String(x[k]) !== key; });
      if (clash) { conflicts.push({ key: key, fullNo: String(r[uq]), reason: 'exists' }); return; }
    }
    if (key in index) {
      if (String(r[u]) >= String(rows[index[key]][u])) rows[index[key]] = r.slice();
    } else {
      index[key] = rows.length;
      rows.push(r.slice());
    }
  });
  return { rows: rows, conflicts: conflicts };
}
