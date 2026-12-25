import {
  AboutPageLazy,
  ContactPageLazy,
  CookiePolicyPageLazy,
  InternalTelemetryDashboardLazy,
  NotFoundPageLazy,
  preloadDocumentOperation,
  preloadImageOperation,
  preloadPdfOperation,
  PrivacyPolicyPageLazy,
  ProPlanPageLazy,
  StandaloneToolSeoFooterLazy,
  TermsPageLazy,
} from '../tools/lazyComponents';
import { preloadToolComponent } from '../tools/registry';
import {
  findManifestRoute,
  LEGACY_PATH_ALIASES,
  normalizePathname,
} from './routeCatalog';

export async function preloadRouteChunks(pathname: string): Promise<void> {
  const normalized = normalizePathname(pathname);
  const effectivePath = LEGACY_PATH_ALIASES[normalized] ?? normalized;

  if (effectivePath === '/about') {
    await AboutPageLazy.preload();
    return;
  }
  if (effectivePath === '/contact') {
    await ContactPageLazy.preload();
    return;
  }
  if (effectivePath === '/privacy-policy') {
    await PrivacyPolicyPageLazy.preload();
    return;
  }
  if (effectivePath === '/terms') {
    await TermsPageLazy.preload();
    return;
  }
  if (effectivePath === '/cookie-policy') {
    await CookiePolicyPageLazy.preload();
    return;
  }
  if (effectivePath === '/pro') {
    await ProPlanPageLazy.preload();
    return;
  }
  if (effectivePath === '/__internal/analytics') {
    await InternalTelemetryDashboardLazy.preload();
    return;
  }

  const entry = findManifestRoute(effectivePath);
  if (!entry) {
    await NotFoundPageLazy.preload();
    return;
  }

  const studioId =
    entry.studioId ??
    (entry.path === '/image-studio'
      ? 'image-studio'
      : entry.path === '/pdf-studio'
        ? 'pdf-studio'
        : entry.path === '/document-studio'
          ? 'document-studio'
          : undefined);

  if (studioId === 'image-studio') {
    await Promise.all([
      preloadToolComponent('image-studio'),
      preloadImageOperation(entry.opId),
    ]);
    return;
  }

  if (studioId === 'pdf-studio') {
    await Promise.all([
      preloadToolComponent('pdf-studio'),
      preloadPdfOperation(entry.opId),
    ]);
    return;
  }

  if (studioId === 'document-studio') {
    await Promise.all([
      preloadToolComponent('document-studio'),
      preloadDocumentOperation(entry.opId),
    ]);
    return;
  }

  if (entry.toolId) {
    await Promise.all([
      preloadToolComponent(entry.toolId),
      StandaloneToolSeoFooterLazy.preload(),
    ]);
  }
}
