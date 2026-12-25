import { readBlobAsArrayBuffer, releaseCanvasMemory, stripFileExtension } from '../../utils/fileValidation';
import {
  canvasToImageBlob,
  openPdfDocument,
  renderPdfPage,
  type OpenedPdfDocument,
} from '../../utils/pdfRenderer';
import { loadImageElement } from '../image-crop-studio/cropLogic';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';

export type SignatureInputMode = 'draw' | 'type' | 'upload';

export interface SignatureFontOption {
  id: string;
  label: string;
  fontFamily: string;
  italic?: boolean;
}

export const SIGNATURE_FONTS: SignatureFontOption[] = [
  { id: 'script', label: 'Elegant Script', fontFamily: '"Brush Script MT", "Segoe Script", cursive', italic: true },
  { id: 'serif', label: 'Classic Serif', fontFamily: 'Georgia, "Times New Roman", serif', italic: true },
  { id: 'sans', label: 'Modern Sans', fontFamily: '"Segoe UI", Arial, sans-serif', italic: false },
  { id: 'mono', label: 'Executive Mono', fontFamily: '"Courier New", monospace', italic: false },
];

export interface NormalizedPlacement {
  /** 1-based page number */
  pageNumber: number;
  /** Left position in 0..1 of page width */
  xPct: number;
  /** Top position in 0..1 of page height */
  yPct: number;
  /** Width in 0..1 of page width */
  widthPct: number;
}

export interface PdfRenderedPagePreview {
  pageNumber: number;
  previewUrl: string;
  width: number;
  height: number;
}

export function clampPlacement(
  placement: NormalizedPlacement,
  aspectRatio: number,
  pageAspect: number,
): NormalizedPlacement {
  const widthPct = Math.max(0.08, Math.min(0.8, placement.widthPct));
  const heightPct = (widthPct / Math.max(0.1, aspectRatio)) * pageAspect;
  const xPct = Math.max(0, Math.min(1 - widthPct, placement.xPct));
  const yPct = Math.max(0, Math.min(Math.max(0, 1 - heightPct), placement.yPct));
  return {
    pageNumber: placement.pageNumber,
    xPct,
    yPct,
    widthPct,
  };
}

export function renderTypedSignatureToPngBlob(
  text: string,
  fontId: string,
  color: string,
): Promise<{ blob: Blob; width: number; height: number }> {
  const trimmed = text.trim();
  if (!trimmed) {
    return Promise.reject(new Error('Please enter your signature text first.'));
  }

  const fontCfg = SIGNATURE_FONTS.find((f) => f.id === fontId) ?? SIGNATURE_FONTS[0];
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;

  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Browser 2D canvas context is unavailable.'));

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const stylePrefix = fontCfg.italic ? 'italic ' : '';
  let fontSize = 68;
  ctx.font = `${stylePrefix}${fontSize}px ${fontCfg.fontFamily}`;
  while (ctx.measureText(trimmed).width > 580 && fontSize > 24) {
    fontSize -= 4;
    ctx.font = `${stylePrefix}${fontSize}px ${fontCfg.fontFamily}`;
  }

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(trimmed, canvas.width / 2, canvas.height / 2);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) {
        reject(new Error('Failed to render typed signature image.'));
        return;
      }
      resolve({ blob, width: canvas.width, height: canvas.height });
    }, 'image/png');
  });
}

export async function normalizeUploadedSignatureToPng(
  sourceUrl: string,
  removeWhiteBg: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await loadImageElement(sourceUrl);
  const maxW = 800;
  const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser 2D canvas context is unavailable.');

  ctx.drawImage(img, 0, 0, width, height);

  if (removeWhiteBg) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 230 && data[i + 1] > 230 && data[i + 2] > 230) {
        data[i + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) {
        reject(new Error('Failed to normalize signature image.'));
        return;
      }
      resolve({ blob, width, height });
    }, 'image/png');
  });
}

export async function renderPdfPagePreviewsForSigning(
  pdf: LoadedPdfFile,
): Promise<PdfRenderedPagePreview[]> {
  let opened: OpenedPdfDocument | null = null;
  const createdUrls: string[] = [];

  try {
    opened = await openPdfDocument(pdf.bytes);
    const previews: PdfRenderedPagePreview[] = [];

    for (let p = 1; p <= opened.doc.numPages; p++) {
      const rendered = await renderPdfPage(opened.doc, p, {
        targetWidth: 560,
        background: '#ffffff',
      });
      const blob = await canvasToImageBlob(rendered.canvas, 'image/jpeg', 0.85);
      releaseCanvasMemory(rendered.canvas);
      const previewUrl = URL.createObjectURL(blob);
      createdUrls.push(previewUrl);
      previews.push({
        pageNumber: p,
        previewUrl,
        width: rendered.width,
        height: rendered.height,
      });
    }

    return previews;
  } catch (err) {
    for (const url of createdUrls) {
      URL.revokeObjectURL(url);
    }
    throw err;
  } finally {
    if (opened) {
      await opened.destroy();
    }
  }
}

export async function applySignatureToPdf(params: {
  pdf: LoadedPdfFile;
  signaturePngBlob: Blob;
  signatureWidth: number;
  signatureHeight: number;
  placement: NormalizedPlacement;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  const {
    pdf,
    signaturePngBlob,
    signatureWidth,
    signatureHeight,
    placement,
    onProgress,
  } = params;

  onProgress?.(20);
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(pdf.bytes);
  const pageCount = doc.getPageCount();
  if (placement.pageNumber < 1 || placement.pageNumber > pageCount) {
    throw new Error(`Target page ${placement.pageNumber} is out of bounds (1-${pageCount}).`);
  }

  const sigBytes = new Uint8Array(await readBlobAsArrayBuffer(signaturePngBlob));
  const embeddedSig = await doc.embedPng(sigBytes);
  onProgress?.(60);

  const page = doc.getPage(placement.pageNumber - 1);
  const { width: pageW, height: pageH } = page.getSize();

  const sigAspect = Math.max(0.1, signatureWidth / Math.max(1, signatureHeight));
  const drawW = Math.max(10, placement.widthPct * pageW);
  const drawH = drawW / sigAspect;

  const drawX = Math.max(0, Math.min(pageW - drawW, placement.xPct * pageW));
  // PDF coordinates originate from bottom-left
  const topY = Math.max(0, Math.min(pageH - drawH, placement.yPct * pageH));
  const drawY = Math.max(0, pageH - topY - drawH);

  page.drawImage(embeddedSig, {
    x: drawX,
    y: drawY,
    width: drawW,
    height: drawH,
  });

  onProgress?.(85);
  const outBytes = await doc.save();
  onProgress?.(100);

  const baseName = stripFileExtension(pdf.file.name).trim() || 'document';
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${baseName}-signed.pdf`,
    pageCount,
  };
}
