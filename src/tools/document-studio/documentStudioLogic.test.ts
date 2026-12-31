import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  analyzeDocumentStatistics,
  buildMeetingMinutesDocx,
  buildMeetingMinutesPdf,
  computeDocumentDiff,
  formatMeetingMinutesMarkdown,
  generateCertificatePdf,
  validateCertificateData,
} from './documentStudioLogic';

describe('documentStudioLogic', () => {
  it('validates and builds a landscape A4 PDF certificate', async () => {
    const invalidErr = validateCertificateData({
      recipientName: '',
      achievementTitle: 'Course',
      subtitle: '',
      issuerOrganization: 'Org',
      issueDate: '2026',
      signatoryName: 'Alice',
      signatoryRole: 'Dean',
      certificateId: '1',
      accentHex: '#2563eb',
      template: 'classic',
    });
    expect(invalidErr).toBe('Recipient Name is required.');

    const pdfBytes = await generateCertificatePdf({
      recipientName: 'Jordan Smith',
      achievementTitle: 'TypeScript Architecture',
      subtitle: 'With distinction',
      issuerOrganization: 'ToolSpear',
      issueDate: '2026-12-06',
      signatoryName: 'Ada Lovelace',
      signatoryRole: 'Director',
      certificateId: 'CERT-101',
      accentHex: '#2563eb',
      template: 'classic',
    });
    const parsed = await PDFDocument.load(pdfBytes);
    expect(parsed.getPageCount()).toBe(1);
    expect(parsed.getPage(0).getWidth()).toBeGreaterThan(parsed.getPage(0).getHeight());
  });

  it('computes accurate LCS line diff counts and similarity', () => {
    const diff = computeDocumentDiff('alpha\nbeta\ngamma', 'alpha\nbeta-edited\ngamma\ndelta');
    expect(diff.unchangedCount).toBe(2);
    expect(diff.removedCount).toBe(1);
    expect(diff.addedCount).toBe(2);
    expect(diff.similarityPercent).toBe(40);
  });

  it('handles large documents with prefix/suffix trimming and bounded fallback without OOM', () => {
    const prefix = Array.from({ length: 12000 }, (_, i) => `common-top-${i}`).join('\n');
    const suffix = Array.from({ length: 12000 }, (_, i) => `common-bot-${i}`).join('\n');
    const largeSameEnds = computeDocumentDiff(
      `${prefix}\nold-line\n${suffix}`,
      `${prefix}\nnew-line\n${suffix}`,
    );
    expect(largeSameEnds.unchangedCount).toBe(24000);
    expect(largeSameEnds.removedCount).toBe(1);
    expect(largeSameEnds.addedCount).toBe(1);

    // Exceeds MAX_DIFF_DP_CELLS (2,500,000) -> exercises O(N+M) bounded lookahead fallback
    const hugeA = Array.from({ length: 2200 }, (_, i) => `left-${i}`).join('\n');
    const hugeB = Array.from({ length: 2200 }, (_, i) => (i === 500 ? 'left-500' : `right-${i}`)).join('\n');
    const largeFallback = computeDocumentDiff(hugeA, hugeB);
    expect(largeFallback.entries.length).toBeGreaterThan(2200);
    expect(largeFallback.addedCount).toBeGreaterThan(0);
    expect(largeFallback.removedCount).toBeGreaterThan(0);
  });

  it('generates meeting minutes in Markdown, DOCX, and PDF', async () => {
    const meeting = {
      title: 'Architecture Review',
      dateTime: '2026-12-06',
      location: 'Room 4',
      facilitator: 'Alex',
      attendeesRaw: 'Alex, Maya',
      agendaNotes: 'Reviewed Studio restructuring plan.',
      decisionsRaw: 'Ship unified Image and PDF Studios.',
      actionItems: [{ id: '1', task: 'Run E2E', owner: 'Maya', dueDate: '2026-12-07' }],
    };

    const md = formatMeetingMinutesMarkdown(meeting);
    expect(md).toContain('# Architecture Review');
    expect(md).toContain('| Run E2E | Maya | 2026-12-07 |');

    const docxBlob = await buildMeetingMinutesDocx(meeting);
    const zip = await JSZip.loadAsync(await readBlobAsArrayBuffer(docxBlob));
    expect(zip.file('word/document.xml')).toBeTruthy();

    const pdfBytes = await buildMeetingMinutesPdf(meeting);
    const parsed = await PDFDocument.load(pdfBytes);
    expect(parsed.getPageCount()).toBe(1);
  });

  it('analyzes word count, reading time, readability score, and top keywords', () => {
    const report = analyzeDocumentStatistics(
      'ToolSpear helps engineers convert documents quickly. Fast tools save engineers hours every week.',
    );
    expect(report.words).toBe(13);
    expect(report.sentences).toBe(2);
    expect(report.paragraphs).toBe(1);
    expect(report.fleschReadingEase).not.toBeNull();
    expect(report.topKeywords[0]).toEqual({ word: 'engineers', count: 2 });
  });
});
