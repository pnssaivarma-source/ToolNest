import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizeSiteUrl, resolveDeploymentSiteUrl } from './generate-seo-files.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SSR_DIR = path.join(ROOT_DIR, '.prerender-ssr');
const VITE_MANIFEST_PATH = path.join(DIST_DIR, '.vite', 'manifest.json');
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'seo', 'routesManifest.json');

const HEAVY_VENDOR_PREFIXES = [
  'vendor-pdf-lib',
  'vendor-pdfjs',
  'vendor-heic',
  'vendor-onnx',
  'vendor-tesseract',
  'vendor-qpdf',
  'vendor-mammoth',
  'vendor-docx',
  'vendor-jszip',
  'vendor-fontkit',
];

/**
 * Maps a canonical route entry to the client source module keys it preloads before hydrateRoot.
 * @param {{ path: string, kind: string, studioId?: string, opId?: string, toolId?: string }} entry
 * @returns {string[]}
 */
function resolveRouteSourceKeys(entry) {
  if (entry.path === '/about' || entry.path === '/contact' || entry.path === '/privacy-policy' || entry.path === '/terms' || entry.path === '/cookie-policy') {
    return ['src/pages/TrustAndLegalPages.tsx'];
  }
  if (entry.path === '/pro') {
    return ['src/pages/ProPlanPage.tsx'];
  }
  if (entry.studioId === 'image-studio') {
    const op = entry.opId;
    const opKey =
      op === 'image-cropper'
        ? 'src/tools/image-crop-studio/ImageCropStudio.tsx'
        : op === 'background-remover'
          ? 'src/tools/background-remover/BackgroundRemover.tsx'
          : op === 'heic-converter' || op === 'image-metadata' || op === 'image-dpi' || op === 'color-palette' || op === 'contact-sheet'
            ? 'src/tools/image-studio/ImageInspectPanel.tsx'
            : 'src/tools/image-studio/ImageBatchOps.tsx';
    return ['src/tools/image-studio/ImageStudio.tsx', opKey];
  }
  if (entry.studioId === 'pdf-studio') {
    const op = entry.opId ?? 'pdf-merge';
    let opKey = 'src/tools/pdf-studio/PdfDocumentOpsPanel.tsx';
    if (op === 'pdf-merge' || op === 'pdf-split') opKey = 'src/tools/pdf-tools/PdfTool.tsx';
    else if (op === 'pdf-page-organizer') opKey = 'src/tools/pdf-page-organizer/PdfPageOrganizer.tsx';
    else if (op === 'pdf-to-image') opKey = 'src/tools/pdf-to-image/PdfToImage.tsx';
    else if (op === 'image-to-pdf') opKey = 'src/tools/pdf-studio/ImageToPdfPanel.tsx';
    else if (op === 'pdf-to-word') opKey = 'src/tools/pdf-to-word/PdfToWord.tsx';
    else if (op === 'word-to-pdf') opKey = 'src/tools/word-to-pdf/WordToPdf.tsx';
    else if (op === 'pdf-ocr') opKey = 'src/tools/ocr-tool/OcrTool.tsx';
    else if (op === 'pdf-redaction') opKey = 'src/tools/pdf-studio/PdfRedactionPanel.tsx';
    else if (op === 'pdf-signature') opKey = 'src/tools/digital-signature/DigitalSignatureCreator.tsx';
    else if (op === 'pdf-protect' || op === 'pdf-unlock') opKey = 'src/tools/pdf-protect/PdfProtectTool.tsx';
    return ['src/tools/pdf-studio/PdfStudio.tsx', opKey];
  }
  if (entry.studioId === 'document-studio') {
    const op = entry.opId ?? 'resume-builder';
    const opKey =
      op === 'resume-builder'
        ? 'src/tools/resume-builder/ResumeBuilder.tsx'
        : op === 'invoice-generator'
          ? 'src/tools/invoice-generator/InvoiceGenerator.tsx'
          : op === 'certificate-generator'
            ? 'src/tools/document-studio/CertificateGeneratorPanel.tsx'
            : 'src/tools/document-studio/DocumentStudioPanels.tsx';
    return ['src/tools/document-studio/DocumentStudio.tsx', opKey];
  }
  if (entry.toolId) {
    const toolMap = {
      'json-csv-converter': 'src/tools/json-csv/JsonCsvConverter.tsx',
      'universal-file-converter': 'src/tools/universal-converter/UniversalConverter.tsx',
      'percentage-calculator': 'src/tools/percentage-calculator/PercentageCalculator.tsx',
      'unit-converter': 'src/tools/unit-converter/UnitConverter.tsx',
    };
    const key = toolMap[entry.toolId];
    return key ? [key, 'src/components/StandaloneToolSeoFooter.tsx'] : ['src/components/StandaloneToolSeoFooter.tsx'];
  }
  return [];
}

/**
 * Collects modulepreload hrefs for a route from Vite's build manifest.
 * @param {Record<string, { file?: string, imports?: string[] }>} viteManifest
 * @param {string[]} sourceKeys
 * @param {string} templateHtml
 * @returns {string[]}
 */
function collectRoutePreloadTags(viteManifest, sourceKeys, templateHtml) {
  const seenFiles = new Set();
  const visitedKeys = new Set();
  const tags = [];

  /** @param {string} key */
  function visit(key) {
    if (visitedKeys.has(key)) return;
    visitedKeys.add(key);
    const rec = viteManifest[key];
    if (!rec) return;
    if (rec.file && !seenFiles.has(rec.file)) {
      seenFiles.add(rec.file);
      const baseName = path.basename(rec.file);
      const isHeavyVendor = HEAVY_VENDOR_PREFIXES.some((prefix) => baseName.startsWith(prefix));
      const href = `/${rec.file.replace(/^\/+/, '')}`;
      if (!isHeavyVendor && rec.file.endsWith('.js') && !templateHtml.includes(href)) {
        tags.push(`    <link rel="modulepreload" crossorigin href="${escapeHtml(href)}">`);
      }
    }
    if (Array.isArray(rec.imports)) {
      for (const imp of rec.imports) {
        visit(imp);
      }
    }
  }

  for (const key of sourceKeys) {
    visit(key);
  }
  return tags;
}

/** @param {unknown} value */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * @param {{ path: string, kind: string, name?: string, title: string, description: string, ogTitle?: string, ogDescription?: string, robots: string, ogType: string, ogImagePath: string }} meta
 * @param {string} siteUrl
 */
export function buildPrerenderHeadTags(meta, siteUrl) {
  const origin = normalizeSiteUrl(siteUrl);
  const fullCanonical = origin ? `${origin}${meta.path === '/' ? '/' : meta.path}` : '';
  const fullOgImage = origin ? `${origin}${meta.ogImagePath}` : meta.ogImagePath;
  const socialTitle = meta.ogTitle || meta.title;
  const socialDescription = meta.ogDescription || meta.description;

  const lines = [
    `    <meta name="description" content="${escapeHtml(meta.description)}" />`,
    `    <meta name="robots" content="${escapeHtml(meta.robots)}" />`,
    `    <meta property="og:site_name" content="ToolSpear" />`,
    `    <meta property="og:type" content="${escapeHtml(meta.ogType)}" />`,
    `    <meta property="og:title" content="${escapeHtml(socialTitle)}" />`,
    `    <meta property="og:description" content="${escapeHtml(socialDescription)}" />`,
    `    <meta property="og:image" content="${escapeHtml(fullOgImage)}" />`,
    `    <meta property="og:image:type" content="image/png" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(socialTitle)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(socialDescription)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(fullOgImage)}" />`,
  ];

  if (fullCanonical && meta.robots.startsWith('index')) {
    lines.push(`    <link rel="canonical" href="${escapeHtml(fullCanonical)}" />`);
    lines.push(`    <meta property="og:url" content="${escapeHtml(fullCanonical)}" />`);
  } else if (meta.robots.startsWith('index')) {
    lines.push(
      `    <!-- Production SITE_URL not configured: set SITE_URL=https://yourdomain.com before building to emit absolute canonical and og:url tags. -->`,
    );
  }

  if (meta.robots.startsWith('index')) {
    const ldType =
      meta.kind === 'home'
        ? 'WebSite'
        : meta.kind === 'tool'
          ? 'SoftwareApplication'
          : meta.kind === 'category'
            ? 'CollectionPage'
            : 'WebPage';
    const ldObj =
      ldType === 'SoftwareApplication'
        ? {
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: meta.name || meta.title,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any (Web Browser)',
          description: meta.description,
          ...(fullCanonical ? { url: fullCanonical } : {}),
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        }
        : {
          '@context': 'https://schema.org',
          '@type': ldType,
          name: meta.name || 'ToolSpear',
          description: meta.description,
          ...(fullCanonical ? { url: fullCanonical } : {}),
        };
    lines.push(
      `    <script type="application/ld+json" data-seo-ld="true">${JSON.stringify(ldObj).replace(/</g, '\\u003c')}</script>`,
    );
  }

  lines.push(`    <title>${escapeHtml(meta.title)}</title>`);
  return lines.join('\n');
}

/**
 * @param {string} templateHtml
 * @param {{ html: string, meta: { path: string, kind: string, name?: string, title: string, description: string, robots: string, ogType: string, ogImagePath: string }, siteUrl: string }} opts
 */
export function injectPrerenderedDocument(templateHtml, { html, meta, siteUrl }) {
  const headBlockPattern = /<!--seo-head:start-->[\s\S]*?<!--seo-head:end-->/;
  const rootPattern = /<div id="root">(?:<!--app-html-->)?<\/div>/;

  if (!headBlockPattern.test(templateHtml)) {
    throw new Error('dist/index.html is missing <!--seo-head:start-->...<!--seo-head:end--> markers.');
  }
  if (!rootPattern.test(templateHtml)) {
    throw new Error('dist/index.html is missing <div id="root"><!--app-html--></div> container.');
  }

  const headTags = buildPrerenderHeadTags(meta, siteUrl);
  const withHead = templateHtml.replace(
    headBlockPattern,
    `<!--seo-head:start-->\n${headTags}\n    <!--seo-head:end-->`,
  );

  return withHead.replace(
    rootPattern,
    () => `<div id="root" data-prerender-path="${escapeHtml(meta.path)}">${html}</div>`,
  );
}

/** @param {string} routePath */
function resolveOutputHtmlPaths(routePath) {
  if (routePath === '/') {
    return [path.join(DIST_DIR, 'index.html')];
  }
  const slug = routePath.replace(/^\/+/, '').replace(/\/+$/, '');
  return [
    path.join(DIST_DIR, `${slug}.html`),
    path.join(DIST_DIR, slug, 'index.html'),
  ];
}

async function runPrerender() {
  const templateHtml = await readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
  let viteManifest = {};
  try {
    viteManifest = JSON.parse(await readFile(VITE_MANIFEST_PATH, 'utf8'));
  } catch {
    viteManifest = {};
  }
  const manifestRaw = await readFile(MANIFEST_PATH, 'utf8');
  const routes = JSON.parse(manifestRaw).routes;
  const ssrEntryUrl = pathToFileURL(path.join(SSR_DIR, 'entry-server.js')).href;
  const serverModule = await import(ssrEntryUrl);

  const renderPrerenderedRoute = serverModule.renderPrerenderedRoute;
  const siteUrl = resolveDeploymentSiteUrl();

  const generatedFiles = [];
  const seenTitles = new Set();
  const seenDescriptions = new Set();

  for (const entry of routes) {
    const { html, meta } = await renderPrerenderedRoute(entry.path);
    if (
      !html ||
      html.includes('Loading workspace...') ||
      html.includes('Loading PDF workspace...') ||
      html.includes('Loading Document workspace...') ||
      html.includes('Loading Image Cropper...') ||
      html.includes('Loading Background Remover...')
    ) {
      throw new Error(`Prerendered output for ${entry.path} left unresolved Suspense fallback.`);
    }
    if (seenTitles.has(meta.title)) {
      throw new Error(`Duplicate prerendered <title> detected for ${entry.path}: ${meta.title}`);
    }
    if (seenDescriptions.has(meta.description)) {
      throw new Error(`Duplicate prerendered meta description detected for ${entry.path}`);
    }
    seenTitles.add(meta.title);
    seenDescriptions.add(meta.description);

    let fullHtml = injectPrerenderedDocument(templateHtml, { html, meta, siteUrl });
    const preloadTags = collectRoutePreloadTags(viteManifest, resolveRouteSourceKeys(entry), fullHtml);
    if (preloadTags.length > 0) {
      fullHtml = fullHtml.replace('  </head>', `${preloadTags.join('\n')}\n  </head>`);
    }
    for (const outPath of resolveOutputHtmlPaths(entry.path)) {
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, fullHtml, 'utf8');
    }
    generatedFiles.push(entry.path);
  }

  // Also emit static 404.html with noindex, nofollow for static hosts
  const notFoundRendered = await renderPrerenderedRoute('/404-not-found');
  const notFoundHtml = injectPrerenderedDocument(templateHtml, {
    html: notFoundRendered.html,
    meta: notFoundRendered.meta,
    siteUrl,
  });
  await writeFile(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf8');

  console.log(
    `[prerender] Prerendered ${generatedFiles.length} canonical routes (dist/index.html + ${generatedFiles.length - 1} route .html & /index.html files) + dist/404.html (${siteUrl ? `origin=${siteUrl}` : 'SITE_URL unset — omitted invented canonical domain'
    }).`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await runPrerender();
  } finally {
    await rm(SSR_DIR, { recursive: true, force: true });
    await rm(path.join(DIST_DIR, '.vite'), { recursive: true, force: true });
  }
}
