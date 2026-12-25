import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { expect, test } from '@playwright/test';

async function buildStructuredTextPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const p1 = doc.addPage([595, 842]);
  p1.drawText('Project Proposal', { x: 50, y: 780, size: 22, font: bold });
  p1.drawText('This document outlines deliverables and pricing.', {
    x: 50,
    y: 740,
    size: 12,
    font,
  });
  // Table columns
  p1.drawText('Service', { x: 50, y: 690, size: 11, font: bold });
  p1.drawText('Cost', { x: 280, y: 690, size: 11, font: bold });
  p1.drawText('Design', { x: 50, y: 670, size: 11, font });
  p1.drawText('$500', { x: 280, y: 670, size: 11, font });

  const p2 = doc.addPage([595, 842]);
  p2.drawText('Second Page Details', { x: 50, y: 780, size: 18, font: bold });
  p2.drawText('Timeline spans four weeks.', { x: 50, y: 745, size: 12, font });

  return Buffer.from(await doc.save());
}

async function buildBlankImageOnlyPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage([300, 300]);
  return Buffer.from(await doc.save());
}

test.describe('PDF to Word E2E', () => {
  test('validates errors, converts multi-page PDF with table to DOCX, detects scanned PDF, and verifies reopened DOCX', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=pdf-to-word');
    await expect(page.getByRole('heading', { name: 'PDF to Word', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Convert PDF to DOCX' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Please upload a valid PDF document first.',
    );

    const input = page.locator('#pdf-to-word-input');
    await input.setInputFiles({
      name: 'bad.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('corrupt'),
    });
    await expect(page.getByRole('alert')).toContainText('missing %PDF- signature');

    // Multi-page text PDF with table
    await input.setInputFiles({
      name: 'proposal.pdf',
      mimeType: 'application/pdf',
      buffer: await buildStructuredTextPdf(),
    });
    await expect(page.getByTestId('p2w-source-meta')).toContainText('2 page(s)');

    await page.getByRole('button', { name: 'Convert PDF to DOCX' }).click();
    await expect(page.getByTestId('p2w-output-summary')).toContainText(
      'proposal.docx • 2 page(s)',
    );
    await expect(page.getByTestId('p2w-preview')).toContainText('Project Proposal');
    await expect(page.getByTestId('p2w-preview')).toContainText('Second Page Details');

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download DOCX' }).click();
    const download = await dlPromise;
    expect(download.suggestedFilename()).toBe('proposal.docx');
    const path = await download.path();
    expect(path).toBeTruthy();
    if (path) {
      const bytes = await readFile(path);
      const zip = await JSZip.loadAsync(bytes);
      expect(zip.file('word/document.xml')).toBeTruthy();
      const parsed = await mammoth.extractRawText({ buffer: bytes });
      expect(parsed.value).toContain('Project Proposal');
      expect(parsed.value).toContain('$500');
      expect(parsed.value).toContain('Second Page Details');
    }

    // Scanned / image-only PDF offers OCR fallback
    await input.setInputFiles({
      name: 'scanned.pdf',
      mimeType: 'application/pdf',
      buffer: await buildBlankImageOnlyPdf(),
    });
    await page.getByRole('button', { name: 'Convert PDF to DOCX' }).click();
    await expect(page.getByTestId('p2w-scanned-notice')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run OCR & Convert to Word' })).toBeVisible();

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
