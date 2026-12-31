import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function buildSubjectPngBuffer(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    // Bright uniform sky/background
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 240, 240);
    // Distinct central subject silhouette (dark jacket + head)
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(120, 78, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.roundRect(68, 120, 104, 108, 22);
    ctx.fill();

    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/png'),
    );
    const arr = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (const byte of arr) bin += String.fromCharCode(byte);
    return btoa(bin);
  });
  return Buffer.from(b64, 'base64');
}

test.describe('Background Remover E2E', () => {
  test('handles model fetch failures gracefully without crashing', async ({ page }) => {
    await page.route('**/Xenova/modnet/**', (route) => route.abort('failed'));
    await page.goto('/#tool=background-remover');
    await expect(
      page.getByRole('heading', { name: 'Background Remover', exact: true }),
    ).toBeVisible();

    const imgBuf = await buildSubjectPngBuffer(page);
    await page.locator('#bg-remover-input').setInputFiles({
      name: 'product.png',
      mimeType: 'image/png',
      buffer: imgBuf,
    });
    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 20000 });
  });

  test('validates inputs, runs real MODNet segmentation, supports solid background color, and verifies transparent PNG download', { tag: '@live-cdn' }, async ({
    page,
  }, testInfo) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=background-remover');
    await expect(
      page.getByRole('heading', { name: 'Background Remover', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a PNG, JPEG, or WebP image first.',
    );

    const input = page.locator('#bg-remover-input');
    await input.setInputFiles({
      name: 'bad.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not-an-image'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'Unsupported or corrupted image file',
    );

    const subjectPng = await buildSubjectPngBuffer(page);
    await input.setInputFiles({
      name: 'portrait.png',
      mimeType: 'image/png',
      buffer: subjectPng,
    });
    await expect(page.getByTestId('bg-source-meta')).toContainText('240 × 240 px');

    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByTestId('bg-output-summary')).toContainText(
      'portrait-no-bg.png • 240 × 240 px',
      { timeout: 90000 },
    );

    // Download transparent PNG and verify corner pixel alpha < subject center pixel alpha
    const pngPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Image', exact: true }).click();
    const pngDl = await pngPromise;
    expect(pngDl.suggestedFilename()).toBe('portrait-no-bg.png');
    const pngPath = await pngDl.path();
    expect(pngPath).toBeTruthy();

    if (pngPath) {
      const bytes = await readFile(pngPath);
      expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      const inspection = await page.evaluate(async (b64) => {
        const res = await fetch(`data:image/png;base64,${b64}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Failed to load output PNG'));
          img.src = url;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const cornerAlpha = ctx.getImageData(4, 4, 1, 1).data[3];
        const centerAlpha = ctx.getImageData(120, 160, 1, 1).data[3];
        URL.revokeObjectURL(url);
        return { w: img.naturalWidth, h: img.naturalHeight, cornerAlpha, centerAlpha };
      }, bytes.toString('base64'));

      expect(inspection.w).toBe(240);
      expect(inspection.h).toBe(240);
      expect(inspection.cornerAlpha).toBeLessThan(100);
      expect(inspection.centerAlpha).toBeGreaterThan(150);
    }

    // Switch to solid White background and verify opaque corner pixel
    await page.getByRole('button', { name: 'White' }).click();
    const solidPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Image', exact: true }).click();
    const solidDl = await solidPromise;
    const solidPath = await solidDl.path();
    if (solidPath) {
      const solidBytes = await readFile(solidPath);
      const cornerAlpha = await page.evaluate(async (b64) => {
        const res = await fetch(`data:image/png;base64,${b64}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.src = url;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const alpha = ctx.getImageData(4, 4, 1, 1).data[3];
        URL.revokeObjectURL(url);
        return alpha;
      }, solidBytes.toString('base64'));
      expect(cornerAlpha).toBe(255);
    }

    // Verify versioned browser Cache Storage holds MODNet model & repeat run works from cache without network fetch
    const hasCachedModel = await page.evaluate(async () => {
      const cache = await caches.open('toolspear-model-assets-v2');
      const keys = await cache.keys();
      return keys.some((req) => req.url.includes('model_quantized.onnx') && req.url.includes('tl_v='));
    });
    expect(hasCachedModel).toBe(true);

    let modnetNetworkHitCount = 0;
    await page.route('**/Xenova/modnet/**', (route) => {
      modnetNetworkHitCount++;
      return route.abort('failed');
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await page.locator('#bg-remover-input').setInputFiles({
      name: 'repeat.png',
      mimeType: 'image/png',
      buffer: subjectPng,
    });
    await expect(page.getByTestId('bg-source-meta')).toContainText('240 × 240 px');
    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByTestId('bg-output-summary')).toContainText('repeat-no-bg.png', {
      timeout: 30000,
    });
    expect(modnetNetworkHitCount).toBe(0);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
