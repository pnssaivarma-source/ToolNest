import { createElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, StaticRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  clearStoredConsent,
  saveStoredConsent,
} from '../consent/consentManager';
import {
  applyConsentToScripts,
  registerManagedOptionalScript,
  unregisterManagedOptionalScript,
} from '../consent/scriptController';
import {
  trackDownloadCompleted,
  trackPageView,
  trackToolOpened,
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from './analyticsTracker';
import {
  classifyToolError,
  extractSafeOutputFormat,
  sanitizeAnalyticsPath,
  sanitizeAnalyticsProps,
  sanitizeVercelAnalyticsEvent,
} from './privacyFilter';
import {
  clearLocalTelemetryStore,
  computeDashboardSummary,
  readLocalTelemetryStore,
  TELEMETRY_STORAGE_KEY,
} from './telemetryStore';

describe('Phase 4 Privacy Analytics, Consent Gating & Internal Reporting Store', () => {
  beforeEach(() => {
    clearStoredConsent();
    clearLocalTelemetryStore();
    if (typeof window !== 'undefined') {
      window.__toolspearAnalyticsEvents = [];
    }
    unregisterManagedOptionalScript('test-umami');
    document.head
      .querySelectorAll('script[data-toolspear-managed-script]')
      .forEach((el) => el.remove());
    applyConsentToScripts(null);
  });

  it('sanitizes analytics metadata strictly and strips filenames, paths, and PII', () => {
    expect(sanitizeAnalyticsPath('/pdf-merge?token=secret#hash')).toBe('/pdf-merge');

    const cleaned = sanitizeAnalyticsProps({
      path: '/invoice-generator?customer=alice',
      toolId: 'invoice-generator',
      category: 'Document Studio',
      outputFormat: 'PDF',
      errorCode: 'size_limit',
      filename: 'secret-tax-return-2026.pdf',
      fileContent: 'CONFIDENTIAL REVENUE $500,000',
      email: 'alice@example.com',
      userAgent: 'Mozilla/5.0 ...',
    });

    expect(cleaned).toEqual({
      path: '/invoice-generator',
      toolId: 'invoice-generator',
      category: 'Document Studio',
      outputFormat: 'pdf',
      errorCode: 'size_limit',
    });
    expect(JSON.stringify(cleaned)).not.toContain('secret-tax-return');
    expect(JSON.stringify(cleaned)).not.toContain('CONFIDENTIAL');
    expect(JSON.stringify(cleaned)).not.toContain('alice@example.com');

    expect(extractSafeOutputFormat('application/pdf', 'Passport_Scan_Private.pdf')).toBe('pdf');
    expect(extractSafeOutputFormat(undefined, 'MyPhoto.JPEG')).toBe('jpg');

    expect(classifyToolError('Incorrect password for encrypted PDF')).toBe('encrypted_pdf');
    expect(classifyToolError('File exceeds 50 MB limit')).toBe('size_limit');
    expect(classifyToolError('Unable to load OCR language model from CDN')).toBe('network_error');
    expect(classifyToolError('Corrupted image header C:\\Users\\Alice\\secret.png')).toBe(
      'invalid_file',
    );
  });

  it('blocks analytics script injection and event recording before consent, then enables on opt-in and wipes on revocation', () => {
    const umamiTrackMock = vi.fn();
    window.umami = { track: umamiTrackMock };

    registerManagedOptionalScript({
      id: 'test-umami',
      category: 'analytics',
      src: 'https://analytics.example.invalid/script.js',
      defer: true,
      dataAttributes: {
        'data-website-id': 'site-123',
        'data-auto-track': 'false',
      },
    });
    applyConsentToScripts(null);

    // 1. Pre-consent: all events MUST be blocked & zero storage written
    expect(trackPageView('/pdf-merge', 'PDF Studio')).toBe(false);
    expect(trackToolOpened('pdf-merge', 'PDF Studio', '/pdf-merge')).toBe(false);
    expect(trackToolProcessingStarted('pdf-merge', 'PDF Studio')).toBe(false);
    expect(trackDownloadCompleted('application/pdf', 'private-contract.pdf')).toBe(false);
    expect(umamiTrackMock).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(TELEMETRY_STORAGE_KEY)).toBeNull();
    expect(document.querySelector('script[data-toolspear-managed-script="test-umami"]')).toBeNull();

    // 2. Grant analytics consent -> script loads & events record cleanly without filenames
    const optedIn = saveStoredConsent('custom', { analytics: true, advertising: false });
    applyConsentToScripts(optedIn);

    const scriptEl = document.querySelector<HTMLScriptElement>(
      'script[data-toolspear-managed-script="test-umami"]',
    );
    expect(scriptEl).not.toBeNull();
    expect(scriptEl?.getAttribute('data-website-id')).toBe('site-123');
    expect(scriptEl?.getAttribute('data-auto-track')).toBe('false');

    expect(trackPageView('/pdf-merge', 'PDF Studio')).toBe(true);
    expect(trackToolOpened('pdf-merge', 'PDF Studio', '/pdf-merge')).toBe(true);
    expect(trackToolProcessingStarted('pdf-merge', 'PDF Studio')).toBe(true);
    expect(trackToolProcessingSucceeded('pdf', 'pdf-merge', 'PDF Studio')).toBe(true);
    expect(
      trackDownloadCompleted(
        'application/pdf',
        'TopSecretMergerAgreement.pdf',
        'pdf-merge',
        'PDF Studio',
      ),
    ).toBe(true);
    expect(trackToolProcessingStarted('image-compressor', 'Image Studio')).toBe(true);
    expect(
      trackToolProcessingFailed('File exceeds 25 MB limit', 'image-compressor', 'Image Studio'),
    ).toBe(true);

    expect(umamiTrackMock).toHaveBeenCalled();
    const rawStored = window.localStorage.getItem(TELEMETRY_STORAGE_KEY) || '';
    expect(rawStored).toContain('pdf-merge');
    expect(rawStored).not.toContain('TopSecretMergerAgreement');

    const summary = computeDashboardSummary(readLocalTelemetryStore());
    expect(summary.hasData).toBe(true);
    expect(summary.totals.pageViews).toBe(1);
    expect(summary.totals.toolOpened).toBe(1);
    expect(summary.totals.processingStarted).toBe(2);
    expect(summary.totals.processingSucceeded).toBe(1);
    expect(summary.totals.processingFailed).toBe(1);
    expect(summary.totals.downloadsCompleted).toBe(1);
    expect(summary.overallSuccessRatePct).toBe(50);
    expect(summary.overallFailureRatePct).toBe(50);
    expect(summary.topOpenedTools[0].toolId).toBe('pdf-merge');
    expect(summary.topDownloadedTools[0].downloads).toBe(1);
    expect(summary.popularCategories.map((c) => c.category)).toContain('PDF Studio');
    expect(summary.commonErrors[0]).toEqual({ errorCode: 'size_limit', count: 1 });

    // 3. Revoke analytics consent -> removes script, wipes local store, and returns empty dashboard
    const revoked = saveStoredConsent('rejected_optional', {
      analytics: false,
      advertising: false,
    });
    applyConsentToScripts(revoked);

    expect(document.querySelector('script[data-toolspear-managed-script="test-umami"]')).toBeNull();
    expect(window.localStorage.getItem(TELEMETRY_STORAGE_KEY)).toBeNull();
    expect(computeDashboardSummary(readLocalTelemetryStore()).hasData).toBe(false);
    expect(trackToolOpened('pdf-merge', 'PDF Studio', '/pdf-merge')).toBe(false);

    delete window.umami;
  });

  it('computes an honest empty summary when no real data is recorded', () => {
    const empty = computeDashboardSummary();
    expect(empty.hasData).toBe(false);
    expect(empty.overallSuccessRatePct).toBeNull();
    expect(empty.overallFailureRatePct).toBeNull();
    expect(empty.topOpenedTools).toEqual([]);
    expect(empty.topDownloadedTools).toEqual([]);
    expect(empty.commonErrors).toEqual([]);
  });

  it('sanitizes Vercel Web Analytics URLs by stripping query strings and hashes and dropping internal routes', () => {
    expect(
      sanitizeVercelAnalyticsEvent({
        type: 'pageview',
        url: 'https://toolspear.example/pdf-merge?token=secret&file=tax.pdf#preview',
      }),
    ).toEqual({
      type: 'pageview',
      url: 'https://toolspear.example/pdf-merge',
    });

    expect(
      sanitizeVercelAnalyticsEvent({
        type: 'pageview',
        url: 'https://toolspear.example/?utm_source=test',
      }),
    ).toEqual({
      type: 'pageview',
      url: 'https://toolspear.example/',
    });

    expect(
      sanitizeVercelAnalyticsEvent({
        type: 'pageview',
        url: 'https://toolspear.example/__internal/analytics',
      }),
    ).toBeNull();
  });

  it('mounts Vercel Web Analytics only after explicit analytics consent and removes it on revocation', async () => {
    document.head
      .querySelectorAll('script[data-sdkn^="@vercel/analytics"]')
      .forEach((el) => el.remove());
    delete window.va;
    delete window.vaq;
    delete window.vam;

    const ssrHtml = renderToString(
      createElement(StaticRouter, { location: '/pdf-merge' }, createElement(App)),
    );
    expect(ssrHtml).toContain('app-shell');

    const { rerender } = render(
      createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(App)),
    );

    // Pre-consent: zero Vercel Web Analytics scripts injected
    expect(
      document.head.querySelectorAll('script[data-sdkn^="@vercel/analytics"]'),
    ).toHaveLength(0);

    // Grant analytics consent via Cookie Consent Banner
    fireEvent.click(screen.getByTestId('consent-accept-btn'));

    await waitFor(() => {
      expect(
        document.head.querySelectorAll('script[data-sdkn^="@vercel/analytics"]'),
      ).toHaveLength(1);
    });

    rerender(
      createElement(MemoryRouter, { initialEntries: ['/pdf-merge'] }, createElement(App)),
    );

    const vercelScripts = document.head.querySelectorAll<HTMLScriptElement>(
      'script[data-sdkn^="@vercel/analytics"]',
    );
    expect(vercelScripts).toHaveLength(1);
    expect(vercelScripts[0].getAttribute('data-sdkn')).toBe('@vercel/analytics/react');
    expect(vercelScripts[0].defer).toBe(true);
    expect(document.head.innerHTML).not.toContain('googletagmanager.com');
    expect(document.head.innerHTML).not.toContain('google-analytics.com');
    expect(typeof window.va).toBe('function');
    const queue = (window as unknown as { vaq?: [string, unknown?][] }).vaq;
    expect(queue?.some(([cmd]) => cmd === 'beforeSend')).toBe(true);

    // Revoking analytics consent tears down the script cleanly
    fireEvent.click(screen.getByTestId('footer-cookie-settings-btn'));
    fireEvent.click(screen.getByTestId('consent-modal-reject-btn'));

    await waitFor(() => {
      expect(
        document.head.querySelectorAll('script[data-sdkn^="@vercel/analytics"]'),
      ).toHaveLength(0);
    });
  });
});
