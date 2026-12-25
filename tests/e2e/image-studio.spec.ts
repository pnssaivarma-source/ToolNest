import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

function makeColoredPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < width; x++) {
      const p = y * rowSize + 1 + x * 4;
      raw[p] = x < width / 2 ? r : 30;
      raw[p + 1] = g;
      raw[p + 2] = x < width / 2 ? b : 210;
      raw[p + 3] = 255;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test.describe('Image Studio All Operations E2E', () => {
  test('executes batch compressor, watermark, metadata, DPI writer, HEIC validation, palette, and contact sheet', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    const samplePng = makeColoredPng(48, 36, 220, 40, 40);

    // 1. Image Compressor (three-panel check + zoom + before/after toggle + batch comparison)
    await page.goto('/#tool=image-studio&op=image-compressor');
    await expect(page.getByRole('heading', { name: 'Image Compressor', exact: true })).toBeVisible();

    if (testInfo.project.name === 'chromium-desktop') {
      const boxes = await page.evaluate(() => {
        const left = document.querySelector('.studio-sidebar')?.getBoundingClientRect();
        const center = document.querySelector('.studio-center-pane')?.getBoundingClientRect();
        const right = document.querySelector('.studio-right-panel')?.getBoundingClientRect();
        return { left, center, right };
      });
      expect(boxes.left && boxes.center && boxes.right).toBeTruthy();
      expect(boxes.left!.width).toBeCloseTo(240, -1);
      expect(boxes.right!.width).toBeCloseTo(280, -1);
      expect(boxes.center!.left).toBeGreaterThanOrEqual(boxes.left!.right - 1);
      expect(boxes.right!.left).toBeGreaterThanOrEqual(boxes.center!.right - 1);
    }

    await page.locator('#studio-batch-input-image-compressor').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: samplePng,
    });
    await page.getByRole('button', { name: 'Compress Image' }).click();
    await expect(page.getByTestId('studio-batch-results')).toContainText('1 image(s) processed');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Fit' }).click();
    await page.getByRole('button', { name: 'Before', exact: true }).click();
    await page.getByRole('button', { name: 'Side by Side' }).click();

    // Verify unified Upload -> Preview -> Download placement (Download Image directly below processed preview)
    const compDownloadBtn = page.getByRole('button', { name: 'Download Image', exact: true });
    await expect(compDownloadBtn).toBeVisible();
    const layoutMetrics = await page.evaluate(() => {
      const stage = document.querySelector('.unified-stage-viewport')?.getBoundingClientRect();
      const footer = document.querySelector('.unified-download-footer')?.getBoundingClientRect();
      return { stage, footer };
    });
    expect(layoutMetrics.stage && layoutMetrics.footer).toBeTruthy();
    expect(layoutMetrics.footer!.top).toBeGreaterThanOrEqual(layoutMetrics.stage!.bottom - 1);

    // 2. Image Watermark
    await page.goto('/#tool=image-studio&op=image-watermark');
    await expect(page.getByRole('heading', { name: 'Image Watermark', exact: true })).toBeVisible();
    await page.locator('#studio-batch-input-image-watermark').setInputFiles({
      name: 'banner.png',
      mimeType: 'image/png',
      buffer: samplePng,
    });
    await page.getByLabel('Watermark Text').fill('CONFIDENTIAL');
    await page.getByRole('button', { name: 'Apply Watermark' }).click();
    await expect(page.getByTestId('studio-batch-results')).toContainText('banner-watermarked.png');

    // 3. Image Metadata Inspector & DPI Checker (write 300 DPI pHYs & verify binary chunk)
    await page.goto('/#tool=image-studio&op=image-metadata');
    await page.locator('#studio-inspect-input-image-metadata').setInputFiles({
      name: 'meta-check.png',
      mimeType: 'image/png',
      buffer: samplePng,
    });
    await expect(page.getByTestId('metadata-report')).toContainText('48 × 36');

    await page.goto('/#tool=image-studio&op=image-dpi');
    await page.locator('#studio-inspect-input-image-dpi').setInputFiles({
      name: 'print-art.png',
      mimeType: 'image/png',
      buffer: samplePng,
    });
    await page.getByLabel('Embed / Update DPI (PNG)').fill('300');
    const dpiDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Write DPI & Download/i }).click();
    const dpiDl = await dpiDlPromise;
    expect(dpiDl.suggestedFilename()).toBe('print-art-300dpi.png');
    const dpiBytes = await readFile((await dpiDl.path())!);
    expect(dpiBytes.includes(Buffer.from('pHYs'))).toBe(true);

    // 4. HEIC Converter (rejects invalid spoofed HEIC safely)
    await page.goto('/#tool=image-studio&op=heic-converter');
    await page.locator('#studio-inspect-input-heic-converter').setInputFiles({
      name: 'bad.heic',
      mimeType: 'image/heic',
      buffer: Buffer.from('corrupt heic'),
    });
    await expect(page.getByRole('alert')).toContainText('valid HEIC/HEIF ISO BMFF header');

    // Verify Image Privacy Blur is completely removed from Image Studio sidebar and route resolves to HTTP 404
    await expect(page.locator('.sidebar')).not.toContainText('Image Privacy Blur');
    const removedRes = await page.goto('/image-privacy-blur');
    expect(removedRes?.status()).toBe(404);
    await expect(page.getByTestId('not-found-page')).toBeVisible();

    // 5. Color Palette Extractor
    await page.goto('/#tool=image-studio&op=color-palette');
    await page.locator('#studio-inspect-input-color-palette').setInputFiles({
      name: 'palette.png',
      mimeType: 'image/png',
      buffer: samplePng,
    });
    await page.getByRole('button', { name: 'Extract Palette' }).click();
    await expect(page.getByTestId('palette-swatches')).toContainText('#DC2828');

    // 6. Contact Sheet Generator -> PDF export verified
    await page.goto('/#tool=image-studio&op=contact-sheet');
    await page.locator('#studio-inspect-input-contact-sheet').setInputFiles([
      { name: 'shot1.png', mimeType: 'image/png', buffer: samplePng },
      { name: 'shot2.png', mimeType: 'image/png', buffer: samplePng },
    ]);
    await page.getByRole('button', { name: 'Generate PDF Contact Sheet' }).click();
    await expect(page.getByTestId('contact-sheet-output')).toContainText('PDF');
    const sheetDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const sheetDl = await sheetDlPromise;
    const sheetDoc = await PDFDocument.load(await readFile((await sheetDl.path())!));
    expect(sheetDoc.getPageCount()).toBe(1);

    if (testInfo.project.name === 'chromium-desktop') {
      await page.setViewportSize({ width: 1024, height: 768 });
      const toggleBtn = page.getByRole('button', { name: 'Tool Controls' });
      await expect(toggleBtn).toBeVisible();
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      const tabletOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(tabletOverflow).toBe(false);
    }

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    const unexpectedErrors = errors.filter(
      (msg) => !/status of 404 \(Not Found\)/i.test(msg),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
