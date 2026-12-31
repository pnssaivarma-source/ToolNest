import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test, type Page } from '@playwright/test';

async function buildValidPngBuffer(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 120;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 120, 120);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TEST', 20, 65);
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

test.describe('Phase 3 Reliability, Security Headers, Lazy Loading & Unicode PDF E2E', () => {
  test('verifies strict security headers, clean homepage lazy-loading, Unicode PDF glyphs, and external failure retry UX', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Verify production Security Headers served on routes
    const homeRes = await request.get('/');
    expect(homeRes.status()).toBe(200);
    const headers = homeRes.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    const csp = headers['content-security-policy'] || '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).toContain('https://huggingface.co');
    expect(csp).toContain('https://*.hf.co');
    expect(csp).toContain('https://cdn.jsdelivr.net');
    expect(csp).not.toContain('https://*.r2.dev');
    expect(csp).not.toContain('https://*.huggingface.co');
    expect(headers['strict-transport-security']).toBeUndefined();
    expect(csp).not.toContain('googlesyndication');
    expect(csp).not.toContain('doubleclick');

    // 2. Verify homepage does NOT eagerly fetch heavy OCR, ONNX, HEIC, or PDF.js bundles
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ToolSpear Platform', exact: true })).toBeVisible();
    const loadedUrls = await page.evaluate(() =>
      performance.getEntriesByType('resource').map((r) => r.name),
    );
    const heavyOnHome = loadedUrls.filter((u) =>
      /vendor-(onnx|tesseract|pdfjs|heic|qpdf|fontkit|pdf-lib)|\.wasm|\.ttf/i.test(u),
    );
    expect(heavyOnHome).toEqual([]);

    const validPngBuffer = await buildValidPngBuffer(page);

    // 3. Verify real Unicode PDF generation in browser (Rupee, Euro, Hindi, Telugu)
    await page.goto('/invoice-generator');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByRole('heading', { name: 'Invoice Generator', exact: true })).toBeVisible();
    await page.getByLabel('Business Name *').fill('ToolSpear International');
    await page.getByLabel('Customer Name *').fill('Priya & Klaus');
    await page.getByLabel('Invoice Number *').fill('INV-UNI-01');
    await page.getByLabel('Currency').selectOption('INR');
    await page
      .locator('#inv-item-desc-0')
      .fill('Invoice Amount: ₹15,500 | Hindi: नमस्ते | Telugu: నమస్కారం | Euro: €250');
    await page.locator('#inv-item-qty-0').fill('1');
    await page.locator('#inv-item-price-0').fill('15500');

    await page.getByRole('button', { name: 'Generate Invoice PDF' }).click();
    await expect(page.getByTestId('inv-output-summary')).toContainText('inv-uni-01.pdf');

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Invoice PDF' }).click();
    const dl = await dlPromise;
    const savedPath = await dl.path();
    expect(savedPath).toBeTruthy();

    const pdfBytes = new Uint8Array(await readFile(savedPath!));
    const pdfTask = getDocument({ data: pdfBytes });
    const pdfDoc = await pdfTask.promise;
    const p1 = await pdfDoc.getPage(1);
    const content = await p1.getTextContent();
    const extracted = content.items.map((i) => ('str' in i ? i.str : '')).join(' ');
    await pdfTask.destroy();

    expect(extracted).toContain('₹15,500');
    expect(extracted).toContain('€250');
    expect(extracted).toContain('नमस');
    expect(extracted).toContain('నమస');
    expect(extracted).not.toContain('???');

    // 4. Verify Background Remover network failure -> understandable error + Retry button + no fake download
    await page.route('**/Xenova/modnet/**', (route) => route.abort('failed'));
    await page.goto('/background-remover');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByRole('heading', { name: 'Background Remover', exact: true })).toBeVisible();
    await page.locator('#bg-remover-input').setInputFiles({
      name: 'subject.png',
      mimeType: 'image/png',
      buffer: validPngBuffer,
    });
    await expect(page.getByTestId('bg-source-meta')).toBeVisible();
    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Hugging Face CDN', { timeout: 15000 });
    await expect(page.getByTestId('bg-retry-btn')).toBeVisible();
    await expect(page.getByTestId('bg-output-summary')).toHaveCount(0);

    // 5. Verify OCR language download failure -> understandable message + Retry button
    await page.route('**/*traineddata*', (route) => route.abort('failed'));
    await page.goto('/pdf-ocr');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByRole('heading', { name: 'PDF OCR', exact: true })).toBeVisible();
    await page.locator('#ocr-file-input').setInputFiles({
      name: 'scan.png',
      mimeType: 'image/png',
      buffer: validPngBuffer,
    });
    await expect(page.getByTestId('ocr-source-meta')).toBeVisible();
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByRole('alert')).toContainText('Unable to load OCR language model', {
      timeout: 20000,
    });
    await expect(page.getByTestId('ocr-retry-btn')).toBeVisible();

    expect(pageErrors).toEqual([]);
    // Ignore expected aborted network console errors from test route intercepts above across Chromium/Firefox/WebKit
    const unexpectedErrors = consoleErrors.filter(
      (msg) =>
        !/ERR_FAILED|Failed to fetch|net::ERR_|NS_ERROR|Load failed|NetworkError|Failed to load resource|Cross-Origin Request Blocked/i.test(
          msg,
        ),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('rejects tampered ONNX and OCR payloads with SHA-256 integrity verification errors', async ({
    page,
  }) => {
    await page.route('**/Xenova/modnet/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        body: Buffer.alloc(120_000, 0x2a),
      }),
    );

    await page.goto('/background-remover');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    const validPngBuffer = await buildValidPngBuffer(page);
    await page.locator('#bg-remover-input').setInputFiles({
      name: 'tamper-check.png',
      mimeType: 'image/png',
      buffer: validPngBuffer,
    });
    await page.getByRole('button', { name: 'Remove Background', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('SHA-256 integrity verification', {
      timeout: 15000,
    });
    await expect(page.getByTestId('bg-output-summary')).toHaveCount(0);

    await page.route('**/*traineddata*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/gzip',
        body: Buffer.alloc(4096, 0x11),
      }),
    );

    await page.goto('/pdf-ocr');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await page.locator('#ocr-file-input').setInputFiles({
      name: 'tamper-ocr.png',
      mimeType: 'image/png',
      buffer: validPngBuffer,
    });
    await page.getByRole('button', { name: 'Extract Text (OCR)' }).click();
    await expect(page.getByRole('alert')).toContainText('SHA-256 integrity verification', {
      timeout: 15000,
    });
  });
});
