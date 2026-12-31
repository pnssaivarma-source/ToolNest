import { findManifestRoute, getCanonicalToolPath, normalizePathname, type RouteKind } from './routeCatalog';
import { buildStructuredDataPayload } from './structuredData';
import {
  CATEGORY_SEO,
  HOME_SEO,
  INFO_PAGE_SEO,
  NOT_FOUND_SEO,
  TOOL_SEO_DATA,
} from './toolSeoData';

export { buildStructuredDataPayload };

export interface ResolvedRouteMeta {
  path: string;
  kind: RouteKind | 'notfound';
  name: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  robots: string;
  ogType: 'website' | 'article';
  ogImagePath: string;
}

export function resolveRouteMetaForPath(pathname: string): ResolvedRouteMeta {
  const normalized = normalizePathname(pathname);
  if (normalized === '/') {
    return {
      path: '/',
      kind: 'home',
      name: 'ToolSpear',
      title: HOME_SEO.metaTitle,
      description: HOME_SEO.metaDescription,
      ogTitle: HOME_SEO.ogTitle,
      ogDescription: HOME_SEO.ogDescription,
      robots: 'index, follow',
      ogType: 'website',
      ogImagePath: '/og-image.png',
    };
  }

  const catSeo = CATEGORY_SEO[normalized];
  if (catSeo) {
    return {
      path: catSeo.path,
      kind: 'category',
      name: catSeo.name,
      title: catSeo.metaTitle,
      description: catSeo.metaDescription,
      robots: 'index, follow',
      ogType: 'website',
      ogImagePath: '/og-image.png',
    };
  }

  const infoSeo = INFO_PAGE_SEO[normalized];
  if (infoSeo) {
    return {
      path: infoSeo.path,
      kind: 'info',
      name: infoSeo.metaTitle.replace(/\s*\|\s*ToolSpear$/i, '').trim(),
      title: infoSeo.metaTitle,
      description: infoSeo.metaDescription,
      robots: 'index, follow',
      ogType: 'website',
      ogImagePath: '/og-image.png',
    };
  }

  const manifestEntry = findManifestRoute(normalized);
  if (manifestEntry) {
    const toolSeo =
      TOOL_SEO_DATA[manifestEntry.path] ??
      (manifestEntry.studioId && manifestEntry.opId
        ? TOOL_SEO_DATA[getCanonicalToolPath(manifestEntry.studioId, manifestEntry.opId)]
        : undefined);

    if (toolSeo) {
      return {
        path: manifestEntry.path,
        kind: manifestEntry.kind,
        name: toolSeo.name,
        title: toolSeo.metaTitle,
        description: toolSeo.metaDescription,
        robots: 'index, follow',
        ogType: 'website',
        ogImagePath: '/og-image.png',
      };
    }
  }

  return {
    path: normalized,
    kind: 'notfound',
    name: 'Page Not Found',
    title: NOT_FOUND_SEO.metaTitle,
    description: NOT_FOUND_SEO.metaDescription,
    robots: 'noindex, nofollow',
    ogType: 'website',
    ogImagePath: '/og-image.png',
  };
}
