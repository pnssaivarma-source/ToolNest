import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  applyPdfPageNumbers,
  applyPdfWatermark,
  buildPdfBooklet,
  compressPdfDocument,
  computeBookletSpreads,
  fillPdfFormFields,
  inspectPdfFormFields,
  readPdfMetadata,
  updatePdfMetadata,
} from './pdfStudioLogic';

async function buildSamplePdf(pageCount: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([400, 600]);
    page.drawText(`Sample Page ${i}`, { x: 40, y: 540, size: 16, font });
  }
  return doc.save();
}

describe('pdfStudioLogic', () => {
  it('compresses PDF losslessly and preserves page count', async () => {
    const src = await buildSamplePdf(3);
    const res = await compressPdfDocument(src, 'lossless');
    expect(res.pageCount).toBe(3);
    expect(res.compressedBytes).toBeGreaterThan(100);
    const loaded = await PDFDocument.load(res.bytes);
    expect(loaded.getPageCount()).toBe(3);
  });

  it('applies text watermark and page numbering cleanly', async () => {
    const src = await buildSamplePdf(3);
    const watermarked = await applyPdfWatermark(src, {
      mode: 'text',
      text: 'DRAFT',
      fontSize: 40,
      colorHex: '#2563eb',
      opacity: 0.4,
      rotationDeg: 30,
      position: 'center',
      pageRangeRaw: '1-2',
    });
    const numbered = await applyPdfPageNumbers(watermarked, {
      position: 'bottom-center',
      format: 'page-of',
      startNumber: 1,
      skipFirstPage: true,
      fontSize: 11,
      marginPt: 24,
    });
    const verified = await PDFDocument.load(numbered);
    expect(verified.getPageCount()).toBe(3);
  });

  it('reads, updates, and clears PDF metadata cleanly', async () => {
    const src = await buildSamplePdf(1);
    const updated = await updatePdfMetadata(src, {
      title: 'Annual Audit',
      author: 'ToolNest QA',
      subject: 'Finance',
      keywords: 'audit, pdf, 2026',
      creator: 'ToolNest',
      producer: 'pdf-lib',
    });

    const parsed = await readPdfMetadata(updated);
    expect(parsed.title).toBe('Annual Audit');
    expect(parsed.author).toBe('ToolNest QA');
    expect(parsed.subject).toBe('Finance');
    expect(parsed.keywords).toContain('audit');
    expect(parsed.pageCount).toBe(1);
  });

  it('computes saddle-stitch booklet imposition spreads and generates 2-up landscape PDF', async () => {
    expect(computeBookletSpreads(4)).toEqual([
      { leftPage: 4, rightPage: 1 },
      { leftPage: 2, rightPage: 3 },
    ]);
    expect(computeBookletSpreads(3)).toEqual([
      { leftPage: null, rightPage: 1 },
      { leftPage: 2, rightPage: 3 },
    ]);

    const src = await buildSamplePdf(4);
    const booklet = await buildPdfBooklet(src, 'a4', true);
    expect(booklet.spreads).toHaveLength(2);
    const doc = await PDFDocument.load(booklet.bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(841.89, 1);
  });

  it('inspects, fills, and flattens interactive AcroForm fields', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    const form = doc.getForm();
    const nameField = form.createTextField('applicant_name');
    nameField.setText('');
    nameField.addToPage(page, { x: 40, y: 300, width: 160, height: 24 });
    const agreeBox = form.createCheckBox('agree_terms');
    agreeBox.addToPage(page, { x: 40, y: 260, width: 18, height: 18 });

    const bytes = await doc.save();
    const inspected = await inspectPdfFormFields(bytes);
    expect(inspected.fields).toHaveLength(2);

    const updatedFields = inspected.fields.map((f) =>
      f.name === 'applicant_name'
        ? { ...f, textValue: 'Sam Rivera' }
        : { ...f, checkedValue: true },
    );

    const filledBytes = await fillPdfFormFields(bytes, updatedFields, false, []);
    const reInspected = await inspectPdfFormFields(filledBytes);
    expect(reInspected.fields[0].textValue).toBe('Sam Rivera');
    expect(reInspected.fields[1].checkedValue).toBe(true);

    const flattenedBytes = await fillPdfFormFields(bytes, updatedFields, true, []);
    const afterFlatten = await inspectPdfFormFields(flattenedBytes);
    expect(afterFlatten.fields).toHaveLength(0);
  });
});
