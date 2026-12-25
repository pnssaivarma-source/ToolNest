import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { expect, test } from '@playwright/test';

test.describe('Resume Builder E2E', () => {
  test('validates required fields, supports multi-page overflow, template switch, section reorder, and PDF export', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/#tool=resume-builder');
    await expect(
      page.getByRole('heading', { name: 'Resume Builder', exact: true }),
    ).toBeVisible();

    // Missing required fields
    await page.getByRole('button', { name: 'Export Resume PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('Full Name is required');

    // Load sample and add many work experience items to force multi-page PDF
    await page.getByRole('button', { name: 'Load Sample Resume' }).click();
    await expect(page.getByTestId('resume-live-preview')).toContainText('Jordan Taylor');

    await page.getByRole('button', { name: 'Move Skills up' }).click();
    await page.getByLabel('ATS Resume Template').selectOption('modern-accent');

    for (let i = 0; i < 8; i++) {
      await page.getByRole('button', { name: 'Add Experience' }).click();
      const idx = i + 2;
      await page.getByLabel(`Experience ${idx} Role`).fill(`Lead Engineer ${idx}`);
      await page.getByLabel(`Experience ${idx} Company`).fill(`Global Tech ${idx}`);
      await page
        .getByLabel(`Experience ${idx} Description`)
        .fill(
          'Led cross-functional product engineering teams, shipped resilient client-side workflows, improved test coverage, and reduced page load latency across desktop and mobile.',
        );
    }

    await page.getByRole('button', { name: 'Export Resume PDF' }).click();
    await expect(page.getByTestId('resume-output-summary')).toContainText(
      'jordan-taylor-resume.pdf',
    );

    const dlPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download Resume PDF' }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('jordan-taylor-resume.pdf');
    const path = await dl.path();
    expect(path).toBeTruthy();
    if (path) {
      const bytes = await readFile(path);
      const parsed = await PDFDocument.load(bytes);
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
