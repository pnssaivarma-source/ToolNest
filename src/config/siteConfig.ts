export type AnalyticsProviderType = 'umami' | 'plausible' | 'none';

export interface SiteRuntimeConfig {
  siteName: string;
  contactEmail: string;
  businessEmail: string;
  githubUrl: string;
  analyticsProvider: AnalyticsProviderType;
  umamiScriptUrl: string;
  umamiWebsiteId: string;
  plausibleScriptUrl: string;
  plausibleDomain: string;
  /** Advertising remains disabled until AdSense & certified TCF v2.2 CMP are approved. */
  adsEnabled: false;
  adsenseClientId: string;
  internalDashboardEnabled: boolean;
  consentRetentionDays: number;
}

function readEnv(key: string): string {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return (env[key] ?? '').trim();
}

function readSafeHttpUrl(key: string): string {
  const raw = readEnv(key);
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? raw : '';
  } catch {
    return '';
  }
}

const umamiScriptUrl = readSafeHttpUrl('VITE_UMAMI_SCRIPT_URL');
const umamiWebsiteId = readEnv('VITE_UMAMI_WEBSITE_ID');
const plausibleScriptUrl = readSafeHttpUrl('VITE_PLAUSIBLE_SCRIPT_URL');
const plausibleDomain = readEnv('VITE_PLAUSIBLE_DOMAIN');
const explicitProvider = readEnv('VITE_ANALYTICS_PROVIDER').toLowerCase();

function resolveAnalyticsProvider(): AnalyticsProviderType {
  if (explicitProvider === 'umami' && umamiScriptUrl && umamiWebsiteId) {
    return 'umami';
  }
  if (explicitProvider === 'plausible' && plausibleScriptUrl && plausibleDomain) {
    return 'plausible';
  }
  if (umamiScriptUrl && umamiWebsiteId) {
    return 'umami';
  }
  if (plausibleScriptUrl && plausibleDomain) {
    return 'plausible';
  }
  return 'none';
}

export const SITE_CONFIG: SiteRuntimeConfig = {
  siteName: 'ToolSpear',
  contactEmail: readEnv('VITE_CONTACT_EMAIL'),
  businessEmail: readEnv('VITE_BUSINESS_EMAIL'),
  githubUrl: readSafeHttpUrl('VITE_GITHUB_URL'),
  analyticsProvider: resolveAnalyticsProvider(),
  umamiScriptUrl,
  umamiWebsiteId,
  plausibleScriptUrl,
  plausibleDomain,
  adsEnabled: false,
  adsenseClientId: readEnv('VITE_ADSENSE_CLIENT_ID'),
  internalDashboardEnabled: readEnv('VITE_INTERNAL_DASHBOARD_ENABLED') === 'true',
  consentRetentionDays: 180,
};
