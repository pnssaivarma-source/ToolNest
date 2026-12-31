import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('JSON & CSV Converter E2E', () => {
  test('formats JSON, converts JSON to CSV, downloads valid CSV, and validates errors', async ({
    page,
    context,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    if (testInfo.project.name === 'chromium-desktop') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }

    await page.goto('/#tool=json-csv-converter');
    await expect(page.getByRole('heading', { name: 'JSON & CSV Converter', exact: true })).toBeVisible();

    // Empty input error
    await page.getByRole('button', { name: 'Format JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('JSON input is required.');

    // Malformed JSON error
    const inputArea = page.getByLabel('JSON Input');
    await inputArea.fill('{"broken": }');
    await page.getByRole('button', { name: 'Format JSON' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid JSON:');

    // Valid JSON -> CSV conversion and download
    await inputArea.fill('[{"name":"Alice, Jr.","city":"Zürich"},{"name":"Bob","city":"Tokyo"}]');
    await page.getByRole('tab', { name: 'JSON to CSV' }).click();
    await page.getByRole('button', { name: 'Convert', exact: true }).click();

    const csvOutput = page.getByLabel('Output (CSV)');
    await expect(csvOutput).toHaveValue('name,city\n"Alice, Jr.",Zürich\nBob,Tokyo');

    // Copy output
    await page.getByRole('button', { name: 'Copy Output' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();

    // Download output & verify real downloaded file content
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('toolspear-output.csv');
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const content = await readFile(downloadedPath, 'utf8');
      expect(content).toBe('name,city\n"Alice, Jr.",Zürich\nBob,Tokyo');
    }

    // CSV -> JSON conversion
    await page.getByRole('tab', { name: 'CSV to JSON' }).click();
    await page.getByLabel('CSV Input').fill('id,active\n1,true');
    await page.getByLabel('Infer numbers and booleans').check();
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect(page.getByLabel('Output (JSON)')).toHaveValue(
      '[\n  {\n    "id": 1,\n    "active": true\n  }\n]',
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
