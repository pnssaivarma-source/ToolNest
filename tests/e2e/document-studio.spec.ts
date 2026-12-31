import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

test.describe('Document Studio Operations E2E', () => {
  test('verifies certificate generator, document comparison, meeting minutes (DOCX/PDF), document statistics, and markdown to HTML', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Certificate Generator -> Validate empty reset + export verified landscape PDF
    await page.goto('/#tool=document-studio&op=certificate-generator');
    await expect(page.getByRole('heading', { name: 'Certificate Generator', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.getByRole('button', { name: 'Download Certificate PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('Recipient Name is required.');

    await page.getByRole('button', { name: 'Load Sample' }).click();
    await page.getByLabel('Recipient Name *').fill('Priya Nair');
    await expect(page.getByTestId('certificate-preview')).toContainText('Priya Nair');
    const certDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Certificate PDF' }).click();
    const certDoc = await PDFDocument.load(
      await readFile((await (await certDlPromise).path())!),
    );
    expect(certDoc.getPageCount()).toBe(1);
    expect(certDoc.getPage(0).getWidth()).toBeGreaterThan(certDoc.getPage(0).getHeight());

    // 2. Document Comparison
    await page.goto('/#tool=document-studio&op=document-comparison');
    await page.getByLabel('Original Document (A)').fill('alpha\nbeta');
    await page.getByLabel('Revised Document (B)').fill('alpha\ngamma\ndelta');
    await expect(page.getByTestId('doc-diff-output')).toContainText('Added Lines: +2');
    await expect(page.getByTestId('doc-diff-output')).toContainText('Removed Lines: -1');

    // 3. Meeting Minutes Maker -> DOCX + PDF verification
    await page.goto('/#tool=document-studio&op=meeting-minutes');
    await page.getByLabel('Meeting Title *').fill('Platform Launch Readiness');
    await expect(page.getByTestId('meeting-minutes-preview')).toContainText('Platform Launch Readiness');

    const docxDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download DOCX' }).click();
    const docxBytes = await readFile((await (await docxDlPromise).path())!);
    const zip = await JSZip.loadAsync(docxBytes);
    expect(zip.file('word/document.xml')).toBeTruthy();

    const pdfDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).click();
    const minutesDoc = await PDFDocument.load(await readFile((await (await pdfDlPromise).path())!));
    expect(minutesDoc.getPageCount()).toBe(1);

    // 4. Document Statistics
    await page.goto('/#tool=document-studio&op=document-statistics');
    await page.getByLabel('Document Text').fill('Hello world. ToolSpear counts words accurately.');
    await expect(page.getByTestId('doc-stats-report')).toContainText('Words: 6');
    await expect(page.getByTestId('doc-stats-report')).toContainText('Sentences: 2');

    // 5. Markdown to HTML
    await page.goto('/#tool=document-studio&op=markdown-to-html');
    await page.getByLabel('Markdown Source').fill('# Release Notes\n\n- **Ready** for launch');
    await expect(page.getByTestId('md-html-preview')).toContainText('Release Notes');
    const htmlDlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Standalone HTML' }).click();
    const htmlText = await readFile((await (await htmlDlPromise).path())!, 'utf8');
    expect(htmlText).toContain('<h1>Release Notes</h1>');
    expect(htmlText).toContain('<strong>Ready</strong>');

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
