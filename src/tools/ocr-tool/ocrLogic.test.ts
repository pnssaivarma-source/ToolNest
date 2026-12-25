import JSZip from 'jszip';
import mammoth from 'mammoth';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  buildOcrOutputFilename,
  cleanRecognizedText,
  exportOcrToDocxBlob,
  validateOcrFile,
} from './ocrLogic';

describe('ocrLogic', () => {
  it('cleans recognized text while preserving paragraph breaks', () => {
    const raw = '  First line\r\n  second line  \r\n\r\n   Second paragraph \n\n\n Third   ';
    expect(cleanRecognizedText(raw)).toBe(
      'First line second line\n\nSecond paragraph\n\nThird',
    );
  });

  it('builds OCR output filenames for txt and docx', () => {
    expect(buildOcrOutputFilename('scan-01.png', 'txt')).toBe('scan-01-ocr.txt');
    expect(buildOcrOutputFilename('invoice.pdf', 'docx')).toBe('invoice-ocr.docx');
  });

  it('rejects empty, unsupported WebP, and corrupted files cleanly', async () => {
    const empty = new File([], 'empty.png', { type: 'image/png' });
    const emptyRes = await validateOcrFile(empty);
    expect(emptyRes.ok).toBe(false);

    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const webpFile = new File([webpBytes], 'photo.webp', { type: 'image/webp' });
    const webpRes = await validateOcrFile(webpFile);
    expect(webpRes.ok).toBe(false);

    const fakePdf = new File(['not a pdf'], 'scan.pdf', { type: 'application/pdf' });
    const pdfRes = await validateOcrFile(fakePdf);
    expect(pdfRes.ok).toBe(false);
  });

  it('exports OCR text into a valid DOCX archive readable by mammoth', async () => {
    const blob = await exportOcrToDocxBlob(
      'Paragraph one from OCR.\n\nParagraph two from OCR.',
      'notes.png',
    );
    const buffer = await readBlobAsArrayBuffer(blob);
    const zip = await JSZip.loadAsync(buffer);
    expect(zip.file('word/document.xml')).toBeTruthy();

    const parsed = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    expect(parsed.value).toContain('Paragraph one from OCR.');
    expect(parsed.value).toContain('Paragraph two from OCR.');
  });
});
