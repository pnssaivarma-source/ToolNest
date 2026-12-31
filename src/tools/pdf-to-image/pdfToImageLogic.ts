import { releaseCanvasMemory, sanitizeZipEntryName, stripFileExtension } from '../../utils/fileValidation';
import {
  canvasToImageBlob,
  openPdfDocument,
  renderPdfPage,
  type OpenedPdfDocument,
} from '../../utils/pdfRenderer';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';

export type PdfImageOutputFormat = 'image/png' | 'image/jpeg';
export type PdfResolutionPreset = '72' | '108' | '150' | '300';

export interface ResolutionOption {
  value: PdfResolutionPreset;
  dpi: number;
  scale: number;
  label: string;
}

export const RESOLUTION_OPTIONS: ResolutionOption[] = [
  { value: '72', dpi: 72, scale: 1, label: '72 DPI (1x — Standard)' },
  { value: '108', dpi: 108, scale: 1.5, label: '108 DPI (1.5x — Medium)' },
  { value: '150', dpi: 150, scale: 150 / 72, label: '150 DPI (2.1x — High Quality)' },
  { value: '300', dpi: 300, scale: 300 / 72, label: '300 DPI (4.2x — Print Ultra)' },
];

export interface PdfToImagePageItem {
  id: string;
  fileId: string;
  fileName: string;
  pageNumber: number;
  totalPagesInFile: number;
  thumbnailUrl: string;
  width: number;
  height: number;
  selected: boolean;
}

export interface ConvertedPdfPageImage {
  id: string;
  fileName: string;
  pageNumber: number;
  outputFilename: string;
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  format: PdfImageOutputFormat;
}

export function getScaleForDpi(preset: PdfResolutionPreset): number {
  const match = RESOLUTION_OPTIONS.find((opt) => opt.value === preset);
  return match ? match.scale : 150 / 72;
}

export function getExtensionForPdfImage(format: PdfImageOutputFormat): 'png' | 'jpg' {
  return format === 'image/png' ? 'png' : 'jpg';
}

export function buildPageImageFilename(
  pdfName: string,
  pageNumber: number,
  totalPages: number,
  format: PdfImageOutputFormat,
): string {
  const base = stripFileExtension(pdfName).trim() || 'document';
  const padLen = Math.max(2, String(Math.max(1, totalPages)).length);
  const padded = String(pageNumber).padStart(padLen, '0');
  return `${base}-page-${padded}.${getExtensionForPdfImage(format)}`;
}

export function buildZipFilename(fileNames: string[]): string {
  const unique = Array.from(new Set(fileNames.filter((n) => n.trim().length > 0)));
  if (unique.length === 1) {
    const base = stripFileExtension(unique[0]).trim() || 'pdf';
    return `${base}-images.zip`;
  }
  return 'toolspear-pdf-images.zip';
}

function ensureUniqueFilename(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let counter = 2;
  let candidate = `${stem}-${counter}${ext}`;
  while (used.has(candidate)) {
    counter++;
    candidate = `${stem}-${counter}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export async function createImagesZip(
  images: ConvertedPdfPageImage[],
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  if (images.length === 0) {
    throw new Error('No converted images available to package into a ZIP archive.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const img of images) {
    const entryName = ensureUniqueFilename(
      sanitizeZipEntryName(img.outputFilename, 'page.png'),
      usedNames,
    );
    zip.file(entryName, img.blob);
  }

  return zip.generateAsync({ type: 'blob' }, (metadata) => {
    onProgress?.(Math.round(metadata.percent));
  });
}

export async function loadAndRenderPdfThumbnails(
  file: File,
  onPageProgress?: (rendered: number, total: number) => void,
): Promise<
  | { ok: true; pdf: LoadedPdfFile; pages: PdfToImagePageItem[] }
  | { ok: false; error: string }
> {
  const validation = await validateAndLoadPdf(file);
  if (!validation.ok) {
    return validation;
  }

  let opened: OpenedPdfDocument | null = null;
  const createdUrls: string[] = [];

  try {
    opened = await openPdfDocument(validation.pdf.bytes);
    const total = opened.doc.numPages;
    if (total <= 0) {
      return { ok: false, error: `"${file.name}" contains no renderable pages.` };
    }

    const pages: PdfToImagePageItem[] = [];
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      const rendered = await renderPdfPage(opened.doc, pageNumber, {
        targetWidth: 200,
        background: '#ffffff',
      });
      const thumbBlob = await canvasToImageBlob(rendered.canvas, 'image/jpeg', 0.82);
      releaseCanvasMemory(rendered.canvas);
      const thumbnailUrl = URL.createObjectURL(thumbBlob);
      createdUrls.push(thumbnailUrl);

      pages.push({
        id: `${validation.pdf.id}-p${pageNumber}`,
        fileId: validation.pdf.id,
        fileName: file.name,
        pageNumber,
        totalPagesInFile: total,
        thumbnailUrl,
        width: rendered.width,
        height: rendered.height,
        selected: true,
      });
      onPageProgress?.(pageNumber, total);
      if (pageNumber < total) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    return { ok: true, pdf: validation.pdf, pages };
  } catch (err) {
    for (const url of createdUrls) {
      URL.revokeObjectURL(url);
    }
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('password') || msg.includes('encrypt')) {
      return {
        ok: false,
        error: `"${file.name}" is encrypted or password-protected and cannot be rendered.`,
      };
    }
    return {
      ok: false,
      error: `"${file.name}" could not be rendered. The PDF may be corrupted or use an unsupported format.`,
    };
  } finally {
    if (opened) {
      await opened.destroy();
    }
  }
}

export async function convertSelectedPdfPages(params: {
  pdfsById: Map<string, LoadedPdfFile>;
  selectedPages: PdfToImagePageItem[];
  format: PdfImageOutputFormat;
  resolution: PdfResolutionPreset;
  qualityPercent: number;
  onProgress?: (percent: number) => void;
}): Promise<ConvertedPdfPageImage[]> {
  const { pdfsById, selectedPages, format, resolution, qualityPercent, onProgress } = params;

  if (selectedPages.length === 0) {
    throw new Error('Please select at least one PDF page to convert.');
  }

  const scale = getScaleForDpi(resolution);
  const quality = Math.min(1, Math.max(0.1, qualityPercent / 100));
  const openDocs = new Map<string, OpenedPdfDocument>();
  const results: ConvertedPdfPageImage[] = [];
  const createdUrls: string[] = [];

  try {
    for (let i = 0; i < selectedPages.length; i++) {
      const pageItem = selectedPages[i];
      const loadedPdf = pdfsById.get(pageItem.fileId);
      if (!loadedPdf) {
        throw new Error(`Source PDF "${pageItem.fileName}" is no longer loaded.`);
      }

      let opened = openDocs.get(pageItem.fileId);
      if (!opened) {
        opened = await openPdfDocument(loadedPdf.bytes);
        openDocs.set(pageItem.fileId, opened);
      }

      const rendered = await renderPdfPage(opened.doc, pageItem.pageNumber, {
        scale,
        background: '#ffffff',
      });
      const blob = await canvasToImageBlob(rendered.canvas, format, quality);
      releaseCanvasMemory(rendered.canvas);
      const previewUrl = URL.createObjectURL(blob);
      createdUrls.push(previewUrl);

      results.push({
        id: `${pageItem.id}-${format}-${resolution}`,
        fileName: pageItem.fileName,
        pageNumber: pageItem.pageNumber,
        outputFilename: buildPageImageFilename(
          pageItem.fileName,
          pageItem.pageNumber,
          pageItem.totalPagesInFile,
          format,
        ),
        blob,
        previewUrl,
        width: rendered.width,
        height: rendered.height,
        format,
      });

      onProgress?.(Math.round(((i + 1) / selectedPages.length) * 100));
    }

    return results;
  } catch (err) {
    for (const url of createdUrls) {
      URL.revokeObjectURL(url);
    }
    throw err;
  } finally {
    for (const opened of openDocs.values()) {
      await opened.destroy();
    }
  }
}
