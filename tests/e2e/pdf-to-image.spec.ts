import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { PDFDocument, rgb } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildGraphicPdfBuffer(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([216, 288]); // 3x4 inches at 72 DPI
    page.drawRectangle({
      x: 20,
      y: 20,
      width: 176,
      height: 248,
      color: i % 2 === 0 ? rgb(0.2, 0.4, 0.85) : rgb(0.1, 0.65, 0.45),
    });
  }
  return Buffer.from(await doc.save());
}

function readPngDimensions(bytes: Buffer): { width: number; height: number } {
  // PNG IHDR width/height at offsets 16..23 (big-endian)
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

test.describe('PDF to Image E2E', () => {
  test('validates invalid/empty inputs, previews pages, converts to PNG & JPG at chosen DPI, and verifies individual + ZIP downloads', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-to-image');
    await expect(page.getByRole('heading', { name: 'PDF to Image', exact: true })).toBeVisible();

    // Empty input check
    await page.getByRole('button', { name: 'Convert Selected Pages' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload at least one PDF file first.',
    );

    // Corrupted file rejected
    const fileInput = page.locator('#pdf-to-image-input');
    await fileInput.setInputFiles({
      name: 'corrupted.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('not-a-valid-pdf'),
    });
    await expect(page.getByRole('alert')).toContainText('missing %PDF- signature');

    // Empty 0-byte file rejected
    await fileInput.setInputFiles({
      name: 'empty.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.alloc(0),
    });
    await expect(page.getByRole('alert')).toContainText('is empty (0 bytes)');

    // Upload valid 3-page PDF
    const samplePdf = await buildGraphicPdfBuffer(3);
    await fileInput.setInputFiles({
      name: 'slides.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf,
    });

    await expect(page.getByTestId('p2i-selection-count')).toContainText(
      '3 of 3 page(s) selected',
    );
    await expect(page.locator('.thumb-img')).toHaveCount(3);

    // Deselect Page 2 -> 2 pages selected
    await page.getByRole('checkbox', { name: 'Select Page 2' }).uncheck();
    await expect(page.getByTestId('p2i-selection-count')).toContainText(
      '2 of 3 page(s) selected',
    );

    // Convert to PNG at 150 DPI (216 * 150 / 72 = 450, 288 * 150 / 72 = 600)
    await page.getByLabel('Image Format').selectOption('image/png');
    await page.getByLabel('Resolution (DPI)').selectOption('150');
    await page.getByRole('button', { name: 'Convert Selected Pages' }).click();

    await expect(page.getByTestId('p2i-output-summary')).toContainText('2 image(s)');
    await expect(page.getByText('slides-page-01.png')).toBeVisible();
    await expect(page.getByText('slides-page-03.png')).toBeVisible();

    // Download individual PNG and verify magic bytes + dimensions
    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PNG' }).first().click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toBe('slides-page-01.png');
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();
    if (pngPath) {
      const pngBytes = await readFile(pngPath);
      expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      const dims = readPngDimensions(pngBytes);
      expect(dims.width).toBe(450);
      expect(dims.height).toBe(600);
    }

    // Download all as ZIP and reopen ZIP to verify entries & PNG headers
    const zipDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download All as ZIP' }).click();
    const zipDownload = await zipDownloadPromise;
    expect(zipDownload.suggestedFilename()).toBe('slides-images.zip');
    const zipPath = await zipDownload.path();
    expect(zipPath).toBeTruthy();
    if (zipPath) {
      const zipBytes = await readFile(zipPath);
      const zip = await JSZip.loadAsync(zipBytes);
      const names = Object.keys(zip.files).sort();
      expect(names).toEqual(['slides-page-01.png', 'slides-page-03.png']);
      for (const name of names) {
        const entryBytes = await zip.file(name)!.async('nodebuffer');
        expect(entryBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      }
    }

    // Convert to JPEG at 72 DPI and verify JPEG magic bytes
    await page.getByLabel('Image Format').selectOption('image/jpeg');
    await page.getByLabel('Resolution (DPI)').selectOption('72');
    await page.getByRole('button', { name: 'Convert Selected Pages' }).click();

    await expect(page.getByText('slides-page-01.jpg')).toBeVisible();
    const jpgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JPG' }).first().click();
    const jpgDownload = await jpgDownloadPromise;
    expect(jpgDownload.suggestedFilename()).toBe('slides-page-01.jpg');
    const jpgPath = await jpgDownload.path();
    expect(jpgPath).toBeTruthy();
    if (jpgPath) {
      const jpgBytes = await readFile(jpgPath);
      expect(jpgBytes[0]).toBe(0xff);
      expect(jpgBytes[1]).toBe(0xd8);
      expect(jpgBytes[2]).toBe(0xff);
    }

    // Large multi-page PDF test (15 pages)
    await page.getByRole('button', { name: 'Reset' }).click();
    const largePdf = await buildGraphicPdfBuffer(15);
    await fileInput.setInputFiles({
      name: 'large-deck.pdf',
      mimeType: 'application/pdf',
      buffer: largePdf,
    });
    await expect(page.getByTestId('p2i-selection-count')).toContainText(
      '15 of 15 page(s) selected',
      { timeout: 15000 },
    );

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
