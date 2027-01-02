import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SeoHead } from '../components/SeoHead';
import {
  buildRobotsTxt,
  buildSitemapXml,
  normalizeSiteUrl,
  PRODUCTION_SITE_URL,
  resolveDeploymentSiteUrl,
  validateProductionEnv,
  validateSitemapXml,
} from '../../scripts/generate-seo-files.mjs';
import { injectPrerenderedDocument } from '../../scripts/prerender.mjs';
import {
  CANONICAL_ROUTES,
  findManifestRoute,
  getCanonicalToolPath,
  resolveConfiguredOrigin,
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
    expect(normalizeSiteUrl('https://toolspear.example/')).toBe('https://toolspear.example');

    const xml = buildSitemapXml(CANONICAL_ROUTES, 'https://toolspear.example/');
    expect(validateSitemapXml(xml, 52)).toBe(52);
    expect(xml).toContain('<loc>https://toolspear.example/</loc>');
    expect(xml).toContain('<loc>https://toolspear.example/pdf-merge</loc>');
    expect(xml).toContain('<loc>https://toolspear.example/privacy-policy</loc>');
    expect(xml).toContain('<loc>https://toolspear.example/image-compressor</loc>');
    expect(xml).not.toContain('/404');

    const robots = buildRobotsTxt('https://toolspear.example');
    expect(robots).toContain('Sitemap: https://toolspear.example/sitemap.xml');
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
      siteUrl: 'https://toolspear.example/',
    });
    expect(withOrigin).toContain('<link rel="canonical" href="https://toolspear.example/pdf-merge" />');
    expect(withOrigin).toContain('<meta property="og:url" content="https://toolspear.example/pdf-merge" />');
    expect(withOrigin).toContain('<meta property="og:image" content="https://toolspear.example/og-image.png" />');
    expect(withOrigin).toContain('<meta property="og:image:type" content="image/png" />');
    expect(withOrigin).toContain('<meta property="og:image:width" content="1200" />');
    expect(withOrigin).toContain('<meta property="og:image:height" content="630" />');
    expect(withOrigin).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(withOrigin).toContain('<meta name="twitter:image" content="https://toolspear.example/og-image.png" />');
    expect(withOrigin).toContain('<script type="application/ld+json" data-seo-ld="true">');
    expect(withOrigin).toContain('"@type":"SoftwareApplication"');

    const homeInjected = injectPrerenderedDocument(template, {
      html: '<main><h1>ToolSpear Platform</h1></main>',
      meta: resolveRouteMetaForPath('/'),
      siteUrl: 'https://toolspear.example/',
    });
    expect(homeInjected).toContain('"@type":"WebSite"');
    expect(homeInjected).toContain('<meta property="og:type" content="website" />');
    expect(homeInjected).toContain('<meta property="og:title" content="ToolSpear - Free Online Tools" />');
    expect(homeInjected).toContain(
      '<meta property="og:description" content="Free tools for images, PDFs, documents and more." />',
    );
    expect(homeInjected).toContain('<meta property="og:image" content="https://toolspear.example/og-image.png" />');
    expect(homeInjected).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(homeInjected).toContain('<meta name="twitter:title" content="ToolSpear - Free Online Tools" />');
    expect(homeInjected).toContain(
      '<meta name="twitter:description" content="Free tools for images, PDFs, documents and more." />',
    );
    expect(homeInjected).toContain('<meta name="twitter:image" content="https://toolspear.example/og-image.png" />');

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
        html: '<main><h1>ToolSpear</h1></main>',
        meta: routeMeta,
        siteUrl: 'https://toolspear.example',
      });
      const expectedCanonical = `https://toolspear.example${entry.path === '/' ? '/' : entry.path}`;
      const expectedSocialTitle = entry.path === '/' ? 'ToolSpear - Free Online Tools' : routeMeta.title;
      const expectedSocialDesc =
        entry.path === '/'
          ? 'Free tools for images, PDFs, documents and more.'
          : routeMeta.description;
      expect(injected).toContain(`<link rel="canonical" href="${expectedCanonical}" />`);
      expect(injected).toContain(`<meta property="og:url" content="${expectedCanonical}" />`);
      expect(injected).toContain(`<meta property="og:type" content="website" />`);
      expect(injected).toContain(`<meta property="og:image" content="https://toolspear.example/og-image.png" />`);
      expect(injected).toContain(`<meta name="twitter:image" content="https://toolspear.example/og-image.png" />`);
      expect(injected).not.toContain('og-image.svg');

      const doc = new DOMParser().parseFromString(injected, 'text/html');
      expect(doc.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[property="og:description"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[property="og:type"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[name="twitter:card"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[name="twitter:title"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[name="twitter:description"]')).toHaveLength(1);
      expect(doc.head.querySelectorAll('meta[name="twitter:image"]')).toHaveLength(1);
      expect(doc.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
        expectedSocialTitle,
      );
      expect(doc.head.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
        expectedSocialDesc,
      );
      expect(doc.head.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(
        expectedSocialTitle,
      );
      expect(doc.head.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(
        expectedSocialDesc,
      );
    }
  });

  it('provides public/og-image.png with exact 1200x630 PNG dimensions and valid index.html social metadata', () => {
    const ogPngPath = path.resolve(process.cwd(), 'public', 'og-image.png');
    const pngBytes = readFileSync(ogPngPath);
    expect(pngBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(pngBytes.readUInt32BE(16)).toBe(1200);
    expect(pngBytes.readUInt32BE(20)).toBe(630);

    const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(indexHtml).not.toContain('og-image.svg');

    const doc = new DOMParser().parseFromString(indexHtml, 'text/html');
    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://toolspear.online/',
    );
    expect(doc.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
      'https://toolspear.online/',
    );
    expect(doc.head.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
    expect(doc.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      'ToolSpear - Free Online Tools',
    );
    expect(doc.head.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
      'Free tools for images, PDFs, documents and more.',
    );
    expect(doc.head.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      'https://toolspear.online/og-image.png',
    );
    expect(doc.head.querySelector('meta[property="og:image:type"]')?.getAttribute('content')).toBe('image/png');
    expect(doc.head.querySelector('meta[property="og:image:width"]')?.getAttribute('content')).toBe('1200');
    expect(doc.head.querySelector('meta[property="og:image:height"]')?.getAttribute('content')).toBe('630');
    expect(doc.head.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe(
      'summary_large_image',
    );
    expect(doc.head.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(
      'ToolSpear - Free Online Tools',
    );
    expect(doc.head.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(
      'Free tools for images, PDFs, documents and more.',
    );
    expect(doc.head.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(
      'https://toolspear.online/og-image.png',
    );
    expect(doc.head.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
    expect(doc.head.querySelectorAll('meta[name="twitter:image"]')).toHaveLength(1);
  });

  it('updates document.head social metadata via SeoHead without duplicate meta tags across route changes', () => {
    document.head.innerHTML = '';
    const { rerender } = render(
      createElement(SeoHead, {
        title: HOME_SEO.metaTitle,
        description: HOME_SEO.metaDescription,
        ogTitle: HOME_SEO.ogTitle,
        ogDescription: HOME_SEO.ogDescription,
        canonicalPath: '/',
      }),
    );

    const expectedOrigin = resolveConfiguredOrigin();
    expect(expectedOrigin).toBe('https://toolspear.online');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://toolspear.online/',
    );
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
      'https://toolspear.online/',
    );
    expect(document.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      'ToolSpear - Free Online Tools',
    );
    expect(document.head.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
      'Free tools for images, PDFs, documents and more.',
    );
    expect(document.head.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
    expect(document.head.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      `${expectedOrigin}/og-image.png`,
    );
    expect(document.head.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe(
      'summary_large_image',
    );
    expect(document.head.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(
      'ToolSpear - Free Online Tools',
    );
    expect(document.head.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(
      'Free tools for images, PDFs, documents and more.',
    );
    expect(document.head.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(
      `${expectedOrigin}/og-image.png`,
    );

    const pdfMeta = resolveRouteMetaForPath('/pdf-merge');
    rerender(
      createElement(SeoHead, {
        title: pdfMeta.title,
        description: pdfMeta.description,
        canonicalPath: pdfMeta.path,
      }),
    );

    expect(document.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[property="og:description"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[name="twitter:card"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[name="twitter:title"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[name="twitter:description"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[name="twitter:image"]')).toHaveLength(1);
    expect(document.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      pdfMeta.title,
    );
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://toolspear.online/pdf-merge',
    );
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
      'https://toolspear.online/pdf-merge',
    );

    // Non-indexable 404 routes must remove canonical and og:url tags
    rerender(
      createElement(SeoHead, {
        title: '404 Page Not Found | ToolSpear',
        description: 'Page not found.',
        canonicalPath: '/404',
        robots: 'noindex, nofollow',
      }),
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow',
    );
  });

  it('defaults deployment origin to https://toolspear.online and never emits .vercel.app preview URLs as canonical', () => {
    expect(PRODUCTION_SITE_URL).toBe('https://toolspear.online');
    expect(resolveDeploymentSiteUrl({})).toBe('https://toolspear.online');
    expect(
      resolveDeploymentSiteUrl({
        VERCEL_ENV: 'production',
        VERCEL_PROJECT_PRODUCTION_URL: 'toolnest-gray-two.vercel.app',
      }),
    ).toBe('https://toolspear.online');
    expect(
      resolveDeploymentSiteUrl({
        SITE_URL: 'https://toolnest-gray-two.vercel.app/',
        VITE_SITE_URL: 'https://toolnest-gray-two.vercel.app/',
      }),
    ).toBe('https://toolspear.online');

    const vercelPreviewRejected = validateProductionEnv({
      SITE_URL: 'https://toolnest-gray-two.vercel.app/',
      VITE_SITE_URL: 'https://toolnest-gray-two.vercel.app/',
      VITE_CONTACT_EMAIL: 'support@toolspear.online',
    });
    expect(vercelPreviewRejected.ok).toBe(false);
    expect(vercelPreviewRejected.errors.some((e) => e.includes('.vercel.app'))).toBe(true);
  });

  it('validates required production environment variables without inventing defaults', () => {
    const empty = validateProductionEnv({});
    expect(empty.ok).toBe(false);
    expect(empty.missing).toContain('SITE_URL / VITE_SITE_URL');
    expect(empty.missing).toContain('VITE_CONTACT_EMAIL');

    const badEmail = validateProductionEnv({
      SITE_URL: 'https://toolspear.example',
      VITE_SITE_URL: 'https://toolspear.example',
      VITE_CONTACT_EMAIL: 'not-an-email',
    });
    expect(badEmail.ok).toBe(false);
    expect(badEmail.errors.some((e) => e.includes('VITE_CONTACT_EMAIL'))).toBe(true);

    const mismatched = validateProductionEnv({
      SITE_URL: 'https://one.example',
      VITE_SITE_URL: 'https://two.example',
      VITE_CONTACT_EMAIL: 'support@toolspear.example',
    });
    expect(mismatched.ok).toBe(false);
    expect(mismatched.errors.some((e) => e.includes('match'))).toBe(true);

    const valid = validateProductionEnv({
      SITE_URL: 'https://toolspear.example',
      VITE_SITE_URL: 'https://toolspear.example',
      VITE_CONTACT_EMAIL: 'support@toolspear.example',
    });
    expect(valid.ok).toBe(true);
    expect(valid.siteUrl).toBe('https://toolspear.example');
  });
});
