import type { RGB } from 'pdf-lib';
import {
  drawPdfUnicodeText,
  measurePdfTextWidth,
  preparePdfFontBundle,
} from '../../utils/pdfFonts';
import {
  readBlobAsArrayBuffer,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';
import { openPdfDocument, renderPdfPage } from '../../utils/pdfRenderer';
import { roundToPrecision } from '../../utils/numbers';
import { parsePageRanges } from '../pdf-tools/pdfLogic';

type PdfLibModule = typeof import('pdf-lib');
let pdfLibPromise: Promise<PdfLibModule> | null = null;
function getPdfLib(): Promise<PdfLibModule> {
  if (!pdfLibPromise) {
    pdfLibPromise = import('pdf-lib');
  }
  return pdfLibPromise;
}

function parseHexRgbComponents(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0.45, 0.45, 0.45];
}

export function hexToRgbColor(hex: string): RGB {
  const [r, g, b] = parseHexRgbComponents(hex);
  return { type: 'RGB', red: r, green: g, blue: b } as RGB;
}

// ---------- 1. PDF COMPRESSOR ----------

export interface PdfCompressResult {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  pageCount: number;
}

export async function compressPdfDocument(
  pdfBytes: Uint8Array,
  mode: 'lossless' | 'resample',
  dpi = 110,
  jpegQualityPercent = 70,
  onProgress?: (percent: number) => void,
): Promise<PdfCompressResult> {
  onProgress?.(10);
  const { PDFDocument } = await getPdfLib();
  if (mode === 'lossless') {
    const doc = await PDFDocument.load(pdfBytes);
    const pageCount = doc.getPageCount();
    const compact = await PDFDocument.create();
    const indices = Array.from({ length: pageCount }, (_, i) => i);
    const copied = await compact.copyPages(doc, indices);
    copied.forEach((p) => compact.addPage(p));
    onProgress?.(75);
    const outBytes = await compact.save({ useObjectStreams: true, addDefaultPage: false });
    onProgress?.(100);
    return {
      bytes: outBytes,
      originalBytes: pdfBytes.byteLength,
      compressedBytes: outBytes.byteLength,
      savingsPercent: roundToPrecision(
        ((pdfBytes.byteLength - outBytes.byteLength) / Math.max(1, pdfBytes.byteLength)) * 100,
        1,
      ),
      pageCount,
    };
  }

  // Resample mode using pdfjs-dist + JPEG compression + pdf-lib rebuild
  const opened = await openPdfDocument(pdfBytes);
  try {
    const total = opened.doc.numPages;
    const targetDoc = await PDFDocument.create();
    const scale = Math.max(0.6, Math.min(3, dpi / 72));
    const q = Math.min(0.95, Math.max(0.25, jpegQualityPercent / 100));

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const rendered = await renderPdfPage(opened.doc, pageNum, {
        scale,
        background: '#ffffff',
      });

      let jpegBlob: Blob;
      try {
        jpegBlob = await new Promise<Blob>((resolve, reject) => {
          rendered.canvas.toBlob(
            (blob) => {
              if (!blob || blob.size === 0) {
                reject(new Error(`Failed to compress page ${pageNum}.`));
                return;
              }
              resolve(blob);
            },
            'image/jpeg',
            q,
          );
        });
      } finally {
        releaseCanvasMemory(rendered.canvas);
      }

      const jpgBytes = new Uint8Array(await readBlobAsArrayBuffer(jpegBlob));
      const embedded = await targetDoc.embedJpg(jpgBytes);
      const ptWidth = (rendered.width / scale);
      const ptHeight = (rendered.height / scale);
      const page = targetDoc.addPage([ptWidth, ptHeight]);
      page.drawImage(embedded, { x: 0, y: 0, width: ptWidth, height: ptHeight });
      onProgress?.(15 + Math.round((pageNum / total) * 80));
    }

    const outBytes = await targetDoc.save({ useObjectStreams: true });
    onProgress?.(100);
    return {
      bytes: outBytes,
      originalBytes: pdfBytes.byteLength,
      compressedBytes: outBytes.byteLength,
      savingsPercent: roundToPrecision(
        ((pdfBytes.byteLength - outBytes.byteLength) / Math.max(1, pdfBytes.byteLength)) * 100,
        1,
      ),
      pageCount: total,
    };
  } finally {
    await opened.destroy();
  }
}

// ---------- 2. IMAGE TO PDF ----------

export interface ImageToPdfInputItem {
  id: string;
  name: string;
  previewUrl: string;
  width: number;
  height: number;
  filter: 'original' | 'enhanced' | 'bw';
}

export interface ImageToPdfOptions {
  pageSize: 'a4' | 'letter' | 'fit';
  marginPt: number;
}

function applyScanFilterToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: 'original' | 'enhanced' | 'bw',
) {
  if (filter === 'original') return;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  if (filter === 'enhanced') {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.max(0, Math.min(255, Math.round((data[i] - 128) * 1.28 + 136)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round((data[i + 1] - 128) * 1.28 + 136)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round((data[i + 2] - 128) * 1.28 + 136)));
    }
  } else {
    // B&W high-contrast document threshold
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const v = lum > 148 ? 255 : Math.max(0, Math.round(lum * 0.4));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export async function convertImagesToPdf(
  items: ImageToPdfInputItem[],
  options: ImageToPdfOptions,
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error('Upload at least one image first.');
  }
  const { PDFDocument } = await getPdfLib();
  const pdfDoc = await PDFDocument.create();

  for (const item of items) {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to decode ${item.name}.`));
      el.src = item.previewUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    applyScanFilterToCanvas(ctx, canvas.width, canvas.height, item.filter);

    const jpgBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b && b.size > 0 ? resolve(b) : reject(new Error(`Failed to encode ${item.name}.`))),
        'image/jpeg',
        0.9,
      );
    });
    releaseCanvasMemory(canvas);
    const jpgBytes = new Uint8Array(await readBlobAsArrayBuffer(jpgBlob));
    const embedded = await pdfDoc.embedJpg(jpgBytes);

    let pageW = embedded.width;
    let pageH = embedded.height;
    if (options.pageSize === 'a4') {
      pageW = embedded.width > embedded.height ? 841.89 : 595.28;
      pageH = embedded.width > embedded.height ? 595.28 : 841.89;
    } else if (options.pageSize === 'letter') {
      pageW = embedded.width > embedded.height ? 792 : 612;
      pageH = embedded.width > embedded.height ? 612 : 792;
    }

    const margin = options.pageSize === 'fit' ? 0 : Math.max(0, Math.min(72, options.marginPt));
    const availW = Math.max(20, pageW - margin * 2);
    const availH = Math.max(20, pageH - margin * 2);
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    const page = pdfDoc.addPage([pageW, pageH]);
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

// ---------- 3. PDF WATERMARK ----------

export interface PdfWatermarkConfig {
  mode: 'text' | 'image';
  text: string;
  fontSize: number;
  colorHex: string;
  opacity: number;
  rotationDeg: number;
  position: 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  pageRangeRaw: string; // empty or 'all' for every page
  logoBytes?: Uint8Array;
  logoMime?: 'image/png' | 'image/jpeg';
  logoScalePercent?: number;
}

export async function applyPdfWatermark(
  pdfBytes: Uint8Array,
  config: PdfWatermarkConfig,
): Promise<Uint8Array> {
  if (config.mode === 'text' && config.text.trim().length === 0) {
    throw new Error('Please enter watermark text first.');
  }
  if (config.mode === 'image' && (!config.logoBytes || !config.logoMime)) {
    throw new Error('Please upload a PNG or JPEG logo watermark first.');
  }

  const { degrees, PDFDocument, rgb } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes);
  const totalPages = doc.getPageCount();
  let targetIndices: number[];

  const trimmedRange = config.pageRangeRaw.trim();
  if (!trimmedRange || trimmedRange.toLowerCase() === 'all') {
    targetIndices = Array.from({ length: totalPages }, (_, i) => i);
  } else {
    const parsed = parsePageRanges(trimmedRange, totalPages);
    if (!parsed.ok) throw new Error(parsed.error);
    targetIndices = parsed.zeroBasedIndices;
  }

  const fonts =
    config.mode === 'text'
      ? await preparePdfFontBundle(doc, config.text, false)
      : null;
  const embeddedLogo =
    config.mode === 'image' && config.logoBytes
      ? config.logoMime === 'image/png'
        ? await doc.embedPng(config.logoBytes)
        : await doc.embedJpg(config.logoBytes)
      : null;

  const safeOpacity = Math.min(1, Math.max(0.05, config.opacity));
  const [r, g, b] = parseHexRgbComponents(config.colorHex);
  const color = rgb(r, g, b);

  for (const idx of targetIndices) {
    const page = doc.getPage(idx);
    const { width, height } = page.getSize();

    if (config.mode === 'text' && fonts) {
      const safeSize = Math.max(8, Math.min(160, config.fontSize));
      const textWidth = measurePdfTextWidth(fonts, config.text, safeSize, { bold: true });
      const margin = 36;
      let x = (width - textWidth) / 2;
      let y = height / 2;
      if (config.position === 'top-left') {
        x = margin;
        y = height - margin - safeSize;
      } else if (config.position === 'top-right') {
        x = Math.max(margin, width - margin - textWidth);
        y = height - margin - safeSize;
      } else if (config.position === 'bottom-left') {
        x = margin;
        y = margin;
      } else if (config.position === 'bottom-right') {
        x = Math.max(margin, width - margin - textWidth);
        y = margin;
      }

      drawPdfUnicodeText(page, fonts, config.text, {
        x,
        y,
        size: safeSize,
        bold: true,
        color,
        opacity: safeOpacity,
        rotateDeg: config.rotationDeg,
      });
    } else if (embeddedLogo) {
      const pct = Math.max(5, Math.min(80, config.logoScalePercent ?? 25)) / 100;
      const drawW = width * pct;
      const drawH = (embeddedLogo.height / Math.max(1, embeddedLogo.width)) * drawW;
      const margin = 28;
      let x = (width - drawW) / 2;
      let y = (height - drawH) / 2;
      if (config.position === 'top-left') {
        x = margin;
        y = height - margin - drawH;
      } else if (config.position === 'top-right') {
        x = width - margin - drawW;
        y = height - margin - drawH;
      } else if (config.position === 'bottom-left') {
        x = margin;
        y = margin;
      } else if (config.position === 'bottom-right') {
        x = width - margin - drawW;
        y = margin;
      }

      page.drawImage(embeddedLogo, {
        x,
        y,
        width: drawW,
        height: drawH,
        opacity: safeOpacity,
        rotate: degrees(config.rotationDeg),
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

// ---------- 4. PDF PAGE NUMBERING ----------

export type PageNumberPosition =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-center'
  | 'top-right'
  | 'top-left';

export type PageNumberFormat = 'number' | 'slash' | 'page-of';

export interface PdfPageNumberConfig {
  position: PageNumberPosition;
  format: PageNumberFormat;
  startNumber: number;
  skipFirstPage: boolean;
  fontSize: number;
  marginPt: number;
}

export async function applyPdfPageNumbers(
  pdfBytes: Uint8Array,
  config: PdfPageNumberConfig,
): Promise<Uint8Array> {
  const { PDFDocument, rgb, StandardFonts } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes);
  const total = doc.getPageCount();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontSize = Math.max(7, Math.min(28, config.fontSize));
  const margin = Math.max(12, Math.min(80, config.marginPt));

  for (let i = 0; i < total; i++) {
    if (config.skipFirstPage && i === 0) continue;
    const displayNum = config.startNumber + (config.skipFirstPage ? i - 1 : i);
    const totalDisplay = config.startNumber - 1 + (config.skipFirstPage ? total - 1 : total);
    const label =
      config.format === 'number'
        ? `${displayNum}`
        : config.format === 'slash'
          ? `${displayNum} / ${totalDisplay}`
          : `Page ${displayNum} of ${totalDisplay}`;

    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    const labelWidth = font.widthOfTextAtSize(label, fontSize);

    let x = (width - labelWidth) / 2;
    if (config.position.endsWith('left')) x = margin;
    if (config.position.endsWith('right')) x = Math.max(margin, width - margin - labelWidth);

    const y = config.position.startsWith('top') ? height - margin - fontSize : margin;

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.15, 0.2, 0.28),
    });
  }

  return doc.save({ useObjectStreams: true });
}

// ---------- 5. PDF METADATA EDITOR ----------

export interface PdfMetadataFields {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
}

export async function readPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataFields> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    pageCount: doc.getPageCount(),
  };
}

export async function updatePdfMetadata(
  pdfBytes: Uint8Array,
  fields: Omit<PdfMetadataFields, 'pageCount'>,
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes);
  doc.setTitle(fields.title);
  doc.setAuthor(fields.author);
  doc.setSubject(fields.subject);
  doc.setKeywords(
    fields.keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean),
  );
  doc.setCreator(fields.creator);
  doc.setProducer(fields.producer);
  return doc.save({ useObjectStreams: true });
}

// ---------- 6. PDF REDACTION ----------

export interface PdfRedactionBox {
  id: string;
  pageNumber: number; // 1-based
  x: number; // normalized 0..1 from top-left
  y: number;
  width: number;
  height: number;
}

export async function applyPdfRedactions(
  pdfBytes: Uint8Array,
  boxes: PdfRedactionBox[],
  renderDpi = 150,
): Promise<Uint8Array> {
  if (boxes.length === 0) {
    throw new Error('Draw at least one redaction box on a page before applying.');
  }

  const byPage = new Map<number, PdfRedactionBox[]>();
  for (const box of boxes) {
    const arr = byPage.get(box.pageNumber) ?? [];
    arr.push(box);
    byPage.set(box.pageNumber, arr);
  }

  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(pdfBytes);
  const outDoc = await PDFDocument.create();
  const opened = await openPdfDocument(pdfBytes);

  try {
    const total = srcDoc.getPageCount();
    const scale = Math.max(1, renderDpi / 72);

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const pageBoxes = byPage.get(pageNum);
      if (!pageBoxes || pageBoxes.length === 0) {
        const [copied] = await outDoc.copyPages(srcDoc, [pageNum - 1]);
        outDoc.addPage(copied);
        continue;
      }

      const srcPage = srcDoc.getPage(pageNum - 1);
      const origSize = srcPage.getSize();
      const angle = ((srcPage.getRotation().angle % 360) + 360) % 360;
      const targetW = angle === 90 || angle === 270 ? origSize.height : origSize.width;
      const targetH = angle === 90 || angle === 270 ? origSize.width : origSize.height;
      const rendered = await renderPdfPage(opened.doc, pageNum, {
        scale,
        background: '#ffffff',
      });
      const ctx = rendered.canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas context unavailable.');

      ctx.fillStyle = '#000000';
      for (const b of pageBoxes) {
        ctx.fillRect(
          Math.round(b.x * rendered.width),
          Math.round(b.y * rendered.height),
          Math.max(2, Math.round(b.width * rendered.width)),
          Math.max(2, Math.round(b.height * rendered.height)),
        );
      }

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        rendered.canvas.toBlob(
          (blob) => (blob && blob.size > 0 ? resolve(blob) : reject(new Error('Redaction render failed.'))),
          'image/png',
        );
      });
      releaseCanvasMemory(rendered.canvas);
      const pngBytes = new Uint8Array(await readBlobAsArrayBuffer(pngBlob));
      const embedded = await outDoc.embedPng(pngBytes);
      const newPage = outDoc.addPage([targetW, targetH]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: targetW,
        height: targetH,
      });
    }

    return outDoc.save({ useObjectStreams: true });
  } finally {
    await opened.destroy();
  }
}

// ---------- 7. PDF BOOKLET MAKER ----------

export interface BookletSpread {
  leftPage: number | null; // 1-based source page or null (blank)
  rightPage: number | null;
}

export function computeBookletSpreads(pageCount: number): BookletSpread[] {
  if (pageCount <= 0) return [];
  const totalSlots = Math.ceil(pageCount / 4) * 4;
  const spreads: BookletSpread[] = [];
  let low = 1;
  let high = totalSlots;

  while (low < high) {
    // Front of sheet: [high, low]
    spreads.push({
      leftPage: high <= pageCount ? high : null,
      rightPage: low <= pageCount ? low : null,
    });
    // Back of sheet: [low+1, high-1]
    spreads.push({
      leftPage: low + 1 <= pageCount ? low + 1 : null,
      rightPage: high - 1 <= pageCount ? high - 1 : null,
    });
    low += 2;
    high -= 2;
  }

  return spreads;
}

export async function buildPdfBooklet(
  pdfBytes: Uint8Array,
  sheetType: 'a4' | 'letter',
  drawFoldLine = true,
): Promise<{ bytes: Uint8Array; spreads: BookletSpread[] }> {
  const { PDFDocument, rgb } = await getPdfLib();
  const srcDoc = await PDFDocument.load(pdfBytes);
  const pageCount = srcDoc.getPageCount();
  const spreads = computeBookletSpreads(pageCount);

  const outDoc = await PDFDocument.create();
  const sheetW = sheetType === 'a4' ? 841.89 : 792;
  const sheetH = sheetType === 'a4' ? 595.28 : 612;
  const halfW = sheetW / 2;
  const pad = 16;

  const srcPages = srcDoc.getPages();
  const embeddedPages = await outDoc.embedPages(srcPages);

  for (const spread of spreads) {
    const outPage = outDoc.addPage([sheetW, sheetH]);

    const drawHalf = (pageNum: number | null, slotX: number) => {
      if (!pageNum) return;
      const emb = embeddedPages[pageNum - 1];
      if (!emb) return;
      const scale = Math.min(
        (halfW - pad * 2) / Math.max(1, emb.width),
        (sheetH - pad * 2) / Math.max(1, emb.height),
      );
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      outPage.drawPage(emb, {
        x: slotX + (halfW - drawW) / 2,
        y: (sheetH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    };

    drawHalf(spread.leftPage, 0);
    drawHalf(spread.rightPage, halfW);

    if (drawFoldLine) {
      outPage.drawLine({
        start: { x: halfW, y: 12 },
        end: { x: halfW, y: sheetH - 12 },
        thickness: 0.6,
        color: rgb(0.7, 0.74, 0.8),
        dashArray: [4, 4],
      });
    }
  }

  const bytes = await outDoc.save({ useObjectStreams: true });
  return { bytes, spreads };
}

// ---------- 8. PDF FORM FILLER ----------

export interface InspectedFormField {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown' | 'radio';
  textValue: string;
  checkedValue: boolean;
  options: string[];
}

export interface FlatTextStamp {
  id: string;
  pageNumber: number;
  text: string;
  xPercent: number;
  yPercent: number;
  fontSize: number;
}

export async function inspectPdfFormFields(
  pdfBytes: Uint8Array,
): Promise<{ pageCount: number; fields: InspectedFormField[] }> {
  const {
    PDFCheckBox,
    PDFDocument,
    PDFDropdown,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
  } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes);
  const pageCount = doc.getPageCount();
  const form = doc.getForm();
  const fields: InspectedFormField[] = [];

  for (const field of form.getFields()) {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      fields.push({
        name,
        kind: 'text',
        textValue: field.getText() ?? '',
        checkedValue: false,
        options: [],
      });
    } else if (field instanceof PDFCheckBox) {
      fields.push({
        name,
        kind: 'checkbox',
        textValue: '',
        checkedValue: field.isChecked(),
        options: [],
      });
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const selected = field.getSelected();
      fields.push({
        name,
        kind: 'dropdown',
        textValue: selected[0] ?? '',
        checkedValue: false,
        options: field.getOptions(),
      });
    } else if (field instanceof PDFRadioGroup) {
      fields.push({
        name,
        kind: 'radio',
        textValue: field.getSelected() ?? '',
        checkedValue: false,
        options: field.getOptions(),
      });
    }
  }

  return { pageCount, fields };
}

export async function fillPdfFormFields(
  pdfBytes: Uint8Array,
  fields: InspectedFormField[],
  flattenForm: boolean,
  flatStamps: FlatTextStamp[],
): Promise<Uint8Array> {
  const {
    PDFCheckBox,
    PDFDocument,
    PDFDropdown,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
    rgb,
  } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes);
  const form = doc.getForm();

  for (const item of fields) {
    try {
      const field = form.getField(item.name);
      if (field instanceof PDFTextField) {
        field.setText(item.textValue);
      } else if (field instanceof PDFCheckBox) {
        if (item.checkedValue) field.check();
        else field.uncheck();
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        if (item.textValue) field.select(item.textValue);
      } else if (field instanceof PDFRadioGroup) {
        if (item.textValue) field.select(item.textValue);
      }
    } catch {
      // Ignore fields that cannot be updated directly
    }
  }

  if (flattenForm && fields.length > 0) {
    form.flatten();
  }

  if (flatStamps.length > 0) {
    const stampText = flatStamps.map((s) => s.text).join('\n');
    const fonts = await preparePdfFontBundle(doc, stampText, false);
    const total = doc.getPageCount();
    for (const stamp of flatStamps) {
      if (!stamp.text.trim()) continue;
      const idx = Math.max(0, Math.min(total - 1, stamp.pageNumber - 1));
      const page = doc.getPage(idx);
      const { width, height } = page.getSize();
      const x = Math.max(10, Math.min(width - 20, (stamp.xPercent / 100) * width));
      const y = Math.max(10, Math.min(height - 20, height - (stamp.yPercent / 100) * height));
      drawPdfUnicodeText(page, fonts, stamp.text, {
        x,
        y,
        size: Math.max(8, Math.min(36, stamp.fontSize)),
        color: rgb(0.06, 0.1, 0.18),
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

export function buildPdfStudioFilename(originalName: string, suffix: string): string {
  const base = stripFileExtension(originalName) || 'document';
  return `${base}-${suffix}.pdf`;
}
