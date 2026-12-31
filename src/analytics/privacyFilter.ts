export type AnalyticsEventName =
  | 'page_view'
  | 'tool_opened'
  | 'tool_processing_started'
  | 'tool_processing_succeeded'
  | 'tool_processing_failed'
  | 'download_completed';

export type SafeToolErrorCode =
  | 'validation_error'
  | 'invalid_file'
  | 'size_limit'
  | 'encrypted_pdf'
  | 'network_error'
  | 'unsupported_script'
  | 'processing_error';

export interface SanitizedAnalyticsProps {
  path?: string;
  toolId?: string;
  category?: string;
  outputFormat?: string;
  errorCode?: SafeToolErrorCode;
}

const ALLOWED_KEYS = new Set<keyof SanitizedAnalyticsProps>([
  'path',
  'toolId',
  'category',
  'outputFormat',
  'errorCode',
]);

const ALLOWED_ERROR_CODES = new Set<SafeToolErrorCode>([
  'validation_error',
  'invalid_file',
  'size_limit',
  'encrypted_pdf',
  'network_error',
  'unsupported_script',
  'processing_error',
]);

const KNOWN_OUTPUT_FORMATS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'bmp',
  'tiff',
  'heic',
  'docx',
  'txt',
  'csv',
  'json',
  'html',
  'md',
  'css',
  'zip',
]);

const MIME_TO_FORMAT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/json': 'json',
  'text/csv': 'csv',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/css': 'css',
  'text/markdown': 'md',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

const FILE_PATH_OR_PII_PATTERN = /[\\/]|@|\s*\.\s*(pdf|png|jpe?g|webp|docx?|csv|json|txt|heic|zip)$/i;

/**
 * Normalizes a route path cleanly while stripping query strings and URL hashes
 * so user tokens or hash payloads are never sent to analytics.
 */
export function sanitizeAnalyticsPath(rawPath: string): string {
  const withoutQueryOrHash = rawPath.split('?')[0].split('#')[0].trim();
  if (!withoutQueryOrHash || withoutQueryOrHash === '/') {
    return '/';
  }
  const clean = withoutQueryOrHash.replace(/\/+$/, '');
  if (!clean.startsWith('/')) {
    return `/${clean.slice(0, 80)}`;
  }
  return clean.slice(0, 80);
}

/**
 * Classifies arbitrary internal/tool errors into fixed, anonymous category enums
 * so filenames, paths, passwords, or text snippets never appear in telemetry.
 */
export function classifyToolError(rawError: unknown): SafeToolErrorCode {
  const msg =
    typeof rawError === 'string'
      ? rawError
      : rawError instanceof Error
        ? rawError.message
        : '';
  const lower = msg.toLowerCase();

  if (!lower) return 'processing_error';
  if (/password|encrypt|decrypt|locked pdf|wrong password/.test(lower)) {
    return 'encrypted_pdf';
  }
  if (/exceeds|limit|too large|maximum|size|50 mb|25 mb|5 mb/.test(lower)) {
    return 'size_limit';
  }
  if (/network|fetch|cdn|hugging face|traineddata|offline|timeout/.test(lower)) {
    return 'network_error';
  }
  if (/cjk|arabic|cyrillic|font|glyph|script/.test(lower)) {
    return 'unsupported_script';
  }
  if (/corrupt|invalid|unsupported|header|signature|empty file|not a valid|spoof/.test(lower)) {
    return 'invalid_file';
  }
  if (/please |enter |required|select |missing|must be|cannot be empty/.test(lower)) {
    return 'validation_error';
  }
  return 'processing_error';
}

/**
 * Extracts only the short extension token (e.g. "pdf", "png", "zip") from MIME
 * metadata or a local filename without retaining or transmitting the filename.
 */
export function extractSafeOutputFormat(mimeType?: string, localFilename?: string): string {
  const baseMime = (mimeType ?? '').split(';')[0].trim().toLowerCase();
  if (baseMime && MIME_TO_FORMAT[baseMime]) {
    return MIME_TO_FORMAT[baseMime];
  }
  if (localFilename) {
    const idx = localFilename.lastIndexOf('.');
    if (idx !== -1 && idx < localFilename.length - 1) {
      const ext = localFilename.slice(idx + 1).trim().toLowerCase();
      if (KNOWN_OUTPUT_FORMATS.has(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    }
  }
  return 'file';
}

function cleanIdentifier(value: unknown, maxLen = 64): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  if (FILE_PATH_OR_PII_PATTERN.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Strictly filters arbitrary properties down to the privacy allow-list.
 * Disallowed keys (filenames, contents, user agents, IPs, emails) are dropped.
 */
export function sanitizeAnalyticsProps(
  rawProps?: Record<string, unknown>,
): SanitizedAnalyticsProps {
  if (!rawProps) return {};
  const clean: SanitizedAnalyticsProps = {};

  for (const [key, value] of Object.entries(rawProps)) {
    if (!ALLOWED_KEYS.has(key as keyof SanitizedAnalyticsProps)) {
      continue;
    }
    if (key === 'path' && typeof value === 'string') {
      clean.path = sanitizeAnalyticsPath(value);
      continue;
    }
    if (key === 'toolId' || key === 'category') {
      const id = cleanIdentifier(value, 64);
      if (id) clean[key] = id;
      continue;
    }
    if (key === 'outputFormat') {
      const fmt = cleanIdentifier(value, 16)?.toLowerCase();
      if (fmt && (KNOWN_OUTPUT_FORMATS.has(fmt) || fmt === 'file')) {
        clean.outputFormat = fmt;
      }
      continue;
    }
    if (key === 'errorCode' && typeof value === 'string') {
      if (ALLOWED_ERROR_CODES.has(value as SafeToolErrorCode)) {
        clean.errorCode = value as SafeToolErrorCode;
      } else {
        clean.errorCode = 'processing_error';
      }
    }
  }

  return clean;
}

export interface VercelAnalyticsEvent {
  type: 'pageview' | 'event';
  url: string;
}

/**
 * Strips query parameters and hash fragments from Vercel Web Analytics URLs
 * and excludes internal telemetry routes to preserve privacy-first tracking.
 */
export function sanitizeVercelAnalyticsEvent<T extends VercelAnalyticsEvent>(event: T): T | null {
  try {
    const parsed = new URL(event.url, 'https://toolspear.local');
    const cleanPath = sanitizeAnalyticsPath(parsed.pathname);
    if (cleanPath.startsWith('/__internal')) {
      return null;
    }
    parsed.pathname = cleanPath;
    parsed.search = '';
    parsed.hash = '';
    return {
      ...event,
      url: parsed.toString(),
    };
  } catch {
    return event;
  }
}
