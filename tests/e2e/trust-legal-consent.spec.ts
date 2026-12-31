import { expect, test } from '@playwright/test';

const TRUST_ROUTES = [
  { path: '/about', heading: 'About ToolSpear', titlePart: 'About ToolSpear' },
  { path: '/contact', heading: 'Contact ToolSpear', titlePart: 'Contact ToolSpear' },
  { path: '/privacy-policy', heading: 'Privacy Policy', titlePart: 'Privacy Policy' },
  { path: '/terms', heading: 'Terms and Conditions', titlePart: 'Terms and Conditions' },
  { path: '/cookie-policy', heading: 'Cookie Policy', titlePart: 'Cookie Policy' },
];

test.describe('Phase 2 Trust Pages, Footer & Cookie Consent E2E', () => {
  test('verifies 5 legal/info routes, prerendered HTML, footer links, cookie banner choices, script gating & accessibility', async ({
    page,
    request,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    const hydrationErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error') consoleErrors.push(text);
      if (/hydrat|did not match|didn't match/i.test(text)) hydrationErrors.push(text);
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Check raw prerendered HTML for all 5 trust & legal routes before JS runs
    for (const route of TRUST_ROUTES) {
      const res = await request.get(route.path);
      expect(res.status()).toBe(200);
      const rawHtml = await res.text();
      expect(rawHtml).toContain(`data-prerender-path="${route.path}"`);
      expect(rawHtml).toContain(route.heading);
      expect(rawHtml).toContain(route.titlePart);
      expect(rawHtml).toContain('<meta name="description"');
      expect(rawHtml).toContain('<meta property="og:title"');
    }

    // 2. First visit on '/' shows Cookie Consent Banner and Footer without horizontal overflow
    await page.goto('/');
    const banner = page.getByTestId('cookie-consent-banner');
    await expect(banner).toBeVisible();
    await expect(page.getByTestId('consent-accept-btn')).toBeVisible();
    await expect(page.getByTestId('consent-reject-btn')).toBeVisible();
    await expect(page.getByTestId('consent-customize-btn')).toBeVisible();

    // Banner must render as a bottom overlay without covering topbar, H1, or hero search
    const topbarBox = await page.locator('.topbar').boundingBox();
    const h1Box = await page.getByRole('heading', { name: 'ToolSpear Platform', exact: true }).boundingBox();
    const searchBox = await page.getByPlaceholder('Find a tool or operation (e.g. compress image, merge PDF, JSON to CSV)...').boundingBox();
    const bannerBox = await banner.boundingBox();
    expect(topbarBox && h1Box && searchBox && bannerBox).toBeTruthy();
    expect(bannerBox!.y).toBeGreaterThanOrEqual(topbarBox!.y + topbarBox!.height);
    expect(bannerBox!.y).toBeGreaterThanOrEqual(h1Box!.y + h1Box!.height);
    expect(bannerBox!.y).toBeGreaterThanOrEqual(searchBox!.y + searchBox!.height);

    // Optional categories blocked prior to consent
    const preConsentState = await page.evaluate(() => window.__toolspearConsentState);
    expect(preConsentState?.analytics).toBe(false);
    expect(preConsentState?.advertising).toBe(false);

    // 3. Customize Preferences -> close with X without saving MUST NOT grant consent
    await page.getByTestId('consent-customize-btn').click();
    const dialog = page.getByTestId('cookie-preferences-dialog');
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('consent-toggle-essential')).toBeDisabled();
    await expect(page.getByTestId('consent-toggle-essential')).toBeChecked();
    await expect(page.getByTestId('consent-toggle-analytics')).not.toBeChecked();
    await expect(page.getByTestId('consent-toggle-advertising')).not.toBeChecked();

    await page.getByTestId('consent-modal-close-btn').click();
    await expect(dialog).toBeHidden();
    await expect(banner).toBeVisible();
    const rawStoredAfterClose = await page.evaluate(() =>
      window.localStorage.getItem('toolspear-consent-v1'),
    );
    expect(rawStoredAfterClose).toBeNull();

    // 4. Reject Optional persists choice across reload and keeps optional categories disabled
    await page.getByTestId('consent-reject-btn').click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(banner).toBeHidden();
    const afterReject = await page.evaluate(() => ({
      stored: JSON.parse(window.localStorage.getItem('toolspear-consent-v1') || '{}'),
      runtime: window.__toolspearConsentState,
    }));
    expect(afterReject.stored.status).toBe('rejected_optional');
    expect(afterReject.stored.preferences.analytics).toBe(false);
    expect(afterReject.stored.preferences.advertising).toBe(false);
    expect(afterReject.runtime?.analytics).toBe(false);

    // 5. Re-open Customize via Footer "Cookie Settings", enable Analytics only, save & verify persistence
    const footer = page.getByTestId('site-footer');
    await expect(footer).toBeVisible();
    await page.getByTestId('footer-cookie-settings-btn').click();
    await expect(dialog).toBeVisible();

    // Verify Escape closes modal cleanly via keyboard
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Re-open with keyboard focus & toggle analytics
    await page.getByTestId('footer-cookie-settings-btn').focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.getByTestId('consent-toggle-analytics').check();
    await page.getByTestId('consent-modal-save-btn').click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    const afterCustom = await page.evaluate(() => ({
      stored: JSON.parse(window.localStorage.getItem('toolspear-consent-v1') || '{}'),
      runtime: window.__toolspearConsentState,
    }));
    expect(afterCustom.stored.status).toBe('custom');
    expect(afterCustom.stored.preferences.analytics).toBe(true);
    expect(afterCustom.stored.preferences.advertising).toBe(false);
    expect(afterCustom.runtime?.analytics).toBe(true);
    expect(afterCustom.runtime?.advertising).toBe(false);

    // 6. Accept All via Footer -> Cookie Settings
    await page.getByTestId('footer-cookie-settings-btn').click();
    await page.getByTestId('consent-modal-accept-btn').click();
    const afterAccept = await page.evaluate(() => window.__toolspearConsentState);
    expect(afterAccept?.status).toBe('accepted_all');
    expect(afterAccept?.analytics).toBe(true);
    expect(afterAccept?.advertising).toBe(true);

    // 7. Navigate through all Footer links & direct URL refresh on every Trust/Legal route
    await footer.getByRole('link', { name: 'About Us' }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole('heading', { name: 'About ToolSpear', exact: true })).toBeVisible();

    await footer.getByRole('link', { name: 'Contact Us' }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect(page.getByRole('heading', { name: 'Contact ToolSpear', exact: true })).toBeVisible();
    await expect(page.getByTestId('contact-config-notice')).toBeVisible();

    await footer.getByRole('link', { name: 'Privacy Policy' }).click();
    await expect(page).toHaveURL(/\/privacy-policy$/);
    await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('huggingface.co');

    await footer.getByRole('link', { name: 'Terms and Conditions' }).click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(
      page.getByRole('heading', { name: 'Terms and Conditions', exact: true }),
    ).toBeVisible();

    await footer.getByRole('link', { name: 'Cookie Policy' }).click();
    await expect(page).toHaveURL(/\/cookie-policy$/);
    await expect(page.getByRole('heading', { name: 'Cookie Policy', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Cookie Policy', exact: true })).toBeVisible();

    // Check copyright year dynamically matches current year
    await expect(footer).toContainText(String(new Date().getFullYear()));

    if (testInfo.project.name === 'chromium-mobile') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(hydrationErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
