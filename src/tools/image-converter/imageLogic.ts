import {
  assertSafeCanvasDimensions,
  detectImageSignature,
  MAX_IMAGE_FILE_BYTES,
  readFileHeaderBytes,
  releaseCanvasMemory,
  stripFileExtension,
  type DetectedImageFormat,
} from '../../utils/fileValidation';
import { parseStrictNumber, roundToPrecision } from '../../utils/numbers';

export type TargetImageFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export const MAX_CANVAS_DIMENSION = 8192;

export interface ValidatedImageInfo {
  file: File;
  detectedFormat: DetectedImageFormat;
  sizeBytes: number;
}

export type ImageValidationResult =
  | { ok: true; info: ValidatedImageInfo }
  | { ok: false; error: string };

export interface ImageResizeOptions {
  originalWidth: number;
  originalHeight: number;
  targetWidthRaw: string;
  targetHeightRaw: string;
  keepAspectRatio: boolean;
}

export type DimensionResult =
  | { ok: true; width: number; height: number }
  | { ok: false; error: string };

export async function validateImageFile(file: File): Promise<ImageValidationResult> {
  if (file.size === 0) {
    return { ok: false, error: 'Selected image file is empty (0 bytes).' };
  }

  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      ok: false,
      error: 'Image file exceeds the 25 MB browser processing limit.',
    };
  }

  let headerBytes: Uint8Array;
  try {
    headerBytes = await readFileHeaderBytes(file, 16);
  } catch {
    return { ok: false, error: 'Unable to read image file headers.' };
  }

  const detectedFormat = detectImageSignature(headerBytes);
  if (!detectedFormat) {
    return {
      ok: false,
      error:
        'Unsupported or corrupted image file. Only valid PNG, JPEG, and WebP files are supported.',
    };
  }

  return {
    ok: true,
    info: {
      file,
      detectedFormat,
      sizeBytes: file.size,
    },
  };
}

export function computeTargetDimensions(options: ImageResizeOptions): DimensionResult {
  const {
    originalWidth,
    originalHeight,
    targetWidthRaw,
    targetHeightRaw,
    keepAspectRatio,
  } = options;

  if (originalWidth <= 0 || originalHeight <= 0) {
    return { ok: false, error: 'Image has invalid source dimensions.' };
  }

  const wTrim = targetWidthRaw.trim();
  const hTrim = targetHeightRaw.trim();

  if (wTrim === '' && hTrim === '') {
    return { ok: true, width: originalWidth, height: originalHeight };
  }

  let width = originalWidth;
  let height = originalHeight;

  if (wTrim !== '') {
    const parsedW = parseStrictNumber(wTrim, {
      label: 'Target width',
      allowNegative: false,
      allowZero: false,
      min: 1,
      max: MAX_CANVAS_DIMENSION,
    });
    if (!parsedW.ok) {
      return parsedW;
    }
    if (!Number.isInteger(parsedW.value)) {
      return { ok: false, error: 'Target width must be a whole number of pixels.' };
    }
    width = parsedW.value;
  }

  if (hTrim !== '') {
    const parsedH = parseStrictNumber(hTrim, {
      label: 'Target height',
      allowNegative: false,
      allowZero: false,
      min: 1,
      max: MAX_CANVAS_DIMENSION,
    });
    if (!parsedH.ok) {
      return parsedH;
    }
    if (!Number.isInteger(parsedH.value)) {
      return { ok: false, error: 'Target height must be a whole number of pixels.' };
    }
    height = parsedH.value;
  }

  if (keepAspectRatio) {
    if (wTrim !== '' && hTrim === '') {
      height = Math.max(1, Math.round((width * originalHeight) / originalWidth));
    } else if (hTrim !== '' && wTrim === '') {
      width = Math.max(1, Math.round((height * originalWidth) / originalHeight));
    }
  }

  if (width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION) {
    return {
      ok: false,
      error: `Output dimensions cannot exceed ${MAX_CANVAS_DIMENSION}px.`,
    };
  }

  return { ok: true, width, height };
}

export function getExtensionForFormat(format: TargetImageFormat): string {
  if (format === 'image/png') return 'png';
  if (format === 'image/jpeg') return 'jpg';
  return 'webp';
}

export function buildConvertedImageFilename(
  originalName: string,
  format: TargetImageFormat,
): string {
  const base = stripFileExtension(originalName) || 'converted-image';
  return `${base}-converted.${getExtensionForFormat(format)}`;
}

export function calculateSizeDeltaPercent(
  originalBytes: number,
  newBytes: number,
): number {
  if (originalBytes <= 0) {
    return 0;
  }
  return roundToPrecision(((originalBytes - newBytes) / originalBytes) * 100, 1);
}

export interface LoadedImageMeta {
  width: number;
  height: number;
  previewUrl: string;
}

/**
 * Decodes an image Blob using an HTMLImageElement and returns dimensions + an Object URL
 * (caller is responsible for revoking previewUrl when no longer needed).
 */
export function loadImageDimensions(blob: Blob): Promise<LoadedImageMeta> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        URL.revokeObjectURL(url);
        reject(new Error('Image file decoded with zero dimensions or is corrupted.'));
        return;
      }
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        previewUrl: url,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image data is corrupted and could not be decoded by the browser.'));
    };
    img.src = url;
  });
}

export interface ConvertImageParams {
  sourceUrl: string;
  targetWidth: number;
  targetHeight: number;
  outputFormat: TargetImageFormat;
  qualityPercent: number;
  onProgress?: (percent: number) => void;
}

/**
 * Renders and encodes the source image onto an HTML5 Canvas locally in the browser.
 */
export function convertImageViaCanvas(
  params: ConvertImageParams,
): Promise<Blob> {
  const {
    sourceUrl,
    targetWidth,
    targetHeight,
    outputFormat,
    qualityPercent,
    onProgress,
  } = params;

  return new Promise((resolve, reject) => {
    onProgress?.(25);
    const img = new Image();
    img.onload = () => {
      try {
        onProgress?.(60);
        assertSafeCanvasDimensions(targetWidth, targetHeight, 'Image output');
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          releaseCanvasMemory(canvas);
          reject(new Error('Browser 2D canvas context is unavailable.'));
          return;
        }

        if (outputFormat === 'image/jpeg') {
          // Fill white background because JPEG does not support alpha transparency.
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        onProgress?.(85);

        const clampedQuality = Math.min(1, Math.max(0.1, qualityPercent / 100));
        canvas.toBlob(
          (blob) => {
            releaseCanvasMemory(canvas);
            if (!blob || blob.size === 0) {
              reject(
                new Error(
                  `Browser failed to encode output as ${getExtensionForFormat(outputFormat).toUpperCase()}.`,
                ),
              );
              return;
            }
            onProgress?.(100);
            resolve(blob);
          },
          outputFormat,
          outputFormat === 'image/png' ? undefined : clampedQuality,
        );
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Unexpected error while processing image.'),
        );
      }
    };
    img.onerror = () => {
      reject(new Error('Failed to load source image for conversion.'));
    };
    img.src = sourceUrl;
  });
}
