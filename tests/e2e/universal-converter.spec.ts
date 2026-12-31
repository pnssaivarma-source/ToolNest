import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { expect, test } from '@playwright/test';

const PNG_2X2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

test.describe('Universal File Converter E2E', () => {
  test('auto-detects formats, rejects invalid/spoofed files, converts PNG->BMP/TIFF and MD/CSV, and verifies downloads & ZIP', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=universal-file-converter');
    await expect(
      page.getByRole('heading', { name: 'Universal File Converter', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Convert Files' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload at least one supported file first.',
    );

    const input = page.locator('#universal-converter-input');
    // Spoofed extension rejected
    await input.setInputFiles({
      name: 'fake.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('plain text masquerading as jpg'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'does not contain a valid image signature',
    );

    // Multi-file upload: PNG + Markdown + CSV
    await input.setInputFiles([
      {
        name: 'icon.png',
        mimeType: 'image/png',
        buffer: Buffer.from(PNG_2X2_BASE64, 'base64'),
      },
      {
        name: 'guide.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# ToolSpear\n\nConvert **anywhere**.'),
      },
      {
        name: 'items.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('product,qty\nPen,5\nBook,2'),
      },
    ]);

    await expect(page.getByTestId('uc-detected-icon.png')).toContainText('Detected: PNG');
    await expect(page.getByTestId('uc-detected-guide.md')).toContainText('Detected: MD');
    await expect(page.getByTestId('uc-detected-items.csv')).toContainText('Detected: CSV');

    // Convert PNG -> BMP, MD -> HTML, CSV -> MD
    await page.getByLabel('Target format for icon.png').selectOption('bmp');
    await page.getByLabel('Target format for guide.md').selectOption('html');
    await page.getByLabel('Target format for items.csv').selectOption('md');

    await page.getByRole('button', { name: 'Convert Files' }).click();
    await expect(page.getByTestId('uc-output-summary')).toContainText(
      '3 file(s) converted successfully',
    );

    // Download individual BMP and verify "BM" signature
    const bmpDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download BMP' }).click();
    const bmpDl = await bmpDlPromise;
    expect(bmpDl.suggestedFilename()).toBe('icon.bmp');
    const bmpPath = await bmpDl.path();
    const bmpBytes = await readFile(bmpPath!);
    expect(bmpBytes[0]).toBe(0x42);
    expect(bmpBytes[1]).toBe(0x4d);

    // Download All as ZIP and verify all 3 files inside
    const zipDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download All as ZIP' }).click();
    const zipDl = await zipDlPromise;
    const zipBytes = await readFile((await zipDl.path())!);
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).sort()).toEqual([
      'guide.html',
      'icon.bmp',
      'items.md',
    ]);
    const htmlContent = await zip.file('guide.html')!.async('string');
    expect(htmlContent).toContain('<h1>ToolSpear</h1>');
    const mdContent = await zip.file('items.md')!.async('string');
    expect(mdContent).toContain('| product | qty |');

    // Now upload icon.bmp back and convert BMP -> TIFF and verify II*\0 signature
    await page.getByRole('button', { name: 'Reset' }).click();
    await input.setInputFiles({
      name: 'icon.bmp',
      mimeType: 'image/bmp',
      buffer: bmpBytes,
    });
    await expect(page.getByTestId('uc-detected-icon.bmp')).toContainText('Detected: BMP');
    await page.getByLabel('Target format for icon.bmp').selectOption('tiff');
    await page.getByRole('button', { name: 'Convert Files' }).click();

    const tiffDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download TIFF' }).click();
    const tiffDl = await tiffDlPromise;
    expect(tiffDl.suggestedFilename()).toBe('icon.tiff');
    const tiffBytes = await readFile((await tiffDl.path())!);
    expect(tiffBytes.subarray(0, 4)).toEqual(Buffer.from([0x49, 0x49, 0x2a, 0x00]));

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
