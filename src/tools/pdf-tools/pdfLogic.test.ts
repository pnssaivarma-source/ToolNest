import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  mergePdfFiles,
  parsePageRanges,
  splitPdfFile,
  validateAndLoadPdf,
} from './pdfLogic';

async function makeSamplePdfFile(name: string, pages: number): Promise<File> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    doc.addPage([200, 200]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });
}

describe('parsePageRanges', () => {
  it('parses single pages, ranges, and deduplicates cleanly', () => {
    expect(parsePageRanges('1-3, 5, 2', 6)).toEqual({
      ok: true,
      oneBasedPages: [1, 2, 3, 5],
      zeroBasedIndices: [0, 1, 2, 4],
    });
  });

  it('rejects empty, zero, reversed, out-of-bounds, and malformed ranges', () => {
    expect(parsePageRanges('', 5).ok).toBe(false);
    expect(parsePageRanges('0', 5).ok).toBe(false);
    expect(parsePageRanges('4-2', 5).ok).toBe(false);
    expect(parsePageRanges('1-6', 5).ok).toBe(false);
    expect(parsePageRanges('1, , 3', 5).ok).toBe(false);
    expect(parsePageRanges('abc', 5).ok).toBe(false);
  });
});

describe('validateAndLoadPdf, mergePdfFiles, splitPdfFile', () => {
  it('validates real PDFs and rejects empty or spoofed files', async () => {
    const empty = new File([], 'empty.pdf', { type: 'application/pdf' });
    expect((await validateAndLoadPdf(empty)).ok).toBe(false);

    const spoofed = new File(['not a pdf'], 'fake.pdf', { type: 'application/pdf' });
    const spoofRes = await validateAndLoadPdf(spoofed);
    expect(spoofRes.ok).toBe(false);
    if (!spoofRes.ok) {
      expect(spoofRes.error).toContain('missing %PDF- signature');
    }

    const corruptedPdf = new File(['%PDF-1.7\ncorrupted garbage'], 'broken.pdf', {
      type: 'application/pdf',
    });
    const brokenRes = await validateAndLoadPdf(corruptedPdf);
    expect(brokenRes.ok).toBe(false);

    const validFile = await makeSamplePdfFile('doc.pdf', 3);
    const validRes = await validateAndLoadPdf(validFile);
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.pdf.pageCount).toBe(3);
    }
  });

  it('merges multiple PDFs and splits selected pages accurately', async () => {
    const f1 = await validateAndLoadPdf(await makeSamplePdfFile('a.pdf', 2));
    const f2 = await validateAndLoadPdf(await makeSamplePdfFile('b.pdf', 3));
    if (!f1.ok || !f2.ok) {
      throw new Error('Expected sample PDFs to validate');
    }

    const merged = await mergePdfFiles([f1.pdf, f2.pdf]);
    expect(merged.pageCount).toBe(5);
    const mergedDoc = await PDFDocument.load(await readBlobAsArrayBuffer(merged.blob));
    expect(mergedDoc.getPageCount()).toBe(5);

    const split = await splitPdfFile(f2.pdf, [0, 2]);
    expect(split.pageCount).toBe(2);
    expect(split.filename).toBe('b-extracted.pdf');
    const splitDoc = await PDFDocument.load(await readBlobAsArrayBuffer(split.blob));
    expect(splitDoc.getPageCount()).toBe(2);
  });
});
