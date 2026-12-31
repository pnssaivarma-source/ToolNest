import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildSamplePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([400, 560]);
    page.drawText(`ToolSpear Sample Page ${i}`, { x: 40, y: 500, size: 16, font });
  }
  return Buffer.from(await doc.save());
}

async function buildFormPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([420, 420]);
  const form = doc.getForm();
  const nameField = form.createTextField('full_name');
  nameField.setText('');
  nameField.addToPage(page, { x: 40, y: 320, width: 180, height: 26 });
  const acceptBox = form.createCheckBox('accept_policy');
  acceptBox.addToPage(page, { x: 40, y: 270, width: 18, height: 18 });
  return Buffer.from(await doc.save());
}

test.describe('PDF Studio New Operations E2E', () => {
  test('verifies compressor, watermark, page numbers, metadata editor, redaction, booklet maker, and form filler', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const threePagePdf = await buildSamplePdf(3);

    // 1. PDF Compressor
    await page.goto('/#tool=pdf-studio&op=pdf-compressor');
    await page.locator('#pdf-studio-input-pdf-compressor').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer: threePagePdf,
    });
    await page.getByRole('button', { name: 'Compress PDF' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-compressor')).toContainText('3 page(s)');

    // 2. PDF Watermark
    await page.goto('/#tool=pdf-studio&op=pdf-watermark');
    await page.locator('#pdf-studio-input-pdf-watermark').setInputFiles({
      name: 'memo.pdf',
      mimeType: 'application/pdf',
      buffer: threePagePdf,
    });
    await page.getByLabel('Watermark Text').fill('INTERNAL ONLY');
    await page.getByRole('button', { name: 'Apply Watermark' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-watermark')).toContainText('3 page(s)');

    // 3. PDF Page Numbering
    await page.goto('/#tool=pdf-studio&op=pdf-page-numbers');
    await page.locator('#pdf-studio-input-pdf-page-numbers').setInputFiles({
      name: 'manual.pdf',
      mimeType: 'application/pdf',
      buffer: threePagePdf,
    });
    await page.getByLabel('Skip Cover Page (Page 1)').check();
    await page.getByRole('button', { name: 'Add Page Numbers' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-page-numbers')).toContainText('Page numbers added');

    // 4. PDF Metadata Editor -> Download & verify Title via pdf-lib
    await page.goto('/#tool=pdf-studio&op=pdf-metadata');
    await page.locator('#pdf-studio-input-pdf-metadata').setInputFiles({
      name: 'spec.pdf',
      mimeType: 'application/pdf',
      buffer: threePagePdf,
    });
    await page.getByLabel('Title').fill('ToolSpear Updated Spec');
    await page.getByLabel('Author').fill('Engineering Team');
    await page.getByRole('button', { name: 'Save Updated Metadata' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-metadata')).toContainText('Metadata updated');
    const metaDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const metaDl = await metaDlPromise;
    const metaDoc = await PDFDocument.load(await readFile((await metaDl.path())!));
    expect(metaDoc.getTitle()).toBe('ToolSpear Updated Spec');
    expect(metaDoc.getAuthor()).toBe('Engineering Team');

    // 5. PDF Redaction
    await page.goto('/#tool=pdf-studio&op=pdf-redaction');
    await page.locator('#pdf-redaction-input').setInputFiles({
      name: 'secret.pdf',
      mimeType: 'application/pdf',
      buffer: threePagePdf,
    });
    await expect(page.getByTestId('pdf-redaction-stage')).toBeVisible();
    await page.getByRole('button', { name: '+ Add Redaction Box' }).click();
    await page.getByRole('button', { name: 'Apply & Flatten Redactions' }).click();
    await expect(page.getByTestId('pdf-redaction-output')).toContainText('1 redaction zone(s) flattened');

    // 6. PDF Booklet Maker (4-page PDF -> 2 landscape spreads)
    await page.goto('/#tool=pdf-studio&op=pdf-booklet');
    await page.locator('#pdf-studio-input-pdf-booklet').setInputFiles({
      name: 'zine.pdf',
      mimeType: 'application/pdf',
      buffer: await buildSamplePdf(4),
    });
    await expect(page.getByTestId('booklet-spreads')).toContainText('[4 | 1]');
    await page.getByRole('button', { name: 'Create Booklet PDF' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-booklet')).toContainText('2 saddle-stitch 2-up spread(s)');
    const bookletDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const bookletDoc = await PDFDocument.load(
      await readFile((await (await bookletDlPromise).path())!),
    );
    expect(bookletDoc.getPageCount()).toBe(2);

    // 7. PDF Form Filler -> Fill real AcroForm & verify saved values
    await page.goto('/#tool=pdf-studio&op=pdf-form-filler');
    await page.locator('#pdf-studio-input-pdf-form-filler').setInputFiles({
      name: 'application.pdf',
      mimeType: 'application/pdf',
      buffer: await buildFormPdf(),
    });
    await page.getByLabel('full_name (text)').fill('Morgan Taylor');
    await page.getByLabel('accept_policy (checkbox)').check();
    await page.getByRole('button', { name: 'Apply Form & Export PDF' }).click();
    await expect(page.getByTestId('pdf-op-output-pdf-form-filler')).toContainText('Updated 2 AcroForm field(s)');

    const formDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const filledDoc = await PDFDocument.load(await readFile((await (await formDlPromise).path())!));
    expect(filledDoc.getForm().getTextField('full_name').getText()).toBe('Morgan Taylor');
    expect(filledDoc.getForm().getCheckBox('accept_policy').isChecked()).toBe(true);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
