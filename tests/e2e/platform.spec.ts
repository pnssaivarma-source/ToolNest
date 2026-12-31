import { expect, test } from '@playwright/test';

const MAIN_CATEGORIES = [
  'All',
  'Image Studio',
  'PDF Studio',
  'Document Studio',
  'Developer & Data',
  'Calculators',
];

test.describe('ToolSpear Platform Navigation & Restructured Workspaces', () => {
  test('verifies 5 main categories, workspace operation counts, direct operation search, studio sidebars, and history', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'ToolSpear Platform', exact: true })).toBeVisible();

    // Homepage shows major workspaces & utilities (7 clean cards across 5 categories)
    await expect(page.locator('.tool-card')).toHaveCount(7);
    await expect(page.locator('.tool-card', { hasText: 'Image Studio' })).toContainText(
      '11 operations',
    );
    await expect(page.locator('.home-directory')).not.toContainText('Image Privacy Blur');
    await expect(page.locator('.tool-card', { hasText: 'PDF Studio' })).toContainText(
      '18 operations',
    );
    await expect(page.locator('.tool-card', { hasText: 'Document Studio' })).toContainText(
      '7 operations',
    );

    // Verify all 5 category filter pills
    for (const cat of MAIN_CATEGORIES) {
      await expect(page.getByRole('button', { name: cat, exact: true })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Calculators', exact: true }).click();
    await expect(page.locator('.tool-card')).toHaveCount(2);
    await expect(page.locator('.tool-card-title', { hasText: 'Percentage Calculator' })).toBeVisible();
    await expect(page.locator('.tool-card-title', { hasText: 'Unit Converter' })).toBeVisible();

    await page.getByRole('button', { name: 'Developer & Data', exact: true }).click();
    await expect(page.locator('.tool-card')).toHaveCount(2);
    await expect(page.locator('.tool-card-title', { hasText: 'JSON & CSV Converter' })).toBeVisible();
    await expect(page.locator('.tool-card-title', { hasText: 'Universal File Converter' })).toBeVisible();

    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page.locator('.tool-card')).toHaveCount(7);

    // Direct operation search -> opens Image Studio with Image Compressor selected
    const searchInput = page.getByLabel('Search tools');
    await searchInput.fill('compress image');
    await expect(page.getByTestId('search-results-grid')).toBeVisible();
    await page
      .getByTestId('search-results-grid')
      .getByRole('link', { name: /Image Compressor/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/image-compressor$/);
    await expect(page.getByTestId('studio-image-studio')).toBeVisible();
    await expect(page.getByTestId('studio-active-op-title')).toHaveText('Image Compressor');

    // Direct operation search -> opens PDF Studio with PDF Merge selected
    await searchInput.fill('merge PDF');
    await page
      .getByTestId('search-results-grid')
      .getByRole('link', { name: /PDF Merge/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/pdf-merge$/);
    await expect(page.getByTestId('studio-pdf-studio')).toBeVisible();
    await expect(page.getByTestId('studio-active-op-title')).toHaveText('PDF Merge');

    // Navigate Document Studio operations via sidebar / mobile drawer
    await page.getByRole('link', { name: 'Back to All Workspaces' }).click();
    await page.locator('.tool-card', { hasText: 'Document Studio' }).click();
    await expect(page.getByTestId('studio-document-studio')).toBeVisible();

    for (const opName of ['Certificate Generator', 'Document Comparison', 'Document Statistics']) {
      if (testInfo.project.name === 'chromium-mobile' || testInfo.project.name === 'chromium-tablet') {
        await page.getByRole('button', { name: 'Open navigation menu' }).click();
      }
      await page.locator('.sidebar').getByRole('link', { name: new RegExp(opName, 'i') }).click();
      await expect(page.getByTestId('studio-active-op-title')).toHaveText(opName);
    }

    // Verify browser Back/Forward history navigation
    await page.goto('/');
    await page.locator('.tool-card', { hasText: 'Unit Converter' }).click();
    await expect(page.getByRole('heading', { name: 'Unit Converter', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'ToolSpear Platform', exact: true })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('heading', { name: 'Unit Converter', exact: true })).toBeVisible();

    if (testInfo.project.name === 'chromium-mobile' || testInfo.project.name === 'chromium-tablet') {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test('verifies homepage hero, popular tools, recently used tracking, and Ctrl+K shortcut', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await expect(page.locator('.home-hero-card')).toBeVisible();
    await expect(page.locator('.popular-tool-card')).toHaveCount(8);

    // Ctrl+K / Control+k focuses the top search input
    await page.keyboard.press('Control+k');
    await expect(page.getByLabel('Search tools')).toBeFocused();

    // Hero search bar filters tools
    const heroSearch = page.getByLabel('Find a tool or operation');
    await heroSearch.fill('pdf merge');
    await expect(page.getByTestId('search-results-grid')).toBeVisible();
    await page
      .getByTestId('search-results-grid')
      .getByRole('link', { name: /PDF Merge/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/pdf-merge$/);
    await expect(page.getByTestId('studio-active-op-title')).toHaveText('PDF Merge');

    // Returning home shows Recently Used Tools with PDF Merge and allows clearing
    await page.goto('/');
    await expect(page.locator('.recent-tools-strip')).toBeVisible();
    await expect(page.locator('.recent-tools-strip')).toContainText('PDF Merge');
    await page.getByRole('button', { name: 'Clear recently used tools', exact: true }).click();
    await expect(page.locator('.recent-tools-strip')).toBeHidden();
  });

  test('navigates consistently across all 5 categories via direct link and split dropdown arrows', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);
    await page.goto('/');

    const categoryCases = [
      {
        label: 'Image Studio',
        path: '/image-studio',
        sampleOp: 'Image Converter',
        sampleOpUrl: /\/image-converter$/,
        opHeading: 'Image Converter',
        isStudio: true,
      },
      {
        label: 'PDF Studio',
        path: '/pdf-studio',
        sampleOp: 'PDF Merge',
        sampleOpUrl: /\/pdf-merge$/,
        opHeading: 'PDF Merge',
        isStudio: true,
      },
      {
        label: 'Document Studio',
        path: '/document-studio',
        sampleOp: 'Resume Builder',
        sampleOpUrl: /\/resume-builder$/,
        opHeading: 'Resume Builder',
        isStudio: true,
      },
      {
        label: 'Developer & Data',
        path: '/developer-data',
        sampleOp: 'JSON & CSV Converter',
        sampleOpUrl: /\/json-csv-converter$/,
        opHeading: 'JSON & CSV Converter',
        isStudio: false,
      },
      {
        label: 'Calculators',
        path: '/calculators',
        sampleOp: 'Percentage Calculator',
        sampleOpUrl: /\/percentage-calculator$/,
        opHeading: 'Percentage Calculator',
        isStudio: false,
      },
    ];

    if (testInfo.project.name === 'chromium-mobile' || testInfo.project.name === 'chromium-tablet') {
      for (const item of categoryCases) {
        await page.getByRole('button', { name: 'Open navigation menu' }).click();
        await page.locator('.sidebar').getByRole('link', { name: item.label, exact: true }).first().click();
        await expect(page).toHaveURL(new RegExp(`${item.path}$`));
        await expect(page.getByRole('heading', { name: item.label, exact: true })).toBeVisible();
        await expect(page.locator('.tool-card', { hasText: item.sampleOp }).first()).toBeVisible();
      }
      return;
    }

    // Desktop: clicking each category name navigates directly to its overview page
    const headerNav = page.locator('.header-nav');
    for (const item of categoryCases) {
      await headerNav.getByRole('link', { name: item.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${item.path}$`));
      await expect(page.getByRole('heading', { name: item.label, exact: true })).toBeVisible();
      await expect(page.locator('.tool-card', { hasText: item.sampleOp }).first()).toBeVisible();
    }

    // Desktop: clicking each split dropdown arrow opens its menu, supports Escape & outside click,
    // and navigates to the selected tool before closing the dropdown.
    for (const item of categoryCases) {
      const arrowBtn = headerNav.getByRole('button', { name: `Open ${item.label} menu`, exact: true });
      await arrowBtn.click();
      const menu = headerNav.getByRole('region', { name: `${item.label} tools`, exact: true });
      await expect(menu).toBeVisible();

      // Escape closes open dropdown
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();

      // Clicking outside closes open dropdown (click viewport margin outside header & dropdown bounds)
      await arrowBtn.click();
      await expect(menu).toBeVisible();
      await page.mouse.click(16, 420);
      await expect(menu).toBeHidden();

      // Re-open, click a tool, verify route + menu auto-closes
      await arrowBtn.click();
      await menu.getByRole('link', { name: new RegExp(item.sampleOp, 'i') }).first().click();
      await expect(page).toHaveURL(item.sampleOpUrl);
      await expect(menu).toBeHidden();
      if (item.isStudio) {
        await expect(page.getByTestId('studio-active-op-title')).toHaveText(item.opHeading);
      } else {
        await expect(page.getByRole('heading', { name: item.opHeading, exact: true })).toBeVisible();
      }
    }

    // PDF Studio link works even while currently inside another PDF Studio tool
    await headerNav.getByRole('link', { name: 'PDF Studio', exact: true }).click();
    await expect(page).toHaveURL(/\/pdf-studio$/);
    await expect(page.getByRole('heading', { name: 'PDF Studio', exact: true })).toBeVisible();
  });

  test('verifies sidebar sticky/stretch height, scroll preservation, unclipped labels, and dynamic category counts', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);

    // Verify dynamic category counts match actual rendered cards
    for (const check of [
      { path: '/image-studio', count: 11 },
      { path: '/pdf-studio', count: 18 },
      { path: '/document-studio', count: 7 },
    ]) {
      await page.goto(check.path);
      await expect(page.locator('.tool-card')).toHaveCount(check.count);
      await expect(page.locator('.page-subtitle')).toContainText(String(check.count));

      if (testInfo.project.name === 'chromium-desktop') {
        const clipAudit = await page.evaluate(() => {
          const inner = document.querySelector('.sidebar-scroll-inner');
          const s = document.querySelector('.sidebar');
          if (!inner || !s) return null;
          const sr = s.getBoundingClientRect();
          const titles = Array.from(s.querySelectorAll('.sidebar-section-title'))
            .map((el) => {
              const r = el.getBoundingClientRect();
              return { text: el.textContent?.trim(), w: r.width, leftOffset: Math.round(r.left - sr.left) };
            })
            .filter((t) => t.w > 0);
          return {
            overflowX: inner.scrollWidth > inner.clientWidth + 1,
            hasBadOffset: titles.some((t) => t.leftOffset < 0),
          };
        });
        expect(clipAudit).toEqual({ overflowX: false, hasBadOffset: false });
      }
    }

    if (testInfo.project.name === 'chromium-desktop') {
      // Sidebar and main content align top & bottom and inner sidebar stays sticky & preserves scroll
      await page.goto('/pdf-merge');
      await expect(page.getByTestId('studio-active-op-title')).toHaveText('PDF Merge');
      const alignment = await page.evaluate(() => {
        const s = document.querySelector('.sidebar')?.getBoundingClientRect();
        const mc = document.querySelector('.main-content')?.getBoundingClientRect();
        return {
          topDiff: Math.abs((s?.top ?? 0) - (mc?.top ?? 0)),
          bottomDiff: Math.abs((s?.bottom ?? 0) - (mc?.bottom ?? 0)),
          heightDiff: Math.abs((s?.height ?? 0) - (mc?.height ?? 0)),
        };
      });
      expect(alignment.topDiff).toBeLessThanOrEqual(1);
      expect(alignment.bottomDiff).toBeLessThanOrEqual(1);
      expect(alignment.heightDiff).toBeLessThanOrEqual(1);

      // Scroll sidebar down inside PDF Studio and navigate to PDF Protect -> scrollTop should stay preserved
      const scrolledTop = await page.evaluate(() => {
        const inner = document.querySelector('.sidebar-scroll-inner') as HTMLElement;
        inner.scrollTop = 260;
        return inner.scrollTop;
      });
      expect(scrolledTop).toBeGreaterThan(100);

      await page.locator('.sidebar').getByRole('link', { name: /PDF Protect/i }).click();
      await expect(page).toHaveURL(/\/pdf-protect$/);
      await expect(page.getByTestId('studio-active-op-title')).toHaveText('PDF Protect');

      const postNavScroll = await page.evaluate(
        () => (document.querySelector('.sidebar-scroll-inner') as HTMLElement).scrollTop,
      );
      expect(postNavScroll).toBeGreaterThan(100);
    }
  });
});
