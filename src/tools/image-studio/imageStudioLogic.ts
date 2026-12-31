import {
  assertSafeCanvasDimensions,
  MAX_IMAGE_FILE_BYTES,
  readBlobAsArrayBuffer,
  readFileHeaderBytes,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';
import { roundToPrecision } from '../../utils/numbers';
import { loadImageDimensions, MAX_CANVAS_DIMENSION } from '../image-converter/imageLogic';

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'tile';

export interface ImageWatermarkConfig {
  mode: 'text' | 'image';
  text: string;
  fontSizePx: number;
  textColor: string;
  logoUrl?: string;
  logoScalePercent: number;
  opacity: number; // 0.1 .. 1.0
  rotationDeg: number;
  position: WatermarkPosition;
  marginPx: number;
  outputFormat: 'image/png' | 'image/jpeg';
  qualityPercent: number;
}

export interface PrivacyBlurRegion {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export interface PrivacyBlurConfig {
  mode: 'pixelate' | 'blur';
  strength: number; // pixel size (6..40) or blur radius (6..36)
  outputFormat: 'image/png' | 'image/jpeg';
  qualityPercent: number;
}

export interface PaletteSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  hsl: string;
  percentage: number;
}

export interface ContactSheetItem {
  name: string;
  previewUrl: string;
  width: number;
  height: number;
}

export interface ContactSheetConfig {
  columns: number;
  thumbWidth: number;
  thumbHeight: number;
  paddingPx: number;
  backgroundColor: string;
  showLabels: boolean;
  title: string;
}

function loadImgElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image into Canvas.'));
    img.src = src;
  });
}

function canvasToBlobPromise(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  qualityPercent = 92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const quality = Math.min(1, Math.max(0.1, qualityPercent / 100));
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(new Error(`Browser failed to encode ${mimeType} image.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      mimeType === 'image/png' ? undefined : quality,
    );
  });
}

function resolveAnchorCoordinates(
  canvasW: number,
  canvasH: number,
  itemW: number,
  itemH: number,
  position: Exclude<WatermarkPosition, 'tile'>,
  margin: number,
): { cx: number; cy: number } {
  let x = margin + itemW / 2;
  if (position.includes('center') || position === 'center') {
    x = canvasW / 2;
  } else if (position.includes('right')) {
    x = canvasW - margin - itemW / 2;
  }

  let y = margin + itemH / 2;
  if (position.startsWith('middle') || position === 'center') {
    y = canvasH / 2;
  } else if (position.startsWith('bottom')) {
    y = canvasH - margin - itemH / 2;
  }

  return { cx: x, cy: y };
}

export async function applyImageWatermark(
  sourceUrl: string,
  config: ImageWatermarkConfig,
): Promise<Blob> {
  if (config.mode === 'text' && config.text.trim().length === 0) {
    throw new Error('Please enter watermark text before applying.');
  }
  if (config.mode === 'image' && !config.logoUrl) {
    throw new Error('Please upload a watermark logo image first.');
  }

  const baseImg = await loadImgElement(sourceUrl);
  const width = Math.min(MAX_CANVAS_DIMENSION, baseImg.naturalWidth);
  const height = Math.min(MAX_CANVAS_DIMENSION, baseImg.naturalHeight);
  assertSafeCanvasDimensions(width, height, 'Watermark image');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('2D canvas context unavailable.');
  }

  try {
    if (config.outputFormat === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(baseImg, 0, 0, width, height);

    let logoImg: HTMLImageElement | null = null;
    if (config.mode === 'image' && config.logoUrl) {
      logoImg = await loadImgElement(config.logoUrl);
    }

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0.05, config.opacity));
    const rad = (config.rotationDeg * Math.PI) / 180;

    if (config.mode === 'text') {
      const safeFontSize = Math.max(8, Math.min(400, config.fontSizePx));
      ctx.font = `700 ${safeFontSize}px Inter, Arial, sans-serif`;
      ctx.fillStyle = config.textColor || '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = Math.max(2, Math.round(safeFontSize / 12));

      const measured = ctx.measureText(config.text);
      const textW = Math.max(20, measured.width);
      const textH = safeFontSize;

      if (config.position === 'tile') {
        const stepX = Math.max(textW + 60, width / 3);
        const stepY = Math.max(textH + 60, height / 3);
        for (let y = stepY / 2; y < height + stepY; y += stepY) {
          for (let x = stepX / 2; x < width + stepX; x += stepX) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rad);
            ctx.fillText(config.text, 0, 0);
            ctx.restore();
          }
        }
      } else {
        const { cx, cy } = resolveAnchorCoordinates(
          width,
          height,
          textW,
          textH,
          config.position,
          config.marginPx,
        );
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        ctx.fillText(config.text, 0, 0);
      }
    } else if (logoImg) {
      const targetLogoW = Math.max(16, Math.round((width * config.logoScalePercent) / 100));
      const aspect = logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth);
      const targetLogoH = Math.max(16, Math.round(targetLogoW * aspect));

      if (config.position === 'tile') {
        const stepX = Math.max(targetLogoW + 48, width / 3);
        const stepY = Math.max(targetLogoH + 48, height / 3);
        for (let y = stepY / 2; y < height + stepY; y += stepY) {
          for (let x = stepX / 2; x < width + stepX; x += stepX) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rad);
            ctx.drawImage(logoImg, -targetLogoW / 2, -targetLogoH / 2, targetLogoW, targetLogoH);
            ctx.restore();
          }
        }
      } else {
        const { cx, cy } = resolveAnchorCoordinates(
          width,
          height,
          targetLogoW,
          targetLogoH,
          config.position,
          config.marginPx,
        );
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        ctx.drawImage(logoImg, -targetLogoW / 2, -targetLogoH / 2, targetLogoW, targetLogoH);
      }
    }

    ctx.restore();
    return await canvasToBlobPromise(canvas, config.outputFormat, config.qualityPercent);
  } finally {
    releaseCanvasMemory(canvas);
  }
}

export async function applyPrivacyBlurRegions(
  sourceUrl: string,
  regions: PrivacyBlurRegion[],
  config: PrivacyBlurConfig,
): Promise<Blob> {
  if (regions.length === 0) {
    throw new Error('Draw at least one blur or pixelation box over the image first.');
  }

  const img = await loadImgElement(sourceUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable.');
  }

  if (config.outputFormat === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d');

  for (const region of regions) {
    const rx = Math.max(0, Math.min(w - 1, Math.round(region.x * w)));
    const ry = Math.max(0, Math.min(h - 1, Math.round(region.y * h)));
    const rw = Math.max(2, Math.min(w - rx, Math.round(region.width * w)));
    const rh = Math.max(2, Math.min(h - ry, Math.round(region.height * h)));

    if (config.mode === 'pixelate') {
      const block = Math.max(4, Math.min(64, Math.round(config.strength)));
      const smallW = Math.max(1, Math.floor(rw / block));
      const smallH = Math.max(1, Math.floor(rh / block));
      if (sctx) {
        scratch.width = smallW;
        scratch.height = smallH;
        sctx.clearRect(0, 0, smallW, smallH);
        sctx.drawImage(canvas, rx, ry, rw, rh, 0, 0, smallW, smallH);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(scratch, 0, 0, smallW, smallH, rx, ry, rw, rh);
        ctx.restore();
      }
    } else if (sctx) {
      // Deterministic box-downsample blur that works consistently across every Chromium & headless build
      const factor = Math.max(3, Math.min(32, Math.round(config.strength)));
      const blurW = Math.max(1, Math.floor(rw / factor));
      const blurH = Math.max(1, Math.floor(rh / factor));
      scratch.width = blurW;
      scratch.height = blurH;
      sctx.clearRect(0, 0, blurW, blurH);
      sctx.imageSmoothingEnabled = true;
      sctx.drawImage(canvas, rx, ry, rw, rh, 0, 0, blurW, blurH);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(scratch, 0, 0, blurW, blurH, rx, ry, rw, rh);
      ctx.restore();
    }
  }

  return canvasToBlobPromise(canvas, config.outputFormat, config.qualityPercent);
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHslString(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

/**
 * Median-cut color quantization over sampled RGBA image pixels.
 */
export function extractDominantPalette(
  data: Uint8ClampedArray,
  maxColors = 8,
): PaletteSwatch[] {
  const samples: Array<[number, number, number]> = [];
  const totalPixels = Math.floor(data.length / 4);
  const stride = Math.max(1, Math.floor(totalPixels / 12000));

  for (let i = 0; i < totalPixels; i += stride) {
    const idx = i * 4;
    if (data[idx + 3] < 64) continue;
    samples.push([data[idx], data[idx + 1], data[idx + 2]]);
  }

  if (samples.length === 0) {
    return [];
  }

  const buckets: Array<Array<[number, number, number]>> = [samples];
  const targetBuckets = Math.max(2, Math.min(12, maxColors));

  while (buckets.length < targetBuckets) {
    let widestIndex = -1;
    let widestRange = -1;
    let widestChannel = 0;

    for (let bIdx = 0; bIdx < buckets.length; bIdx++) {
      const bucket = buckets[bIdx];
      if (bucket.length < 2) continue;
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
      for (const [r, g, b] of bucket) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
        if (b < minB) minB = b;
        if (b > maxB) maxB = b;
      }
      const rangeR = maxR - minR;
      const rangeG = maxG - minG;
      const rangeB = maxB - minB;
      const bestRange = Math.max(rangeR, rangeG, rangeB);
      if (bestRange > widestRange) {
        widestRange = bestRange;
        widestIndex = bIdx;
        widestChannel = rangeR === bestRange ? 0 : rangeG === bestRange ? 1 : 2;
      }
    }

    if (widestIndex === -1 || widestRange === 0) break;
    const targetBucket = buckets[widestIndex];
    let minVal = 255;
    let maxVal = 0;
    for (const px of targetBucket) {
      if (px[widestChannel] < minVal) minVal = px[widestChannel];
      if (px[widestChannel] > maxVal) maxVal = px[widestChannel];
    }
    const splitVal = (minVal + maxVal) / 2;
    let left = targetBucket.filter((px) => px[widestChannel] <= splitVal);
    let right = targetBucket.filter((px) => px[widestChannel] > splitVal);
    if (left.length === 0 || right.length === 0) {
      const sorted = [...targetBucket].sort((a, b) => a[widestChannel] - b[widestChannel]);
      const mid = Math.floor(sorted.length / 2);
      left = sorted.slice(0, mid);
      right = sorted.slice(mid);
    }
    buckets.splice(widestIndex, 1, left, right);
  }

  const totalCount = samples.length;
  const rawSwatches = buckets
    .filter((b) => b.length > 0)
    .map((bucket) => {
      let sumR = 0, sumG = 0, sumB = 0;
      for (const [r, g, b] of bucket) {
        sumR += r;
        sumG += g;
        sumB += b;
      }
      const r = Math.round(sumR / bucket.length);
      const g = Math.round(sumG / bucket.length);
      const b = Math.round(sumB / bucket.length);
      return {
        hex: rgbToHex(r, g, b),
        r,
        g,
        b,
        hsl: rgbToHslString(r, g, b),
        percentage: roundToPrecision((bucket.length / totalCount) * 100, 1),
      };
    })
    .sort((a, b) => b.percentage - a.percentage);

  // Merge exact hex duplicates
  const merged = new Map<string, PaletteSwatch>();
  for (const sw of rawSwatches) {
    const prev = merged.get(sw.hex);
    if (prev) {
      prev.percentage = roundToPrecision(prev.percentage + sw.percentage, 1);
    } else {
      merged.set(sw.hex, sw);
    }
  }

  return Array.from(merged.values());
}

export async function extractPaletteFromImageUrl(
  sourceUrl: string,
  colorCount: number,
): Promise<PaletteSwatch[]> {
  const img = await loadImgElement(sourceUrl);
  const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('2D canvas context unavailable.');
  }
  try {
    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    return extractDominantPalette(imageData.data, colorCount);
  } finally {
    releaseCanvasMemory(canvas);
  }
}

export function formatPaletteAsCss(palette: PaletteSwatch[]): string {
  const lines = palette.map((sw, i) => `  --palette-color-${i + 1}: ${sw.hex}; /* ${sw.percentage}% */`);
  return `:root {\n${lines.join('\n')}\n}`;
}

export async function buildPaletteCardPng(
  palette: PaletteSwatch[],
  label: string,
): Promise<Blob> {
  const count = Math.max(1, palette.length);
  const swW = 140;
  const pad = 20;
  const headerH = 54;
  const width = count * swW + (count + 1) * pad;
  const height = headerH + 170;
  assertSafeCanvasDimensions(width, height, 'Palette card');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('2D canvas context unavailable.');
  }

  try {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px Inter, Arial, sans-serif';
    ctx.fillText(`Palette — ${label}`, pad, 34);

    palette.forEach((sw, idx) => {
      const x = pad + idx * (swW + pad);
      const y = headerH;
      ctx.fillStyle = sw.hex;
      ctx.fillRect(x, y, swW, 100);
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(x, y, swW, 100);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 14px Inter, Arial, sans-serif';
      ctx.fillText(sw.hex, x, y + 122);
      ctx.fillStyle = '#475569';
      ctx.font = '500 12px Inter, Arial, sans-serif';
      ctx.fillText(`${sw.percentage}%`, x, y + 140);
    });

    return await canvasToBlobPromise(canvas, 'image/png', 100);
  } finally {
    releaseCanvasMemory(canvas);
  }
}

export async function buildContactSheetBlob(
  items: ContactSheetItem[],
  config: ContactSheetConfig,
  exportAs: 'png' | 'pdf',
): Promise<Blob> {
  if (items.length === 0) {
    throw new Error('Upload at least one image to build a contact sheet.');
  }

  const cols = Math.max(1, Math.min(6, Math.round(config.columns)));
  const rows = Math.ceil(items.length / cols);
  const pad = Math.max(8, Math.min(64, config.paddingPx));
  const cellW = Math.max(100, Math.min(600, config.thumbWidth));
  const cellH = Math.max(80, Math.min(600, config.thumbHeight));
  const labelH = config.showLabels ? 28 : 0;
  const headerH = config.title.trim() ? 48 : pad;

  const canvasW = pad + cols * (cellW + pad);
  const canvasH = headerH + rows * (cellH + labelH + pad) + pad;
  assertSafeCanvasDimensions(canvasW, canvasH, 'Contact sheet');

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('2D canvas context unavailable.');
  }

  try {
    ctx.fillStyle = config.backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);

    if (config.title.trim()) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 20px Inter, Arial, sans-serif';
      ctx.fillText(config.title.trim(), pad, 34);
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cellW + pad);
      const y = headerH + row * (cellH + labelH + pad);

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(x, y, cellW, cellH);

      const img = await loadImgElement(item.previewUrl);
      const scale = Math.min(cellW / Math.max(1, img.naturalWidth), cellH / Math.max(1, img.naturalHeight));
      const drawW = Math.round(img.naturalWidth * scale);
      const drawH = Math.round(img.naturalHeight * scale);
      const dx = x + Math.round((cellW - drawW) / 2);
      const dy = y + Math.round((cellH - drawH) / 2);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      if (config.showLabels) {
        ctx.fillStyle = '#334155';
        ctx.font = '500 12px Inter, Arial, sans-serif';
        const labelText = `${item.name.slice(0, 26)} (${item.width}x${item.height})`;
        ctx.fillText(labelText, x + 2, y + cellH + 17);
      }
    }

    const pngBlob = await canvasToBlobPromise(canvas, 'image/png', 100);
    if (exportAs === 'png') {
      return pngBlob;
    }

    const { PDFDocument } = await import('pdf-lib');
    const pdfDoc = await PDFDocument.create();
    const pngBytes = new Uint8Array(await readBlobAsArrayBuffer(pngBlob));
    const embedded = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    const pdfBytes = await pdfDoc.save();
    return new Blob([pdfBytes], { type: 'application/pdf' });
  } finally {
    releaseCanvasMemory(canvas);
  }
}

export async function stripImageMetadataClean(
  file: File,
  outputFormat: 'image/png' | 'image/jpeg' | 'image/webp',
): Promise<Blob> {
  const { width, height, previewUrl } = await loadImageDimensions(file);
  assertSafeCanvasDimensions(width, height, 'Image');
  let canvas: HTMLCanvasElement | null = null;
  try {
    const img = await loadImgElement(previewUrl);
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');
    if (outputFormat === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    return await canvasToBlobPromise(canvas, outputFormat, 94);
  } finally {
    releaseCanvasMemory(canvas);
    URL.revokeObjectURL(previewUrl);
  }
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'avif']);

export async function validateHeicFile(file: File): Promise<{ ok: true; brand: string } | { ok: false; error: string }> {
  if (file.size === 0) {
    return { ok: false, error: `${file.name} is empty (0 bytes).` };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { ok: false, error: `${file.name} exceeds the 25 MB browser limit.` };
  }
  const header = await readFileHeaderBytes(file, 16);
  if (header.length < 12) {
    return { ok: false, error: `${file.name} is too small to be a valid HEIC/HEIF file.` };
  }
  const ftyp = String.fromCharCode(header[4], header[5], header[6], header[7]);
  const brand = String.fromCharCode(header[8], header[9], header[10], header[11]).toLowerCase();
  if (ftyp !== 'ftyp' || !HEIC_BRANDS.has(brand)) {
    return {
      ok: false,
      error: `${file.name} does not contain a valid HEIC/HEIF ISO BMFF header.`,
    };
  }
  return { ok: true, brand };
}

export async function convertHeicFile(
  file: File,
  toType: 'image/png' | 'image/jpeg',
  qualityPercent: number,
): Promise<{ blob: Blob; filename: string }> {
  const valid = await validateHeicFile(file);
  if (!valid.ok) {
    throw new Error(valid.error);
  }

  const mod = await import('heic2any');
  const heic2any = (mod.default ?? mod) as (opts: {
    blob: Blob;
    toType: string;
    quality?: number;
  }) => Promise<Blob | Blob[]>;

  const result = await heic2any({
    blob: file,
    toType,
    quality: toType === 'image/jpeg' ? Math.min(1, Math.max(0.1, qualityPercent / 100)) : undefined,
  });

  const outBlob = Array.isArray(result) ? result[0] : result;
  if (!outBlob || outBlob.size === 0) {
    throw new Error(`HEIC decoder returned empty output for ${file.name}.`);
  }

  const ext = toType === 'image/png' ? 'png' : 'jpg';
  return {
    blob: outBlob,
    filename: `${stripFileExtension(file.name) || 'image'}.${ext}`,
  };
}
