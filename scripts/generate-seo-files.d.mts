export interface ManifestRouteShape {
  path: string;
  priority?: string;
  changefreq?: string;
}

export const PRODUCTION_SITE_URL: string;
export function isVercelPreviewOrigin(raw: unknown): boolean;
export function normalizeSiteUrl(raw: string): string;
export function buildSitemapXml(
  routes: ManifestRouteShape[],
  siteUrl: string,
  lastmod?: string,
): string;
export function validateSitemapXml(xml: string, expectedCount: number): number;
export function buildRobotsTxt(siteUrl: string): string;
export function resolveDeploymentSiteUrl(env?: Record<string, string | undefined>): string;
export function validateProductionEnv(env?: Record<string, string | undefined>): {
  ok: boolean;
  missing: string[];
  errors: string[];
  siteUrl: string;
};
