import { assert, openApp } from './helpers.mjs';

async function toStep2(page) {
  await page.getByRole('button', { name: /ใบเสนอราคาใหม่/ }).click();
  await page.waitForURL(/#\/q\/[^/]+\/1$/);
  await page.getByRole('button', { name: 'ถัดไป: ใส่รายการ' }).click();
  await page.waitForURL(/#\/q\/[^/]+\/2$/);
  await page.getByRole('button', { name: '+ เพิ่มรายการ' }).waitFor();
}
const total = (page) => page.locator('.footbar .total b').innerText();

export const tests = [
  {
    name: 'add catalog item with quantity updates totals',
    fn: async ({ browser, base }) => {
      const { ctx, page, errors } = await openApp(browser, base);
      await toStep2(page);
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      const sheet = page.locator('.sheet');
      await sheet.getByRole('searchbox').fill('16 SQMM');
      await sheet.getByRole('button', { name: /สายไฟ THW 1\*16 SQMM สีดำ/ }).click();
      await sheet.getByRole('button', { name: '+10' }).click();
      await sheet.getByRole('button', { name: '+5' }).click();
      await sheet.getByRole('button', { name: 'ลดจำนวน' }).click();
      await sheet.getByRole('button', { name: /^เพิ่ม 15 เมตร · 2,175.00 บาท$/ }).click();
      await page.locator('.line', { hasText: 'สายไฟ THW 1*16 SQMM สีดำ' }).waitFor();
      assert.ok((await page.locator('.line').first().innerText()).includes('2,175.00'));
      assert.equal(await total(page), '฿2,175.00');
      assert.ok((await sheet.count()) === 0);
      assert.deepEqual(errors, []);
      await ctx.close();
    },
  },
  {
    name: 'custom line with decimal qty, note row, reorder, highlight, delete',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await toStep2(page);
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      await page.locator('.sheet').getByRole('button', { name: '+ รายการใหม่ (พิมพ์เอง)' }).click();
      const ed = page.locator('.sheet');
      await ed.getByLabel('รายละเอียด').fill('สายดิน 1*10');
      await ed.getByLabel('จำนวน', { exact: true }).fill('2.5');
      await ed.getByLabel('หน่วย', { exact: true }).fill('เมตร');
      await ed.getByLabel('ราคา/หน่วย').fill('90');
      await ed.getByRole('button', { name: 'บันทึกรายการ' }).click();
      await page.locator('.line', { hasText: 'สายดิน 1*10' }).waitFor();
      assert.equal(await total(page), '฿225.00');
      await page.getByRole('button', { name: '+ บรรทัดหมายเหตุ' }).click();
      await page.locator('.sheet').getByLabel('ข้อความหมายเหตุ').fill('ราคานี้รวมค่ารื้อถอน');
      await page.locator('.sheet').getByRole('button', { name: 'บันทึกรายการ' }).click();
      await page.locator('.line', { hasText: 'ราคานี้รวมค่ารื้อถอน' }).waitFor();
      assert.equal(await total(page), '฿225.00');
      await page.locator('.line').nth(1).getByRole('button', { name: 'เลื่อนขึ้น' }).click();
      assert.ok((await page.locator('.line').first().innerText()).includes('ราคานี้รวมค่ารื้อถอน'));
      await page.locator('.line', { hasText: 'สายดิน' }).getByRole('button', { name: 'ไฮไลต์' }).click();
      assert.ok(await page.locator('.line.hl', { hasText: 'สายดิน' }).count() === 1);
      await page.locator('.line', { hasText: 'สายดิน' }).getByRole('button', { name: 'ลบ' }).click();
      assert.equal(await page.locator('.line').count(), 1);
      assert.equal(await total(page), '฿0.00');
      await page.waitForTimeout(600);
      await page.reload(); await page.waitForFunction(() => window.appReady === true);
      assert.equal(await page.locator('.line').count(), 1);
      await ctx.close();
    },
  },
  {
    name: 'catalog card shows price guide and links',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await toStep2(page);
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      const sheet = page.locator('.sheet');
      await sheet.getByRole('button', { name: /ท่อร้อยสายไฟ/ }).click();
      await sheet.getByText('ยังไม่มีราคาอ้างอิง').waitFor();
      const tw = sheet.getByRole('link', { name: 'ไทวัสดุ' });
      assert.ok((await tw.getAttribute('href')).startsWith('https://www.thaiwatsadu.com/'));
      assert.equal(await tw.getAttribute('target'), '_blank');
      await ctx.close();
    },
  },
  {
    name: 'typed custom item can be kept in catalog',
    fn: async ({ browser, base }) => {
      const { ctx, page } = await openApp(browser, base);
      await toStep2(page);
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      await page.locator('.sheet').getByRole('button', { name: '+ รายการใหม่ (พิมพ์เอง)' }).click();
      const ed = page.locator('.sheet');
      await ed.getByLabel('รายละเอียด').fill('เบรกเกอร์ลูกย่อย 32A');
      await ed.getByLabel('จำนวน', { exact: true }).fill('2');
      await ed.getByLabel('หน่วย', { exact: true }).fill('ชิ้น');
      await ed.getByLabel('ราคา/หน่วย').fill('1,250.50');
      await ed.getByLabel('เก็บเข้าคลังรายการ').check();
      await ed.getByRole('button', { name: 'บันทึกรายการ' }).click();
      assert.equal(await total(page), '฿2,501.00');
      await page.getByRole('button', { name: '+ เพิ่มรายการ' }).click();
      await page.locator('.sheet').getByRole('searchbox').fill('32A');
      await page.locator('.sheet').getByRole('button', { name: /เบรกเกอร์ลูกย่อย 32A/ }).waitFor();
      await ctx.close();
    },
  },
];
