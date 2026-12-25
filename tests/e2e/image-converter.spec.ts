import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// Minimal valid 2x2 red PNG image encoded in Base64
const VALID_2X2_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

test.describe('Image Converter & Resizer in Image Studio E2E', () => {
  test('validates corrupted/spoofed files, converts real PNG to JPEG, resizes to 16x16, and downloads valid JPEG', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=image-studio&op=image-resizer');
    await expect(page.getByRole('heading', { name: 'Image Resizer', exact: true })).toBeVisible();

    await expect(
      page.getByRole('heading', { name: 'Drag & drop your image here', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose Image', exact: true })).toBeVisible();

    // Empty submit shows error
    await page.getByRole('button', { name: 'Resize Image' }).click();
    await expect(page.getByRole('alert')).toContainText('Please upload at least one valid PNG');

    // Spoofed PNG rejected
    const fileInput = page.locator('#studio-batch-input-image-resizer');
    await fileInput.setInputFiles({
      name: 'spoof.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not a real png file'),
    });
    await expect(page.getByRole('alert')).toContainText('Unsupported or corrupted image file');

    // Valid PNG upload -> Resize to 16x16 JPEG
    await fileInput.setInputFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: Buffer.from(VALID_2X2_PNG_BASE64, 'base64'),
    });

    await expect(page.getByLabel('Target Width (px)')).toHaveValue('2');
    await expect(page.getByLabel('Target Height (px)')).toHaveValue('2');
    await page.getByLabel('Target Width (px)').fill('16');
    await expect(page.getByLabel('Target Height (px)')).toHaveValue('16');
    await page.getByLabel('Output Format').selectOption('image/jpeg');
    await page.getByRole('button', { name: 'Resize Image' }).click();

    await expect(page.getByTestId('batch-comparison-meta')).toContainText('16 × 16');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Image', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('sample-16x16.jpg');
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const bytes = await readFile(downloadedPath);
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
      expect(bytes[2]).toBe(0xff);
    }

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByTestId('studio-batch-results')).toHaveCount(0);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });

  test('auto-converts in Image Converter with Resize preset, Quick Action Convert to WebP, Fullscreen preview, and valid WebP download', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/image-converter');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByRole('heading', { name: 'Image Converter', exact: true })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Conversion Settings' })).toBeVisible();
    await expect(page.getByText('Quick Actions')).toBeVisible();

    const fileInput = page.locator('#studio-batch-input-image-converter');
    await fileInput.setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(VALID_2X2_PNG_BASE64, 'base64'),
    });

    // Auto-converts immediately and displays Image Ready + Download Image + Convert Another
    await expect(page.getByText('Image Ready')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Image', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Convert Another', exact: true })).toBeVisible();

    // Switch Output Format via Quick Action "Convert to WebP"
    await page.getByRole('button', { name: 'Convert to WebP' }).click();
    await expect(page.getByLabel('Output Format')).toHaveValue('image/webp');
    await expect(page.getByTestId('batch-comparison-meta')).toContainText('photo-converted.webp');

    // Apply 50% Resize preset -> 2x2 becomes 1x1
    await page.getByLabel('Resize (Optional)').selectOption('scale-50');
    await expect(page.getByTestId('batch-comparison-meta')).toContainText('1 × 1');

    // Test Fullscreen preview modal opens and closes cleanly
    await page.getByRole('button', { name: 'Fullscreen preview' }).click();
    await expect(page.getByRole('dialog', { name: 'Fullscreen image preview' })).toBeVisible();
    await page.getByRole('button', { name: 'Close fullscreen preview' }).click();
    await expect(page.getByRole('dialog', { name: 'Fullscreen image preview' })).toBeHidden();

    // Verify downloaded WebP magic bytes (RIFF....WEBP)
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Image', exact: true }).click({ noWaitAfter: true }),
    ]);
    expect(dl.suggestedFilename()).toBe('photo-converted.webp');
    const dlPath = await dl.path();
    expect(dlPath).toBeTruthy();
    if (dlPath) {
      const bytes = await readFile(dlPath);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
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
