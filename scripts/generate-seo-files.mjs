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

export const PRODUCTION_SITE_URL = 'https://toolspear.online';

/** @param {unknown} raw */
export function isVercelPreviewOrigin(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return host === 'vercel.app' || host.endsWith('.vercel.app');
  } catch {
    return false;
  }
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
  if (explicit && !isVercelPreviewOrigin(explicit)) {
    return explicit;
  }
  if (effectiveEnv.VERCEL_ENV === 'production' && effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL) {
    const vercelProd = normalizeSiteUrl(`https://${effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL}`);
    if (vercelProd && !isVercelPreviewOrigin(vercelProd)) {
      return vercelProd;
    }
  }
  return PRODUCTION_SITE_URL;
}

/**
 * Validates required production deployment configuration without allowing Vercel preview origins.
 * @param {Record<string, string | undefined>} [env]
 */
export function validateProductionEnv(env) {
  const effectiveEnv =
    env ?? {
      ...loadDotEnvFiles(),
      ...process.env,
    };
  /** @type {string[]} */
  const missing = [];
  /** @type {string[]} */
  const errors = [];

  const rawExplicit = normalizeSiteUrl(effectiveEnv.SITE_URL || effectiveEnv.VITE_SITE_URL || '');
  const vercelCustom =
    effectiveEnv.VERCEL_ENV === 'production' && effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL
      ? normalizeSiteUrl(`https://${effectiveEnv.VERCEL_PROJECT_PRODUCTION_URL}`)
      : '';

  let siteUrl = '';
  if (rawExplicit) {
    if (isVercelPreviewOrigin(rawExplicit)) {
      errors.push('SITE_URL / VITE_SITE_URL must use the production domain (https://toolspear.online), not a .vercel.app preview URL.');
    } else {
      siteUrl = rawExplicit;
    }
  } else if (vercelCustom && !isVercelPreviewOrigin(vercelCustom)) {
    siteUrl = vercelCustom;
  }

  if (!siteUrl && errors.length === 0) {
    missing.push('SITE_URL / VITE_SITE_URL');
  } else if (
    effectiveEnv.SITE_URL &&
    effectiveEnv.VITE_SITE_URL &&
    normalizeSiteUrl(effectiveEnv.SITE_URL) !== normalizeSiteUrl(effectiveEnv.VITE_SITE_URL)
  ) {
    errors.push('SITE_URL and VITE_SITE_URL must match when both are configured.');
  }

  const contactEmail = String(effectiveEnv.VITE_CONTACT_EMAIL || '').trim();
  if (!contactEmail) {
    missing.push('VITE_CONTACT_EMAIL');
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    errors.push('VITE_CONTACT_EMAIL must be a valid email address.');
  }

  return {
    ok: missing.length === 0 && errors.length === 0,
    missing,
    errors,
    siteUrl,
  };
}

export async function runGenerator() {
  const effectiveEnv = {
    ...loadDotEnvFiles(),
    ...process.env,
  };
  if (String(effectiveEnv.REQUIRE_PRODUCTION_ENV || '').toLowerCase() === 'true') {
    const check = validateProductionEnv(effectiveEnv);
    if (!check.ok) {
      const details = [
        ...(check.missing.length > 0 ? [`Missing: ${check.missing.join(', ')}`] : []),
        ...check.errors,
      ].join('; ');
      throw new Error(`Production environment validation failed (${details}).`);
    }
  }

  const rawManifest = await readFile(MANIFEST_PATH, 'utf8');
  const parsed = JSON.parse(rawManifest);
  const routes = Array.isArray(parsed.routes) ? parsed.routes : [];
  const normalizedSiteUrl = resolveDeploymentSiteUrl(effectiveEnv);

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
