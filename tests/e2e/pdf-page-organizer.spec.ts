import { readFile } from 'node:fs/promises';
import { PDFDocument, rgb } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildDistinctPagesPdf(sizes: [number, number][]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < sizes.length; i++) {
    const [w, h] = sizes[i];
    const page = doc.addPage([w, h]);
    page.drawRectangle({
      x: 10,
      y: 10,
      width: Math.max(10, w - 20),
      height: Math.max(10, h - 20),
      color: rgb(0.25, 0.35, 0.75),
    });
  }
  return Buffer.from(await doc.save());
}

test.describe('PDF Page Organizer E2E', () => {
  test('validates inputs, rotates, drag-and-drop reorders, deletes with confirmation, previews final order, and exports verified PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-page-organizer');
    await expect(
      page.getByRole('heading', { name: 'PDF Page Organizer', exact: true }),
    ).toBeVisible();

    // Empty export validation
    await page.getByRole('button', { name: 'Export Modified PDF' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a valid PDF file first.',
    );

    // Corrupted PDF rejected
    const input = page.locator('#pdf-organizer-input');
    await input.setInputFiles({
      name: 'bad.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('corrupted pdf payload'),
    });
    await expect(page.getByRole('alert')).toContainText('missing %PDF- signature');

    // Upload 3-page PDF with distinct dimensions: P1=[200,300], P2=[400,300], P3=[250,500]
    const pdfBuffer = await buildDistinctPagesPdf([
      [200, 300],
      [400, 300],
      [250, 500],
    ]);
    await input.setInputFiles({
      name: 'portfolio.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuffer,
    });

    await expect(page.getByTestId('organizer-source-meta')).toContainText(
      '3 of 3 page(s) remaining',
    );

    // Rotate Page 1 right (+90°)
    await page.getByRole('button', { name: 'Rotate page 1 right' }).click();
    await expect(page.getByTestId('rotation-badge-1')).toHaveText('90°');

    // Drag and drop Page 3 onto Page 1 slot -> order becomes P3, P1 (90°), P2
    await page
      .getByTestId('organizer-page-card-3')
      .dragTo(page.getByTestId('organizer-page-card-1'));
    await expect(page.getByTestId('organizer-order-summary')).toContainText(
      'P3 → P1 (90°) → P2',
    );

    // Select Page 2 and trigger delete confirmation, then cancel first
    await page.getByRole('checkbox', { name: 'Select original page 2' }).check();
    await page.getByRole('button', { name: 'Delete Selected (1)' }).click();
    await expect(page.getByRole('alertdialog')).toContainText(
      'Delete 1 selected page(s)? 2 page(s) will remain.',
    );
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('organizer-source-meta')).toContainText(
      '3 of 3 page(s) remaining',
    );

    // Delete Page 2 and confirm
    await page.getByRole('button', { name: 'Delete Selected (1)' }).click();
    await page.getByRole('button', { name: 'Confirm Delete' }).click();
    await expect(page.getByTestId('organizer-source-meta')).toContainText(
      '2 of 3 page(s) remaining',
    );

    // Guardrail: cannot delete all remaining pages
    await page.getByRole('button', { name: 'Select All' }).click();
    await page.getByRole('button', { name: 'Delete Selected (2)' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Cannot delete all pages. At least 1 page must remain',
    );
    await page.getByRole('button', { name: 'Clear Selection' }).click();

    // Preview final page order
    await page.getByRole('button', { name: 'Preview Final Order' }).click();
    await expect(page.getByTestId('final-order-preview')).toContainText(
      'Final 1 (Orig P3)',
    );
    await expect(page.getByTestId('final-order-preview')).toContainText(
      'Final 2 (Orig P1, 90°)',
    );

    // Export and reopen downloaded PDF to verify page count, order (dimensions), and rotation
    await page.getByRole('button', { name: 'Export Modified PDF' }).click();
    await expect(page.getByTestId('organizer-output-summary')).toContainText(
      'portfolio-organized.pdf • 2 page(s)',
    );

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Modified PDF' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('portfolio-organized.pdf');
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const exportedBytes = await readFile(path);
      const parsed = await PDFDocument.load(exportedBytes);
      expect(parsed.getPageCount()).toBe(2);
      expect(parsed.getPage(0).getSize()).toEqual({ width: 250, height: 500 });
      expect(parsed.getPage(0).getRotation().angle).toBe(0);
      expect(parsed.getPage(1).getSize()).toEqual({ width: 200, height: 300 });
      expect(parsed.getPage(1).getRotation().angle).toBe(90);
    }

    // Large PDF (20 pages) upload & export check
    const largeSizes = Array.from({ length: 20 }, () => [200, 260] as [number, number]);
    await input.setInputFiles({
      name: 'large-booklet.pdf',
      mimeType: 'application/pdf',
      buffer: await buildDistinctPagesPdf(largeSizes),
    });
    await expect(page.getByTestId('organizer-source-meta')).toContainText(
      '20 of 20 page(s) remaining',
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
