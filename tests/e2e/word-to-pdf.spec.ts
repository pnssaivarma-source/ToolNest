import { readFile } from 'node:fs/promises';
import {
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

const PNG_2X2_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGO4o6Z2R02NAUIBACNGBKHo5yw4AAAAAElFTkSuQmCC';

async function buildRichDocxBuffer(): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: 'Quarterly Engineering Report', bold: true })],
    }),
    new Paragraph({
      children: [
        new TextRun('Summary with '),
        new TextRun({ text: 'bold text', bold: true }),
        new TextRun(' and '),
        new TextRun({ text: 'italic emphasis.', italics: true }),
      ],
    }),
    new Paragraph({
      children: [
        new ImageRun({
          type: 'png',
          data: Buffer.from(PNG_2X2_BASE64, 'base64'),
          transformation: { width: 40, height: 40 },
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph('Module')] }),
            new TableCell({ children: [new Paragraph('Status')] }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph('Word to PDF')] }),
            new TableCell({ children: [new Paragraph('Verified')] }),
          ],
        }),
      ],
    }),
  ];

  for (let i = 0; i < 60; i++) {
    children.push(
      new Paragraph({
        children: [
          new TextRun(
            `Line item ${i + 1}: Client-side document rendering produces multi-page vector PDF output cleanly.`,
          ),
        ],
      }),
    );
  }

  const doc = new Document({ sections: [{ children }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

test.describe('Word to PDF E2E', () => {
  test('validates invalid inputs, converts rich multi-page DOCX with table and image to PDF, previews, and verifies output PDF', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=word-to-pdf');
    await expect(page.getByRole('heading', { name: 'Word to PDF', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Convert Word to PDF' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a valid .docx Word document first.',
    );

    const input = page.locator('#word-to-pdf-input');
    await input.setInputFiles({
      name: 'bad.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('not-a-docx'),
    });
    await expect(page.getByRole('alert')).toContainText('missing ZIP/OOXML signature');

    const richDocx = await buildRichDocxBuffer();
    await input.setInputFiles({
      name: 'engineering-report.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: richDocx,
    });
    await expect(page.getByTestId('w2p-source-meta')).toContainText('content block(s) detected');

    await page.getByRole('button', { name: 'Convert Word to PDF' }).click();
    await expect(page.getByTestId('w2p-output-summary')).toContainText(
      'engineering-report.pdf',
    );
    await expect(page.locator('.thumb-img')).toHaveCount(2);

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const download = await dlPromise;
    expect(download.suggestedFilename()).toBe('engineering-report.pdf');
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const pdfBytes = await readFile(path);
      const parsed = await PDFDocument.load(pdfBytes);
      expect(parsed.getPageCount()).toBeGreaterThanOrEqual(2);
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
