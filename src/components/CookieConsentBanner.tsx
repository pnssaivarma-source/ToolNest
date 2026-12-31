import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SITE_CONFIG } from '../config/siteConfig';
import { useConsent } from '../consent/ConsentContext';

export function CookieConsentBannerBar() {
  const { bannerVisible, preferencesOpen, acceptAll, rejectOptional, openPreferences } =
    useConsent();

  if (!bannerVisible || preferencesOpen) {
    return null;
  }

  return (
    <aside
      className="cookie-banner"
      role="region"
      aria-label="Cookie and storage consent"
      data-testid="cookie-consent-banner"
    >
      <div className="cookie-banner-inner">
        <div className="cookie-banner-copy">
          <div className="cookie-banner-heading">
            <ShieldCheck size={17} className="cookie-banner-icon" aria-hidden="true" />
            <strong>Privacy &amp; Cookie Preferences</strong>
          </div>
          <p className="cookie-banner-text">
            Local browser processing. Essential storage saves theme and consent; ads stay off.{' '}
            <Link to="/cookie-policy" className="cookie-inline-link">
              Cookie Policy
            </Link>
          </p>
        </div>

        <div className="cookie-banner-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={openPreferences}
            data-testid="consent-customize-btn"
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Customize Preferences</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={rejectOptional}
            data-testid="consent-reject-btn"
          >
            Reject Optional
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={acceptAll}
            data-testid="consent-accept-btn"
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}

export function CookiePreferencesDialog() {
  const {
    preferences,
    preferencesOpen,
    acceptAll,
    rejectOptional,
    saveCustomPreferences,
    closePreferencesWithoutConsent,
  } = useConsent();

  const [analyticsDraft, setAnalyticsDraft] = useState(false);
  const [advertisingDraft, setAdvertisingDraft] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (preferencesOpen) {
      setAnalyticsDraft(preferences.analytics);
      setAdvertisingDraft(preferences.advertising);
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => {
        const container = dialogRef.current;
        if (!container) return;
        const firstFocusable = container.querySelector<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        firstFocusable?.focus();
      });
    } else if (previousFocusRef.current) {
      const target = previousFocusRef.current;
      previousFocusRef.current = null;
      requestAnimationFrame(() => target.focus());
    }
  }, [preferencesOpen, preferences.analytics, preferences.advertising]);

  useEffect(() => {
    if (!preferencesOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closePreferencesWithoutConsent();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [preferencesOpen, closePreferencesWithoutConsent]);

  if (!preferencesOpen) {
    return null;
  }

  return (
    <div
      className="cookie-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closePreferencesWithoutConsent();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="cookie-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-modal-title"
        data-testid="cookie-preferences-dialog"
      >
        <div className="cookie-modal-header">
          <div>
            <h2 id="cookie-modal-title" className="cookie-modal-title">
              Customize Cookie &amp; Storage Preferences
            </h2>
            <p className="field-hint" style={{ marginTop: '4px' }}>
              Manage how optional browser storage and scripts operate. Closing without saving keeps
              optional categories disabled.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closePreferencesWithoutConsent}
            aria-label="Close cookie preferences without changing consent"
            data-testid="consent-modal-close-btn"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cookie-category-list">
          <div className="cookie-category-card">
            <div className="cookie-category-top">
              <div>
                <div className="cookie-category-name">Essential Storage &amp; Security</div>
                <div className="cookie-category-badge">Always Active</div>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                aria-label="Essential cookies always active"
                data-testid="consent-toggle-essential"
              />
            </div>
            <p className="cookie-category-desc">
              Required for core interface functionality including theme preference (
              <code>toolspear-theme</code>) and remembering your consent choice (
              <code>toolspear-consent-v1</code>). Cannot be disabled.
            </p>
          </div>

          <label className="cookie-category-card cookie-category-interactive">
            <div className="cookie-category-top">
              <div>
                <div className="cookie-category-name">Analytics Storage &amp; Measurement</div>
                <div className="cookie-category-status">
                  {analyticsDraft ? 'Enabled' : 'Disabled by default'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={analyticsDraft}
                onChange={(e) => setAnalyticsDraft(e.target.checked)}
                data-testid="consent-toggle-analytics"
              />
            </div>
            <p className="cookie-category-desc">
              Helps measure aggregate page visits and tool success/error rates using{' '}
              <code>toolId</code> and category metadata only—never uploaded filenames or document
              contents.{' '}
              {SITE_CONFIG.analyticsProvider !== 'none'
                ? `Configured provider (${SITE_CONFIG.analyticsProvider}) only loads when Analytics consent is enabled.`
                : 'No external analytics endpoint script is active unless configured at build time.'}
            </p>
          </label>

          <label className="cookie-category-card cookie-category-interactive">
            <div className="cookie-category-top">
              <div>
                <div className="cookie-category-name">Advertising Cookies</div>
                <div className="cookie-category-status">
                  {advertisingDraft ? 'Enabled' : 'Disabled by default'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={advertisingDraft}
                onChange={(e) => setAdvertisingDraft(e.target.checked)}
                data-testid="consent-toggle-advertising"
              />
            </div>
            <p className="cookie-category-desc">
              Controls optional ad-tech script permissions. Google AdSense is not installed in this
              build; serving personalized ads in the EEA, UK, or Switzerland requires a
              Google-certified IAB TCF v2.2 CMP prior to activation.
            </p>
          </label>
        </div>

        <div className="cookie-modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={rejectOptional}
            data-testid="consent-modal-reject-btn"
          >
            Reject Optional
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              saveCustomPreferences({
                analytics: analyticsDraft,
                advertising: advertisingDraft,
              })
            }
            data-testid="consent-modal-save-btn"
          >
            Save Preferences
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={acceptAll}
            data-testid="consent-modal-accept-btn"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
