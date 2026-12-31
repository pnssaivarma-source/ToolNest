import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  buildPageImageFilename,
  buildZipFilename,
  createImagesZip,
  getScaleForDpi,
  loadAndRenderPdfThumbnails,
  type ConvertedPdfPageImage,
} from './pdfToImageLogic';

describe('pdfToImageLogic', () => {
  it('builds zero-padded page image filenames and zip filenames', () => {
    expect(buildPageImageFilename('annual-report.pdf', 1, 12, 'image/png')).toBe(
      'annual-report-page-01.png',
    );
    expect(buildPageImageFilename('annual-report.pdf', 10, 12, 'image/jpeg')).toBe(
      'annual-report-page-10.jpg',
    );
    expect(buildPageImageFilename('notes.pdf', 3, 120, 'image/png')).toBe(
      'notes-page-003.png',
    );

    expect(buildZipFilename(['slides.pdf'])).toBe('slides-images.zip');
    expect(buildZipFilename(['a.pdf', 'b.pdf'])).toBe('toolspear-pdf-images.zip');
  });

  it('computes accurate render scales for DPI presets', () => {
    expect(getScaleForDpi('72')).toBe(1);
    expect(getScaleForDpi('108')).toBe(1.5);
    expect(getScaleForDpi('150')).toBeCloseTo(150 / 72, 5);
    expect(getScaleForDpi('300')).toBeCloseTo(300 / 72, 5);
  });

  it('packages converted images into a valid ZIP archive and deduplicates colliding names', async () => {
    const img1: ConvertedPdfPageImage = {
      id: '1',
      fileName: 'doc.pdf',
      pageNumber: 1,
      outputFilename: 'doc-page-01.png',
      blob: new Blob(['png-bytes-1'], { type: 'image/png' }),
      previewUrl: 'blob:1',
      width: 100,
      height: 100,
      format: 'image/png',
    };
    const img2: ConvertedPdfPageImage = {
      id: '2',
      fileName: 'doc.pdf',
      pageNumber: 1,
      outputFilename: 'doc-page-01.png',
      blob: new Blob(['png-bytes-2'], { type: 'image/png' }),
      previewUrl: 'blob:2',
      width: 100,
      height: 100,
      format: 'image/png',
    };

    const zipBlob = await createImagesZip([img1, img2]);
    const loaded = await JSZip.loadAsync(await readBlobAsArrayBuffer(zipBlob));
    const entryNames = Object.keys(loaded.files).sort();

    expect(entryNames).toEqual(['doc-page-01-2.png', 'doc-page-01.png']);
    expect(await loaded.file('doc-page-01.png')?.async('string')).toBe('png-bytes-1');
    expect(await loaded.file('doc-page-01-2.png')?.async('string')).toBe('png-bytes-2');
  });

  it('rejects empty and corrupted PDF files safely', async () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    const emptyRes = await loadAndRenderPdfThumbnails(emptyFile);
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toContain('empty');
    }

    const fakeFile = new File(['not a pdf'], 'corrupted.pdf', { type: 'application/pdf' });
    const fakeRes = await loadAndRenderPdfThumbnails(fakeFile);
    expect(fakeRes.ok).toBe(false);
    if (!fakeRes.ok) {
      expect(fakeRes.error).toContain('missing %PDF- signature');
    }
  });
});
