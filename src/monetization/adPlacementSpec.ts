export type AdSlotPlacementId =
  | 'directory-bottom-leaderboard'
  | 'tool-below-content-banner'
  | 'studio-below-article-banner';

export interface AdSlotSpec {
  id: AdSlotPlacementId;
  label: string;
  placementDescription: string;
  desktopMinHeightPx: number;
  mobileMinHeightPx: number;
  maxWidthPx: number;
}

export const AD_SLOT_SPECS: Record<AdSlotPlacementId, AdSlotSpec> = {
  'directory-bottom-leaderboard': {
    id: 'directory-bottom-leaderboard',
    label: 'Reserved Sponsor Placement (Directory Footer Band)',
    placementDescription: 'Positioned below directory cards and search results with zero overlap.',
    desktopMinHeightPx: 90,
    mobileMinHeightPx: 50,
    maxWidthPx: 728,
  },
  'tool-below-content-banner': {
    id: 'tool-below-content-banner',
    label: 'Reserved Sponsor Placement (Below Tool Documentation)',
    placementDescription: 'Positioned below SEO documentation and FAQs, separated from Convert/Download controls.',
    desktopMinHeightPx: 90,
    mobileMinHeightPx: 50,
    maxWidthPx: 728,
  },
  'studio-below-article-banner': {
    id: 'studio-below-article-banner',
    label: 'Reserved Sponsor Placement (Below Studio Documentation)',
    placementDescription: 'Positioned below Studio documentation, never inside tool sidebars, preview stages, or action panels.',
    desktopMinHeightPx: 90,
    mobileMinHeightPx: 50,
    maxWidthPx: 728,
  },
};

/**
 * Policy-restricted routes where advertisement containers must NEVER render
 * (legal disclosures, contact forms, error pages, internal dashboards, Pro info).
 */
export const AD_DISALLOWED_PATHS = new Set<string>([
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms',
  '/cookie-policy',
  '/pro',
  '/404',
]);

export function isRouteEligibleForAdSlot(pathname: string): boolean {
  const normalized = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (normalized.startsWith('/__internal')) {
    return false;
  }
  return !AD_DISALLOWED_PATHS.has(normalized);
}
