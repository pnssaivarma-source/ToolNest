import { expect, test } from '@playwright/test';
import manifest from '../../src/seo/routesManifest.json' with { type: 'json' };

const SPOT_CHECK_ROUTES = [
  { path: '/pdf-merge', heading: 'PDF Merge', titlePart: 'PDF Merge Online' },
  { path: '/pdf-split', heading: 'PDF Split', titlePart: 'PDF Split Online' },
  { path: '/pdf-compressor', heading: 'PDF Compressor', titlePart: 'PDF Compressor Online' },
  { path: '/pdf-to-image', heading: 'PDF to Image', titlePart: 'PDF to Image Converter' },
  { path: '/pdf-to-word', heading: 'PDF to Word', titlePart: 'PDF to Word Converter' },
  { path: '/image-compressor', heading: 'Image Compressor', titlePart: 'Image Compressor Online' },
  { path: '/image-converter', heading: 'Image Converter', titlePart: 'Image Converter Online' },
  { path: '/image-cropper', heading: 'Image Cropper', titlePart: 'Image Cropper Online' },
  { path: '/background-remover', heading: 'Background Remover', titlePart: 'Background Remover Online' },
  { path: '/percentage-calculator', heading: 'Percentage Calculator', titlePart: 'Percentage Calculator Online' },
  { path: '/unit-converter', heading: 'Unit Converter', titlePart: 'Unit Converter' },
  { path: '/json-csv-converter', heading: 'JSON & CSV Converter', titlePart: 'JSON & CSV Converter' },
  { path: '/resume-builder', heading: 'Resume Builder', titlePart: 'ATS Resume Builder' },
  { path: '/invoice-generator', heading: 'Invoice Generator', titlePart: 'Invoice Generator Online' },
  { path: '/calculators', heading: 'Calculators', titlePart: 'Online Calculators' },
  { path: '/developer-data', heading: 'Developer & Data', titlePart: 'Developer & Data Converters' },
];

test.describe('Technical SEO, Real URL Routing, 404 & Sitemap/Robots E2E', () => {
  test('verifies direct tool URLs, refresh persistence, back/forward navigation, unique metadata, SEO content, 404 page, and sitemap/robots', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(60000);
    const consoleErrors: string[] = [];
    const hydrationWarnings: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error') consoleErrors.push(text);
      if (
        (msg.type() === 'warning' || msg.type() === 'error') &&
        /hydrat|did not match|didn't match/i.test(text)
      ) {
        hydrationWarnings.push(text);
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 0. Verify ALL 47 canonical routes serve real prerendered HTML before client JS executes
    const rawTitles = new Set<string>();
    const rawDescriptions = new Set<string>();
    const checkedAssets = new Set<string>();

    for (const route of manifest.routes) {
      const res = await request.get(route.path);
      expect(res.status(), `Status for ${route.path}`).toBe(200);
      const html = await res.text();

      expect(html, `${route.path} missing rendered SSR shell`).toContain(
        `data-prerender-path="${route.path}"`,
      );
      expect(html, `${route.path} missing rendered app-shell`).toContain('<div class="app-shell">');
      expect(html, `${route.path} had unresolved Suspense fallback`).not.toContain('Loading workspace...');

      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      expect(titleMatch, `${route.path} missing <title>`).toBeTruthy();
      rawTitles.add(titleMatch![1]);

      const descMatch = html.match(/<meta name="description" content="([^"]+)"/i);
      expect(descMatch && descMatch[1].length > 40, `${route.path} missing meta description`).toBe(true);
      rawDescriptions.add(descMatch![1]);

      const ogTitleMatch = html.match(/<meta property="og:title" content="([^"]+)"/i);
      const expectedOgTitle =
        route.path === '/' ? 'ToolSpear - Free Online Tools' : titleMatch![1];
      expect(ogTitleMatch?.[1], `${route.path} og:title mismatch`).toBe(expectedOgTitle);
      if (route.path === '/') {
        expect(html).toContain(
          '<meta property="og:description" content="Free tools for images, PDFs, documents and more."',
        );
        expect(html).toContain('<meta name="twitter:title" content="ToolSpear - Free Online Tools"');
        expect(html).toContain(
          '<meta name="twitter:description" content="Free tools for images, PDFs, documents and more."',
        );
      }
      const expectedCanonical = `https://toolspear.online${route.path === '/' ? '/' : route.path}`;
      expect(html, `${route.path} unexpected SVG og image`).not.toContain('og-image.svg');
      expect(html, `${route.path} leaked vercel preview domain`).not.toContain('.vercel.app');
      expect(html, `${route.path} missing production canonical`).toContain(
        `<link rel="canonical" href="${expectedCanonical}" />`,
      );
      expect(html, `${route.path} missing production og:url`).toContain(
        `<meta property="og:url" content="${expectedCanonical}" />`,
      );
      expect(html, `${route.path} missing og:type`).toContain('<meta property="og:type" content="website"');
      expect(html, `${route.path} missing production og:image`).toContain(
        '<meta property="og:image" content="https://toolspear.online/og-image.png" />',
      );
      expect(html, `${route.path} missing og:image:type`).toContain('<meta property="og:image:type" content="image/png"');
      expect(html, `${route.path} missing og:image:width`).toContain('<meta property="og:image:width" content="1200"');
      expect(html, `${route.path} missing og:image:height`).toContain('<meta property="og:image:height" content="630"');
      expect(html, `${route.path} missing twitter:card`).toContain('<meta name="twitter:card" content="summary_large_image"');
      expect(html, `${route.path} missing production twitter:image`).toContain(
        '<meta name="twitter:image" content="https://toolspear.online/og-image.png" />',
      );
      expect(html, `${route.path} missing robots meta`).toContain('<meta name="robots" content="index, follow"');

      // Spot-check tool/category heading in raw prerendered HTML
      expect(html, `${route.path} missing <h1> in initial HTML`).toContain('<h1 ');

      // Verify script/css/icon assets referenced by the first couple routes actually load cleanly
      const assetMatches = [...html.matchAll(/(?:src|href)="(\/(?:assets\/[^"]+|favicon\.svg))"/g)];
      for (const m of assetMatches) {
        const assetPath = m[1];
        if (!checkedAssets.has(assetPath)) {
          const assetRes = await request.get(assetPath);
          expect(assetRes.status(), `Broken asset ${assetPath} on ${route.path}`).toBe(200);
          checkedAssets.add(assetPath);
        }
      }
    }

    expect(rawTitles.size).toBe(manifest.routes.length);
    expect(rawDescriptions.size).toBe(manifest.routes.length);
    expect(checkedAssets.size).toBeGreaterThanOrEqual(2);

    const seenTitles = new Set<string>();
    const seenDescs = new Set<string>();

    // 1. Direct URL access + unique metadata verification across key routes
    for (const item of SPOT_CHECK_ROUTES) {
      await page.goto(item.path);
      await expect(page.getByRole('heading', { name: item.heading, exact: true }).first()).toBeVisible();

      const title = await page.title();
      expect(title).toContain(item.titlePart);
      seenTitles.add(title);

      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(desc && desc.length > 40).toBe(true);
      seenDescs.add(desc!);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toBe(`https://toolspear.online${item.path}`);

      const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
      expect(ogTitle).toBe(title);

      const robots = await page.locator('meta[name="robots"]').getAttribute('content');
      expect(robots).toBe('index, follow');
    }

    expect(seenTitles.size).toBe(SPOT_CHECK_ROUTES.length);
    expect(seenDescs.size).toBe(SPOT_CHECK_ROUTES.length);

    // 2. Refresh preserves the same tool & renders SEO content cleanly below tool
    await page.goto('/image-compressor');
    await expect(page.getByTestId('tool-seo-content')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'About Image Compressor' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Related Tools' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Image Compressor', exact: true })).toBeVisible();

    // 3. Browser Back & Forward navigation between / -> /pdf-merge -> Related Tool /pdf-split
    await page.goto('/');
    await page.locator('.popular-tools-section').getByRole('link', { name: /PDF Merge/i }).first().click();
    await expect(page).toHaveURL(/\/pdf-merge$/);
    await expect(page.getByRole('heading', { name: 'PDF Merge', exact: true })).toBeVisible();

    await page.getByTestId('tool-seo-content').getByRole('link', { name: /PDF Split/i }).click();
    await expect(page).toHaveURL(/\/pdf-split$/);
    await expect(page.getByRole('heading', { name: 'PDF Split', exact: true })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/pdf-merge$/);
    await expect(page.getByRole('heading', { name: 'PDF Merge', exact: true })).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/pdf-split$/);
    await expect(page.getByRole('heading', { name: 'PDF Split', exact: true })).toBeVisible();

    // 4. Invalid URL returns HTTP 404, keeps URL (no redirect to /), displays proper 404 page on load & refresh with noindex, nofollow
    const direct404Res = await page.goto('/this-tool-does-not-exist-xyz');
    expect(direct404Res?.status()).toBe(404);
    await expect(page).toHaveURL(/\/this-tool-does-not-exist-xyz$/);
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await expect(page.getByRole('heading', { name: /404/i })).toBeVisible();
    const refresh404Res = await page.reload();
    expect(refresh404Res?.status()).toBe(404);
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    const notFoundRobots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(notFoundRobots).toBe('noindex, nofollow');

    // Verify /og-image.png exists as a 1200x630 PNG image and homepage hydrated social metadata has no duplicates
    const ogRes = await request.get('/og-image.png');
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()['content-type']).toContain('image/png');
    const ogBuf = await ogRes.body();
    expect(ogBuf.readUInt32BE(16)).toBe(1200);
    expect(ogBuf.readUInt32BE(20)).toBe(630);

    await page.goto('/');
    await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:description"]')).toHaveCount(1);
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveCount(1);
    await expect(page.locator('meta[name="twitter:title"]')).toHaveCount(1);
    await expect(page.locator('meta[name="twitter:description"]')).toHaveCount(1);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveCount(1);
    expect(await page.locator('meta[property="og:title"]').getAttribute('content')).toBe('ToolSpear - Free Online Tools');
    expect(await page.locator('meta[property="og:description"]').getAttribute('content')).toBe('Free tools for images, PDFs, documents and more.');
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toBe(
      'https://toolspear.online/og-image.png',
    );
    expect(await page.locator('meta[name="twitter:image"]').getAttribute('content')).toBe(
      'https://toolspear.online/og-image.png',
    );
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
      'https://toolspear.online/',
    );
    expect(await page.locator('meta[property="og:url"]').getAttribute('content')).toBe(
      'https://toolspear.online/',
    );

    // 5. Legacy hash redirects cleanly to real URL
    await page.goto('/#tool=pdf-to-image');
    await expect(page).toHaveURL(/\/pdf-to-image$/);
    await expect(page.getByRole('heading', { name: 'PDF to Image', exact: true })).toBeVisible();

    // 6. Verify interactive functionality works after hydrating a prerendered tool page directly
    await page.goto('/percentage-calculator');
    await expect(page.locator('html')).toHaveAttribute('data-app-ready', 'true');
    await page.getByLabel('Percentage (%)').fill('20');
    await page.getByLabel('Base value (Y)').fill('150');
    await page.getByRole('button', { name: 'Calculate' }).click();
    await expect(page.getByTestId('percentage-result-value')).toHaveText('30');

    // 7. Verify /sitemap.xml and /robots.txt return 200 with valid content pointing to https://toolspear.online
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(sitemapText).toContain('<loc>https://toolspear.online/</loc>');
    expect(sitemapText).toContain('<loc>https://toolspear.online/pdf-merge</loc>');
    expect(sitemapText).not.toContain('.vercel.app');

    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('User-agent: *');
    expect(robotsText).toContain('Allow: /');
    expect(robotsText).toContain('Sitemap: https://toolspear.online/sitemap.xml');

    if (testInfo.project.name === 'chromium-mobile') {
      await page.goto('/pdf-merge');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    }

    expect(hydrationWarnings).toEqual([]);
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !/status of 404 \(Not Found\)/i.test(msg),
    );
    expect(unexpectedErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
