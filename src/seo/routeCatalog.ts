import manifest from './routesManifest.json';

export type RouteKind = 'home' | 'category' | 'tool' | 'info' | 'legal';

export interface ManifestRouteEntry {
  path: string;
  kind: RouteKind;
  priority: string;
  changefreq: string;
  studioId?: 'image-studio' | 'pdf-studio' | 'document-studio';
  opId?: string;
  toolId?: string;
}

export const CANONICAL_ROUTES: ManifestRouteEntry[] = manifest.routes as ManifestRouteEntry[];

export const LEGACY_PATH_ALIASES: Record<string, string> = {
  '/image-crop-studio': '/image-cropper',
  '/image-metadata': '/image-metadata-inspector',
  '/image-dpi': '/image-dpi-checker',
  '/color-palette': '/color-palette-extractor',
  '/contact-sheet': '/contact-sheet-generator',
  '/pdf-merge-split': '/pdf-merge',
  '/document-scanner': '/image-to-pdf',
  '/pdf-page-numbers': '/pdf-page-numbering',
  '/pdf-protect-unlock': '/pdf-protect',
  '/ocr-image-pdf-to-text': '/pdf-ocr',
  '/digital-signature': '/pdf-signature',
  '/pdf-metadata': '/pdf-metadata-editor',
  '/pdf-booklet': '/pdf-booklet-maker',
  '/meeting-minutes': '/meeting-minutes-maker',
};

const ROUTE_BY_PATH = new Map<string, ManifestRouteEntry>();
const PATH_BY_TOOL_OP = new Map<string, string>();

for (const entry of CANONICAL_ROUTES) {
  ROUTE_BY_PATH.set(entry.path, entry);
  if (entry.studioId && entry.opId) {
    PATH_BY_TOOL_OP.set(`${entry.studioId}:${entry.opId}`, entry.path);
  } else if (entry.toolId) {
    PATH_BY_TOOL_OP.set(entry.toolId, entry.path);
  }
}

export function normalizePathname(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0];
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean || '/';
}

export function findManifestRoute(pathname: string): ManifestRouteEntry | undefined {
  const normalized = normalizePathname(pathname);
  return ROUTE_BY_PATH.get(normalized);
}

export function getCanonicalToolPath(toolId: string | null, opId?: string | null): string {
  if (!toolId) {
    return '/';
  }
  if (opId) {
    const exact = PATH_BY_TOOL_OP.get(`${toolId}:${opId}`);
    if (exact) return exact;
  }
  const byTool = PATH_BY_TOOL_OP.get(toolId);
  if (byTool) return byTool;

  // Fallback for studio root paths (/image-studio, /pdf-studio, /document-studio)
  const studioEntry = ROUTE_BY_PATH.get(`/${toolId}`);
  if (studioEntry) return studioEntry.path;

  return '/';
}

export function resolveLegacyHashToPath(hash: string): string | null {
  if (!hash.startsWith('#tool=')) {
    return null;
  }
  const params = new URLSearchParams(hash.slice(1));
  const rawTool = params.get('tool');
  const rawOp = params.get('op');
  if (!rawTool) return null;

  if (rawOp) {
    const direct = PATH_BY_TOOL_OP.get(`${rawTool}:${rawOp}`);
    if (direct) return direct;
  }

  // Legacy redirects
  const aliasFromTool = LEGACY_PATH_ALIASES[`/${rawTool}`];
  if (aliasFromTool) return aliasFromTool;

  if (rawTool === 'image-converter' && !rawOp) return '/image-converter';
  if (rawTool === 'background-remover') return '/background-remover';
  if (rawTool === 'pdf-to-image') return '/pdf-to-image';
  if (rawTool === 'pdf-page-organizer') return '/pdf-page-organizer';
  if (rawTool === 'pdf-to-word') return '/pdf-to-word';
  if (rawTool === 'word-to-pdf') return '/word-to-pdf';
  if (rawTool === 'resume-builder') return '/resume-builder';
  if (rawTool === 'invoice-generator') return '/invoice-generator';

  const toolDirect = PATH_BY_TOOL_OP.get(rawTool);
  if (toolDirect) return toolDirect;

  if (ROUTE_BY_PATH.has(`/${rawTool}`)) {
    return `/${rawTool}`;
  }
  return null;
}

export const PRODUCTION_SITE_URL = 'https://toolspear.online';

export function resolveConfiguredOrigin(): string {
  const envUrl =
    (import.meta.env?.VITE_SITE_URL as string | undefined) ?? '';
  const trimmed = envUrl.trim().replace(/\/+$/, '');
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        host !== 'vercel.app' &&
        !host.endsWith('.vercel.app')
      ) {
        return trimmed;
      }
    } catch {
      // Fall back to canonical production origin
    }
  }
  return PRODUCTION_SITE_URL;
}
