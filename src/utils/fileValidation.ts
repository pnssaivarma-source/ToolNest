export type DetectedImageFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_TEXT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Reads a Blob/File into an ArrayBuffer reliably across browsers and jsdom.
 */
export async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file bytes as ArrayBuffer.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Unable to read file bytes.'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Reads the leading bytes of a File or Blob for magic-number validation.
 */
export async function readFileHeaderBytes(
  file: Blob,
  length = 16,
): Promise<Uint8Array> {
  const slice = file.slice(0, length);
  const buffer = await readBlobAsArrayBuffer(slice);
  return new Uint8Array(buffer);
}

/**
 * Inspects actual binary magic bytes to identify PNG, JPEG, or WebP images.
 * Prevents trusting spoofed extensions or inaccurate browser MIME strings.
 */
export function detectImageSignature(
  bytes: Uint8Array,
): DetectedImageFormat | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Checks whether the file header starts with "%PDF-" (allowing leading BOM/whitespace up to 1024 bytes).
 */
export async function hasPdfMagicHeader(file: Blob): Promise<boolean> {
  const bytes = await readFileHeaderBytes(file, 1024);
  if (bytes.length < 5) {
    return false;
  }
  const text = new TextDecoder('latin1').decode(bytes);
  return text.includes('%PDF-');
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function stripFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) {
    return filename;
  }
  return filename.slice(0, lastDot);
}

/**
 * Normalizes a ZIP entry filename to a safe single leaf name without directory
 * traversal segments, path separators, or control characters.
 */
export function sanitizeZipEntryName(rawName: string, fallback = 'file'): string {
  const segment = rawName.split(/[/\\]+/).pop() ?? '';
  const cleaned = Array.from(segment, (ch) => {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || '<>:"|?*'.includes(ch)) {
      return '_';
    }
    return ch;
  })
    .join('')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned.replace(/^\.+/, '') || fallback;
}

export interface SafeCanvasLimits {
  maxEdge: number;
  maxPixels: number;
  isIosWebKit: boolean;
}

/**
 * Returns browser-safe 2D canvas dimension caps.
 * iOS / Apple WebKit restricts canvas backing stores to ~16.7 MP (4096x4096),
 * whereas desktop Chromium and Firefox allow larger allocations up to 33.5 MP.
 */
export function isAppleMobileOrSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox|FxiOS|CriOS/i.test(ua);
  return isIosDevice || isSafari;
}

export function getSafeCanvasLimits(): SafeCanvasLimits {
  const isIosWebKit = isAppleMobileOrSafari();
  return {
    maxEdge: isIosWebKit ? 4096 : 8192,
    maxPixels: isIosWebKit ? 16_777_216 : 33_554_432,
    isIosWebKit,
  };
}

export function assertSafeCanvasDimensions(width: number, height: number, context = 'Canvas'): void {
  const w = Math.max(0, Math.round(width));
  const h = Math.max(0, Math.round(height));
  if (w <= 0 || h <= 0) {
    throw new Error(`${context} dimensions must be greater than zero.`);
  }
  const { maxEdge, maxPixels } = getSafeCanvasLimits();
  if (w > maxEdge || h > maxEdge || w * h > maxPixels) {
    const mp = (maxPixels / 1_000_000).toFixed(1);
    throw new Error(
      `${context} dimensions (${w} × ${h} px) exceed this browser's safe memory limit (max ${maxEdge} px per edge / ${mp} MP). Please reduce output scale or dimensions.`,
    );
  }
}

export function releaseCanvasMemory(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
