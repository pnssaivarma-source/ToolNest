import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearStoredConsent,
  CONSENT_RETENTION_DAYS,
  CONSENT_STORAGE_KEY,
  hasCategoryConsent,
  readStoredConsent,
  saveStoredConsent,
} from './consentManager';
import {
  applyConsentToScripts,
  registerManagedOptionalScript,
  unregisterManagedOptionalScript,
} from './scriptController';

describe('consentManager & scriptController', () => {
  beforeEach(() => {
    clearStoredConsent();
    unregisterManagedOptionalScript('test-analytics-script');
    unregisterManagedOptionalScript('test-ads-script');
    document.head
      .querySelectorAll('script[data-toolspear-managed-script]')
      .forEach((el) => el.remove());
  });

  afterEach(() => {
    unregisterManagedOptionalScript('test-analytics-script');
    unregisterManagedOptionalScript('test-ads-script');
    document.head
      .querySelectorAll('script[data-toolspear-managed-script]')
      .forEach((el) => el.remove());
  });

  it('defaults optional consent categories to false while keeping essential active', () => {
    expect(readStoredConsent()).toBeNull();
    expect(hasCategoryConsent(null, 'essential')).toBe(true);
    expect(hasCategoryConsent(null, 'analytics')).toBe(false);
    expect(hasCategoryConsent(null, 'advertising')).toBe(false);
  });

  it('persists custom, accepted, and rejected decisions and expires stale records after retention window', () => {
    const saved = saveStoredConsent(
      'custom',
      { analytics: true, advertising: false },
      new Date('2026-01-01T00:00:00.000Z'),
    );
    expect(saved.preferences).toEqual({
      essential: true,
      analytics: true,
      advertising: false,
    });

    const freshRead = readStoredConsent(Date.parse('2026-02-01T00:00:00.000Z'));
    expect(freshRead?.status).toBe('custom');
    expect(hasCategoryConsent(freshRead, 'analytics')).toBe(true);
    expect(hasCategoryConsent(freshRead, 'advertising')).toBe(false);

    const expiredRead = readStoredConsent(
      Date.parse('2026-01-01T00:00:00.000Z') +
        (CONSENT_RETENTION_DAYS + 2) * 24 * 60 * 60 * 1000,
    );
    expect(expiredRead).toBeNull();

    const rawAfterSave = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    expect(rawAfterSave).toBeTruthy();
  });

  it('blocks optional third-party scripts before consent and toggles them cleanly on preference changes', () => {
    const deactivateAnalytics = vi.fn();
    const activateAnalytics = vi.fn();

    registerManagedOptionalScript({
      id: 'test-analytics-script',
      category: 'analytics',
      src: 'https://example.invalid/analytics.js',
      onActivate: activateAnalytics,
      onDeactivate: deactivateAnalytics,
    });
    registerManagedOptionalScript({
      id: 'test-ads-script',
      category: 'advertising',
      src: 'https://example.invalid/ads.js',
    });

    // 1. Before consent: all optional scripts blocked
    const initialReport = applyConsentToScripts(null);
    expect(initialReport.blockedScriptIds).toEqual([
      'test-analytics-script',
      'test-ads-script',
    ]);
    expect(initialReport.activeScriptIds).toEqual([]);
    expect(
      document.querySelectorAll('script[data-toolspear-managed-script]').length,
    ).toBe(0);
    expect(deactivateAnalytics).toHaveBeenCalledTimes(1);

    // 2. Enable analytics only -> loads ONLY analytics script, keeps ads blocked
    const analyticsOnly = saveStoredConsent('custom', {
      analytics: true,
      advertising: false,
    });
    const customReport = applyConsentToScripts(analyticsOnly);
    expect(customReport.activeScriptIds).toEqual(['test-analytics-script']);
    expect(customReport.blockedScriptIds).toEqual(['test-ads-script']);
    expect(activateAnalytics).toHaveBeenCalledTimes(1);
    expect(
      document.querySelectorAll('script[data-toolspear-managed-script="test-analytics-script"]')
        .length,
    ).toBe(1);
    expect(
      document.querySelectorAll('script[data-toolspear-managed-script="test-ads-script"]').length,
    ).toBe(0);

    // 3. Reject optional later -> removes analytics script cleanly and calls onDeactivate
    const rejected = saveStoredConsent('rejected_optional', {
      analytics: false,
      advertising: false,
    });
    const revokeReport = applyConsentToScripts(rejected);
    expect(revokeReport.activeScriptIds).toEqual([]);
    expect(revokeReport.blockedScriptIds).toEqual([
      'test-analytics-script',
      'test-ads-script',
    ]);
    expect(
      document.querySelectorAll('script[data-toolspear-managed-script]').length,
    ).toBe(0);
    expect(window.__toolspearConsentState?.analytics).toBe(false);
    expect(window.__toolspearConsentState?.advertising).toBe(false);
  });
});
