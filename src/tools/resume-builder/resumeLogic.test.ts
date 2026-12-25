import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  buildResumeFilename,
  createEmptyResumeData,
  createSampleResumeData,
  DEFAULT_SECTION_ORDER,
  exportResumeToPdf,
  validateResumeData,
} from './resumeLogic';

describe('resumeLogic', () => {
  it('validates required fullName and email fields', () => {
    const empty = createEmptyResumeData();
    expect(validateResumeData(empty).ok).toBe(false);

    empty.fullName = 'Alex Doe';
    expect(validateResumeData(empty).ok).toBe(false);

    empty.email = 'not-an-email';
    expect(validateResumeData(empty).ok).toBe(false);

    empty.email = 'alex@example.com';
    expect(validateResumeData(empty).ok).toBe(true);
    expect(buildResumeFilename('Alex Doe')).toBe('alex-doe-resume.pdf');
  });

  it('exports single-page and multi-page ATS resumes cleanly via pdf-lib', async () => {
    const sample = createSampleResumeData();
    const single = await exportResumeToPdf(sample, DEFAULT_SECTION_ORDER, 'classic-ats');
    expect(single.pageCount).toBe(1);

    // Add long multi-entry experience to verify clean multi-page pagination
    const longExp = Array.from({ length: 12 }, (_, idx) => ({
      id: `e-${idx}`,
      company: `Enterprise Corp ${idx + 1}`,
      role: 'Staff Engineer',
      location: 'Remote',
      dates: '2020 - 2026',
      description:
        'Delivered mission-critical distributed data pipelines, mentored 12 engineers, automated end-to-end verification suites, and maintained 99.99% uptime across global regions.',
    }));
    const multi = await exportResumeToPdf(
      { ...sample, experience: longExp },
      DEFAULT_SECTION_ORDER,
      'modern-accent',
    );
    expect(multi.pageCount).toBeGreaterThanOrEqual(2);

    const parsed = await PDFDocument.load(await readBlobAsArrayBuffer(multi.blob));
    expect(parsed.getPageCount()).toBe(multi.pageCount);
  });
});
