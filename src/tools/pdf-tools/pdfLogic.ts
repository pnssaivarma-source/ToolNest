import {
  hasPdfMagicHeader,
  MAX_PDF_FILE_BYTES,
  readBlobAsArrayBuffer,
  stripFileExtension,
} from '../../utils/fileValidation';

type PdfLibModule = typeof import('pdf-lib');
let pdfLibPromise: Promise<PdfLibModule> | null = null;

function getPdfLib(): Promise<PdfLibModule> {
  if (!pdfLibPromise) {
    pdfLibPromise = import('pdf-lib');
  }
  return pdfLibPromise;
}

export interface LoadedPdfFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
}

export type PdfValidationResult =
  | { ok: true; pdf: LoadedPdfFile }
  | { ok: false; error: string };

export type PageRangeResult =
  | { ok: true; zeroBasedIndices: number[]; oneBasedPages: number[] }
  | { ok: false; error: string };

/**
 * Validates a File by size, magic %PDF- header, and actual pdf-lib parsing.
 */
export async function validateAndLoadPdf(file: File): Promise<PdfValidationResult> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  if (file.size > MAX_PDF_FILE_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" exceeds the 50 MB PDF processing limit.`,
    };
  }

  let hasHeader = false;
  try {
    hasHeader = await hasPdfMagicHeader(file);
  } catch {
    return { ok: false, error: `Unable to read "${file.name}".` };
  }

  if (!hasHeader) {
    return {
      ok: false,
      error: `"${file.name}" is not a valid PDF file (missing %PDF- signature).`,
    };
  }

  try {
    const buffer = await readBlobAsArrayBuffer(file);
    const bytes = new Uint8Array(buffer);
    const { PDFDocument } = await getPdfLib();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const pageCount = doc.getPageCount();

    if (pageCount <= 0) {
      return {
        ok: false,
        error: `"${file.name}" contains no pages.`,
      };
    }

    return {
      ok: true,
      pdf: {
        id: `${file.name}-${file.size}-${crypto.randomUUID?.() ?? String(Math.random())}`,
        file,
        bytes,
        pageCount,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('encrypt')) {
      return {
        ok: false,
        error: `"${file.name}" is password-protected. Please unlock it first with PDF Unlock before processing.`,
      };
    }
    return {
      ok: false,
      error: `"${file.name}" appears to be corrupted or uses an unsupported PDF structure.`,
    };
  }
}

/**
 * Parses 1-based page range strings like "1-3, 5" into deduplicated 0-based page indices.
 */
export function parsePageRanges(
  rawRange: string,
  totalPages: number,
): PageRangeResult {
  const trimmed = rawRange.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: 'Please enter page numbers or ranges (for example: 1-3, 5).',
    };
  }

  if (totalPages <= 0) {
    return { ok: false, error: 'Source PDF has no pages to extract.' };
  }

  const tokens = trimmed.split(',').map((t) => t.trim());
  const seen = new Set<number>();
  const oneBasedPages: number[] = [];

  for (const token of tokens) {
    if (token.length === 0) {
      return {
        ok: false,
        error: 'Page range contains an empty segment (check trailing or repeated commas).',
      };
    }

    if (token.includes('-')) {
      const parts = token.split('-');
      if (parts.length !== 2 || !/^\d+$/.test(parts[0].trim()) || !/^\d+$/.test(parts[1].trim())) {
        return {
          ok: false,
          error: `Invalid page range "${token}". Use positive integers like 1-3.`,
        };
      }
      const start = Number(parts[0].trim());
      const end = Number(parts[1].trim());
      if (start < 1 || end < 1) {
        return { ok: false, error: 'Page numbers must start at 1.' };
      }
      if (start > end) {
        return {
          ok: false,
          error: `Invalid range "${token}": start page (${start}) cannot exceed end page (${end}).`,
        };
      }
      if (end > totalPages) {
        return {
          ok: false,
          error: `Page ${end} exceeds total document pages (${totalPages}).`,
        };
      }
      for (let p = start; p <= end; p++) {
        if (!seen.has(p)) {
          seen.add(p);
          oneBasedPages.push(p);
        }
      }
    } else {
      if (!/^\d+$/.test(token)) {
        return {
          ok: false,
          error: `Invalid page number "${token}". Use positive integers like 1, 3-5.`,
        };
      }
      const pageNum = Number(token);
      if (pageNum < 1) {
        return { ok: false, error: 'Page numbers must start at 1.' };
      }
      if (pageNum > totalPages) {
        return {
          ok: false,
          error: `Page ${pageNum} exceeds total document pages (${totalPages}).`,
        };
      }
      if (!seen.has(pageNum)) {
        seen.add(pageNum);
        oneBasedPages.push(pageNum);
      }
    }
  }

  return {
    ok: true,
    oneBasedPages,
    zeroBasedIndices: oneBasedPages.map((p) => p - 1),
  };
}

/**
 * Merges multiple validated PDFs in order into a single PDF Blob.
 */
export async function mergePdfFiles(
  pdfs: LoadedPdfFile[],
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; pageCount: number }> {
  if (pdfs.length < 2) {
    throw new Error('Please add at least 2 PDF files to merge.');
  }

  const { PDFDocument } = await getPdfLib();
  const merged = await PDFDocument.create();
  for (let i = 0; i < pdfs.length; i++) {
    const source = await PDFDocument.load(pdfs[i].bytes);
    const copiedPages = await merged.copyPages(source, source.getPageIndices());
    for (const page of copiedPages) {
      merged.addPage(page);
    }
    onProgress?.(Math.round(((i + 1) / pdfs.length) * 90));
    if (i < pdfs.length - 1) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const outputBytes = await merged.save();
  onProgress?.(100);
  const copyBuffer = new Uint8Array(outputBytes);
  return {
    blob: new Blob([copyBuffer], { type: 'application/pdf' }),
    pageCount: merged.getPageCount(),
  };
}

/**
 * Extracts validated 0-based page indices from a single PDF into a new PDF Blob.
 */
export async function splitPdfFile(
  pdf: LoadedPdfFile,
  zeroBasedIndices: number[],
  onProgress?: (percent: number) => void,
): Promise<{ blob: Blob; pageCount: number; filename: string }> {
  if (zeroBasedIndices.length === 0) {
    throw new Error('At least one page must be selected for extraction.');
  }

  onProgress?.(25);
  const { PDFDocument } = await getPdfLib();
  const source = await PDFDocument.load(pdf.bytes);
  const outputDoc = await PDFDocument.create();
  const copied = await outputDoc.copyPages(source, zeroBasedIndices);
  for (const page of copied) {
    outputDoc.addPage(page);
  }
  onProgress?.(85);
  const outputBytes = await outputDoc.save();
  onProgress?.(100);

  const baseName = stripFileExtension(pdf.file.name) || 'document';
  const copyBuffer = new Uint8Array(outputBytes);
  return {
    blob: new Blob([copyBuffer], { type: 'application/pdf' }),
    pageCount: outputDoc.getPageCount(),
    filename: `${baseName}-extracted.pdf`,
  };
}
