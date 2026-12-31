import { expect, test, type Page } from '@playwright/test';

function attachDiagnostics(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
  });

  return {
    assertClean: () => {
      expect(consoleErrors, 'Console errors detected').toEqual([]);
      expect(pageErrors, 'Uncaught page errors detected').toEqual([]);
      expect(failedRequests, 'Failed network requests detected').toEqual([]);
    },
  };
}

test.describe('Percentage Calculator & Platform Navigation', () => {
  test('navigates via search, calculates, copies, resets, and handles errors without console/network issues', async ({
    page,
    context,
  }, testInfo) => {
    const diag = attachDiagnostics(page);

    if (testInfo.project.name === 'chromium-desktop') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ToolSpear Platform', exact: true })).toBeVisible();

    // Verify theme toggle works
    const themeBtn = page.getByRole('button', { name: /switch to dark theme/i });
    await themeBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: /switch to light theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Verify search works
    const searchInput = page.getByLabel('Search tools');
    await searchInput.fill('percent');
    await expect(page.getByRole('link', { name: /Percentage Calculator/i }).first()).toBeVisible();
    await searchInput.fill('nonexistent-xyz');
    await expect(page.getByText(/No operations or tools matched/i)).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();

    // Open tool from directory card
    await page.locator('.tool-card', { hasText: 'Percentage Calculator' }).click();
    await expect(page.getByRole('heading', { name: 'Percentage Calculator', exact: true })).toBeVisible();

    // Invalid empty submit
    await page.getByRole('button', { name: 'Calculate' }).click();
    await expect(page.getByRole('alert')).toContainText('Percentage (%) is required.');

    // Normal calculation: 15% of 200 = 30
    await page.getByLabel('Percentage (%)').fill('15');
    await page.getByLabel('Base value (Y)').fill('200');
    await page.getByRole('button', { name: 'Calculate' }).click();
    await expect(page.getByTestId('percentage-result-value')).toHaveText('30');

    // Copy result button feedback & clipboard content
    await page.getByRole('button', { name: 'Copy Result' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    if (testInfo.project.name === 'chromium-desktop') {
      const clipboardValue = await page.evaluate(() => navigator.clipboard.readText());
      expect(clipboardValue).toBe('30');
    }

    // Reset button clears inputs and result
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByLabel('Percentage (%)')).toHaveValue('');
    await expect(page.getByLabel('Base value (Y)')).toHaveValue('');
    await expect(page.getByTestId('percentage-result-value')).toHaveCount(0);

    // Division by zero validation in % Change mode
    await page.getByRole('tab', { name: '% Change' }).click();
    await page.getByLabel('Initial value').fill('0');
    await page.getByLabel('Final value').fill('100');
    await page.getByRole('button', { name: 'Calculate' }).click();
    await expect(page.getByRole('alert')).toContainText('Initial value cannot be zero.');

    // Mobile drawer & overflow check
    if (testInfo.project.name === 'chromium-mobile') {
      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);

      const menuBtn = page.getByRole('button', { name: /open navigation menu/i });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();
      const sidebarAllTools = page.locator('aside').getByRole('link', { name: /All Workspaces/i });
      await expect(sidebarAllTools).toBeVisible();
      await sidebarAllTools.click();
      await expect(page.getByRole('heading', { name: 'ToolSpear Platform', exact: true })).toBeVisible();
    }

    diag.assertClean();
  });
});
