import test from 'node:test';
import assert from 'node:assert/strict';
import { bahtText } from '../app/js/bahttext.js';

test('bahtText reads Thai baht correctly', () => {
  assert.equal(bahtText(1018500), 'หนึ่งหมื่นหนึ่งร้อยแปดสิบห้าบาทถ้วน');
  assert.equal(bahtText(2100), 'ยี่สิบเอ็ดบาทถ้วน');
  assert.equal(bahtText(1100), 'สิบเอ็ดบาทถ้วน');
  assert.equal(bahtText(100), 'หนึ่งบาทถ้วน');
  assert.equal(bahtText(125050), 'หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์');
  assert.equal(bahtText(100000000), 'หนึ่งล้านบาทถ้วน');
  assert.equal(bahtText(0), 'ศูนย์บาทถ้วน');
  assert.equal(bahtText(1100000000), 'สิบเอ็ดล้านบาทถ้วน');
  assert.equal(bahtText(10100000000 ), 'หนึ่งร้อยเอ็ดล้านบาทถ้วน');
  assert.equal(bahtText(25), 'ยี่สิบห้าสตางค์');
});
