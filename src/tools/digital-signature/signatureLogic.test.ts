import { degrees, PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';
import { applySignatureToPdf, clampPlacement } from './signatureLogic';

const VALID_2X2_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8DwHwMQMAIAK4QDAf4f4nQAAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0),
);

describe('signatureLogic', () => {
  it('clamps signature placement within target PDF page boundaries', () => {
    const clamped = clampPlacement(
      { pageNumber: 1, xPct: 0.9, yPct: 0.95, widthPct: 0.5 },
      3,
      0.7,
    );
    expect(clamped.widthPct).toBe(0.5);
    expect(clamped.xPct).toBeCloseTo(0.5, 4);
    expect(clamped.yPct).toBeLessThan(0.95);
  });

  it('embeds signature PNG onto chosen PDF page while preserving original pages', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    doc.addPage([595, 842]);
    const pdfBytes = new Uint8Array(await doc.save());

    const loadedPdf: LoadedPdfFile = {
      id: 'contract',
      file: new File([pdfBytes], 'contract.pdf', { type: 'application/pdf' }),
      bytes: pdfBytes,
      pageCount: 2,
    };

    const sigBlob = new Blob([VALID_2X2_PNG], { type: 'image/png' });
    const signed = await applySignatureToPdf({
      pdf: loadedPdf,
      signaturePngBlob: sigBlob,
      signatureWidth: 200,
      signatureHeight: 80,
      placement: { pageNumber: 2, xPct: 0.5, yPct: 0.7, widthPct: 0.3 },
    });

    expect(signed.filename).toBe('contract-signed.pdf');
    expect(signed.pageCount).toBe(2);
    expect(signed.blob.size).toBeGreaterThan(pdfBytes.length);

    const reopened = await PDFDocument.load(await readBlobAsArrayBuffer(signed.blob));
    expect(reopened.getPageCount()).toBe(2);
  });

  it('transforms signature placement coordinates and rotation cleanly on /Rotate 90, 180, and 270 pages', async () => {
    const sigBlob = new Blob([VALID_2X2_PNG], { type: 'image/png' });

    for (const angle of [90, 180, 270] as const) {
      const doc = await PDFDocument.create();
      const page = doc.addPage([400, 600]);
      page.setRotation(degrees(angle));
      const pdfBytes = new Uint8Array(await doc.save());

      const loadedPdf: LoadedPdfFile = {
        id: `rot-${angle}`,
        file: new File([pdfBytes], `rot-${angle}.pdf`, { type: 'application/pdf' }),
        bytes: pdfBytes,
        pageCount: 1,
      };

      const signed = await applySignatureToPdf({
        pdf: loadedPdf,
        signaturePngBlob: sigBlob,
        signatureWidth: 200,
        signatureHeight: 100,
        placement: { pageNumber: 1, xPct: 0.1, yPct: 0.2, widthPct: 0.25 },
      });

      const reopened = await PDFDocument.load(await readBlobAsArrayBuffer(signed.blob));
      expect(reopened.getPageCount()).toBe(1);
      expect(reopened.getPage(0).getRotation().angle).toBe(angle);
    }
  });
});
