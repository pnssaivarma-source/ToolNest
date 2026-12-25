import { expect, test } from '@playwright/test';

test.describe('Unit Converter E2E', () => {
  test('converts length and temperature, swaps units, copies, resets, and validates bounds', async ({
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

    await page.goto('/#tool=unit-converter');
    await expect(page.getByRole('heading', { name: 'Unit Converter', exact: true })).toBeVisible();

    const convertBtn = page.getByRole('button', { name: 'Convert', exact: true });

    // Empty validation
    await convertBtn.click();
    await expect(page.getByRole('alert')).toContainText('Input value is required.');

    // Length conversion: 1 mile -> 1.609344 km
    await page.getByLabel('Value to Convert').fill('1');
    await page.getByLabel('From Unit').selectOption('mi');
    await page.getByLabel('To Unit').selectOption('km');
    await convertBtn.click();
    await expect(page.getByTestId('unit-result-value')).toHaveText('1.609344 km');

    // Copy result
    await page.getByRole('button', { name: 'Copy Result' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    if (testInfo.project.name === 'chromium-desktop') {
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toBe('1.609344 km');
    }

    // Swap units
    await page.getByRole('button', { name: 'Swap Units' }).click();
    await expect(page.getByTestId('unit-result-value')).toHaveText('0.62137119 mi');

    // Temperature & absolute zero boundary
    await page.getByRole('tab', { name: 'Temperature' }).click();
    await page.getByLabel('Value to Convert').fill('-300');
    await convertBtn.click();
    await expect(page.getByRole('alert')).toContainText(
      'Temperature cannot be below absolute zero (-273.15 °C).',
    );

    await page.getByLabel('Value to Convert').fill('100');
    await convertBtn.click();
    await expect(page.getByTestId('unit-result-value')).toHaveText('212 °F');

    // Reset
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByLabel('Value to Convert')).toHaveValue('');
    await expect(page.getByTestId('unit-result-value')).toHaveCount(0);

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
