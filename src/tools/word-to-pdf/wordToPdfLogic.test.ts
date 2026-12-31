import JSZip from 'jszip';
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  convertDocxToPdf,
  parseMammothHtmlToBlocks,
  sanitizeForWinAnsi,
  validateAndParseDocx,
} from './wordToPdfLogic';

async function buildRealDocxFile(filename: string, repeatParagraphs = 3): Promise<File> {
  const children: (Paragraph | Table)[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: 'Annual Review', bold: true })],
    }),
  ];

  for (let i = 0; i < repeatParagraphs; i++) {
    children.push(
      new Paragraph({
        children: [
          new TextRun(`Paragraph ${i + 1}: `),
          new TextRun({ text: 'Bold highlights ', bold: true }),
          new TextRun({ text: 'and italic details.', italics: true }),
        ],
      }),
    );
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph('Metric')] }),
            new TableCell({ children: [new Paragraph('Value')] }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph('Uptime')] }),
            new TableCell({ children: [new Paragraph('99.9%')] }),
          ],
        }),
      ],
    }),
  );

  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);
  return new File([new Uint8Array(buffer)], filename, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

describe('wordToPdfLogic', () => {
  it('sanitizes smart quotes and flags non-WinAnsi characters safely', () => {
    const clean = sanitizeForWinAnsi('“Hello” — ToolSpear • OK');
    expect(clean.text).toBe('"Hello" -- ToolSpear * OK');
    expect(clean.hadUnsupportedChars).toBe(false);

    const unicode = sanitizeForWinAnsi('Hello 世界');
    expect(unicode.text).toBe('Hello ??');
    expect(unicode.hadUnsupportedChars).toBe(true);
  });

  it('parses mammoth HTML headings, formatted paragraphs, lists, and tables', () => {
    const blocks = parseMammothHtmlToBlocks(
      '<h1>Title</h1><p>Hello <strong>World</strong></p><ul><li>One</li><li>Two</li></ul><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
    );
    expect(blocks).toHaveLength(5);
    expect(blocks[0]).toEqual({ type: 'heading', level: 1, text: 'Title' });
    expect(blocks[2]).toMatchObject({ type: 'paragraph', prefix: '- ' });
    expect(blocks[4]).toMatchObject({ type: 'table' });
  });

  it('rejects empty, legacy .doc, and invalid ZIP files', async () => {
    const emptyRes = await validateAndParseDocx(new File([], 'empty.docx'));
    expect(emptyRes.ok).toBe(false);

    const legacyDoc = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0])], 'old.doc');
    const legacyRes = await validateAndParseDocx(legacyDoc);
    expect(legacyRes.ok).toBe(false);
    if (!legacyRes.ok) {
      expect(legacyRes.error).toContain('Legacy binary .doc');
    }

    const fakeDocx = new File(['not a zip'], 'fake.docx');
    const fakeRes = await validateAndParseDocx(fakeDocx);
    expect(fakeRes.ok).toBe(false);

    const zipBombLike = new JSZip();
    zipBombLike.file('word/document.xml', '<w:document/>');
    for (let i = 0; i < 505; i++) {
      zipBombLike.file(`extra/e-${i}.txt`, 'x');
    }
    const bloatedBytes = await zipBombLike.generateAsync({ type: 'uint8array' });
    const bloatedRes = await validateAndParseDocx(
      new File([bloatedBytes], 'bloated.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    );
    expect(bloatedRes.ok).toBe(false);
    if (!bloatedRes.ok) {
      expect(bloatedRes.error).toContain('too many archive entries');
    }
  });

  it('converts a real DOCX into a multi-page PDF verified by pdf-lib', async () => {
    const docxFile = await buildRealDocxFile('proposal.docx', 55);
    const parsed = await validateAndParseDocx(docxFile);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const pdfResult = await convertDocxToPdf(parsed.docx, 'a4');
    expect(pdfResult.filename).toBe('proposal.pdf');
    expect(pdfResult.pageCount).toBeGreaterThan(1);

    const pdfDoc = await PDFDocument.load(await readBlobAsArrayBuffer(pdfResult.blob));
    expect(pdfDoc.getPageCount()).toBe(pdfResult.pageCount);
  });
});
