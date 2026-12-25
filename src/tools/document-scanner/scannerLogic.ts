import { readBlobAsArrayBuffer, releaseCanvasMemory, stripFileExtension } from '../../utils/fileValidation';
import { loadImageElement, renderOrientedImageToCanvas } from '../image-crop-studio/cropLogic';

export interface Point2D {
  x: number;
  y: number;
}

/** Order: [topLeft, topRight, bottomRight, bottomLeft] in normalized 0..1 coordinates */
export type DocumentQuad = [Point2D, Point2D, Point2D, Point2D];

export type ScanEnhancementMode = 'original' | 'enhanced' | 'bw';

export interface ScannedPageState {
  id: string;
  fileName: string;
  sourceUrl: string;
  originalWidth: number;
  originalHeight: number;
  rotation: 0 | 90 | 180 | 270;
  quad: DocumentQuad;
  autoDetected: boolean;
  enhancement: ScanEnhancementMode;
  processedPreviewUrl: string;
  processedWidth: number;
  processedHeight: number;
  processedBlob: Blob;
}

export const DEFAULT_FULL_QUAD: DocumentQuad = [
  { x: 0.04, y: 0.04 },
  { x: 0.96, y: 0.04 },
  { x: 0.96, y: 0.96 },
  { x: 0.04, y: 0.96 },
];

export function cloneQuad(quad: DocumentQuad): DocumentQuad {
  return [
    { ...quad[0] },
    { ...quad[1] },
    { ...quad[2] },
    { ...quad[3] },
  ];
}

export function clampNormalizedPoint(p: Point2D): Point2D {
  return {
    x: Math.max(0, Math.min(1, p.x)),
    y: Math.max(0, Math.min(1, p.y)),
  };
}

export function computePolygonArea(quad: DocumentQuad): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function isConvexQuad(quad: DocumentQuad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const p0 = quad[i];
    const p1 = quad[(i + 1) % 4];
    const p2 = quad[(i + 2) % 4];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (Math.abs(cross) < 1e-6) return false;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return true;
}

/**
 * Detects bright rectangular document boundaries on a canvas using edge gradients + luminance.
 * Falls back safely to DEFAULT_FULL_QUAD so content is never accidentally cropped out.
 */
export function detectDocumentQuadFromCanvas(
  sourceCanvas: HTMLCanvasElement,
): { quad: DocumentQuad; detected: boolean } {
  const maxDim = 220;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(16, Math.round(sourceCanvas.width * scale));
  const h = Math.max(16, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d');
  if (!ctx) {
    return { quad: cloneQuad(DEFAULT_FULL_QUAD), detected: false };
  }
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const gray = new Float32Array(w * h);
  let lumSum = 0;
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const l = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    gray[i] = l;
    lumSum += l;
  }
  const meanLum = lumSum / (w * h);

  // Sobel edge magnitude + bright paper mask
  const edgePts: Point2D[] = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      const gx =
        -gray[(y - 1) * w + (x - 1)] +
        gray[(y - 1) * w + (x + 1)] -
        2 * gray[y * w + (x - 1)] +
        2 * gray[y * w + (x + 1)] -
        gray[(y + 1) * w + (x - 1)] +
        gray[(y + 1) * w + (x + 1)];
      const gy =
        -gray[(y - 1) * w + (x - 1)] -
        2 * gray[(y - 1) * w + x] -
        gray[(y - 1) * w + (x + 1)] +
        gray[(y + 1) * w + (x - 1)] +
        2 * gray[(y + 1) * w + x] +
        gray[(y + 1) * w + (x + 1)];
      const mag = Math.hypot(gx, gy);

      if (mag > 95 && gray[idx] >= meanLum * 0.75) {
        edgePts.push({ x: x / w, y: y / h });
      }
    }
  }

  if (edgePts.length < 24) {
    return { quad: cloneQuad(DEFAULT_FULL_QUAD), detected: false };
  }

  // Find extreme corners via directional sums
  let tl = edgePts[0];
  let tr = edgePts[0];
  let br = edgePts[0];
  let bl = edgePts[0];

  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const pt of edgePts) {
    const s = pt.x + pt.y;
    const d = pt.x - pt.y;
    if (s < minSum) {
      minSum = s;
      tl = pt;
    }
    if (s > maxSum) {
      maxSum = s;
      br = pt;
    }
    if (d > maxDiff) {
      maxDiff = d;
      tr = pt;
    }
    if (d < minDiff) {
      minDiff = d;
      bl = pt;
    }
  }

  const candidate: DocumentQuad = [
    clampNormalizedPoint(tl),
    clampNormalizedPoint(tr),
    clampNormalizedPoint(br),
    clampNormalizedPoint(bl),
  ];

  const area = computePolygonArea(candidate);
  if (!isConvexQuad(candidate) || area < 0.18 || area > 0.96) {
    return { quad: cloneQuad(DEFAULT_FULL_QUAD), detected: false };
  }

  return { quad: candidate, detected: true };
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (Math.abs(M[pivotRow][col]) < 1e-10) {
      return null;
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];

    const pivot = M[col][col];
    for (let c = col; c <= n; c++) {
      M[col][c] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes projective homography H mapping destination rect (0,0)-(dstW,dstH) -> source quad.
 */
export function computeInverseHomography(
  dstW: number,
  dstH: number,
  srcQuadPx: [Point2D, Point2D, Point2D, Point2D],
): number[] | null {
  const dstPts: Point2D[] = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = dstPts[i].x;
    const sy = dstPts[i].y;
    const tx = srcQuadPx[i].x;
    const ty = srcQuadPx[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -tx * sx, -tx * sy]);
    b.push(tx);
    A.push([0, 0, 0, sx, sy, 1, -ty * sx, -ty * sy]);
    b.push(ty);
  }

  const h = solveLinear8(A, b);
  if (!h) return null;
  return [...h, 1];
}

export function applyScanEnhancement(
  imageData: ImageData,
  mode: ScanEnhancementMode,
): void {
  if (mode === 'original') return;

  const { data, width, height } = imageData;
  const count = width * height;

  if (mode === 'enhanced') {
    const hist = new Uint32Array(256);
    for (let i = 0; i < count; i++) {
      const p = i * 4;
      const lum = Math.min(
        255,
        Math.max(0, Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2])),
      );
      hist[lum]++;
    }

    let low = 0;
    let high = 255;
    let acc = 0;
    const lowTarget = count * 0.02;
    const highTarget = count * 0.98;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= lowTarget) {
        low = i;
        break;
      }
    }
    acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= highTarget) {
        high = i;
        break;
      }
    }
    const span = Math.max(16, high - low);
    const scale = 255 / span;

    for (let i = 0; i < count; i++) {
      const p = i * 4;
      for (let c = 0; c < 3; c++) {
        const stretched = (data[p + c] - low) * scale;
        data[p + c] = Math.max(0, Math.min(255, Math.round(stretched)));
      }
    }
    return;
  }

  // 'bw' mode: adaptive local mean thresholding via 2D integral image
  const gray = new Uint8Array(count);
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      const g = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
      gray[i] = g;
      rowSum += g;
      integral[(y + 1) * (width + 1) + (x + 1)] =
        integral[y * (width + 1) + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(8, Math.min(22, Math.round(Math.min(width, height) / 36)));
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (width + 1) + (x1 + 1)] -
        integral[y0 * (width + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (width + 1) + x0] +
        integral[y0 * (width + 1) + x0];
      const localMean = sum / area;
      const i = y * width + x;
      const val = gray[i] < localMean - 10 ? 15 : 255;
      const p = i * 4;
      data[p] = val;
      data[p + 1] = val;
      data[p + 2] = val;
      data[p + 3] = 255;
    }
  }
}

export async function processScannedDocumentCanvas(params: {
  sourceUrl: string;
  rotation: 0 | 90 | 180 | 270;
  quad: DocumentQuad;
  enhancement: ScanEnhancementMode;
}): Promise<{ blob: Blob; width: number; height: number }> {
  const { sourceUrl, rotation, quad, enhancement } = params;
  const img = await loadImageElement(sourceUrl);
  const orientedCanvas = renderOrientedImageToCanvas(img, {
    rotation,
    flipH: false,
    flipV: false,
  });

  const srcW = orientedCanvas.width;
  const srcH = orientedCanvas.height;
  const srcCtx = orientedCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Browser 2D canvas context is unavailable.');
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const pxQuad: [Point2D, Point2D, Point2D, Point2D] = [
    { x: quad[0].x * srcW, y: quad[0].y * srcH },
    { x: quad[1].x * srcW, y: quad[1].y * srcH },
    { x: quad[2].x * srcW, y: quad[2].y * srcH },
    { x: quad[3].x * srcW, y: quad[3].y * srcH },
  ];

  const topW = Math.hypot(pxQuad[1].x - pxQuad[0].x, pxQuad[1].y - pxQuad[0].y);
  const botW = Math.hypot(pxQuad[2].x - pxQuad[3].x, pxQuad[2].y - pxQuad[3].y);
  const leftH = Math.hypot(pxQuad[3].x - pxQuad[0].x, pxQuad[3].y - pxQuad[0].y);
  const rightH = Math.hypot(pxQuad[2].x - pxQuad[1].x, pxQuad[2].y - pxQuad[1].y);

  let outW = Math.max(16, Math.round((topW + botW) / 2));
  let outH = Math.max(16, Math.round((leftH + rightH) / 2));

  const maxOutEdge = 2000;
  if (Math.max(outW, outH) > maxOutEdge) {
    const s = maxOutEdge / Math.max(outW, outH);
    outW = Math.max(16, Math.round(outW * s));
    outH = Math.max(16, Math.round(outH * s));
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Browser 2D canvas context is unavailable.');

  const H = computeInverseHomography(outW, outH, pxQuad);
  if (!H) {
    outCtx.drawImage(orientedCanvas, 0, 0, outW, outH);
  } else {
    const outImgData = outCtx.createImageData(outW, outH);
    const dst = outImgData.data;

    for (let dy = 0; dy < outH; dy++) {
      for (let dx = 0; dx < outW; dx++) {
        const denom = H[6] * dx + H[7] * dy + H[8];
        const sx = (H[0] * dx + H[1] * dy + H[2]) / denom;
        const sy = (H[3] * dx + H[4] * dy + H[5]) / denom;

        const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
        const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
        const x1 = Math.min(srcW - 1, x0 + 1);
        const y1 = Math.min(srcH - 1, y0 + 1);
        const fx = Math.max(0, Math.min(1, sx - x0));
        const fy = Math.max(0, Math.min(1, sy - y0));

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = (y0 * srcW + x1) * 4;
        const i01 = (y1 * srcW + x0) * 4;
        const i11 = (y1 * srcW + x1) * 4;

        const outIdx = (dy * outW + dx) * 4;
        for (let c = 0; c < 3; c++) {
          const top = srcData[i00 + c] * (1 - fx) + srcData[i10 + c] * fx;
          const bot = srcData[i01 + c] * (1 - fx) + srcData[i11 + c] * fx;
          dst[outIdx + c] = Math.round(top * (1 - fy) + bot * fy);
        }
        dst[outIdx + 3] = 255;
      }
    }

    applyScanEnhancement(outImgData, enhancement);
    outCtx.putImageData(outImgData, 0, 0);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => {
        if (!b || b.size === 0) reject(new Error('Failed to encode scanned page.'));
        else resolve(b);
      },
      'image/jpeg',
      0.92,
    );
  });
  releaseCanvasMemory(orientedCanvas);
  releaseCanvasMemory(outCanvas);

  return { blob, width: outW, height: outH };
}

export async function detectInitialQuadForUrl(
  sourceUrl: string,
  rotation: 0 | 90 | 180 | 270,
): Promise<{ quad: DocumentQuad; detected: boolean; width: number; height: number }> {
  const img = await loadImageElement(sourceUrl);
  const oriented = renderOrientedImageToCanvas(img, {
    rotation,
    flipH: false,
    flipV: false,
  });
  const res = detectDocumentQuadFromCanvas(oriented);
  return {
    ...res,
    width: oriented.width,
    height: oriented.height,
  };
}

export async function exportScannedPagesToPdf(
  pages: ScannedPageState[],
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  if (pages.length === 0) {
    throw new Error('Please upload at least one document photo first.');
  }

  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  for (let i = 0; i < pages.length; i++) {
    const item = pages[i];
    const bytes = new Uint8Array(await readBlobAsArrayBuffer(item.processedBlob));
    const embedded = await pdfDoc.embedJpg(bytes);

    const isLandscape = embedded.width > embedded.height;
    const pageW = isLandscape ? 841.89 : 595.28;
    const pageH = isLandscape ? 595.28 : 841.89;
    const margin = 24;

    const scale = Math.min(
      (pageW - margin * 2) / embedded.width,
      (pageH - margin * 2) / embedded.height,
    );
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    const pdfPage = pdfDoc.addPage([pageW, pageH]);
    pdfPage.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });

    onProgress?.(Math.round(((i + 1) / pages.length) * 90));
  }

  const outBytes = await pdfDoc.save();
  onProgress?.(100);
  const baseName = stripFileExtension(pages[0].fileName).trim() || 'document';
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${baseName}-scanned.pdf`,
    pageCount: pdfDoc.getPageCount(),
  };
}
