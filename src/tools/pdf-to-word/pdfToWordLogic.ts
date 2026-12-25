import { buildDocxBlobFromBlocks, type DocxBlock } from '../../utils/docxExport';
import { stripFileExtension } from '../../utils/fileValidation';
import { openPdfDocument, type OpenedPdfDocument } from '../../utils/pdfRenderer';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';

export interface PdfPositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TextLine {
  y: number;
  fontSize: number;
  segments: { x: number; endX: number; text: string }[];
  fullText: string;
}

export interface PdfToWordExtraction {
  blocks: DocxBlock[];
  pageCount: number;
  wordCount: number;
  isLikelyScanned: boolean;
  hasTables: boolean;
}

function median(values: number[]): number {
  if (values.length === 0) return 12;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function extractStructuredBlocksFromPages(
  pagesItems: PdfPositionedTextItem[][],
): { blocks: DocxBlock[]; isLikelyScanned: boolean; hasTables: boolean } {
  const allHeights: number[] = [];
  let totalCharCount = 0;

  for (const pageItems of pagesItems) {
    for (const item of pageItems) {
      const trimmed = item.str.trim();
      if (trimmed.length > 0) {
        totalCharCount += trimmed.length;
        if (item.height > 0) {
          allHeights.push(item.height);
        }
      }
    }
  }

  if (totalCharCount < 10) {
    return {
      blocks: [],
      isLikelyScanned: true,
      hasTables: false,
    };
  }

  const baseFontSize = Math.max(8, median(allHeights));
  const blocks: DocxBlock[] = [];
  let hasTables = false;

  for (let pageIdx = 0; pageIdx < pagesItems.length; pageIdx++) {
    if (pageIdx > 0 && blocks.length > 0) {
      blocks.push({ type: 'pageBreak' });
    }

    const items = pagesItems[pageIdx]
      .filter((it) => it.str.trim().length > 0)
      .sort((a, b) => {
        const yDiff = b.y - a.y;
        if (Math.abs(yDiff) > Math.max(2.5, baseFontSize * 0.45)) {
          return yDiff;
        }
        return a.x - b.x;
      });

    if (items.length === 0) {
      continue;
    }

    // Group items into visual lines
    const lines: TextLine[] = [];
    for (const item of items) {
      const itemH = item.height > 0 ? item.height : baseFontSize;
      const prevLine = lines[lines.length - 1];
      if (prevLine && Math.abs(prevLine.y - item.y) <= Math.max(2.5, itemH * 0.45)) {
        const lastSeg = prevLine.segments[prevLine.segments.length - 1];
        const gap = item.x - lastSeg.endX;
        const colThreshold = Math.max(22, baseFontSize * 2.2);

        if (gap > colThreshold) {
          prevLine.segments.push({
            x: item.x,
            endX: item.x + Math.max(item.width, item.str.length * itemH * 0.45),
            text: item.str.trim(),
          });
        } else {
          const needsSpace = gap > Math.max(1.5, itemH * 0.15) && !lastSeg.text.endsWith(' ');
          lastSeg.text += (needsSpace ? ' ' : '') + item.str.trim();
          lastSeg.endX = Math.max(
            lastSeg.endX,
            item.x + Math.max(item.width, item.str.length * itemH * 0.45),
          );
        }
        prevLine.fontSize = Math.max(prevLine.fontSize, itemH);
        prevLine.fullText = prevLine.segments.map((s) => s.text).join(' ').trim();
      } else {
        const estWidth = Math.max(item.width, item.str.length * itemH * 0.45);
        lines.push({
          y: item.y,
          fontSize: itemH,
          segments: [
            {
              x: item.x,
              endX: item.x + estWidth,
              text: item.str.trim(),
            },
          ],
          fullText: item.str.trim(),
        });
      }
    }

    // Convert lines into headings, tables, and paragraphs
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      // Detect consecutive multi-column table rows
      if (line.segments.length >= 2) {
        const colCount = line.segments.length;
        const tableRows: string[][] = [line.segments.map((s) => s.text)];
        let j = i + 1;
        while (j < lines.length && lines[j].segments.length === colCount) {
          tableRows.push(lines[j].segments.map((s) => s.text));
          j++;
        }

        if (tableRows.length >= 2) {
          hasTables = true;
          blocks.push({ type: 'table', rows: tableRows });
          i = j;
          continue;
        }
      }

      // Detect heading by font size ratio
      if (line.fontSize >= baseFontSize * 1.4 && line.fullText.length <= 140) {
        blocks.push({ type: 'heading', level: 1, text: line.fullText });
        i++;
        continue;
      }
      if (line.fontSize >= baseFontSize * 1.18 && line.fullText.length <= 140) {
        blocks.push({ type: 'heading', level: 2, text: line.fullText });
        i++;
        continue;
      }

      // Group normal lines into paragraphs by vertical spacing
      const paraLines: string[] = [line.fullText];
      let j = i + 1;
      while (j < lines.length) {
        const prev = lines[j - 1];
        const curr = lines[j];
        if (
          curr.segments.length >= 2 &&
          j + 1 < lines.length &&
          lines[j + 1].segments.length === curr.segments.length
        ) {
          break;
        }
        if (curr.fontSize >= baseFontSize * 1.18 && curr.fullText.length <= 140) {
          break;
        }
        const yGap = prev.y - curr.y;
        const maxSameParaGap = Math.max(prev.fontSize, curr.fontSize) * 1.65;
        if (yGap > maxSameParaGap) {
          break;
        }
        paraLines.push(curr.fullText);
        j++;
      }

      blocks.push({
        type: 'paragraph',
        text: paraLines.join(' ').replace(/\s+/g, ' ').trim(),
      });
      i = j;
    }
  }

  return {
    blocks,
    isLikelyScanned: false,
    hasTables,
  };
}

export function countWordsInBlocks(blocks: DocxBlock[]): number {
  let count = 0;
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'paragraph') {
      const tokens = b.text.trim().split(/\s+/).filter(Boolean);
      count += tokens.length;
    } else if (b.type === 'table') {
      for (const row of b.rows) {
        for (const cell of row) {
          count += cell.trim().split(/\s+/).filter(Boolean).length;
        }
      }
    }
  }
  return count;
}

export async function extractPdfToWordStructure(
  pdf: LoadedPdfFile,
  onProgress?: (percent: number) => void,
): Promise<PdfToWordExtraction> {
  let opened: OpenedPdfDocument | null = null;
  try {
    opened = await openPdfDocument(pdf.bytes);
    const total = opened.doc.numPages;
    const pagesItems: PdfPositionedTextItem[][] = [];

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const page = await opened.doc.getPage(pageNum);
      try {
        const content = await page.getTextContent();
        const items: PdfPositionedTextItem[] = [];
        for (const raw of content.items) {
          if ('str' in raw && typeof raw.str === 'string') {
            const transform = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
            items.push({
              str: raw.str,
              x: Number(transform[4] ?? 0),
              y: Number(transform[5] ?? 0),
              width: Number(raw.width ?? 0),
              height: Number(raw.height ?? Math.abs(Number(transform[3] ?? 12))),
            });
          }
        }
        pagesItems.push(items);
      } finally {
        page.cleanup();
      }
      onProgress?.(Math.round((pageNum / Math.max(1, total)) * 90));
    }

    const structured = extractStructuredBlocksFromPages(pagesItems);
    onProgress?.(100);

    return {
      blocks: structured.blocks,
      pageCount: total,
      wordCount: countWordsInBlocks(structured.blocks),
      isLikelyScanned: structured.isLikelyScanned,
      hasTables: structured.hasTables,
    };
  } finally {
    if (opened) {
      await opened.destroy();
    }
  }
}

export function buildWordOutputFilename(pdfName: string): string {
  const base = stripFileExtension(pdfName).trim() || 'document';
  return `${base}.docx`;
}

export async function generateDocxFromExtraction(
  blocks: DocxBlock[],
  sourcePdfName: string,
): Promise<{ blob: Blob; filename: string }> {
  const blob = await buildDocxBlobFromBlocks(
    blocks,
    stripFileExtension(sourcePdfName) || 'Converted Document',
  );
  return {
    blob,
    filename: buildWordOutputFilename(sourcePdfName),
  };
}
