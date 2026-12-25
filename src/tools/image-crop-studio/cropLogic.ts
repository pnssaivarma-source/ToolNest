import {
  assertSafeCanvasDimensions,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';
import { normalizeDegrees } from '../../utils/pdfRenderer';

export type CropAspectPreset = 'free' | '1:1' | '4:3' | '16:9' | '3:2';
export type CropExportFormat = 'image/png' | 'image/jpeg';
export type CropHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

export interface AspectPresetOption {
  id: CropAspectPreset;
  label: string;
  ratio: number | null;
}

export const ASPECT_PRESETS: AspectPresetOption[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
];

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageTransformState {
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
}

export function getAspectRatioValue(preset: CropAspectPreset): number | null {
  return ASPECT_PRESETS.find((p) => p.id === preset)?.ratio ?? null;
}

export function getOrientedDimensions(
  originalWidth: number,
  originalHeight: number,
  rotation: 0 | 90 | 180 | 270,
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: originalHeight, height: originalWidth };
  }
  return { width: originalWidth, height: originalHeight };
}

export function rotateTransform(
  current: 0 | 90 | 180 | 270,
  delta: 90 | -90,
): 0 | 90 | 180 | 270 {
  const next = normalizeDegrees(current + delta);
  if (next === 90 || next === 180 || next === 270) {
    return next;
  }
  return 0;
}

export function clampCropRect(rect: CropRect, maxW: number, maxH: number): CropRect {
  const safeMaxW = Math.max(1, Math.round(maxW));
  const safeMaxH = Math.max(1, Math.round(maxH));

  const x = Math.max(0, Math.min(safeMaxW - 1, Math.round(rect.x)));
  const y = Math.max(0, Math.min(safeMaxH - 1, Math.round(rect.y)));
  const width = Math.max(1, Math.min(safeMaxW - x, Math.round(rect.width)));
  const height = Math.max(1, Math.min(safeMaxH - y, Math.round(rect.height)));

  return { x, y, width, height };
}

export function computeCenteredCropForAspect(
  orientedW: number,
  orientedH: number,
  ratio: number | null,
): CropRect {
  const safeW = Math.max(1, Math.round(orientedW));
  const safeH = Math.max(1, Math.round(orientedH));

  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) {
    return { x: 0, y: 0, width: safeW, height: safeH };
  }

  let width = safeW;
  let height = Math.round(width / ratio);

  if (height > safeH) {
    height = safeH;
    width = Math.round(height * ratio);
  }

  width = Math.max(1, Math.min(safeW, width));
  height = Math.max(1, Math.min(safeH, height));

  const x = Math.max(0, Math.floor((safeW - width) / 2));
  const y = Math.max(0, Math.floor((safeH - height) / 2));

  return { x, y, width, height };
}

export function moveCropRect(
  rect: CropRect,
  dx: number,
  dy: number,
  maxW: number,
  maxH: number,
): CropRect {
  const width = Math.max(1, Math.min(maxW, Math.round(rect.width)));
  const height = Math.max(1, Math.min(maxH, Math.round(rect.height)));
  const x = Math.max(0, Math.min(maxW - width, Math.round(rect.x + dx)));
  const y = Math.max(0, Math.min(maxH - height, Math.round(rect.y + dy)));
  return { x, y, width, height };
}

export function resizeCropRect(
  startRect: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  maxW: number,
  maxH: number,
  aspectRatio: number | null,
): CropRect {
  const minSize = Math.min(16, maxW, maxH);
  let left = startRect.x;
  let top = startRect.y;
  let right = startRect.x + startRect.width;
  let bottom = startRect.y + startRect.height;

  if (handle.includes('w')) {
    left = Math.max(0, Math.min(right - minSize, startRect.x + dx));
  }
  if (handle.includes('e')) {
    right = Math.min(maxW, Math.max(left + minSize, startRect.x + startRect.width + dx));
  }
  if (handle.includes('n')) {
    top = Math.max(0, Math.min(bottom - minSize, startRect.y + dy));
  }
  if (handle.includes('s')) {
    bottom = Math.min(maxH, Math.max(top + minSize, startRect.y + startRect.height + dy));
  }

  if (aspectRatio === null || !Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    return clampCropRect(
      { x: left, y: top, width: right - left, height: bottom - top },
      maxW,
      maxH,
    );
  }

  // Enforce locked aspect ratio relative to anchored corner/edge
  if (handle === 'e' || handle === 'w') {
    const newW = Math.max(minSize, right - left);
    const centerY = (startRect.y + startRect.y + startRect.height) / 2;
    let width = newW;
    let height = Math.max(1, Math.round(width / aspectRatio));
    if (height > maxH) {
      height = maxH;
      width = Math.max(1, Math.round(height * aspectRatio));
    }
    const x = handle === 'w' ? Math.max(0, right - width) : left;
    const clampedX = Math.max(0, Math.min(maxW - width, x));
    const y = Math.max(0, Math.min(maxH - height, Math.round(centerY - height / 2)));
    return clampCropRect({ x: clampedX, y, width, height }, maxW, maxH);
  }

  if (handle === 'n' || handle === 's') {
    const newH = Math.max(minSize, bottom - top);
    const centerX = (startRect.x + startRect.x + startRect.width) / 2;
    let height = newH;
    let width = Math.max(1, Math.round(height * aspectRatio));
    if (width > maxW) {
      width = maxW;
      height = Math.max(1, Math.round(width / aspectRatio));
    }
    const y = handle === 'n' ? Math.max(0, bottom - height) : top;
    const clampedY = Math.max(0, Math.min(maxH - height, y));
    const x = Math.max(0, Math.min(maxW - width, Math.round(centerX - width / 2)));
    return clampCropRect({ x, y: clampedY, width, height }, maxW, maxH);
  }

  // Corner handle: anchor opposite corner
  const anchorRight = handle.includes('w');
  const anchorBottom = handle.includes('n');
  const anchorX = anchorRight ? startRect.x + startRect.width : startRect.x;
  const anchorY = anchorBottom ? startRect.y + startRect.height : startRect.y;

  const availW = anchorRight ? anchorX : maxW - anchorX;
  const availH = anchorBottom ? anchorY : maxH - anchorY;

  let width = Math.max(minSize, right - left);
  let height = Math.max(1, Math.round(width / aspectRatio));

  if (Math.abs(dy) > Math.abs(dx) * aspectRatio) {
    height = Math.max(minSize, bottom - top);
    width = Math.max(1, Math.round(height * aspectRatio));
  }

  if (width > availW) {
    width = availW;
    height = Math.max(1, Math.round(width / aspectRatio));
  }
  if (height > availH) {
    height = availH;
    width = Math.max(1, Math.round(height * aspectRatio));
  }

  const finalX = anchorRight ? anchorX - width : anchorX;
  const finalY = anchorBottom ? anchorY - height : anchorY;

  return clampCropRect({ x: finalX, y: finalY, width, height }, maxW, maxH);
}

export function buildCroppedFilename(
  originalName: string,
  format: CropExportFormat,
): string {
  const base = stripFileExtension(originalName).trim() || 'image';
  const ext = format === 'image/png' ? 'png' : 'jpg';
  return `${base}-cropped.${ext}`;
}

export function renderOrientedImageToCanvas(
  img: HTMLImageElement,
  transform: ImageTransformState,
): HTMLCanvasElement {
  const { width: orientedW, height: orientedH } = getOrientedDimensions(
    img.naturalWidth,
    img.naturalHeight,
    transform.rotation,
  );

  assertSafeCanvasDimensions(orientedW, orientedH, 'Transformed image');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, orientedW);
  canvas.height = Math.max(1, orientedH);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  return canvas;
}

export function loadImageElement(sourceUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error('Image decoded with zero dimensions.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('Failed to load image for cropping.'));
    };
    img.src = sourceUrl;
  });
}

export async function renderOrientedPreviewBlob(
  sourceUrl: string,
  transform: ImageTransformState,
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageElement(sourceUrl);
  const canvas = renderOrientedImageToCanvas(img, transform);
  const w = canvas.width;
  const h = canvas.height;
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      releaseCanvasMemory(canvas);
      if (!blob || blob.size === 0) {
        reject(new Error('Failed to render transformed image preview.'));
        return;
      }
      resolve({ blob, width: w, height: h });
    }, 'image/png');
  });
}

export async function exportCroppedImage(params: {
  sourceUrl: string;
  transform: ImageTransformState;
  crop: CropRect;
  format: CropExportFormat;
  qualityPercent: number;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; width: number; height: number }> {
  const { sourceUrl, transform, crop, format, qualityPercent, onProgress } = params;

  onProgress?.(20);
  const img = await loadImageElement(sourceUrl);
  const orientedCanvas = renderOrientedImageToCanvas(img, transform);
  onProgress?.(55);

  const safeCrop = clampCropRect(crop, orientedCanvas.width, orientedCanvas.height);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = safeCrop.width;
  outCanvas.height = safeCrop.height;

  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    releaseCanvasMemory(orientedCanvas);
    releaseCanvasMemory(outCanvas);
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  if (format === 'image/jpeg') {
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  } else {
    outCtx.clearRect(0, 0, outCanvas.width, outCanvas.height);
  }

  outCtx.drawImage(
    orientedCanvas,
    safeCrop.x,
    safeCrop.y,
    safeCrop.width,
    safeCrop.height,
    0,
    0,
    safeCrop.width,
    safeCrop.height,
  );
  releaseCanvasMemory(orientedCanvas);
  onProgress?.(85);

  const clampedQuality = Math.min(1, Math.max(0.1, qualityPercent / 100));

  return new Promise((resolve, reject) => {
    outCanvas.toBlob(
      (blob) => {
        releaseCanvasMemory(outCanvas);
        if (!blob || blob.size === 0) {
          reject(
            new Error(
              `Failed to export cropped ${format === 'image/png' ? 'PNG' : 'JPEG'} image.`,
            ),
          );
          return;
        }
        onProgress?.(100);
        resolve({
          blob,
          width: safeCrop.width,
          height: safeCrop.height,
        });
      },
      format,
      format === 'image/png' ? undefined : clampedQuality,
    );
  });
}
