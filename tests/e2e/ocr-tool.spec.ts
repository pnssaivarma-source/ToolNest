import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import { expect, test, type Page } from '@playwright/test';

async function renderTextPngBase64(
  page: Page,
  textLines: string[],
  options: { width?: number; height?: number; rotate90?: boolean; blurPx?: number } = {},
): Promise<string> {
  return page.evaluate(async ({ lines, opts }) => {
    const w = opts.width ?? 700;
    const h = opts.height ?? 260;
    const canvas = document.createElement('canvas');
    canvas.width = opts.rotate90 ? h : w;
    canvas.height = opts.rotate90 ? w : h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (opts.rotate90) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-w / 2, -h / 2);
    }
    if (opts.blurPx) {
      ctx.filter = `blur(${opts.blurPx}px)`;
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px Arial, sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 36, 72 + idx * 54);
    });
    ctx.restore();

    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    );
    const arr = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (const byte of arr) bin += String.fromCharCode(byte);
    return btoa(bin);
  }, { lines: textLines, opts: options });
}

test.describe('OCR – Image/PDF to Text E2E', () => {
  test('handles mocked CDN language download failures gracefully with clear retry recovery', async ({
    page,
  }) => {
    await page.route('**/*traineddata*', (route) => route.abort('failed'));
    await page.goto('/#tool=ocr-image-pdf-to-text');
    await expect(page.getByRole('heading', { name: 'PDF OCR', exact: true })).toBeVisible();

    const clearB64 = await renderTextPngBase64(page, ['MOCKED CDN CHECK']);
    await page.locator('#ocr-file-input').setInputFiles({
      name: 'mocked-ocr.png',
      mimeType: 'image/png',
      buffer: Buffer.from(clearB64, 'base64'),
    });
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 30000 });
  });

  test('validates invalid inputs, extracts text from clear, rotated, blurry images and multi-page PDF, and verifies TXT/DOCX downloads', { tag: '@live-cdn' }, async ({
    page,
  }, testInfo) => {
    test.setTimeout(90000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=ocr-image-pdf-to-text');
    await expect(
      page.getByRole('heading', { name: 'PDF OCR', exact: true }),
    ).toBeVisible();

    // Empty submit validation
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a PDF, JPG, JPEG, or PNG file first.',
    );

    // Corrupted upload rejected
    const input = page.locator('#ocr-file-input');
    await input.setInputFiles({
      name: 'corrupt.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'not a supported PDF, JPG, JPEG, or PNG file',
    );

    // 1. Clear PNG document
    const clearB64 = await renderTextPngBase64(page, ['INVOICE NUMBER 4021', 'TOTAL AMOUNT 850']);
    const clearBuf = Buffer.from(clearB64, 'base64');
    await input.setInputFiles({
      name: 'clear-doc.png',
      mimeType: 'image/png',
      buffer: clearBuf,
    });
    await expect(page.getByTestId('ocr-source-meta')).toContainText('Image • 1 page');

    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByLabel('Extracted OCR text')).toBeVisible({ timeout: 45000 });
    const clearText = await page.getByLabel('Extracted OCR text').inputValue();
    expect(clearText.toUpperCase()).toContain('INVOICE');
    expect(clearText).toContain('4021');

    // Download TXT & DOCX and verify contents
    const txtPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download TXT' }).click();
    const txtDl = await txtPromise;
    expect(txtDl.suggestedFilename()).toBe('clear-doc-ocr.txt');
    const txtPath = await txtDl.path();
    expect(txtPath).toBeTruthy();
    if (txtPath) {
      const txtContent = await readFile(txtPath, 'utf8');
      expect(txtContent.toUpperCase()).toContain('INVOICE');
    }

    const docxPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download DOCX' }).click();
    const docxDl = await docxPromise;
    expect(docxDl.suggestedFilename()).toBe('clear-doc-ocr.docx');
    const docxPath = await docxDl.path();
    expect(docxPath).toBeTruthy();
    if (docxPath) {
      const docxBytes = await readFile(docxPath);
      const zip = await JSZip.loadAsync(docxBytes);
      expect(zip.file('word/document.xml')).toBeTruthy();
      const extracted = await mammoth.extractRawText({ buffer: docxBytes });
      expect(extracted.value.toUpperCase()).toContain('INVOICE');
    }

    // 2. Rotated image (90° clockwise -> manual rotation 270° counter-clockwise to restore)
    const rotatedB64 = await renderTextPngBase64(page, ['ROTATED TEXT TEST'], { rotate90: true });
    await input.setInputFiles({
      name: 'rotated.png',
      mimeType: 'image/png',
      buffer: Buffer.from(rotatedB64, 'base64'),
    });
    await page.getByLabel('Manual Rotation').selectOption('270');
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByLabel('Extracted OCR text')).toBeVisible({ timeout: 45000 });
    const rotatedText = await page.getByLabel('Extracted OCR text').inputValue();
    expect(rotatedText.toUpperCase()).toContain('ROTATED');

    // Reset rotation and test blurry image gracefully
    await page.getByLabel('Manual Rotation').selectOption('0');
    const blurryB64 = await renderTextPngBase64(page, ['BLURRY SCAN'], { blurPx: 3 });
    await input.setInputFiles({
      name: 'blurry.png',
      mimeType: 'image/png',
      buffer: Buffer.from(blurryB64, 'base64'),
    });
    await page.getByLabel('Enhance contrast (for blurry or dim scans)').check();
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByTestId('ocr-confidence-summary')).toBeVisible({ timeout: 45000 });

    // 3. Multi-page PDF with 1 text-image page and 1 blank page
    await page.getByLabel('Enhance contrast (for blurry or dim scans)').uncheck();
    const pdfDoc = await PDFDocument.create();
    const embeddedPng = await pdfDoc.embedPng(clearBuf);
    const p1 = pdfDoc.addPage([400, 200]);
    p1.drawImage(embeddedPng, { x: 20, y: 20, width: 360, height: 140 });
    pdfDoc.addPage([400, 200]); // Empty page 2
    const multiPdfBytes = Buffer.from(await pdfDoc.save());

    await input.setInputFiles({
      name: 'scanned-multi.pdf',
      mimeType: 'application/pdf',
      buffer: multiPdfBytes,
    });
    await expect(page.getByTestId('ocr-source-meta')).toContainText('PDF • 2 page(s)');
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByLabel('Extracted OCR text')).toBeVisible({ timeout: 60000 });
    const multiText = await page.getByLabel('Extracted OCR text').inputValue();
    expect(multiText).toContain('Page 1');
    expect(multiText).toContain('No text detected');

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
