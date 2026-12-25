import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, test } from '@playwright/test';

const PNG_2X2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

async function buildSamplePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]);
  p1.drawText('Service Agreement - Page 1', { x: 50, y: 760, size: 16, font });
  const p2 = doc.addPage([595, 842]);
  p2.drawText('Signature Block - Page 2', { x: 50, y: 760, size: 16, font });
  return Buffer.from(await doc.save());
}

test.describe('Digital Signature Creator E2E', () => {
  test('draws, types, uploads signature image, positions on PDF page, and verifies exported signed PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=digital-signature');
    await expect(
      page.getByRole('heading', { name: 'PDF Signature', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('note')).toContainText(
      'not automatically legally certified digital signatures',
    );

    // 1. Draw signature with pointer/mouse
    const pad = page.getByTestId('sig-draw-canvas');
    await pad.scrollIntoViewIfNeeded();
    const padBox = await pad.boundingBox();
    expect(padBox).toBeTruthy();
    if (padBox) {
      await page.mouse.move(padBox.x + 30, padBox.y + 80);
      await page.mouse.down();
      await page.mouse.move(padBox.x + 180, padBox.y + 50, { steps: 5 });
      await page.mouse.move(padBox.x + 260, padBox.y + 95, { steps: 5 });
      await page.mouse.up();
    }
    await expect(page.getByTestId('sig-preview-img')).toBeVisible();

    // 2. Test Upload signature image tab
    await page.getByRole('tab', { name: 'Upload Image' }).click();
    await page.locator('#sig-image-upload-input').setInputFiles({
      name: 'sig.png',
      mimeType: 'image/png',
      buffer: Buffer.from(PNG_2X2_BASE64, 'base64'),
    });
    await expect(page.getByTestId('sig-preview-img')).toBeVisible();

    // 3. Test Type signature tab
    await page.getByRole('tab', { name: 'Type Signature' }).click();
    await page.getByLabel('Full Name or Initials').fill('Jordan Lee');
    await page.getByRole('button', { name: 'Generate Typed Signature' }).click();
    await expect(page.getByTestId('sig-preview-img')).toBeVisible();

    // Upload 2-page PDF
    const samplePdf = await buildSamplePdf();
    await page.locator('#sig-pdf-upload-input').setInputFiles({
      name: 'agreement.pdf',
      mimeType: 'application/pdf',
      buffer: samplePdf,
    });

    await expect(page.getByTestId('sig-placement-stage')).toBeVisible();
    await page.getByLabel('Target Page').selectOption('2');

    // Drag signature box to reposition
    const sigBox = page.getByTestId('sig-placement-box');
    await sigBox.scrollIntoViewIfNeeded();
    const boxRect = await sigBox.boundingBox();
    expect(boxRect).toBeTruthy();
    if (boxRect) {
      await page.mouse.move(
        boxRect.x + boxRect.width / 2,
        boxRect.y + boxRect.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        boxRect.x + boxRect.width / 2 - 40,
        boxRect.y + boxRect.height / 2 - 30,
        { steps: 4 },
      );
      await page.mouse.up();
    }

    await page.getByRole('button', { name: 'Export Signed PDF' }).click();
    await expect(page.getByTestId('sig-output-summary')).toContainText(
      'agreement-signed.pdf • 2 page(s)',
    );

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Signed PDF' }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('agreement-signed.pdf');
    const path = await dl.path();
    expect(path).toBeTruthy();
    if (path) {
      const signedBytes = await readFile(path);
      expect(signedBytes.length).toBeGreaterThan(samplePdf.length);
      const parsed = await PDFDocument.load(signedBytes);
      expect(parsed.getPageCount()).toBe(2);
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
