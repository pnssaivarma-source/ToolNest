import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'src', 'seo', 'routesManifest.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

/**
 * Lightweight zero-dependency `.env*` reader matching Vite load priority without pulling `vite`/`esbuild` into jsdom test bundles.
 * @returns {Record<string, string | undefined>}
 */
function loadDotEnvFiles() {
  /** @type {Record<string, string>} */
  const merged = {};
  const candidates = ['.env', '.env.local', '.env.production', '.env.production.local'];
  for (const file of candidates) {
    const full = path.join(ROOT_DIR, file);
    if (!existsSync(full)) continue;
    const raw = readFileSync(full, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      merged[key] = val;
    }
  }
  return merged;
}

/** @param {unknown} raw */
export function normalizeSiteUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid SITE_URL "${trimmed}". Expected a full URL such as https://example.com`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid SITE_URL protocol "${parsed.protocol}". Expected http: or https:.`);
  }
  return trimmed;
}

/**
 * @param {Array<{ path?: string, changefreq?: string, priority?: string }>} routes
 * @param {string} siteUrl
 * @param {string} [lastmod]
 */
export function buildSitemapXml(routes, siteUrl, lastmod = new Date().toISOString().slice(0, 10)) {
  const normalizedBase = normalizeSiteUrl(siteUrl);
  const seen = new Set();
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];

  if (!normalizedBase) {
    lines.push(
      '  <!-- Production domain not configured (SITE_URL unset). Production sitemap URLs are omitted until SITE_URL=https://yourdomain.com is provided at build time. -->',
    );
  } else {
    for (const entry of routes) {
      if (!entry.path || entry.path === '/404' || seen.has(entry.path)) continue;
      seen.add(entry.path);
      const fullLoc = `${normalizedBase}${entry.path === '/' ? '/' : entry.path}`;
      lines.push('  <url>');
      lines.push(`    <loc>${fullLoc}</loc>`);
      lines.push(`    <lastmod>${lastmod}</lastmod>`);
      lines.push(`    <changefreq>${entry.changefreq || 'monthly'}</changefreq>`);
      lines.push(`    <priority>${entry.priority || '0.8'}</priority>`);
      lines.push('  </url>');
    }
  }

  lines.push('</urlset>');
  return `${lines.join('\n')}\n`;
}

/**
 * @param {string} xml
 * @param {number} expectedCount
 */
export function validateSitemapXml(xml, expectedCount) {
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
    throw new Error('Invalid sitemap.xml: missing XML declaration.');
  }
  if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !xml.includes('</urlset>')) {
    throw new Error('Invalid sitemap.xml: missing <urlset> wrapper.');
  }
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== expectedCount) {
    throw new Error(`Invalid sitemap.xml: expected ${expectedCount} URLs, found ${locs.length}.`);
  }
  const uniqueLocs = new Set(locs);
  if (uniqueLocs.size !== locs.length) {
    throw new Error('Invalid sitemap.xml: duplicate <loc> entries found.');
  }
  for (const loc of locs) {
    if (loc.endsWith('/404')) {
      throw new Error(`Invalid sitemap.xml: /404 must not be included (${loc}).`);
    }
    const parsed = new URL(loc);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`Invalid sitemap.xml URL protocol: ${loc}`);
    }
  }
  return locs.length;
}

/** @param {string} siteUrl */
export function buildRobotsTxt(siteUrl) {
  const normalizedBase = normalizeSiteUrl(siteUrl);
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /404',
    '',
  ];
  if (normalizedBase) {
    lines.push(`Sitemap: ${normalizedBase}/sitemap.xml`);
  } else {
    lines.push('# Production domain not configured (SITE_URL unset). Set SITE_URL=https://yourdomain.com and run build to append Sitemap URL.');
  }
  return `${lines.join('\n')}\n`;
}

/** @param {Record<string, string | undefined>} [env] */
export function resolveDeploymentSiteUrl(env) {
  const effectiveEnv =
    env ?? {
      ...loadDotEnvFiles(),
      ...process.env,
    };
  const explicit = normalizeSiteUrl(effectiveEnv.SITE_URL || effectiveEnv.VITE_SITE_URL || '');
  if (explicit) return explicit;
  if (effectiveEnv.VERCEL_ENV === 'production' && effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL) {
    return normalizeSiteUrl(`https://${effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return '';
}

export async function runGenerator() {
  const rawManifest = await readFile(MANIFEST_PATH, 'utf8');
  const parsed = JSON.parse(rawManifest);
  const routes = Array.isArray(parsed.routes) ? parsed.routes : [];
  const normalizedSiteUrl = resolveDeploymentSiteUrl();

  const sitemapXml = buildSitemapXml(routes, normalizedSiteUrl);
  if (normalizedSiteUrl) {
    validateSitemapXml(sitemapXml, routes.length);
  }
  const robotsTxt = buildRobotsTxt(normalizedSiteUrl);

  await writeFile(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
  await writeFile(path.join(PUBLIC_DIR, 'robots.txt'), robotsTxt, 'utf8');

  return { routeCount: routes.length, siteUrl: normalizedSiteUrl };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const argPath = realpathSync(path.resolve(process.argv[1]));
    const selfPath = realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32'
      ? argPath.toLowerCase() === selfPath.toLowerCase()
      : argPath === selfPath;
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isMainModule()) {
  runGenerator()
    .then(({ routeCount, siteUrl }) => {
      console.log(
        `[seo] Generated robots.txt and sitemap.xml (${routeCount} routes${
          siteUrl ? `, origin=${siteUrl}` : ', SITE_URL unset — omitted invented domain'
        }).`,
      );
    })
    .catch((err) => {
      console.error('[seo] Failed to generate SEO files:', err);
      process.exit(1);
    });
}
