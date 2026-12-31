import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildSamplePdfBuffer(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([300, 300]);
  }
  return Buffer.from(await doc.save());
}

test.describe('PDF Merge & Split E2E', () => {
  test('validates corrupted PDFs, merges PDFs, splits page ranges, and verifies downloaded PDF files', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-merge-split');
    await expect(page.getByRole('heading', { name: 'PDF Merge', exact: true })).toBeVisible();

    // Reject empty merge
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload at least 2 PDF files to merge.',
    );

    // Reject corrupted file disguised as PDF
    const mergeInput = page.locator('#pdf-merge-input');
    await mergeInput.setInputFiles({
      name: 'corrupted.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not a pdf'),
    });
    await expect(page.getByRole('alert')).toContainText('missing %PDF- signature');

    // Upload two real PDFs (2 pages + 3 pages = 5 pages)
    const pdfA = await buildSamplePdfBuffer(2);
    const pdfB = await buildSamplePdfBuffer(3);
    await mergeInput.setInputFiles([
      { name: 'alpha.pdf', mimeType: 'application/pdf', buffer: pdfA },
      { name: 'beta.pdf', mimeType: 'application/pdf', buffer: pdfB },
    ]);

    await expect(page.getByText('1. alpha.pdf')).toBeVisible();
    await expect(page.getByText('2. beta.pdf')).toBeVisible();

    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    await expect(page.getByTestId('pdf-output-summary')).toContainText('5 page(s)');

    // Download merged PDF and verify page count with pdf-lib
    const mergeDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const mergeDownload = await mergeDownloadPromise;
    expect(mergeDownload.suggestedFilename()).toBe('toolspear-merged.pdf');
    const mergedPath = await mergeDownload.path();
    expect(mergedPath).toBeTruthy();
    if (mergedPath) {
      const mergedBytes = await readFile(mergedPath);
      const parsedMerged = await PDFDocument.load(mergedBytes);
      expect(parsedMerged.getPageCount()).toBe(5);
    }

    // Switch to PDF Split via Studio sidebar or mobile/tablet drawer
    if (testInfo.project.name === 'chromium-mobile' || testInfo.project.name === 'chromium-tablet') {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
    }
    await page.locator('.sidebar').getByRole('link', { name: /PDF Split/i }).click();
    await expect(page.getByRole('heading', { name: 'PDF Split', exact: true })).toBeVisible();
    const splitInput = page.locator('#pdf-split-input');
    await splitInput.setInputFiles({
      name: 'handbook.pdf',
      mimeType: 'application/pdf',
      buffer: await buildSamplePdfBuffer(4),
    });

    await expect(page.getByTestId('split-source-meta')).toContainText('4 page(s)');

    // Invalid out-of-range test
    await page.getByLabel('Pages to Extract').fill('1-10');
    await page.getByRole('button', { name: 'Extract Pages' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Page 10 exceeds total document pages (4).',
    );

    // Valid range 1, 3-4 -> 3 pages
    await page.getByLabel('Pages to Extract').fill('1, 3-4');
    await page.getByRole('button', { name: 'Extract Pages' }).click();
    await expect(page.getByTestId('pdf-output-summary')).toContainText('3 page(s)');

    const splitDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const splitDownload = await splitDownloadPromise;
    expect(splitDownload.suggestedFilename()).toBe('handbook-extracted.pdf');
    const splitPath = await splitDownload.path();
    expect(splitPath).toBeTruthy();
    if (splitPath) {
      const splitBytes = await readFile(splitPath);
      const parsedSplit = await PDFDocument.load(splitBytes);
      expect(parsedSplit.getPageCount()).toBe(3);
    }

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
