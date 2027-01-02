import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildSecurityHeaders,
  buildVercelConfig,
  CANONICAL_HOST_REDIRECTS,
  LEGACY_REDIRECTS,
} from '../../scripts/hosting-config.mjs';

describe('hosting-config single source of truth & security headers', () => {
  it('excludes unverified wildcards, HSTS by default, and placeholder origins', () => {
    const previewHeaders = buildSecurityHeaders({}, { isProductionHttps: false });
    const csp = previewHeaders['Content-Security-Policy'];

    expect(csp).toContain('https://huggingface.co');
    expect(csp).toContain('https://*.hf.co');
    expect(csp).toContain('https://cdn.jsdelivr.net');
    expect(csp).not.toContain('https://*.huggingface.co');
    expect(csp).not.toContain('https://*.r2.dev');
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(previewHeaders['Strict-Transport-Security']).toBeUndefined();
  });

  it('adds upgrade-insecure-requests for production HTTPS and gates HSTS strictly on ENABLE_HSTS=true', () => {
    const prodNoHsts = buildSecurityHeaders({}, { isProductionHttps: true });
    expect(prodNoHsts['Content-Security-Policy']).toContain('upgrade-insecure-requests');
    expect(prodNoHsts['Strict-Transport-Security']).toBeUndefined();

    const prodWithHsts = buildSecurityHeaders(
      { ENABLE_HSTS: 'true' },
      { isProductionHttps: true },
    );
    expect(prodWithHsts['Strict-Transport-Security']).toBe(
      'max-age=63072000; includeSubDomains; preload',
    );
  });

  it('forwards verified VITE_MODEL_CDN_URL origin into CSP without leaking private secrets', () => {
    const headers = buildSecurityHeaders(
      {
        VITE_MODEL_CDN_URL: 'https://models.example-cdn.net/v1/assets',
        PRIVATE_API_SECRET: 'super-secret-value-never-in-csp',
      },
      { isProductionHttps: false },
    );
    const csp = headers['Content-Security-Policy'];

    expect(csp).toContain('https://models.example-cdn.net');
    expect(csp).not.toContain('/v1/assets');
    expect(csp).not.toContain('super-secret-value-never-in-csp');
  });

  it('keeps vercel.json synchronized and limits immutable caching to content-hashed /assets/', () => {
    const raw = readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8');
    const parsed = JSON.parse(raw);
    const expected = buildVercelConfig({});

    expect(parsed).toEqual(expected);
    expect(parsed.redirects).toEqual([...LEGACY_REDIRECTS, ...CANONICAL_HOST_REDIRECTS]);

    const unhashedWasmIdx = parsed.headers.findIndex(
      (h: { source: string }) => h.source === '/((?!assets/).*\\.wasm)',
    );
    const assetWasmIdx = parsed.headers.findIndex(
      (h: { source: string }) => h.source === '/assets/(.*\\.wasm)',
    );
    const assetsIdx = parsed.headers.findIndex((h: { source: string }) => h.source === '/assets/(.*)');
    expect(unhashedWasmIdx).toBeGreaterThan(-1);
    expect(assetWasmIdx).toBeGreaterThan(-1);
    expect(assetsIdx).toBeGreaterThan(unhashedWasmIdx);

    const unhashedWasmHeaders = Object.fromEntries(
      parsed.headers[unhashedWasmIdx].headers.map((x: { key: string; value: string }) => [x.key, x.value]),
    );
    expect(unhashedWasmHeaders['Content-Type']).toBe('application/wasm');
    expect(unhashedWasmHeaders['Cache-Control']).toBe('public, max-age=3600, must-revalidate');

    const assetWasmHeaders = Object.fromEntries(
      parsed.headers[assetWasmIdx].headers.map((x: { key: string; value: string }) => [x.key, x.value]),
    );
    expect(assetWasmHeaders['Content-Type']).toBe('application/wasm');
    expect(assetWasmHeaders['Cache-Control']).toBe('public, max-age=31536000, immutable');

    const assetsHeaders = Object.fromEntries(
      parsed.headers[assetsIdx].headers.map((x: { key: string; value: string }) => [x.key, x.value]),
    );
    expect(assetsHeaders['Cache-Control']).toBe('public, max-age=31536000, immutable');

    // Non-asset WASM matches unhashed rule only, whereas hashed /assets/*.wasm never matches short-TTL rule
    const unhashedRegex = new RegExp(`^${parsed.headers[unhashedWasmIdx].source}$`);
    const assetWasmRegex = new RegExp(`^${parsed.headers[assetWasmIdx].source}$`);
    expect(unhashedRegex.test('/qpdf.wasm')).toBe(true);
    expect(unhashedRegex.test('/assets/qpdf-B7vamGNu.wasm')).toBe(false);
    expect(assetWasmRegex.test('/assets/qpdf-B7vamGNu.wasm')).toBe(true);
  });

  it('resolves Vite config via loadEnv so VITE_MODEL_CDN_URL reaches preview CSP without exposing private env vars', () => {
    const probeScript = `
      import { resolveConfig } from 'vite';
      const resolved = await resolveConfig(
        { mode: 'production', configFile: 'vite.config.ts' },
        'serve',
      );
      console.log(JSON.stringify({
        csp: resolved.preview?.headers?.['Content-Security-Policy'] ?? '',
        hasInternalSecretInEnv: 'INTERNAL_SECRET_KEY' in (resolved.env ?? {}),
      }));
    `;
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', probeScript], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: {
        ...process.env,
        VITE_MODEL_CDN_URL: 'https://cdn-check.example.com/models',
        INTERNAL_SECRET_KEY: 'private-should-never-reach-client',
      },
    });
    const result = JSON.parse(stdout.trim());

    expect(result.csp).toContain('https://cdn-check.example.com');
    expect(result.csp).not.toContain('private-should-never-reach-client');
    expect(result.hasInternalSecretInEnv).toBe(false);
  });

  it('allows configured Umami/Plausible analytics origins and ignores legacy Google Analytics IDs', () => {
    const gaIgnored = buildSecurityHeaders(
      { VITE_GA_MEASUREMENT_ID: 'G-LEGACY1234' },
      { isProductionHttps: false },
    )['Content-Security-Policy'];
    expect(gaIgnored).not.toContain('googletagmanager.com');
    expect(gaIgnored).not.toContain('google-analytics.com');

    const umamiCsp = buildSecurityHeaders(
      {
        VITE_ANALYTICS_PROVIDER: 'umami',
        VITE_UMAMI_SCRIPT_URL: 'https://analytics.toolspear.example/script.js',
      },
      { isProductionHttps: false },
    )['Content-Security-Policy'];
    expect(umamiCsp).toContain('https://analytics.toolspear.example');
  });
});
