import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates an RGBA PNG where the top half is fully transparent (alpha=0)
 * and the bottom half is opaque blue (0, 102, 255, 255).
 */
function buildHalfTransparentPng(width: number, height: number): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter None
    const isTransparent = y < Math.floor(height / 2);
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      if (isTransparent) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      } else {
        raw[px] = 0;
        raw[px + 1] = 102;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

test.describe('Image Crop Studio E2E', () => {
  test('validates inputs, applies aspect presets, interactive crop drag, rotate/flip, preserves PNG transparency, and verifies downloads', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=image-crop-studio');
    await expect(
      page.getByRole('heading', { name: 'Image Cropper', exact: true }),
    ).toBeVisible();

    // Empty submit validation
    await page.getByRole('button', { name: 'Apply Crop & Preview' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a PNG, JPEG, or WebP image first.',
    );

    // Spoofed/corrupted file rejected
    const input = page.locator('#crop-studio-file-input');
    await input.setInputFiles({
      name: 'fake.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'Unsupported or corrupted image file',
    );

    // Upload 160x120 transparent PNG
    await input.setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: buildHalfTransparentPng(160, 120),
    });

    await expect(page.getByTestId('crop-source-meta')).toContainText(
      'Oriented 160 × 120 px',
    );

    // Verify all aspect ratio presets: 1:1, 4:3, 16:9, 3:2, Free
    await page.getByRole('button', { name: '1:1' }).click();
    await expect(page.getByLabel('Crop Width (px)')).toHaveValue('120');
    await expect(page.getByLabel('Crop Height (px)')).toHaveValue('120');

    await page.getByRole('button', { name: '16:9' }).click();
    await expect(page.getByLabel('Crop Width (px)')).toHaveValue('160');
    await expect(page.getByLabel('Crop Height (px)')).toHaveValue('90');

    await page.getByRole('button', { name: '3:2' }).click();
    await expect(page.getByLabel('Crop Width (px)')).toHaveValue('160');
    await expect(page.getByLabel('Crop Height (px)')).toHaveValue('107');

    await page.getByRole('button', { name: '4:3' }).click();
    await expect(page.getByLabel('Crop Width (px)')).toHaveValue('160');
    await expect(page.getByLabel('Crop Height (px)')).toHaveValue('120');

    // Interactive handle drag on SE handle in Free mode
    await page.getByRole('button', { name: 'Free' }).click();
    const seHandle = page.getByTestId('crop-handle-se');
    await seHandle.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
    const handleBox = await seHandle.boundingBox();
    expect(handleBox).toBeTruthy();
    if (handleBox) {
      await page.mouse.move(
        handleBox.x + handleBox.width / 2,
        handleBox.y + handleBox.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        handleBox.x + handleBox.width / 2 - 40,
        handleBox.y + handleBox.height / 2 - 30,
        { steps: 5 },
      );
      await page.mouse.up();
    }

    const draggedW = Number(await page.getByLabel('Crop Width (px)').inputValue());
    const draggedH = Number(await page.getByLabel('Crop Height (px)').inputValue());
    expect(draggedW).toBeLessThan(160);
    expect(draggedH).toBeLessThan(120);

    // Rotate +90° and Flip Horizontal, then crop a region spanning transparent & opaque pixels
    await page.getByRole('button', { name: 'Rotate Left 90°' }).click();
    await expect(page.getByTestId('crop-source-meta')).toContainText(
      'Oriented 120 × 160 px',
    );
    await page.getByRole('button', { name: 'Flip H' }).click();

    // Rotate back +90° so top half is transparent and bottom half is opaque, then crop 80x80 centered vertically (y=20..100)
    await page.getByRole('button', { name: 'Rotate Right 90°' }).click();
    await expect(page.getByTestId('crop-source-meta')).toContainText(
      'Oriented 160 × 120 px',
    );
    await page.getByLabel('Crop X (px)').fill('40');
    await page.getByLabel('Crop Y (px)').fill('20');
    await page.getByLabel('Crop Width (px)').fill('80');
    await page.getByLabel('Crop Height (px)').fill('80');

    await page.getByLabel('Export Format').selectOption('image/png');
    await page.getByRole('button', { name: 'Apply Crop & Preview' }).click();
    await expect(page.getByTestId('crop-output-summary')).toContainText(
      'logo-cropped.png • 80 × 80 px',
    );

    // Download PNG and verify both dimensions AND preserved alpha transparency in browser canvas
    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Image' }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toBe('logo-cropped.png');
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();

    if (pngPath) {
      const pngBytes = await readFile(pngPath);
      expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      const pngBase64 = pngBytes.toString('base64');

      const inspection = await page.evaluate(async (b64) => {
        const res = await fetch(`data:image/png;base64,${b64}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to decode downloaded PNG'));
          img.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const topPixelAlpha = ctx.getImageData(10, 5, 1, 1).data[3];
        const bottomPixelAlpha = ctx.getImageData(10, 70, 1, 1).data[3];
        URL.revokeObjectURL(url);
        return {
          width: img.naturalWidth,
          height: img.naturalHeight,
          topPixelAlpha,
          bottomPixelAlpha,
        };
      }, pngBase64);

      expect(inspection.width).toBe(80);
      expect(inspection.height).toBe(80);
      expect(inspection.topPixelAlpha).toBe(0);
      expect(inspection.bottomPixelAlpha).toBe(255);
    }

    // Export JPEG and verify JPEG magic bytes
    await page.getByLabel('Export Format').selectOption('image/jpeg');
    await page.getByRole('button', { name: 'Apply Crop & Preview' }).click();
    await expect(page.getByTestId('crop-output-summary')).toContainText(
      'logo-cropped.jpg • 80 × 80 px',
    );

    const jpgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Image' }).click();
    const jpgDownload = await jpgDownloadPromise;
    expect(jpgDownload.suggestedFilename()).toBe('logo-cropped.jpg');
    const jpgPath = await jpgDownload.path();
    expect(jpgPath).toBeTruthy();
    if (jpgPath) {
      const jpgBytes = await readFile(jpgPath);
      expect(jpgBytes[0]).toBe(0xff);
      expect(jpgBytes[1]).toBe(0xd8);
      expect(jpgBytes[2]).toBe(0xff);
    }

    // Large image test (2000x1200)
    await input.setInputFiles({
      name: 'large-photo.png',
      mimeType: 'image/png',
      buffer: buildHalfTransparentPng(2000, 1200),
    });
    await expect(page.getByTestId('crop-source-meta')).toContainText(
      'Oriented 2000 × 1200 px',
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
