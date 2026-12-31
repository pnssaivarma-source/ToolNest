import type { RouteKind } from './routeCatalog';

export interface StructuredDataInput {
  path: string;
  kind: RouteKind | 'notfound';
  name: string;
  title: string;
  description: string;
}

export function buildStructuredDataPayload(
  meta: StructuredDataInput,
  origin?: string,
): Record<string, unknown> | null {
  if (meta.kind === 'notfound') {
    return null;
  }
  const cleanOrigin = (origin ?? '').trim().replace(/\/+$/, '');
  const fullUrl = cleanOrigin ? `${cleanOrigin}${meta.path === '/' ? '/' : meta.path}` : undefined;

  if (meta.kind === 'home') {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'ToolSpear',
      description: meta.description,
      ...(fullUrl ? { url: fullUrl } : {}),
    };
  }

  if (meta.kind === 'tool') {
    return {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: meta.name,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any (Web Browser)',
      description: meta.description,
      ...(fullUrl ? { url: fullUrl } : {}),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': meta.kind === 'category' ? 'CollectionPage' : 'WebPage',
    name: meta.name || meta.title,
    description: meta.description,
    ...(fullUrl ? { url: fullUrl } : {}),
  };
}
