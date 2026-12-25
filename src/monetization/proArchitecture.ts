import { TOOL_COUNTS } from '../tools/registry';

export type PlanTier = 'free' | 'pro';

export interface UserEntitlements {
  tier: PlanTier;
  paymentsActive: boolean;
  adFree: boolean;
  maxImageBatchFiles: number;
  maxPdfBatchFiles: number;
  maxImageSizeMb: number;
  maxPdfSizeMb: number;
  advancedPresetsAvailable: boolean;
  priorityWorkerQueueSupported: boolean;
}

export interface PlanFeatureComparisonRow {
  capability: string;
  freeTier: string;
  proTierPlanned: string;
  technicalBasis: string;
}

export const FREE_DEFAULT_ENTITLEMENTS: UserEntitlements = {
  tier: 'free',
  paymentsActive: false,
  adFree: false,
  maxImageBatchFiles: 20,
  maxPdfBatchFiles: 25,
  maxImageSizeMb: 25,
  maxPdfSizeMb: 50,
  advancedPresetsAvailable: false,
  priorityWorkerQueueSupported: false,
};

/**
 * Target entitlement envelope for a verified future Pro account.
 * Not active yet: no payment gateway or account backend is wired in this build.
 */
export const PLANNED_PRO_ENTITLEMENTS: UserEntitlements = {
  tier: 'pro',
  paymentsActive: false,
  adFree: true,
  maxImageBatchFiles: 200,
  maxPdfBatchFiles: 100,
  maxImageSizeMb: 150,
  maxPdfSizeMb: 250,
  advancedPresetsAvailable: true,
  priorityWorkerQueueSupported: true,
};

export const FREE_VS_PRO_COMPARISON: PlanFeatureComparisonRow[] = [
  {
    capability: `All ${TOOL_COUNTS.totalTools} Core Studios & Utilities`,
    freeTier: 'Included (Image, PDF, Document, Data & Calculators)',
    proTierPlanned: 'Included (all core local tools remain available)',
    technicalBasis: 'Core client-side browser architecture',
  },
  {
    capability: 'Batch Image Processing',
    freeTier: 'Browser-safe local batching (up to 25 MB per image)',
    proTierPlanned: 'Expanded multi-file batch queues with saved export presets (up to 200 files)',
    technicalBasis: 'Streaming ZIP writer + Worker pool queue when activated',
  },
  {
    capability: 'Batch PDF Processing',
    freeTier: 'Standard merge, split, compress, OCR & conversion (up to 50 MB per PDF)',
    proTierPlanned: 'Multi-PDF batch pipelines and reusable watermark/form templates',
    technicalBasis: 'Chunked worker execution & optional server-side processing',
  },
  {
    capability: 'File Size Limits',
    freeTier: 'Up to 25 MB images / 50 MB PDFs / 5 MB text files',
    proTierPlanned: 'Higher limits (planned up to 150 MB images / 250 MB PDFs via streaming/cloud)',
    technicalBasis: 'Prevents single-tab browser RAM crashes on Free tier',
  },
  {
    capability: 'Advanced Conversion Options',
    freeTier: 'Standard quality, DPI, format & page controls',
    proTierPlanned: 'Saved conversion profiles, batch OCR language bundles & multi-document branding presets',
    technicalBasis: 'Local/account profile presets + batch configuration layer',
  },
  {
    capability: 'Advertisement Experience',
    freeTier: 'No visible ads currently active; consent architecture ready for future non-intrusive placements outside tool controls',
    proTierPlanned: 'Completely ad-free workspace across every route',
    technicalBasis: 'Entitlement flag skips rendering ad containers for verified Pro when ads are introduced',
  },
  {
    capability: 'Priority Processing',
    freeTier: 'Runs directly on local browser CPU & WebAssembly',
    proTierPlanned: 'Dedicated worker priority queue (only where cloud/worker offload is enabled)',
    technicalBasis: 'Client-side local WASM runs at device speed; server queues only apply when backend workers exist',
  },
];

export function resolveUserEntitlements(overrideTier?: PlanTier): UserEntitlements {
  // No live billing or authentication backend exists yet, so runtime resolves to Free by default.
  if (overrideTier === 'pro') {
    return PLANNED_PRO_ENTITLEMENTS;
  }
  return FREE_DEFAULT_ENTITLEMENTS;
}

export function shouldRenderAdContainersForPlan(entitlements: UserEntitlements): boolean {
  return !entitlements.adFree;
}
