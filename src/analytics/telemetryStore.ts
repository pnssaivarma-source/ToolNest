import type { AnalyticsEventName, SanitizedAnalyticsProps } from './privacyFilter';

export const TELEMETRY_STORAGE_KEY = 'toolspear-analytics-agg-v1';
export const TELEMETRY_VERSION = 1;

export interface ToolAggregateCounters {
  opened: number;
  started: number;
  succeeded: number;
  failed: number;
  downloads: number;
  category: string;
}

export interface CategoryAggregateCounters {
  pageViews: number;
  opened: number;
  started: number;
  succeeded: number;
  failed: number;
  downloads: number;
}

export interface TelemetryAggregateState {
  version: number;
  updatedAt: string;
  totals: {
    pageViews: number;
    toolOpened: number;
    processingStarted: number;
    processingSucceeded: number;
    processingFailed: number;
    downloadsCompleted: number;
  };
  byTool: Record<string, ToolAggregateCounters>;
  byCategory: Record<string, CategoryAggregateCounters>;
  downloadsByFormat: Record<string, number>;
  errorsByCode: Record<string, number>;
}

export interface RankedToolMetric {
  toolId: string;
  category: string;
  opened: number;
  started: number;
  succeeded: number;
  failed: number;
  downloads: number;
  successRatePct: number | null;
  failureRatePct: number | null;
}

export interface RankedCategoryMetric {
  category: string;
  opened: number;
  started: number;
  succeeded: number;
  failed: number;
  downloads: number;
}

export interface TelemetryDashboardSummary {
  hasData: boolean;
  updatedAt: string;
  totals: TelemetryAggregateState['totals'];
  overallSuccessRatePct: number | null;
  overallFailureRatePct: number | null;
  topOpenedTools: RankedToolMetric[];
  topDownloadedTools: RankedToolMetric[];
  popularCategories: RankedCategoryMetric[];
  downloadFormats: Array<{ format: string; count: number }>;
  commonErrors: Array<{ errorCode: string; count: number }>;
}

export function createEmptyTelemetryState(): TelemetryAggregateState {
  return {
    version: TELEMETRY_VERSION,
    updatedAt: '',
    totals: {
      pageViews: 0,
      toolOpened: 0,
      processingStarted: 0,
      processingSucceeded: 0,
      processingFailed: 0,
      downloadsCompleted: 0,
    },
    byTool: {},
    byCategory: {},
    downloadsByFormat: {},
    errorsByCode: {},
  };
}

export function readLocalTelemetryStore(): TelemetryAggregateState {
  if (typeof window === 'undefined') {
    return createEmptyTelemetryState();
  }
  try {
    const raw = window.localStorage.getItem(TELEMETRY_STORAGE_KEY);
    if (!raw) {
      return createEmptyTelemetryState();
    }
    const parsed = JSON.parse(raw) as Partial<TelemetryAggregateState>;
    if (parsed.version !== TELEMETRY_VERSION || !parsed.totals || !parsed.byTool) {
      return createEmptyTelemetryState();
    }
    return {
      version: TELEMETRY_VERSION,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      totals: {
        pageViews: Number(parsed.totals.pageViews) || 0,
        toolOpened: Number(parsed.totals.toolOpened) || 0,
        processingStarted: Number(parsed.totals.processingStarted) || 0,
        processingSucceeded: Number(parsed.totals.processingSucceeded) || 0,
        processingFailed: Number(parsed.totals.processingFailed) || 0,
        downloadsCompleted: Number(parsed.totals.downloadsCompleted) || 0,
      },
      byTool: parsed.byTool ?? {},
      byCategory: parsed.byCategory ?? {},
      downloadsByFormat: parsed.downloadsByFormat ?? {},
      errorsByCode: parsed.errorsByCode ?? {},
    };
  } catch {
    return createEmptyTelemetryState();
  }
}

export function saveLocalTelemetryStore(state: TelemetryAggregateState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode exceptions.
  }
}

export function clearLocalTelemetryStore(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TELEMETRY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

export function recordAggregatedEvent(
  eventName: AnalyticsEventName,
  props: SanitizedAnalyticsProps,
  nowIso = new Date().toISOString(),
): TelemetryAggregateState {
  const next = readLocalTelemetryStore();
  next.updatedAt = nowIso;

  const toolId = props.toolId;
  const category = props.category ?? 'Uncategorized';

  if (toolId && !next.byTool[toolId]) {
    next.byTool[toolId] = {
      opened: 0,
      started: 0,
      succeeded: 0,
      failed: 0,
      downloads: 0,
      category,
    };
  } else if (toolId && category !== 'Uncategorized') {
    next.byTool[toolId].category = category;
  }

  if (props.category && !next.byCategory[props.category]) {
    next.byCategory[props.category] = {
      pageViews: 0,
      opened: 0,
      started: 0,
      succeeded: 0,
      failed: 0,
      downloads: 0,
    };
  }

  switch (eventName) {
    case 'page_view':
      next.totals.pageViews += 1;
      if (props.category) next.byCategory[props.category].pageViews += 1;
      break;
    case 'tool_opened':
      next.totals.toolOpened += 1;
      if (toolId) next.byTool[toolId].opened += 1;
      if (props.category) next.byCategory[props.category].opened += 1;
      break;
    case 'tool_processing_started':
      next.totals.processingStarted += 1;
      if (toolId) next.byTool[toolId].started += 1;
      if (props.category) next.byCategory[props.category].started += 1;
      break;
    case 'tool_processing_succeeded':
      next.totals.processingSucceeded += 1;
      if (toolId) next.byTool[toolId].succeeded += 1;
      if (props.category) next.byCategory[props.category].succeeded += 1;
      break;
    case 'tool_processing_failed':
      next.totals.processingFailed += 1;
      if (toolId) next.byTool[toolId].failed += 1;
      if (props.category) next.byCategory[props.category].failed += 1;
      if (props.errorCode) {
        next.errorsByCode[props.errorCode] = (next.errorsByCode[props.errorCode] ?? 0) + 1;
      }
      break;
    case 'download_completed':
      next.totals.downloadsCompleted += 1;
      if (toolId) next.byTool[toolId].downloads += 1;
      if (props.category) next.byCategory[props.category].downloads += 1;
      if (props.outputFormat) {
        next.downloadsByFormat[props.outputFormat] =
          (next.downloadsByFormat[props.outputFormat] ?? 0) + 1;
      }
      break;
  }

  saveLocalTelemetryStore(next);
  return next;
}

function toRatePct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

export function computeDashboardSummary(
  state: TelemetryAggregateState = readLocalTelemetryStore(),
): TelemetryDashboardSummary {
  const totalActivity =
    state.totals.pageViews +
    state.totals.toolOpened +
    state.totals.processingStarted +
    state.totals.processingSucceeded +
    state.totals.processingFailed +
    state.totals.downloadsCompleted;

  const toolMetrics: RankedToolMetric[] = Object.entries(state.byTool).map(([toolId, counts]) => {
    const completedTotal = counts.succeeded + counts.failed;
    const denom = counts.started > 0 ? counts.started : completedTotal;
    return {
      toolId,
      category: counts.category,
      opened: counts.opened,
      started: counts.started,
      succeeded: counts.succeeded,
      failed: counts.failed,
      downloads: counts.downloads,
      successRatePct: toRatePct(counts.succeeded, denom),
      failureRatePct: toRatePct(counts.failed, denom),
    };
  });

  const overallDenom =
    state.totals.processingStarted > 0
      ? state.totals.processingStarted
      : state.totals.processingSucceeded + state.totals.processingFailed;

  const topOpenedTools = [...toolMetrics]
    .filter((t) => t.opened > 0 || t.started > 0)
    .sort((a, b) => b.opened - a.opened || b.started - a.started || a.toolId.localeCompare(b.toolId))
    .slice(0, 10);

  const topDownloadedTools = [...toolMetrics]
    .filter((t) => t.downloads > 0)
    .sort((a, b) => b.downloads - a.downloads || a.toolId.localeCompare(b.toolId))
    .slice(0, 10);

  const popularCategories: RankedCategoryMetric[] = Object.entries(state.byCategory)
    .map(([category, counts]) => ({
      category,
      opened: counts.opened,
      started: counts.started,
      succeeded: counts.succeeded,
      failed: counts.failed,
      downloads: counts.downloads,
    }))
    .filter((c) => c.opened + c.started + c.downloads > 0)
    .sort((a, b) => b.opened - a.opened || b.started - a.started || a.category.localeCompare(b.category));

  const downloadFormats = Object.entries(state.downloadsByFormat)
    .map(([format, count]) => ({ format, count }))
    .sort((a, b) => b.count - a.count || a.format.localeCompare(b.format));

  const commonErrors = Object.entries(state.errorsByCode)
    .map(([errorCode, count]) => ({ errorCode, count }))
    .sort((a, b) => b.count - a.count || a.errorCode.localeCompare(b.errorCode));

  return {
    hasData: totalActivity > 0,
    updatedAt: state.updatedAt,
    totals: state.totals,
    overallSuccessRatePct: toRatePct(state.totals.processingSucceeded, overallDenom),
    overallFailureRatePct: toRatePct(state.totals.processingFailed, overallDenom),
    topOpenedTools,
    topDownloadedTools,
    popularCategories,
    downloadFormats,
    commonErrors,
  };
}
