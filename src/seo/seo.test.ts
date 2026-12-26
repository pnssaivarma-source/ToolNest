import { describe, expect, it } from 'vitest';
import {
  buildRobotsTxt,
  buildSitemapXml,
  normalizeSiteUrl,
  validateProductionEnv,
  validateSitemapXml,
} from '../../scripts/generate-seo-files.mjs';
import { injectPrerenderedDocument } from '../../scripts/prerender.mjs';
import {
  CANONICAL_ROUTES,
  findManifestRoute,
  getCanonicalToolPath,
  resolveLegacyHashToPath,
} from './routeCatalog';
import { resolveRouteMetaForPath } from './routeMetadata';
import { TOOL_COUNTS } from '../tools/registry';
import {
  CATEGORY_SEO,
  HOME_SEO,
  INFO_PAGE_SEO,
  TOOL_SEO_DATA,
} from './toolSeoData';

describe('SEO Route Catalog, Metadata & Generator', () => {
  it('defines 52 unique canonical routes (Home, 5 Categories, 40 Tools, 6 Info/Legal) with zero duplicates', () => {
    const paths = CANONICAL_ROUTES.map((r) => r.path);
    const unique = new Set(paths);
    expect(paths.length).toBe(52);
    expect(unique.size).toBe(52);
    expect(paths).not.toContain('/404');
    expect(paths).not.toContain('/__internal/analytics');
    expect(paths).not.toContain('/image-privacy-blur');
  });

  it('assigns a unique metaTitle and metaDescription to every indexable page', () => {
    const titles: string[] = [HOME_SEO.metaTitle];
    const descriptions: string[] = [HOME_SEO.metaDescription];

    for (const cat of Object.values(CATEGORY_SEO)) {
      titles.push(cat.metaTitle);
      descriptions.push(cat.metaDescription);
    }

    for (const info of Object.values(INFO_PAGE_SEO)) {
      titles.push(info.metaTitle);
      descriptions.push(info.metaDescription);
    }

    const toolRoutes = CANONICAL_ROUTES.filter((r) => r.kind === 'tool');
    expect(toolRoutes.length).toBe(40);

    for (const entry of toolRoutes) {
      const seo = TOOL_SEO_DATA[entry.path];
      expect(seo, `Missing SEO content for ${entry.path}`).toBeDefined();
      expect(seo.steps.length).toBeGreaterThanOrEqual(3);
      expect(seo.features.length).toBeGreaterThanOrEqual(3);
      expect(seo.faqs.length).toBeGreaterThanOrEqual(3);
      expect(seo.relatedPaths.length).toBeGreaterThanOrEqual(3);
      for (const rel of seo.relatedPaths) {
        expect(findManifestRoute(rel), `Broken related link ${rel} in ${entry.path}`).toBeDefined();
      }
      titles.push(seo.metaTitle);
      descriptions.push(seo.metaDescription);
    }

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    expect(CATEGORY_SEO['/image-studio'].intro).toContain(`${TOOL_COUNTS.imageStudio}`);
    expect(CATEGORY_SEO['/image-studio'].intro).not.toContain('12');
    expect(CATEGORY_SEO['/pdf-studio'].intro).toContain(`${TOOL_COUNTS.pdfStudio}`);
    expect(CATEGORY_SEO['/document-studio'].intro).toContain(`${TOOL_COUNTS.documentStudio}`);
    expect(TOOL_COUNTS.totalTools).toBe(40);
  });

  it('maps Studio operations and legacy hash URLs cleanly to canonical paths', () => {
    expect(getCanonicalToolPath('pdf-studio', 'pdf-merge')).toBe('/pdf-merge');
    expect(getCanonicalToolPath('image-studio', 'image-compressor')).toBe('/image-compressor');
    expect(getCanonicalToolPath('document-studio', 'resume-builder')).toBe('/resume-builder');
    expect(getCanonicalToolPath('percentage-calculator')).toBe('/percentage-calculator');

    expect(resolveLegacyHashToPath('#tool=pdf-to-image')).toBe('/pdf-to-image');
    expect(resolveLegacyHashToPath('#tool=image-studio&op=image-resizer')).toBe('/image-resizer');
    expect(resolveLegacyHashToPath('#tool=image-crop-studio')).toBe('/image-cropper');
  });

  it('generates valid robots.txt and sitemap.xml without inventing a domain when SITE_URL is unset', () => {
    const robots = buildRobotsTxt('');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /404');
    expect(robots).not.toMatch(/Sitemap:\s*https?:\/\//i);

    const xml = buildSitemapXml(CANONICAL_ROUTES, '');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain('<loc>http');
  });

  it('populates full canonical URLs and Sitemap directive when SITE_URL is configured', () => {
    expect(normalizeSiteUrl('https://toolnest.example/')).toBe('https://toolnest.example');

    const xml = buildSitemapXml(CANONICAL_ROUTES, 'https://toolnest.example/');
    expect(validateSitemapXml(xml, 52)).toBe(52);
    expect(xml).toContain('<loc>https://toolnest.example/</loc>');
    expect(xml).toContain('<loc>https://toolnest.example/pdf-merge</loc>');
    expect(xml).toContain('<loc>https://toolnest.example/privacy-policy</loc>');
    expect(xml).toContain('<loc>https://toolnest.example/image-compressor</loc>');
    expect(xml).not.toContain('/404');

    const robots = buildRobotsTxt('https://toolnest.example');
    expect(robots).toContain('Sitemap: https://toolnest.example/sitemap.xml');
  });

  it('resolves route metadata and injects prerendered head/body cleanly with and without SITE_URL', () => {
    const template = [
      '<!doctype html><html><head>',
      '<!--seo-head:start--><title>Default</title><!--seo-head:end-->',
      '</head><body><div id="root"><!--app-html--></div></body></html>',
    ].join('');

    const pdfMergeMeta = resolveRouteMetaForPath('/pdf-merge');
    expect(pdfMergeMeta.title).toContain('PDF Merge Online');
    expect(pdfMergeMeta.robots).toBe('index, follow');

    const withoutOrigin = injectPrerenderedDocument(template, {
      html: '<main><h1>PDF Merge</h1></main>',
      meta: pdfMergeMeta,
      siteUrl: '',
    });
    expect(withoutOrigin).toContain(`<title>${pdfMergeMeta.title}</title>`);
    expect(withoutOrigin).toContain('Production SITE_URL not configured');
    expect(withoutOrigin).not.toContain('<link rel="canonical"');
    expect(withoutOrigin).toContain(
      '<div id="root" data-prerender-path="/pdf-merge"><main><h1>PDF Merge</h1></main></div>',
    );

    const withOrigin = injectPrerenderedDocument(template, {
      html: '<main><h1>PDF Merge</h1></main>',
      meta: pdfMergeMeta,
      siteUrl: 'https://toolnest.example/',
    });
    expect(withOrigin).toContain('<link rel="canonical" href="https://toolnest.example/pdf-merge" />');
    expect(withOrigin).toContain('<meta property="og:url" content="https://toolnest.example/pdf-merge" />');
    expect(withOrigin).toContain('<meta property="og:image" content="https://toolnest.example/og-image.png" />');
    expect(withOrigin).toContain('<meta property="og:image:type" content="image/png" />');
    expect(withOrigin).toContain('<meta property="og:image:width" content="1200" />');
    expect(withOrigin).toContain('<meta property="og:image:height" content="630" />');
    expect(withOrigin).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(withOrigin).toContain('<meta name="twitter:image" content="https://toolnest.example/og-image.png" />');
    expect(withOrigin).toContain('<script type="application/ld+json" data-seo-ld="true">');
    expect(withOrigin).toContain('"@type":"SoftwareApplication"');

    const homeInjected = injectPrerenderedDocument(template, {
      html: '<main><h1>ToolNest Platform</h1></main>',
      meta: resolveRouteMetaForPath('/'),
      siteUrl: 'https://toolnest.example/',
    });
    expect(homeInjected).toContain('"@type":"WebSite"');

    const missingMeta = resolveRouteMetaForPath('/missing-page');
    expect(missingMeta.robots).toBe('noindex, nofollow');
    const missingInjected = injectPrerenderedDocument(template, {
      html: '<main><h1>404</h1></main>',
      meta: missingMeta,
      siteUrl: '',
    });
    expect(missingInjected).not.toContain('data-seo-ld="true"');

    // Verify all 52 canonical routes receive valid unique titles, descriptions, canonical, og:url, and absolute og:image
    for (const entry of CANONICAL_ROUTES) {
      const routeMeta = resolveRouteMetaForPath(entry.path);
      expect(routeMeta.title.length, `Short title for ${entry.path}`).toBeGreaterThanOrEqual(20);
      expect(routeMeta.description.length, `Short description for ${entry.path}`).toBeGreaterThanOrEqual(50);

      const injected = injectPrerenderedDocument(template, {
        html: '<main><h1>ToolNest</h1></main>',
        meta: routeMeta,
        siteUrl: 'https://toolnest.example',
      });
      const expectedCanonical = `https://toolnest.example${entry.path === '/' ? '/' : entry.path}`;
      expect(injected).toContain(`<link rel="canonical" href="${expectedCanonical}" />`);
      expect(injected).toContain(`<meta property="og:url" content="${expectedCanonical}" />`);
      expect(injected).toContain(`<meta property="og:image" content="https://toolnest.example/og-image.png" />`);
      expect(injected).toContain(`<meta name="twitter:image" content="https://toolnest.example/og-image.png" />`);
    }
  });

  it('validates required production environment variables without inventing defaults', () => {
    const empty = validateProductionEnv({});
    expect(empty.ok).toBe(false);
    expect(empty.missing).toContain('SITE_URL / VITE_SITE_URL');
    expect(empty.missing).toContain('VITE_CONTACT_EMAIL');

    const badEmail = validateProductionEnv({
      SITE_URL: 'https://toolnest.example',
      VITE_SITE_URL: 'https://toolnest.example',
      VITE_CONTACT_EMAIL: 'not-an-email',
    });
    expect(badEmail.ok).toBe(false);
    expect(badEmail.errors.some((e) => e.includes('VITE_CONTACT_EMAIL'))).toBe(true);

    const mismatched = validateProductionEnv({
      SITE_URL: 'https://one.example',
      VITE_SITE_URL: 'https://two.example',
      VITE_CONTACT_EMAIL: 'support@toolnest.example',
    });
    expect(mismatched.ok).toBe(false);
    expect(mismatched.errors.some((e) => e.includes('match'))).toBe(true);

    const valid = validateProductionEnv({
      SITE_URL: 'https://toolnest.example',
      VITE_SITE_URL: 'https://toolnest.example',
      VITE_CONTACT_EMAIL: 'support@toolnest.example',
    });
    expect(valid.ok).toBe(true);
    expect(valid.siteUrl).toBe('https://toolnest.example');
  });
});
