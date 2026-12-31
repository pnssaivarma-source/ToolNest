import { expect, test } from '@playwright/test';

test.describe('Phase 4 Analytics, Consent, Ad Readiness & Pro Architecture E2E', () => {
  test('verifies consent-controlled analytics events, zero filename leakage, revocation wipe, safe ad containers, /pro, and hidden internal dashboard', async ({
    page,
    request,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Pre-consent: visiting tool & running download writes ZERO analytics telemetry
    await page.goto('/json-csv-converter');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(
      page.getByRole('heading', { name: 'JSON & CSV Converter', exact: true }),
    ).toBeVisible();

    await page
      .getByLabel('JSON Input')
      .fill('{"customer":"Secret Corp","taxId":"99-999"}');
    await page.getByRole('button', { name: 'Format JSON', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Formatted');

    const dl1Promise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await dl1Promise;

    const preConsentTelemetry = await page.evaluate(() => ({
      storage: window.localStorage.getItem('toolspear-analytics-agg-v1'),
      events: window.__toolspearAnalyticsEvents ?? [],
    }));
    expect(preConsentTelemetry.storage).toBeNull();
    expect(preConsentTelemetry.events).toEqual([]);

    // 2. Verify NO visible advertisement placeholder or empty ad container exists on tool or directory routes
    await expect(page.getByTestId('ad-slot-placeholder')).toHaveCount(0);
    await expect(page.getByText(/Advertisement Placement Reserved/i)).toHaveCount(0);

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByTestId('ad-slot-placeholder')).toHaveCount(0);
    await expect(page.getByText(/Advertisement Placement Reserved/i)).toHaveCount(0);

    // Verify tablet layout cleanly without ad placeholder or horizontal overflow
    const prevViewport = page.viewportSize();
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.getByTestId('ad-slot-placeholder')).toHaveCount(0);
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(tabletOverflow).toBe(false);
    if (prevViewport) {
      await page.setViewportSize(prevViewport);
    }

    await page.goto('/json-csv-converter');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');

    // 3. Opt in to Analytics ONLY via Cookie Settings modal
    await page.getByTestId('consent-customize-btn').click();
    await page.getByTestId('consent-toggle-analytics').check();
    await page.getByTestId('consent-modal-save-btn').click();
    await expect(page.getByTestId('cookie-preferences-dialog')).toBeHidden();

    // Navigate to Unit Converter -> triggers page_view + tool_opened, plus success + error
    await page.goto('/unit-converter');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.getByRole('heading', { name: 'Unit Converter', exact: true })).toBeVisible();

    await page.getByLabel('Value to Convert').fill('10');
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect(page.getByTestId('unit-result-value')).toBeVisible();

    await page.getByRole('tab', { name: 'Temperature' }).click();
    await page.getByLabel('Value to Convert').fill('-300');
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    const unitSessionEvents = await page.evaluate(
      () => (window.__toolspearAnalyticsEvents || []).map((e) => e.event),
    );
    expect(unitSessionEvents).toContain('page_view');
    expect(unitSessionEvents).toContain('tool_opened');
    expect(unitSessionEvents).toContain('tool_processing_started');
    expect(unitSessionEvents).toContain('tool_processing_succeeded');
    expect(unitSessionEvents).toContain('tool_processing_failed');

    // Secret filename upload on JSON-CSV -> verify filename & file content NEVER appear in analytics
    await page.goto('/json-csv-converter');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'CONFIDENTIAL_PAYROLL_Q4_ALICE.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"secretEmployee":"Alice Johnson","salary":195000}'),
    });
    await expect(page.getByLabel('JSON Input')).toContainText('Alice Johnson');
    await page.getByRole('button', { name: 'Format JSON', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Formatted');

    const dl2Promise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await dl2Promise;

    const afterConsented = await page.evaluate(() => ({
      rawStorage: window.localStorage.getItem('toolspear-analytics-agg-v1') || '',
      events: window.__toolspearAnalyticsEvents || [],
    }));

    expect(afterConsented.rawStorage.length).toBeGreaterThan(20);
    const parsedStore = JSON.parse(afterConsented.rawStorage);
    expect(parsedStore.totals.pageViews).toBeGreaterThanOrEqual(2);
    expect(parsedStore.totals.toolOpened).toBeGreaterThanOrEqual(2);
    expect(parsedStore.totals.processingStarted).toBeGreaterThanOrEqual(3);
    expect(parsedStore.totals.processingSucceeded).toBeGreaterThanOrEqual(2);
    expect(parsedStore.totals.processingFailed).toBeGreaterThanOrEqual(1);
    expect(parsedStore.totals.downloadsCompleted).toBeGreaterThanOrEqual(1);

    const eventNames = afterConsented.events.map((e) => e.event);
    expect(eventNames).toContain('page_view');
    expect(eventNames).toContain('tool_opened');
    expect(eventNames).toContain('tool_processing_started');
    expect(eventNames).toContain('tool_processing_succeeded');
    expect(eventNames).toContain('download_completed');

    const serializedAll = `${afterConsented.rawStorage} ${JSON.stringify(afterConsented.events)}`;
    expect(serializedAll).not.toContain('CONFIDENTIAL_PAYROLL');
    expect(serializedAll).not.toContain('Alice Johnson');
    expect(serializedAll).not.toContain('195000');
    expect(serializedAll).not.toContain('Secret Corp');

    // 4. Revoke analytics consent -> storage MUST be cleared immediately & tool must continue working
    await page.getByTestId('footer-cookie-settings-btn').click();
    await page.getByTestId('consent-modal-reject-btn').click();

    const afterRevoke = await page.evaluate(() => ({
      rawStorage: window.localStorage.getItem('toolspear-analytics-agg-v1'),
      events: window.__toolspearAnalyticsEvents || [],
      state: window.__toolspearConsentState,
    }));
    expect(afterRevoke.state?.analytics).toBe(false);
    expect(afterRevoke.rawStorage).toBeNull();
    expect(afterRevoke.events).toEqual([]);

    // Essential functionality works normally without consent
    await page.getByRole('button', { name: 'Format JSON', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Formatted');

    // 5. Verify Ad containers are absent on legal/policy & /pro routes
    await page.goto('/privacy-policy');
    await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
    await expect(page.getByTestId('ad-slot-placeholder')).toHaveCount(0);

    // 6. Verify /pro roadmap page renders Free vs Pro comparison honestly with NO checkout/payment UI
    const proRaw = await request.get('/pro');
    expect(proRaw.status()).toBe(200);
    await page.goto('/pro');
    await expect(page.getByTestId('pro-roadmap-notice')).toBeVisible();
    await expect(page.getByTestId('pro-comparison-table')).toBeVisible();
    await expect(page.getByTestId('ad-slot-placeholder')).toHaveCount(0);
    await expect(page.locator('form[action*="stripe"], input[name*="card"]')).toHaveCount(0);

    // 7. Verify internal dashboard is NOT publicly exposed in production build (HTTP 404 + 404 view)
    const internalRes = await page.goto('/__internal/analytics');
    expect(internalRes?.status()).toBe(404);
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await expect(page.getByTestId('internal-telemetry-dashboard')).toHaveCount(0);

    if (testInfo.project.name === 'chromium-mobile') {
      await page.goto('/json-csv-converter');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(pageErrors).toEqual([]);
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !/status of 404 \(Not Found\)/i.test(msg),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
