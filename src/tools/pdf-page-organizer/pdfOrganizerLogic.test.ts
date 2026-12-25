import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  deletePagesByIds,
  exportOrganizedPdf,
  reorderPages,
  rotatePageById,
  rotatePageRotation,
  type OrganizerPageItem,
} from './pdfOrganizerLogic';

function makePageItems(count: number): OrganizerPageItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    originalPageNumber: idx + 1,
    zeroBasedIndex: idx,
    rotation: 0,
    thumbnailUrl: `blob:p-${idx + 1}`,
    selected: false,
  }));
}

describe('pdfOrganizerLogic', () => {
  it('reorders pages accurately and ignores invalid moves', () => {
    const items = makePageItems(3);
    const reordered = reorderPages(items, 2, 0);
    expect(reordered.map((p) => p.originalPageNumber)).toEqual([3, 1, 2]);
    expect(reorderPages(items, -1, 1).map((p) => p.originalPageNumber)).toEqual([1, 2, 3]);
    expect(reorderPages(items, 0, 5).map((p) => p.originalPageNumber)).toEqual([1, 2, 3]);
  });

  it('rotates individual pages cleanly in 90-degree increments', () => {
    expect(rotatePageRotation(0, 90)).toBe(90);
    expect(rotatePageRotation(270, 90)).toBe(0);
    expect(rotatePageRotation(0, -90)).toBe(270);

    const items = makePageItems(2);
    const rotated = rotatePageById(items, 'p-2', 90);
    expect(rotated[0].rotation).toBe(0);
    expect(rotated[1].rotation).toBe(90);
  });

  it('validates deletion and prevents deleting all pages', () => {
    const items = makePageItems(3);
    const emptyErr = deletePagesByIds(items, new Set());
    expect(emptyErr.ok).toBe(false);

    const allErr = deletePagesByIds(items, new Set(['p-1', 'p-2', 'p-3']));
    expect(allErr.ok).toBe(false);
    if (!allErr.ok) {
      expect(allErr.error).toContain('At least 1 page must remain');
    }

    const okRes = deletePagesByIds(items, new Set(['p-2']));
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.remaining.map((p) => p.originalPageNumber)).toEqual([1, 3]);
    }
  });

  it('exports modified PDF with reordered, deleted, and rotated pages preserved accurately', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 300]); // Page 1
    doc.addPage([400, 300]); // Page 2
    doc.addPage([250, 500]); // Page 3
    const bytes = new Uint8Array(await doc.save());

    const loadedPdf: LoadedPdfFile = {
      id: 'sample-1',
      file: new File([bytes], 'deck.pdf', { type: 'application/pdf' }),
      bytes,
      pageCount: 3,
    };

    // Keep P3 (rotated 90) first, then P1 (0 deg), delete P2
    const arranged: OrganizerPageItem[] = [
      {
        id: 'p-3',
        originalPageNumber: 3,
        zeroBasedIndex: 2,
        rotation: 90,
        thumbnailUrl: 'blob:3',
        selected: false,
      },
      {
        id: 'p-1',
        originalPageNumber: 1,
        zeroBasedIndex: 0,
        rotation: 0,
        thumbnailUrl: 'blob:1',
        selected: false,
      },
    ];

    const exported = await exportOrganizedPdf(loadedPdf, arranged);
    expect(exported.filename).toBe('deck-organized.pdf');
    expect(exported.pageCount).toBe(2);

    const reopened = await PDFDocument.load(await readBlobAsArrayBuffer(exported.blob));
    expect(reopened.getPageCount()).toBe(2);
    expect(reopened.getPage(0).getSize()).toEqual({ width: 250, height: 500 });
    expect(reopened.getPage(0).getRotation().angle).toBe(90);
    expect(reopened.getPage(1).getSize()).toEqual({ width: 200, height: 300 });
    expect(reopened.getPage(1).getRotation().angle).toBe(0);
  });
});
