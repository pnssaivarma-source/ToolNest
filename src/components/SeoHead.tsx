import { useEffect } from 'react';
import { CATEGORY_SEO } from '../seo/homeSeoData';
import { findManifestRoute, resolveConfiguredOrigin } from '../seo/routeCatalog';
import { buildStructuredDataPayload } from '../seo/structuredData';

export interface SeoHeadProps {
  title: string;
  description: string;
  canonicalPath: string;
  schemaName?: string;
  robots?: string;
  ogType?: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  ogImagePath?: string;
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attrName}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(payload: Record<string, unknown> | null) {
  const existing = document.head.querySelector('script[data-seo-ld="true"]');
  if (!payload) {
    existing?.remove();
    return;
  }
  let el = existing as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    el.setAttribute('data-seo-ld', 'true');
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(payload);
}

export function SeoHead({
  title,
  description,
  canonicalPath,
  schemaName,
  robots = 'index, follow',
  ogType = 'website',
  ogTitle,
  ogDescription,
  ogImagePath = '/og-image.png',
}: SeoHeadProps) {
  useEffect(() => {
    const origin = resolveConfiguredOrigin();
    const fullCanonical = origin ? `${origin}${canonicalPath}` : canonicalPath;
    const fullImage = origin ? `${origin}${ogImagePath}` : ogImagePath;
    const resolvedOgTitle = ogTitle ?? title;
    const resolvedOgDescription = ogDescription ?? description;

    const isIndexable = robots.startsWith('index');
    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', robots);

    if (isIndexable) {
      upsertLink('canonical', fullCanonical);
      upsertMeta('property', 'og:url', fullCanonical);
    } else {
      document.head.querySelector('link[rel="canonical"]')?.remove();
      document.head.querySelector('meta[property="og:url"]')?.remove();
    }

    upsertMeta('property', 'og:site_name', 'ToolSpear');
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:title', resolvedOgTitle);
    upsertMeta('property', 'og:description', resolvedOgDescription);
    upsertMeta('property', 'og:image', fullImage);
    upsertMeta('property', 'og:image:type', 'image/png');
    upsertMeta('property', 'og:image:width', '1200');
    upsertMeta('property', 'og:image:height', '630');

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', resolvedOgTitle);
    upsertMeta('name', 'twitter:description', resolvedOgDescription);
    upsertMeta('name', 'twitter:image', fullImage);

    const existingLd = document.head.querySelector('script[data-seo-ld="true"]');
    const prerenderPath = document.getElementById('root')?.getAttribute('data-prerender-path');
    if (!isIndexable) {
      upsertJsonLd(null);
      return;
    }
    if (existingLd && prerenderPath === canonicalPath) {
      return;
    }

    const entry = findManifestRoute(canonicalPath);
    const kind = entry?.kind ?? 'notfound';
    const name =
      schemaName ??
      (kind === 'home'
        ? 'ToolSpear'
        : CATEGORY_SEO[canonicalPath]?.name ??
          title.replace(/\s*\|\s*ToolSpear$/i, '').trim());
    const ld = buildStructuredDataPayload(
      { path: canonicalPath, kind, name, title, description },
      origin,
    );
    upsertJsonLd(ld);
  }, [title, description, canonicalPath, schemaName, robots, ogType, ogTitle, ogDescription, ogImagePath]);

  return null;
}
