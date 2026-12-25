import { releaseCanvasMemory, stripFileExtension } from '../../utils/fileValidation';
import {
  canvasToImageBlob,
  normalizeDegrees,
  openPdfDocument,
  renderPdfPage,
  type OpenedPdfDocument,
} from '../../utils/pdfRenderer';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';

export type PageRotationDelta = 0 | 90 | 180 | 270;

export interface OrganizerPageItem {
  id: string;
  originalPageNumber: number;
  zeroBasedIndex: number;
  rotation: PageRotationDelta;
  thumbnailUrl: string;
  selected: boolean;
}

export function reorderPages<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function rotatePageRotation(
  current: PageRotationDelta,
  delta: 90 | -90,
): PageRotationDelta {
  const normalized = normalizeDegrees(current + delta);
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function rotatePageById(
  pages: OrganizerPageItem[],
  pageId: string,
  delta: 90 | -90,
): OrganizerPageItem[] {
  return pages.map((page) =>
    page.id === pageId
      ? { ...page, rotation: rotatePageRotation(page.rotation, delta) }
      : page,
  );
}

export function deletePagesByIds(
  pages: OrganizerPageItem[],
  idsToDelete: Set<string>,
): { ok: true; remaining: OrganizerPageItem[]; removed: OrganizerPageItem[] } | { ok: false; error: string } {
  if (idsToDelete.size === 0) {
    return { ok: false, error: 'Please select at least one page to delete.' };
  }

  const remaining = pages.filter((p) => !idsToDelete.has(p.id));
  if (remaining.length === 0) {
    return {
      ok: false,
      error: 'Cannot delete all pages. At least 1 page must remain in the PDF.',
    };
  }

  const removed = pages.filter((p) => idsToDelete.has(p.id));
  return { ok: true, remaining, removed };
}

export async function loadPdfForOrganizer(
  file: File,
  onPageProgress?: (rendered: number, total: number) => void,
): Promise<
  | { ok: true; pdf: LoadedPdfFile; pages: OrganizerPageItem[] }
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
      return { ok: false, error: `"${file.name}" contains no pages.` };
    }

    const pages: OrganizerPageItem[] = [];
    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const rendered = await renderPdfPage(opened.doc, pageNum, {
        targetWidth: 200,
        background: '#ffffff',
      });
      const blob = await canvasToImageBlob(rendered.canvas, 'image/jpeg', 0.82);
      releaseCanvasMemory(rendered.canvas);
      const thumbnailUrl = URL.createObjectURL(blob);
      createdUrls.push(thumbnailUrl);

      pages.push({
        id: `${validation.pdf.id}-orig-${pageNum}`,
        originalPageNumber: pageNum,
        zeroBasedIndex: pageNum - 1,
        rotation: 0,
        thumbnailUrl,
        selected: false,
      });

      onPageProgress?.(pageNum, total);
      if (pageNum < total) {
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
        error: `"${file.name}" is encrypted or password-protected and cannot be organized.`,
      };
    }
    return {
      ok: false,
      error: `"${file.name}" could not be rendered. The PDF may be corrupted or unsupported.`,
    };
  } finally {
    if (opened) {
      await opened.destroy();
    }
  }
}

export async function exportOrganizedPdf(
  pdf: LoadedPdfFile,
  pages: OrganizerPageItem[],
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  if (pages.length === 0) {
    throw new Error('At least one page is required to export the PDF.');
  }

  onProgress?.(20);
  const { degrees, PDFDocument } = await import('pdf-lib');
  const sourceDoc = await PDFDocument.load(pdf.bytes);
  const outDoc = await PDFDocument.create();

  const indices = pages.map((p) => p.zeroBasedIndex);
  const copiedPages = await outDoc.copyPages(sourceDoc, indices);

  for (let i = 0; i < copiedPages.length; i++) {
    const page = copiedPages[i];
    const delta = pages[i].rotation;
    if (delta !== 0) {
      const existingAngle = page.getRotation().angle;
      page.setRotation(degrees(normalizeDegrees(existingAngle + delta)));
    }
    outDoc.addPage(page);
    onProgress?.(30 + Math.round(((i + 1) / copiedPages.length) * 55));
  }

  const outBytes = await outDoc.save();
  onProgress?.(100);

  const baseName = stripFileExtension(pdf.file.name).trim() || 'document';
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${baseName}-organized.pdf`,
    pageCount: outDoc.getPageCount(),
  };
}
