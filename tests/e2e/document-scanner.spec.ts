import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

const PNG_2X2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

test.describe('Image to PDF (Scan & Combine) in PDF Studio E2E', () => {
  test('validates inputs, combines multiple images with scan contrast filter, reorders, and verifies exported PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-studio&op=image-to-pdf');
    await expect(page.getByRole('heading', { name: 'Image to PDF', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Create PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('Please upload at least one PNG');

    const input = page.locator('#image-to-pdf-input');
    await input.setInputFiles({
      name: 'bad.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert')).toContainText('Unsupported or corrupted image file');

    await input.setInputFiles([
      {
        name: 'scan-1.png',
        mimeType: 'image/png',
        buffer: Buffer.from(PNG_2X2_BASE64, 'base64'),
      },
      {
        name: 'scan-2.png',
        mimeType: 'image/png',
        buffer: Buffer.from(PNG_2X2_BASE64, 'base64'),
      },
    ]);

    await expect(page.getByText('1. scan-1.png')).toBeVisible();
    await page.getByLabel('Move scan-2.png up').click();
    await expect(page.getByText('1. scan-2.png')).toBeVisible();

    await page.getByLabel('Document Scan Filter').selectOption('bw');
    await page.getByRole('button', { name: 'Create PDF' }).click();
    await expect(page.getByTestId('image-to-pdf-output')).toContainText('2 page(s)');

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('images-combined.pdf');
    const bytes = await readFile((await dl.path())!);
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(2);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
