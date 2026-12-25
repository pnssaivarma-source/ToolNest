export interface PrerenderMetaShape {
  path: string;
  title: string;
  description: string;
  robots: string;
  ogType: string;
  ogImagePath: string;
}

export function buildPrerenderHeadTags(meta: PrerenderMetaShape, siteUrl: string): string;
export function injectPrerenderedDocument(
  templateHtml: string,
  opts: { html: string; meta: PrerenderMetaShape; siteUrl: string },
): string;
