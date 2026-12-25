import { clearLocalTelemetryStore } from '../analytics/telemetryStore';
import { SITE_CONFIG } from '../config/siteConfig';
import {
  hasCategoryConsent,
  type ConsentCategory,
  type StoredConsentRecord,
} from './consentManager';

export type OptionalConsentCategory = Exclude<ConsentCategory, 'essential'>;

export interface ManagedOptionalScript {
  id: string;
  category: OptionalConsentCategory;
  src: string;
  async?: boolean;
  defer?: boolean;
  dataAttributes?: Record<string, string>;
  onActivate?: () => void;
  onDeactivate?: () => void;
}

export interface ScriptEvaluationReport {
  activeScriptIds: string[];
  blockedScriptIds: string[];
  allowedCategories: OptionalConsentCategory[];
}

declare global {
  interface Window {
    __toolnestConsentState?: {
      status: string;
      essential: true;
      analytics: boolean;
      advertising: boolean;
      activeScriptIds: string[];
      blockedScriptIds: string[];
    };
  }
}

const registeredScripts = new Map<string, ManagedOptionalScript>();

function clearAnalyticsRuntimeData(): void {
  clearLocalTelemetryStore();
  if (typeof window !== 'undefined') {
    window.__toolnestAnalyticsEvents = [];
  }
}

// Privacy-friendly analytics registration ONLY when explicitly configured via build env vars.
// Umami is primary (no cookies, lightweight event tracking); Plausible is also supported.
// Advertising (e.g. Google AdSense) is intentionally NOT installed or registered.
if (SITE_CONFIG.analyticsProvider === 'umami') {
  registeredScripts.set('toolnest-umami', {
    id: 'toolnest-umami',
    category: 'analytics',
    src: SITE_CONFIG.umamiScriptUrl,
    defer: true,
    dataAttributes: {
      'data-website-id': SITE_CONFIG.umamiWebsiteId,
      'data-auto-track': 'false',
    },
    onDeactivate: clearAnalyticsRuntimeData,
  });
} else if (SITE_CONFIG.analyticsProvider === 'plausible') {
  registeredScripts.set('toolnest-plausible', {
    id: 'toolnest-plausible',
    category: 'analytics',
    src: SITE_CONFIG.plausibleScriptUrl,
    defer: true,
    dataAttributes: {
      'data-domain': SITE_CONFIG.plausibleDomain,
    },
    onDeactivate: clearAnalyticsRuntimeData,
  });
} else if (SITE_CONFIG.gaMeasurementId) {
  const gaId = SITE_CONFIG.gaMeasurementId;
  registeredScripts.set('toolnest-ga4', {
    id: 'toolnest-ga4',
    category: 'analytics',
    src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`,
    async: true,
    onDeactivate: () => {
      clearAnalyticsRuntimeData();
      if (typeof window !== 'undefined') {
        (window as unknown as Record<string, unknown>)[`ga-disable-${gaId}`] = true;
      }
    },
    onActivate: () => {
      if (typeof window !== 'undefined') {
        (window as unknown as Record<string, unknown>)[`ga-disable-${gaId}`] = false;
      }
    },
  });
}

export function registerManagedOptionalScript(spec: ManagedOptionalScript): void {
  registeredScripts.set(spec.id, spec);
}

export function unregisterManagedOptionalScript(id: string): void {
  registeredScripts.delete(id);
}

export function getRegisteredOptionalScripts(): ManagedOptionalScript[] {
  return Array.from(registeredScripts.values());
}

export function applyConsentToScripts(record: StoredConsentRecord | null): ScriptEvaluationReport {
  const analyticsAllowed = hasCategoryConsent(record, 'analytics');
  const advertisingAllowed = hasCategoryConsent(record, 'advertising');
  const allowedCategories: OptionalConsentCategory[] = [];
  if (analyticsAllowed) allowedCategories.push('analytics');
  if (advertisingAllowed) allowedCategories.push('advertising');

  // Always wipe local consent-gated telemetry immediately when analytics is not consented.
  if (!analyticsAllowed) {
    clearAnalyticsRuntimeData();
  }

  const activeScriptIds: string[] = [];
  const blockedScriptIds: string[] = [];

  if (typeof document !== 'undefined') {
    for (const spec of registeredScripts.values()) {
      const permitted = hasCategoryConsent(record, spec.category);
      const existingEl = document.querySelector<HTMLScriptElement>(
        `script[data-toolnest-managed-script="${spec.id}"]`,
      );

      if (permitted) {
        spec.onActivate?.();
        if (!existingEl) {
          const el = document.createElement('script');
          el.src = spec.src;
          el.async = spec.async ?? !spec.defer;
          if (spec.defer) {
            el.defer = true;
          }
          if (spec.dataAttributes) {
            for (const [attr, val] of Object.entries(spec.dataAttributes)) {
              el.setAttribute(attr, val);
            }
          }
          el.setAttribute('data-toolnest-managed-script', spec.id);
          el.setAttribute('data-toolnest-consent-category', spec.category);
          document.head.appendChild(el);
        }
        activeScriptIds.push(spec.id);
      } else {
        spec.onDeactivate?.();
        if (existingEl) {
          existingEl.remove();
        }
        blockedScriptIds.push(spec.id);
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.__toolnestConsentState = {
      status: record?.status ?? 'unset',
      essential: true,
      analytics: analyticsAllowed,
      advertising: advertisingAllowed,
      activeScriptIds,
      blockedScriptIds,
    };
    window.dispatchEvent(
      new CustomEvent('toolnest:consent-updated', {
        detail: window.__toolnestConsentState,
      }),
    );
  }

  return {
    activeScriptIds,
    blockedScriptIds,
    allowedCategories,
  };
}
