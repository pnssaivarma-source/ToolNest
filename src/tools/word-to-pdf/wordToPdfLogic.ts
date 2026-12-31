import type { PDFPage } from 'pdf-lib';
import {
  drawPdfUnicodeText,
  measurePdfTextWidth,
  preparePdfFontBundle,
  wrapPdfUnicodeText,
} from '../../utils/pdfFonts';
import {
  readBlobAsArrayBuffer,
  readFileHeaderBytes,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';

export const MAX_DOCX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export type PdfPageSizePreset = 'a4' | 'letter';

export const PAGE_DIMENSIONS: Record<PdfPageSizePreset, { width: number; height: number; label: string }> = {
  a4: { width: 595.28, height: 841.89, label: 'A4 (210 × 297 mm)' },
  letter: { width: 612, height: 792, label: 'US Letter (8.5 × 11 in)' },
};

export interface TextSpan {
  text: string;
  bold: boolean;
  italic: boolean;
}

export type WordLayoutBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'paragraph'; spans: TextSpan[]; indent?: number; prefix?: string }
  | { type: 'table'; rows: { text: string; isHeader: boolean }[][] }
  | { type: 'image'; dataUri: string; alt: string };

export interface ValidatedDocxFile {
  file: File;
  buffer: ArrayBuffer;
  html: string;
  blocks: WordLayoutBlock[];
  mammothWarnings: string[];
}

export interface WordToPdfResult {
  blob: Blob;
  filename: string;
  pageCount: number;
  warnings: string[];
}

const WINANSI_MAP: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '--',
  '\u2026': '...',
  '\u2022': '*',
  '\u00A0': ' ',
  '\u200B': '',
  '\u2192': '->',
  '\u2190': '<-',
  '\u2264': '<=',
  '\u2265': '>=',
  '\u00B7': '*',
};

export function sanitizeForWinAnsi(input: string): {
  text: string;
  hadUnsupportedChars: boolean;
} {
  let hadUnsupportedChars = false;
  let out = '';

  for (const ch of input) {
    if (ch in WINANSI_MAP) {
      out += WINANSI_MAP[ch];
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff)
    ) {
      out += ch;
    } else {
      hadUnsupportedChars = true;
      out += '?';
    }
  }

  return { text: out, hadUnsupportedChars };
}

function collectInlineSpans(
  node: Node,
  bold = false,
  italic = false,
  out: TextSpan[] = [],
  images: WordLayoutBlock[] = [],
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent ?? '';
    if (raw.length > 0) {
      out.push({ text: raw, bold, italic });
    }
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === 'img') {
    const src = el.getAttribute('src') ?? '';
    if (src.startsWith('data:image/')) {
      images.push({
        type: 'image',
        dataUri: src,
        alt: el.getAttribute('alt') ?? 'Embedded image',
      });
    }
    return;
  }

  if (tag === 'br') {
    out.push({ text: '\n', bold, italic });
    return;
  }

  const nextBold = bold || tag === 'strong' || tag === 'b';
  const nextItalic = italic || tag === 'em' || tag === 'i';

  for (const child of Array.from(el.childNodes)) {
    collectInlineSpans(child, nextBold, nextItalic, out, images);
  }
}

export function parseMammothHtmlToBlocks(html: string): WordLayoutBlock[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: WordLayoutBlock[] = [];

  function walkElement(el: Element) {
    const tag = el.tagName.toLowerCase();

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      const images: WordLayoutBlock[] = [];
      collectInlineSpans(el, false, false, [], images);
      if (text.length > 0) {
        const level = tag === 'h1' ? 1 : tag === 'h2' ? 2 : tag === 'h3' ? 3 : 4;
        blocks.push({ type: 'heading', level, text });
      }
      blocks.push(...images);
      return;
    }

    if (tag === 'p' || tag === 'blockquote') {
      const spans: TextSpan[] = [];
      const images: WordLayoutBlock[] = [];
      collectInlineSpans(el, false, false, spans, images);
      const joined = spans.map((s) => s.text).join('').trim();
      if (joined.length > 0) {
        blocks.push({
          type: 'paragraph',
          spans,
          indent: tag === 'blockquote' ? 18 : 0,
        });
      }
      blocks.push(...images);
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children).filter(
        (c) => c.tagName.toLowerCase() === 'li',
      );
      items.forEach((li, idx) => {
        const spans: TextSpan[] = [];
        const images: WordLayoutBlock[] = [];
        collectInlineSpans(li, false, false, spans, images);
        const joined = spans.map((s) => s.text).join('').trim();
        if (joined.length > 0) {
          blocks.push({
            type: 'paragraph',
            spans,
            indent: 16,
            prefix: tag === 'ol' ? `${idx + 1}. ` : '- ',
          });
        }
        blocks.push(...images);
      });
      return;
    }

    if (tag === 'table') {
      const rows: { text: string; isHeader: boolean }[][] = [];
      const trs = Array.from(el.querySelectorAll('tr'));
      for (const tr of trs) {
        const cells = Array.from(tr.children).filter((c) => {
          const ct = c.tagName.toLowerCase();
          return ct === 'td' || ct === 'th';
        });
        if (cells.length > 0) {
          rows.push(
            cells.map((cell) => ({
              text: (cell.textContent ?? '').replace(/\s+/g, ' ').trim(),
              isHeader: cell.tagName.toLowerCase() === 'th',
            })),
          );
        }
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', rows });
      }
      return;
    }

    if (tag === 'img') {
      const src = el.getAttribute('src') ?? '';
      if (src.startsWith('data:image/')) {
        blocks.push({
          type: 'image',
          dataUri: src,
          alt: el.getAttribute('alt') ?? 'Image',
        });
      }
      return;
    }

    for (const child of Array.from(el.children)) {
      walkElement(child);
    }
  }

  for (const child of Array.from(doc.body.children)) {
    walkElement(child);
  }

  return blocks;
}

export async function validateAndParseDocx(
  file: File,
): Promise<{ ok: true; docx: ValidatedDocxFile } | { ok: false; error: string }> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  if (file.size > MAX_DOCX_FILE_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" exceeds the 25 MB DOCX processing limit.`,
    };
  }

  const header = await readFileHeaderBytes(file, 8);
  // Check legacy binary .doc OLE signature (D0 CF 11 E0)
  if (
    header.length >= 4 &&
    header[0] === 0xd0 &&
    header[1] === 0xcf &&
    header[2] === 0x11 &&
    header[3] === 0xe0
  ) {
    return {
      ok: false,
      error: `Legacy binary .doc format ("${file.name}") is not supported. Please save it as .docx first.`,
    };
  }

  // DOCX is a ZIP archive starting with PK\x03\x04
  if (
    header.length < 4 ||
    header[0] !== 0x50 ||
    header[1] !== 0x4b ||
    header[2] !== 0x03 ||
    header[3] !== 0x04
  ) {
    return {
      ok: false,
      error: `"${file.name}" is not a valid DOCX file (missing ZIP/OOXML signature).`,
    };
  }

  try {
    const buffer = await readBlobAsArrayBuffer(file);
    const [{ default: JSZip }, mammothMod] = await Promise.all([
      import('jszip'),
      import('mammoth'),
    ]);
    const mammoth = mammothMod.default ?? mammothMod;
    const zip = await JSZip.loadAsync(buffer);
    const zipEntries = Object.values(zip.files);
    if (zipEntries.length > 500) {
      return {
        ok: false,
        error: `"${file.name}" contains too many archive entries (${zipEntries.length}) to process safely in browser memory.`,
      };
    }
    let declaredUncompressedBytes = 0;
    for (const entry of zipEntries) {
      const internalData = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
      const size = internalData?.uncompressedSize;
      if (typeof size === 'number' && size > 0) {
        declaredUncompressedBytes += size;
        if (declaredUncompressedBytes > 100 * 1024 * 1024) {
          return {
            ok: false,
            error: `"${file.name}" expands past the 100 MB uncompressed archive safety limit.`,
          };
        }
      }
    }
    if (!zip.file('word/document.xml')) {
      return {
        ok: false,
        error: `"${file.name}" is missing word/document.xml and is not a valid Word DOCX file.`,
      };
    }

    const mammothInput =
      typeof Buffer !== 'undefined'
        ? ({ arrayBuffer: buffer, buffer: Buffer.from(buffer) } as unknown as {
            arrayBuffer: ArrayBuffer;
          })
        : { arrayBuffer: buffer };
    const result = await mammoth.convertToHtml(mammothInput);
    const blocks = parseMammothHtmlToBlocks(result.value);

    return {
      ok: true,
      docx: {
        file,
        buffer,
        html: result.value,
        blocks,
        mammothWarnings: result.messages
          .filter((m) => m.type === 'warning')
          .map((m) => m.message),
      },
    };
  } catch {
    return {
      ok: false,
      error: `"${file.name}" appears to be corrupted or uses an unsupported DOCX structure.`,
    };
  }
}

function dataUriToBytes(dataUri: string): { mime: string; bytes: Uint8Array } | null {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) return null;
  const meta = dataUri.slice(5, commaIdx);
  const mime = meta.split(';')[0].toLowerCase();
  const base64 = dataUri.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

async function convertDataUriToPngBytes(dataUri: string): Promise<Uint8Array> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode embedded DOCX image.'));
    el.src = dataUri;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, img.naturalWidth);
  canvas.height = Math.max(1, img.naturalHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0);

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (!b) reject(new Error('Failed to encode embedded image to PNG.'));
      else resolve(b);
    }, 'image/png');
  });
  releaseCanvasMemory(canvas);

  return new Uint8Array(await readBlobAsArrayBuffer(pngBlob));
}

export async function convertDocxToPdf(
  docx: ValidatedDocxFile,
  pageSize: PdfPageSizePreset = 'a4',
  onProgress?: (percent: number) => void,
): Promise<WordToPdfResult> {
  onProgress?.(15);
  const { PDFDocument, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();

  const { width: pageWidth, height: pageHeight } = PAGE_DIMENSIONS[pageSize];
  const marginX = 54;
  const marginTop = 56;
  const marginBottom = 54;
  const contentWidth = pageWidth - marginX * 2;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;
  const warnings: string[] = [];

  const blocks =
    docx.blocks.length > 0
      ? docx.blocks
      : [{ type: 'paragraph' as const, spans: [{ text: '(Empty document)', bold: false, italic: true }] }];

  const allDocText = blocks
    .map((b) =>
      b.type === 'heading'
        ? b.text
        : b.type === 'paragraph'
          ? (b.prefix ?? '') + b.spans.map((s) => s.text).join('')
          : b.type === 'table'
            ? b.rows.flat().map((c) => c.text).join(' ')
            : '',
    )
    .join('\n');

  const fonts = await preparePdfFontBundle(pdfDoc, allDocText, false);

  function ensureSpace(neededHeight: number) {
    if (cursorY - neededHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];

    if (block.type === 'heading') {
      const size = block.level === 1 ? 18 : block.level === 2 ? 15 : block.level === 3 ? 13 : 11.5;
      const lineHeight = size * 1.35;
      const lines = wrapPdfUnicodeText(fonts, block.text, size, contentWidth, {
        bold: true,
        preserveBlankLines: false,
      });
      cursorY -= 6;
      ensureSpace(lines.length * lineHeight + 6);

      for (const line of lines) {
        ensureSpace(lineHeight);
        drawPdfUnicodeText(page, fonts, line, {
          x: marginX,
          y: cursorY - size,
          size,
          bold: true,
          color: rgb(0.06, 0.09, 0.16),
        });
        cursorY -= lineHeight;
      }
      cursorY -= 6;
    } else if (block.type === 'paragraph') {
      const size = 11;
      const lineHeight = 16;
      const indent = block.indent ?? 0;
      const prefix = block.prefix ?? '';

      const mergedText = prefix + block.spans.map((s) => s.text).join('');
      const hasMixedStyles =
        block.spans.some((s) => s.bold || s.italic) &&
        new Set(block.spans.map((s) => `${s.bold}-${s.italic}`)).size > 1;

      if (!hasMixedStyles) {
        const first = block.spans[0] ?? { bold: false, italic: false };
        const cleanPara = mergedText.replace(/\s+/g, ' ').trim();
        const lines = wrapPdfUnicodeText(fonts, cleanPara, size, contentWidth - indent, {
          bold: first.bold,
          italic: first.italic,
          preserveBlankLines: false,
        });
        for (const line of lines) {
          ensureSpace(lineHeight);
          drawPdfUnicodeText(page, fonts, line, {
            x: marginX + indent,
            y: cursorY - size,
            size,
            bold: first.bold,
            italic: first.italic,
            color: rgb(0.12, 0.16, 0.23),
          });
          cursorY -= lineHeight;
        }
        cursorY -= 6;
      } else {
        interface StyledWord {
          word: string;
          bold: boolean;
          italic: boolean;
        }
        const styledWords: StyledWord[] = [];
        if (prefix) {
          styledWords.push({ word: prefix.trimEnd(), bold: false, italic: false });
        }
        for (const span of block.spans) {
          const parts = span.text.split(/\s+/).filter(Boolean);
          for (const p of parts) {
            styledWords.push({ word: p, bold: span.bold, italic: span.italic });
          }
        }

        let lineWords: StyledWord[] = [];
        let lineWidth = 0;
        const spaceW = measurePdfTextWidth(fonts, ' ', size);
        const maxW = contentWidth - indent;

        const flushLine = () => {
          if (lineWords.length === 0) return;
          ensureSpace(lineHeight);
          let x = marginX + indent;
          for (const item of lineWords) {
            const drawnW = drawPdfUnicodeText(page, fonts, item.word, {
              x,
              y: cursorY - size,
              size,
              bold: item.bold,
              italic: item.italic,
              color: rgb(0.12, 0.16, 0.23),
            });
            x += drawnW + spaceW;
          }
          cursorY -= lineHeight;
          lineWords = [];
          lineWidth = 0;
        };

        for (const sw of styledWords) {
          const ww = measurePdfTextWidth(fonts, sw.word, size, {
            bold: sw.bold,
            italic: sw.italic,
          });
          const addW = lineWords.length === 0 ? ww : spaceW + ww;
          if (lineWidth + addW > maxW && lineWords.length > 0) {
            flushLine();
          }
          lineWords.push(sw);
          lineWidth += lineWords.length === 1 ? ww : spaceW + ww;
        }
        flushLine();
        cursorY -= 6;
      }
    } else if (block.type === 'table') {
      const colCount = Math.max(...block.rows.map((r) => r.length), 1);
      const colW = contentWidth / colCount;
      const cellPadX = 6;
      const cellPadY = 5;
      const cellFontSize = 9.5;
      const cellLineHeight = 13;

      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const row = block.rows[rIdx];
        const isHeaderRow = rIdx === 0 || row.some((c) => c.isHeader);

        const wrappedCells = Array.from({ length: colCount }, (_, cIdx) => {
          const cell = row[cIdx];
          return {
            bold: isHeaderRow,
            lines: wrapPdfUnicodeText(
              fonts,
              cell?.text ?? '',
              cellFontSize,
              Math.max(20, colW - cellPadX * 2),
              { bold: isHeaderRow, preserveBlankLines: false },
            ),
          };
        });

        const maxLines = Math.max(...wrappedCells.map((c) => c.lines.length), 1);
        const rowHeight = maxLines * cellLineHeight + cellPadY * 2;
        ensureSpace(rowHeight);

        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const cellX = marginX + cIdx * colW;
          const cellY = cursorY - rowHeight;

          if (isHeaderRow) {
            page.drawRectangle({
              x: cellX,
              y: cellY,
              width: colW,
              height: rowHeight,
              color: rgb(0.95, 0.96, 0.98),
            });
          }

          page.drawRectangle({
            x: cellX,
            y: cellY,
            width: colW,
            height: rowHeight,
            borderColor: rgb(0.8, 0.84, 0.88),
            borderWidth: 0.75,
          });

          const wc = wrappedCells[cIdx];
          let textY = cursorY - cellPadY - cellFontSize;
          for (const line of wc.lines) {
            drawPdfUnicodeText(page, fonts, line, {
              x: cellX + cellPadX,
              y: textY,
              size: cellFontSize,
              bold: wc.bold,
              color: rgb(0.12, 0.16, 0.23),
            });
            textY -= cellLineHeight;
          }
        }
        cursorY -= rowHeight;
      }
      cursorY -= 10;
    } else if (block.type === 'image') {
      try {
        const decoded = dataUriToBytes(block.dataUri);
        if (!decoded) {
          warnings.push(`Skipped unsupported image "${block.alt}".`);
          continue;
        }
        let embedded;
        if (decoded.mime === 'image/png') {
          embedded = await pdfDoc.embedPng(decoded.bytes);
        } else if (decoded.mime === 'image/jpeg' || decoded.mime === 'image/jpg') {
          embedded = await pdfDoc.embedJpg(decoded.bytes);
        } else {
          const pngBytes = await convertDataUriToPngBytes(block.dataUri);
          embedded = await pdfDoc.embedPng(pngBytes);
        }

        const maxImgW = contentWidth;
        const maxImgH = pageHeight - marginTop - marginBottom - 20;
        const scale = Math.min(1, maxImgW / embedded.width, maxImgH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;

        ensureSpace(drawH + 10);
        page.drawImage(embedded, {
          x: marginX,
          y: cursorY - drawH,
          width: drawW,
          height: drawH,
        });
        cursorY -= drawH + 10;
      } catch {
        warnings.push(`An embedded image ("${block.alt}") could not be embedded into the PDF.`);
      }
    }

    onProgress?.(20 + Math.round(((i + 1) / blocks.length) * 65));
  }

  // Bottom center page numbers
  const allPages = pdfDoc.getPages();
  for (let pIdx = 0; pIdx < allPages.length; pIdx++) {
    const label = `Page ${pIdx + 1} of ${allPages.length}`;
    const labelWidth = measurePdfTextWidth(fonts, label, 9);
    drawPdfUnicodeText(allPages[pIdx], fonts, label, {
      x: (pageWidth - labelWidth) / 2,
      y: 26,
      size: 9,
      color: rgb(0.45, 0.5, 0.58),
    });
  }

  for (const w of fonts.warnings) {
    warnings.push(w);
  }

  const outBytes = await pdfDoc.save();
  onProgress?.(100);

  const baseName = stripFileExtension(docx.file.name).trim() || 'document';
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${baseName}.pdf`,
    pageCount: allPages.length,
    warnings,
  };
}
