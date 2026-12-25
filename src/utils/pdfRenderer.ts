import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getSafeCanvasLimits } from './fileValidation';

export const MAX_PDF_RENDER_DIMENSION = 8192;

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjs, workerMod]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      return pdfjs;
    });
  }
  return pdfJsPromise;
}

export function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export interface OpenedPdfDocument {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

export async function openPdfDocument(bytes: Uint8Array): Promise<OpenedPdfDocument> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
  });
  const doc = await loadingTask.promise;
  return {
    doc,
    destroy: async () => {
      await doc.cleanup().catch(() => undefined);
      await loadingTask.destroy().catch(() => undefined);
    },
  };
}

export interface RenderPdfPageOptions {
  targetWidth?: number;
  scale?: number;
  rotationOffset?: number;
  background?: string | null;
}

export interface RenderedPdfPage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export async function renderPdfPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  options: RenderPdfPageOptions = {},
): Promise<RenderedPdfPage> {
  const page = await doc.getPage(pageNumber);
  try {
    const rotation = normalizeDegrees(page.rotate + (options.rotationOffset ?? 0));
    const baseViewport = page.getViewport({ scale: 1, rotation });

    let scale = options.targetWidth
      ? options.targetWidth / Math.max(1, baseViewport.width)
      : (options.scale ?? 1);

    if (!Number.isFinite(scale) || scale <= 0) {
      scale = 1;
    }

    const limits = getSafeCanvasLimits();
    const safeMaxEdge = Math.min(MAX_PDF_RENDER_DIMENSION, limits.maxEdge);
    const maxScaleX = safeMaxEdge / Math.max(1, baseViewport.width);
    const maxScaleY = safeMaxEdge / Math.max(1, baseViewport.height);
    const maxAreaScale = Math.sqrt(
      limits.maxPixels / Math.max(1, baseViewport.width * baseViewport.height),
    );
    scale = Math.min(scale, maxScaleX, maxScaleY, maxAreaScale);

    const viewport = page.getViewport({ scale, rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser 2D canvas context is unavailable.');
    }

    if (options.background !== null) {
      ctx.fillStyle = options.background ?? '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    return {
      canvas,
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    page.cleanup();
  }
}

export function canvasToImageBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const clampedQuality = Math.min(1, Math.max(0.1, quality));
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          reject(
            new Error(
              `Failed to encode canvas output as ${mimeType === 'image/png' ? 'PNG' : 'JPEG'}.`,
            ),
          );
          return;
        }
        resolve(blob);
      },
      mimeType,
      mimeType === 'image/png' ? undefined : clampedQuality,
    );
  });
}
