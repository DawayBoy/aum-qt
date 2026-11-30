import test from 'node:test';
import assert from 'node:assert/strict';
import { pdfFilename } from '../app/js/pdf.js';

test('pdfFilename uses fullNo and customer name, stripping unsafe chars', () => {
  assert.equal(pdfFilename({ fullNo: 'QT015-R001', customer: { name: 'บ้านร้านค้า หมู่บ้านเสรี' } }), 'QT015-R001_บ้านร้านค้า หมู่บ้านเสรี.pdf');
  assert.equal(pdfFilename({ fullNo: 'QT016', customer: { name: 'A/B: "C"?' } }), 'QT016_AB C.pdf');
  assert.equal(pdfFilename({ fullNo: 'QT016', customer: { name: '' } }), 'QT016.pdf');
});
