import { hasCategoryConsent, readStoredConsent } from '../consent/consentManager';
import { findManifestRoute, normalizePathname } from '../seo/routeCatalog';
import { findToolById } from '../tools/registry';
import { ALL_STUDIO_OPS } from '../tools/studioOperations';
import {
  classifyToolError,
  extractSafeOutputFormat,
  sanitizeAnalyticsPath,
  sanitizeAnalyticsProps,
  type AnalyticsEventName,
  type SanitizedAnalyticsProps,
} from './privacyFilter';
import { recordAggregatedEvent } from './telemetryStore';

export interface AnalyticsToolContext {
  path: string;
  toolId: string;
  category: string;
}

declare global {
  interface Window {
    umami?: {
      track: (
        eventOrPayload?:
          | string
          | ((props: Record<string, unknown>) => Record<string, unknown>),
        props?: Record<string, unknown>,
      ) => void;
    };
    plausible?: (eventName: string, options?: { props?: Record<string, unknown> }) => void;
    __toolspearAnalyticsEvents?: Array<{
      event: AnalyticsEventName;
      props: SanitizedAnalyticsProps;
      timestamp: string;
    }>;
  }
}

const STUDIO_CATEGORY_LABELS: Record<string, string> = {
  'image-studio': 'Image Studio',
  'pdf-studio': 'PDF Studio',
  'document-studio': 'Document Studio',
};

export function isAnalyticsConsentGranted(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.__toolspearConsentState) {
    return Boolean(window.__toolspearConsentState.analytics);
  }
  return hasCategoryConsent(readStoredConsent(), 'analytics');
}

export function resolveCurrentAnalyticsToolContext(): AnalyticsToolContext {
  const rawPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  const path = sanitizeAnalyticsPath(rawPath);
  const entry = findManifestRoute(normalizePathname(path));

  if (entry?.studioId && entry.opId) {
    return {
      path,
      toolId: entry.opId,
      category: STUDIO_CATEGORY_LABELS[entry.studioId] ?? 'Platform',
    };
  }

  if (entry?.toolId) {
    const tool = findToolById(entry.toolId);
    return {
      path,
      toolId: entry.toolId,
      category: tool?.category ?? 'Platform',
    };
  }

  if (path === '/image-studio' || path === '/pdf-studio' || path === '/document-studio') {
    const studioId = path.slice(1);
    const defaultOp = ALL_STUDIO_OPS.find((op) => op.studioId === studioId);
    return {
      path,
      toolId: defaultOp?.id ?? studioId,
      category: STUDIO_CATEGORY_LABELS[studioId] ?? 'Platform',
    };
  }

  return {
    path,
    toolId: 'platform',
    category: 'Platform',
  };
}

function forwardToExternalAnalytics(
  eventName: AnalyticsEventName,
  props: SanitizedAnalyticsProps,
): void {
  if (typeof window === 'undefined') return;

  try {
    if (window.umami && typeof window.umami.track === 'function') {
      if (eventName === 'page_view') {
        window.umami.track((defaults) => ({
          ...defaults,
          url: props.path ?? '/',
          title: typeof document !== 'undefined' ? document.title : 'ToolSpear',
        }));
      } else {
        window.umami.track(eventName, props as Record<string, unknown>);
      }
    }
    if (typeof window.plausible === 'function') {
      window.plausible(eventName === 'page_view' ? 'pageview' : eventName, {
        props: props as Record<string, unknown>,
      });
    }
  } catch {
    // Analytics must never interrupt tool workflows.
  }
}

export function trackAnalyticsEvent(
  eventName: AnalyticsEventName,
  rawProps?: Record<string, unknown>,
): boolean {
  if (!isAnalyticsConsentGranted()) {
    return false;
  }

  const sanitizedProps = sanitizeAnalyticsProps(rawProps);
  recordAggregatedEvent(eventName, sanitizedProps);

  if (typeof window !== 'undefined') {
    if (!Array.isArray(window.__toolspearAnalyticsEvents)) {
      window.__toolspearAnalyticsEvents = [];
    }
    window.__toolspearAnalyticsEvents.push({
      event: eventName,
      props: sanitizedProps,
      timestamp: new Date().toISOString(),
    });
    if (window.__toolspearAnalyticsEvents.length > 200) {
      window.__toolspearAnalyticsEvents.shift();
    }
  }

  forwardToExternalAnalytics(eventName, sanitizedProps);
  return true;
}

export function trackPageView(path: string, category?: string): boolean {
  return trackAnalyticsEvent('page_view', {
    path,
    category: category ?? 'Platform',
  });
}

export function trackToolOpened(toolId: string, category: string, path?: string): boolean {
  return trackAnalyticsEvent('tool_opened', {
    toolId,
    category,
    path,
  });
}

export function trackToolProcessingStarted(overrideToolId?: string, overrideCategory?: string): boolean {
  const ctx = resolveCurrentAnalyticsToolContext();
  return trackAnalyticsEvent('tool_processing_started', {
    toolId: overrideToolId ?? ctx.toolId,
    category: overrideCategory ?? ctx.category,
    path: ctx.path,
  });
}

export function trackToolProcessingSucceeded(
  outputFormat?: string,
  overrideToolId?: string,
  overrideCategory?: string,
): boolean {
  const ctx = resolveCurrentAnalyticsToolContext();
  return trackAnalyticsEvent('tool_processing_succeeded', {
    toolId: overrideToolId ?? ctx.toolId,
    category: overrideCategory ?? ctx.category,
    path: ctx.path,
    ...(outputFormat ? { outputFormat } : {}),
  });
}

export function trackToolProcessingFailed(
  rawError?: unknown,
  overrideToolId?: string,
  overrideCategory?: string,
): boolean {
  const ctx = resolveCurrentAnalyticsToolContext();
  return trackAnalyticsEvent('tool_processing_failed', {
    toolId: overrideToolId ?? ctx.toolId,
    category: overrideCategory ?? ctx.category,
    path: ctx.path,
    errorCode: classifyToolError(rawError),
  });
}

export function trackDownloadCompleted(
  mimeType?: string,
  localFilename?: string,
  overrideToolId?: string,
  overrideCategory?: string,
): boolean {
  const ctx = resolveCurrentAnalyticsToolContext();
  return trackAnalyticsEvent('download_completed', {
    toolId: overrideToolId ?? ctx.toolId,
    category: overrideCategory ?? ctx.category,
    path: ctx.path,
    outputFormat: extractSafeOutputFormat(mimeType, localFilename),
  });
}
