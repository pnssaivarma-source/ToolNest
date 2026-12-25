import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readBlobAsArrayBuffer } from '../../utils/fileValidation';
import {
  applyScanEnhancement,
  computeInverseHomography,
  computePolygonArea,
  DEFAULT_FULL_QUAD,
  exportScannedPagesToPdf,
  isConvexQuad,
  type ScannedPageState,
} from './scannerLogic';

describe('scannerLogic', () => {
  it('validates polygon convexity and computes quad area accurately', () => {
    expect(isConvexQuad(DEFAULT_FULL_QUAD)).toBe(true);
    expect(computePolygonArea(DEFAULT_FULL_QUAD)).toBeCloseTo(0.92 * 0.92, 5);

    const bowtie: typeof DEFAULT_FULL_QUAD = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    expect(isConvexQuad(bowtie)).toBe(false);
  });

  it('solves inverse homography accurately for skewed quads', () => {
    const srcQuad: typeof DEFAULT_FULL_QUAD = [
      { x: 20, y: 10 },
      { x: 180, y: 25 },
      { x: 190, y: 280 },
      { x: 10, y: 260 },
    ];
    const H = computeInverseHomography(160, 250, srcQuad);
    expect(H).not.toBeNull();
    if (!H) return;

    const mapPoint = (dx: number, dy: number) => {
      const denom = H[6] * dx + H[7] * dy + H[8];
      return {
        x: (H[0] * dx + H[1] * dy + H[2]) / denom,
        y: (H[3] * dx + H[4] * dy + H[5]) / denom,
      };
    };

    expect(mapPoint(0, 0).x).toBeCloseTo(20, 3);
    expect(mapPoint(0, 0).y).toBeCloseTo(10, 3);
    expect(mapPoint(160, 250).x).toBeCloseTo(190, 3);
    expect(mapPoint(160, 250).y).toBeCloseTo(280, 3);
  });

  it('enhances contrast and produces crisp B&W output pixels', () => {
    const w = 10;
    const h = 10;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      const v = i < 50 ? 90 : 170;
      buf[p] = v;
      buf[p + 1] = v;
      buf[p + 2] = v;
      buf[p + 3] = 255;
    }

    const fakeImgData = { width: w, height: h, data: buf } as unknown as ImageData;
    applyScanEnhancement(fakeImgData, 'enhanced');
    expect(fakeImgData.data[0]).toBe(0);
    expect(fakeImgData.data[99 * 4]).toBe(255);
  });

  it('exports scanned pages to a valid multi-page PDF', async () => {
    const tinyJpg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
      0x00, 0x03, 0x02, 0x02, 0x03, 0x02, 0x02, 0x03, 0x03, 0x03, 0x03, 0x04,
      0x03, 0x03, 0x04, 0x05, 0x08, 0x05, 0x05, 0x04, 0x04, 0x05, 0x0a, 0x07,
      0x07, 0x06, 0x08, 0x0c, 0x0a, 0x0c, 0x0c, 0x0b, 0x0a, 0x0b, 0x0b, 0x0d,
      0x0e, 0x12, 0x10, 0x0d, 0x0e, 0x11, 0x0e, 0x0b, 0x0b, 0x10, 0x16, 0x10,
      0x11, 0x13, 0x14, 0x15, 0x15, 0x15, 0x0c, 0x0f, 0x17, 0x18, 0x16, 0x14,
      0x18, 0x12, 0x14, 0x15, 0x14, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
      0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
      0xd2, 0xcf, 0x20, 0xff, 0xd9,
    ]);
    const jpgBlob = new Blob([tinyJpg], { type: 'image/jpeg' });
    const makePage = (id: string, name: string): ScannedPageState => ({
      id,
      fileName: name,
      sourceUrl: 'blob:src',
      originalWidth: 100,
      originalHeight: 150,
      rotation: 0,
      quad: DEFAULT_FULL_QUAD,
      autoDetected: false,
      enhancement: 'enhanced',
      processedPreviewUrl: 'blob:out',
      processedWidth: 100,
      processedHeight: 150,
      processedBlob: jpgBlob,
    });

    const exported = await exportScannedPagesToPdf([
      makePage('1', 'page1.jpg'),
      makePage('2', 'page2.jpg'),
    ]);
    expect(exported.filename).toBe('page1-scanned.pdf');
    expect(exported.pageCount).toBe(2);

    const parsed = await PDFDocument.load(await readBlobAsArrayBuffer(exported.blob));
    expect(parsed.getPageCount()).toBe(2);
  });
});
