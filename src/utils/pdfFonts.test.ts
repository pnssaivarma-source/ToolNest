import { inflateSync } from 'node:zlib';
import fontkit from '@pdf-lib/fontkit';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from './fileValidation';
import { createSampleInvoiceData, exportInvoiceToPdf } from '../tools/invoice-generator/invoiceLogic';
import {
  createSampleResumeData,
  DEFAULT_SECTION_ORDER,
  exportResumeToPdf,
} from '../tools/resume-builder/resumeLogic';
import { convertDocxToPdf, validateAndParseDocx } from '../tools/word-to-pdf/wordToPdfLogic';

async function extractAllPdfText(pdfBytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes);
  const task = getDocument({ data });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    pages.push(strings);
  }
  await task.destroy();
  return pages.join('\n');
}

describe('International Unicode PDF Font Embedding', () => {
  const UNICODE_LINES = [
    'Invoice Amount: ₹15,500',
    'Hindi: नमस्ते',
    'Telugu: నమస్కారం',
    'Euro: €250',
  ];

  it('embeds Noto Sans, Devanagari, and Telugu in Invoice Generator without ? fallbacks', async () => {
    const sample = createSampleInvoiceData();
    sample.currency = 'INR';
    sample.businessName = 'ToolSpear Global';
    sample.notes = UNICODE_LINES.join(' | ');
    sample.items = [
      { id: 'u1', description: 'Invoice Amount: ₹15,500 — Hindi: नमस्ते', quantity: 1, unitPrice: 15500 },
      { id: 'u2', description: 'Telugu: నమస్కారం — Euro: €250', quantity: 1, unitPrice: 250 },
    ];

    const res = await exportInvoiceToPdf({ data: sample, template: 'clean-modern' });
    expect(res.warnings).toEqual([]);

    const buf = await readBlobAsArrayBuffer(res.blob);
    const parsed = await PDFDocument.load(buf);
    expect(parsed.getPageCount()).toBe(1);

    const extracted = await extractAllPdfText(buf);
    expect(extracted).toContain('₹15,500');
    expect(extracted).toContain('€250');
    // Indic ToUnicode extraction preserves characters instead of '?'
    expect(extracted).toContain('नमस');
    expect(extracted).toContain('నమస');
    expect(extracted).not.toContain('???');
  });

  it('embeds Unicode scripts cleanly in Resume Builder PDF', async () => {
    const resume = createSampleResumeData();
    resume.summary = UNICODE_LINES.join(' | ');
    resume.languages = [
      { id: 'l-hi', language: 'Hindi: नमस्ते', proficiency: 'Native' },
      { id: 'l-te', language: 'Telugu: నమస్కారం', proficiency: 'Fluent' },
    ];

    const res = await exportResumeToPdf(resume, DEFAULT_SECTION_ORDER, 'classic-ats');
    expect(res.warnings).toEqual([]);

    const buf = await readBlobAsArrayBuffer(res.blob);
    const extracted = await extractAllPdfText(buf);
    expect(extracted).toContain('₹15,500');
    expect(extracted).toContain('€250');
    expect(extracted).toContain('नमस');
    expect(extracted).toContain('నమస');
    expect(extracted).not.toContain('???');
  });

  it('embeds Unicode scripts cleanly in Word to PDF conversion', async () => {
    const doc = new Document({
      sections: [
        {
          children: UNICODE_LINES.map(
            (line) => new Paragraph({ children: [new TextRun(line)] }),
          ),
        },
      ],
    });
    const docxBytes = await Packer.toBuffer(doc);
    const file = new File([new Uint8Array(docxBytes)], 'multilingual.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    const parsedDocx = await validateAndParseDocx(file);
    expect(parsedDocx.ok).toBe(true);
    if (!parsedDocx.ok) return;

    const pdfRes = await convertDocxToPdf(parsedDocx.docx, 'a4');
    expect(pdfRes.warnings).toEqual([]);

    const buf = await readBlobAsArrayBuffer(pdfRes.blob);
    const extracted = await extractAllPdfText(buf);
    expect(extracted).toContain('₹15,500');
    expect(extracted).toContain('€250');
    expect(extracted).toContain('नमस');
    expect(extracted).toContain('నమస');
    expect(extracted).not.toContain('???');
  });

  it('embeds intact non-corrupted FontFile2 glyph outlines for every mapped invoice glyph (prevents "INVOICE" -> "O CE" bug)', async () => {
    const sample = createSampleInvoiceData();
    sample.currency = 'INR';
    sample.taxLabel = 'GST';
    sample.taxRatePercent = 18;

    const res = await exportInvoiceToPdf({ data: sample, template: 'clean-modern' });
    expect(res.warnings).toEqual([]);

    const buf = await readBlobAsArrayBuffer(res.blob);
    const pdfDoc = await PDFDocument.load(buf);
    const page0 = pdfDoc.getPage(0);
    const fontsDict = page0.node.Resources()?.get(PDFName.of('Font'));
    expect(fontsDict instanceof PDFDict).toBe(true);
    if (!(fontsDict instanceof PDFDict)) return;

    let verifiedFontStreams = 0;
    for (const ref of fontsDict.values()) {
      const fDict = pdfDoc.context.lookup(ref);
      if (!(fDict instanceof PDFDict)) continue;
      if (fDict.get(PDFName.of('Subtype')) !== PDFName.of('Type0')) continue;

      const toUniObj = pdfDoc.context.lookup(fDict.get(PDFName.of('ToUnicode')));
      const descArr = pdfDoc.context.lookup(fDict.get(PDFName.of('DescendantFonts')));
      if (!(descArr instanceof PDFArray)) continue;
      const cidFont = pdfDoc.context.lookup(descArr.get(0));
      if (!(cidFont instanceof PDFDict)) continue;
      const fd = pdfDoc.context.lookup(cidFont.get(PDFName.of('FontDescriptor')));
      if (!(fd instanceof PDFDict)) continue;
      const ff2 = pdfDoc.context.lookup(fd.get(PDFName.of('FontFile2')));
      if (!(ff2 instanceof PDFRawStream)) continue;

      const parsedFont = fontkit.create(Buffer.from(inflateSync(ff2.contents)));
      const cmap =
        toUniObj instanceof PDFRawStream
          ? inflateSync(toUniObj.contents).toString('latin1')
          : '';
      const mapped = [...cmap.matchAll(/<([0-9a-fA-F]+)>\s+<([0-9a-fA-F]+)>/g)];
      expect(mapped.length).toBeGreaterThan(10);

      const verifiedChars = new Set<string>();
      for (const [, gidHex, unicodeHex] of mapped) {
        if (unicodeHex.length !== 4) continue;
        const gid = parseInt(gidHex, 16);
        const cp = parseInt(unicodeHex, 16);
        const ch = String.fromCodePoint(cp);
        const glyph = parsedFont.getGlyph(gid);
        // Must decode without RangeError (TTFSubset corruption) for every mapped glyph
        expect(glyph, `Missing glyph ${gid} for U+${unicodeHex}`).toBeTruthy();
        const svgPath = glyph.path.toSVG();
        if (/^[A-Za-z0-9₹€$%#.:/-]$/.test(ch)) {
          expect(
            svgPath.length,
            `Corrupt/empty glyph outline for "${ch}" (U+${unicodeHex}, gid ${gid})`,
          ).toBeGreaterThan(0);
          verifiedChars.add(ch);
        }
      }
      for (const requiredChar of 'INVOICE0123456789ApexCreativeSubtotalGrandTotal₹') {
        expect(
          verifiedChars.has(requiredChar),
          `Expected non-empty glyph outline for "${requiredChar}"`,
        ).toBe(true);
      }
      verifiedFontStreams++;
    }

    expect(verifiedFontStreams).toBeGreaterThan(0);

    const extracted = await extractAllPdfText(buf);
    expect(extracted).toContain('INVOICE');
    expect(extracted).toContain('Apex Creative Studio LLC');
    expect(extracted).toContain('Grand Total');
  });
});
