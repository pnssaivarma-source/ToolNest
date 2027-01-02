export interface LegacyRedirect {
  source: string;
  destination: string;
  permanent: boolean;
}

export interface HostRedirect {
  source: string;
  has: Array<{ type: 'host'; value: string }>;
  destination: string;
  permanent: boolean;
}

export const LEGACY_REDIRECTS: LegacyRedirect[];
export const CANONICAL_HOST_REDIRECTS: HostRedirect[];
export const LEGACY_REDIRECT_MAP: Record<string, string>;

export function resolveOptionalModelCdnOrigin(
  env?: Record<string, string | undefined>,
): string;
export function resolveVerifiedAnalyticsOrigins(
  env?: Record<string, string | undefined>,
): string[];
export function buildSecurityHeaders(
  env?: Record<string, string | undefined>,
  options?: { isProductionHttps?: boolean; enableHsts?: boolean },
): Record<string, string>;
export function buildVercelConfig(
  env?: Record<string, string | undefined>,
): Record<string, unknown>;
export function syncVercelConfig(rootDir?: string): boolean;
