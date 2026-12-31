import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ACCESSIBILITY_ROUTES = [
  '/',
  '/image-studio',
  '/pdf-studio',
  '/document-studio',
  '/developer-data',
  '/calculators',
  '/image-converter',
  '/contact-sheet-generator',
  '/pdf-page-organizer',
  '/privacy-policy',
];

test.describe('Automated WCAG Accessibility Audit (axe-core)', () => {
  test('has zero critical or serious WCAG A/AA violations across key routes', async ({ page }) => {
    test.setTimeout(90000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Dismiss cookie consent once so fixed banner and footer landmarks are audited consistently
    await page.goto('/');
    await page.getByTestId('consent-reject-btn').click();

    const failures: Array<{ route: string; violations: string[] }> = [];

    for (const route of ACCESSIBILITY_ROUTES) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
      await page.waitForTimeout(750);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      if (blocking.length > 0) {
        failures.push({
          route,
          violations: blocking.map(
            (v) => `${v.id} (${v.impact}, ${v.nodes.length} node(s)): ${v.help}`,
          ),
        });
      }
    }

    expect(failures, JSON.stringify(failures, null, 2)).toEqual([]);

    // Also verify Dark Mode WCAG contrast across key routes
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('toolspear-theme', 'dark');
    });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const darkFailures: Array<{ route: string; violations: string[] }> = [];
    for (const route of ['/', '/image-studio', '/pdf-studio', '/document-studio', '/privacy-policy']) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.waitForTimeout(750);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      if (blocking.length > 0) {
        darkFailures.push({
          route,
          violations: blocking.map(
            (v) => `${v.id} (${v.impact}, ${v.nodes.length} node(s)): ${v.help}`,
          ),
        });
      }
    }

    expect(darkFailures, JSON.stringify(darkFailures, null, 2)).toEqual([]);
  });
});
