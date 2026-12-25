import JSZip from 'jszip';
import mammoth from 'mammoth';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  buildWordOutputFilename,
  extractStructuredBlocksFromPages,
  generateDocxFromExtraction,
} from './pdfToWordLogic';

describe('pdfToWordLogic', () => {
  it('detects scanned/empty PDFs when embedded text is missing', () => {
    const res = extractStructuredBlocksFromPages([[], [{ str: '  ', x: 0, y: 0, width: 0, height: 12 }]]);
    expect(res.isLikelyScanned).toBe(true);
    expect(res.blocks).toEqual([]);
  });

  it('extracts headings, paragraphs, tables, and page breaks accurately', () => {
    const page1 = [
      { str: 'Quarterly Report', x: 50, y: 760, width: 140, height: 20 },
      { str: 'This is the opening', x: 50, y: 720, width: 120, height: 11 },
      { str: 'summary paragraph.', x: 175, y: 720, width: 100, height: 11 },
      { str: 'It spans two lines.', x: 50, y: 705, width: 110, height: 11 },
      { str: 'Item', x: 50, y: 660, width: 30, height: 11 },
      { str: 'Amount', x: 250, y: 660, width: 45, height: 11 },
      { str: 'Hosting', x: 50, y: 642, width: 45, height: 11 },
      { str: '$120', x: 250, y: 642, width: 30, height: 11 },
    ];
    const page2 = [
      { str: 'Next Section', x: 50, y: 760, width: 110, height: 16 },
      { str: 'Second page content.', x: 50, y: 725, width: 120, height: 11 },
    ];

    const res = extractStructuredBlocksFromPages([page1, page2]);
    expect(res.isLikelyScanned).toBe(false);
    expect(res.hasTables).toBe(true);
    expect(res.blocks[0]).toEqual({ type: 'heading', level: 1, text: 'Quarterly Report' });
    expect(res.blocks[1]).toEqual({
      type: 'paragraph',
      text: 'This is the opening summary paragraph. It spans two lines.',
    });
    expect(res.blocks[2]).toEqual({
      type: 'table',
      rows: [
        ['Item', 'Amount'],
        ['Hosting', '$120'],
      ],
    });
    expect(res.blocks[3]).toEqual({ type: 'pageBreak' });
    expect(res.blocks[4]).toEqual({ type: 'heading', level: 1, text: 'Next Section' });
  });

  it('builds a genuine DOCX file readable by JSZip and mammoth', async () => {
    expect(buildWordOutputFilename('report.pdf')).toBe('report.docx');
    const generated = await generateDocxFromExtraction(
      [
        { type: 'heading', level: 1, text: 'Project Plan' },
        { type: 'paragraph', text: 'Deliverables for Q4.' },
        {
          type: 'table',
          rows: [
            ['Task', 'Owner'],
            ['Testing', 'QA'],
          ],
        },
      ],
      'project-plan.pdf',
    );
    expect(generated.filename).toBe('project-plan.docx');

    const buffer = await readBlobAsArrayBuffer(generated.blob);
    const zip = await JSZip.loadAsync(buffer);
    expect(zip.file('word/document.xml')).toBeTruthy();

    const parsed = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    expect(parsed.value).toContain('Project Plan');
    expect(parsed.value).toContain('Deliverables for Q4.');
    expect(parsed.value).toContain('Testing');
  });
});
