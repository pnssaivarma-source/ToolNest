import { Document, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument } from 'pdf-lib';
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
    sample.businessName = 'ToolNest Global';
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
});
