import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEGACY_REDIRECTS = [
  { source: '/image-crop-studio', destination: '/image-cropper', permanent: true },
  { source: '/image-metadata', destination: '/image-metadata-inspector', permanent: true },
  { source: '/image-dpi', destination: '/image-dpi-checker', permanent: true },
  { source: '/color-palette', destination: '/color-palette-extractor', permanent: true },
  { source: '/contact-sheet', destination: '/contact-sheet-generator', permanent: true },
  { source: '/pdf-merge-split', destination: '/pdf-merge', permanent: true },
  { source: '/document-scanner', destination: '/image-to-pdf', permanent: true },
  { source: '/pdf-page-numbers', destination: '/pdf-page-numbering', permanent: true },
  { source: '/pdf-protect-unlock', destination: '/pdf-protect', permanent: true },
  { source: '/ocr-image-pdf-to-text', destination: '/pdf-ocr', permanent: true },
  { source: '/digital-signature', destination: '/pdf-signature', permanent: true },
  { source: '/pdf-metadata', destination: '/pdf-metadata-editor', permanent: true },
  { source: '/pdf-booklet', destination: '/pdf-booklet-maker', permanent: true },
  { source: '/meeting-minutes', destination: '/meeting-minutes-maker', permanent: true },
];

export const CANONICAL_HOST_REDIRECTS = [
  {
    source: '/:path*',
    has: [{ type: 'host', value: 'toolnest-gray-two.vercel.app' }],
    destination: 'https://toolspear.online/:path*',
    permanent: true,
  },
];

export const LEGACY_REDIRECT_MAP = Object.fromEntries(
  LEGACY_REDIRECTS.map((r) => [r.source, r.destination]),
);

function parseOrigin(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : '';
  } catch {
    return '';
  }
}

export function resolveOptionalModelCdnOrigin(env = process.env) {
  return parseOrigin(env.VITE_MODEL_CDN_URL);
}

export function resolveVerifiedAnalyticsOrigins(env = process.env) {
  const origins = new Set();
  const provider = String(env.VITE_ANALYTICS_PROVIDER || '').trim().toLowerCase();
  if (provider === 'umami') {
    const origin = parseOrigin(env.VITE_UMAMI_SCRIPT_URL);
    if (origin) origins.add(origin);
  } else if (provider === 'plausible') {
    const origin = parseOrigin(env.VITE_PLAUSIBLE_SCRIPT_URL);
    if (origin) origins.add(origin);
  }
  return Array.from(origins);
}

/**
 * Single source of truth for Content-Security-Policy and transport headers.
 * Verified external CDN origins:
 *   - https://huggingface.co + https://*.hf.co (MODNet ONNX resolver & Xet/LFS CDN redirect endpoints)
 *   - https://cdn.jsdelivr.net (Tesseract 4.0.0_best_int traineddata CDN)
 * Additional origins are included ONLY when explicitly configured via env vars.
 * HSTS is emitted ONLY when ENABLE_HSTS=true after HTTPS availability across all subdomains is verified.
 */
export function buildSecurityHeaders(env = process.env, options = {}) {
  const {
    isProductionHttps = false,
    enableHsts = String(env.ENABLE_HSTS || '').toLowerCase() === 'true',
  } = options;

  const modelOrigin = resolveOptionalModelCdnOrigin(env);
  const analyticsOrigins = resolveVerifiedAnalyticsOrigins(env);

  const scriptSrc = ["'self'", "'wasm-unsafe-eval'", ...analyticsOrigins];
  const connectSrc = [
    "'self'",
    'blob:',
    'data:',
    'https://huggingface.co',
    'https://*.hf.co',
    'https://cdn.jsdelivr.net',
    ...(modelOrigin ? [modelOrigin] : []),
    ...analyticsOrigins,
  ];

  const cspDirectives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProductionHttps ? ['upgrade-insecure-requests'] : []),
  ];

  /** @type {Record<string, string>} */
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Content-Security-Policy': cspDirectives.join('; '),
  };

  if (isProductionHttps && enableHsts) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  }

  return headers;
}

export function buildVercelConfig(env = process.env) {
  const headersMap = buildSecurityHeaders(env, { isProductionHttps: true });
  return {
    cleanUrls: true,
    trailingSlash: false,
    headers: [
      {
        source: '/(.*)',
        headers: Object.entries(headersMap).map(([key, value]) => ({ key, value })),
      },
      {
        source: '/(og-image\\.png|favicon\\.svg|favicon-32\\.png|favicon-48\\.png|apple-touch-icon\\.png|icon-192\\.png|icon-512\\.png|site\\.webmanifest)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
        ],
      },
      {
        source: '/(robots\\.txt|sitemap\\.xml)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
        ],
      },
      {
        source: '/((?!assets/).*\\.wasm)',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/wasm',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
        ],
      },
      {
        source: '/assets/(.*\\.wasm)',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/wasm',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/assets/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ],
    redirects: [...LEGACY_REDIRECTS, ...CANONICAL_HOST_REDIRECTS],
  };
}

export function syncVercelConfig(rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')) {
  const target = path.join(rootDir, 'vercel.json');
  const nextJson = `${JSON.stringify(buildVercelConfig(process.env), null, 2)}\n`;
  let prev = '';
  try {
    prev = readFileSync(target, 'utf8');
  } catch {
    prev = '';
  }
  if (prev !== nextJson) {
    writeFileSync(target, nextJson, 'utf8');
    return true;
  }
  return false;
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
  const changed = syncVercelConfig();
  console.log(`[hosting-config] vercel.json ${changed ? 'synchronized' : 'already up to date'}.`);
}
