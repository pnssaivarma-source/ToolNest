import { describe, expect, it } from 'vitest';
import {
  extractDominantPalette,
  formatPaletteAsCss,
  validateHeicFile,
} from './imageStudioLogic';
import {
  computePrintDimensions,
  inspectImageMetadata,
  rewriteImageDpiBytes,
} from './metadataDpiLogic';

function buildMinimalPngBytes(): Uint8Array {
  // Minimal valid 1x1 PNG with IHDR + IEND
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, // IHDR (len 13)
    0x00, 0x00, 0x03, 0x20, // width = 800
    0x00, 0x00, 0x02, 0x58, // height = 600
    0x08, 0x06, 0x00, 0x00, 0x00, // 8-bit RGBA
    0x00, 0x00, 0x00, 0x00, // dummy CRC for test
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, // IEND
    0xae, 0x42, 0x60, 0x82,
  ]);
}

function buildMinimalJpegBytes(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x10, // APP0 JFIF len 16
    0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
    0x01, 0x00, 0x60, 0x00, 0x60, // 96 x 96 DPI
    0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08, // SOF0 len 11 (8 bytes follow marker+len: prec(1)+h(2)+w(2)+nComp(1)+comp(3))
    0x01, 0x90, // height = 400
    0x02, 0x58, // width = 600
    0x01, // 1 component
    0x01, 0x11, 0x00,
    0xff, 0xd9, // EOI
  ]);
}

describe('imageStudioLogic & metadataDpiLogic', () => {
  it('inspects PNG dimensions and embeds/rewrites lossless DPI pHYs chunks', async () => {
    const rawPng = buildMinimalPngBytes();
    const updated = rewriteImageDpiBytes(rawPng, 'PNG', 300);
    const file = new File([updated], 'sample.png', { type: 'image/png' });
    const report = await inspectImageMetadata(file);

    expect(report.containerFormat).toBe('PNG');
    expect(report.width).toBe(800);
    expect(report.height).toBe(600);
    expect(report.hasAlpha).toBe(true);
    expect(report.dpiX).toBe(300);
    expect(report.dpiY).toBe(300);
    expect(report.dpiSource).toBe('PNG pHYs chunk');
  });

  it('inspects JPEG JFIF DPI and rewrites target DPI cleanly', async () => {
    const rawJpg = buildMinimalJpegBytes();
    const file1 = new File([rawJpg], 'photo.jpg', { type: 'image/jpeg' });
    const rep1 = await inspectImageMetadata(file1);
    expect(rep1.containerFormat).toBe('JPEG');
    expect(rep1.width).toBe(600);
    expect(rep1.height).toBe(400);
    expect(rep1.dpiX).toBe(96);

    const updatedJpg = rewriteImageDpiBytes(rawJpg, 'JPEG', 300);
    const rep2 = await inspectImageMetadata(
      new File([updatedJpg], 'photo-300.jpg', { type: 'image/jpeg' }),
    );
    expect(rep2.dpiX).toBe(300);
    expect(rep2.dpiSource).toBe('JPEG JFIF APP0');
  });

  it('updates EXIF IFD0 DPI tags in-place on JPEGs and enforces the 25 MB metadata size limit', async () => {
    // JPEG with APP1 Exif (little-endian TIFF: XRes=72/1, YRes=72/1, ResolutionUnit=2)
    const exifJpeg = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x42, // APP1 len 66 (2 + 6 Exif\0\0 + 58 TIFF)
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
      // TIFF header (offset 0)
      0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // II*42, IFD0 @ 8
      0x03, 0x00, // 3 IFD0 entries (2 + 36 + 4 = 42 bytes -> rational values start @ 50? Let's place @ 50? Wait: 8 + 42 = 50; + 16 = 66!)
      // Entry 0: XResolution (0x011a), RATIONAL (5), count 1, offset 50 (0x32)
      0x1a, 0x01, 0x05, 0x00, 0x01, 0x00, 0x00, 0x00, 0x32, 0x00, 0x00, 0x00,
      // Entry 1: YResolution (0x011b), RATIONAL (5), count 1, offset 58 (0x3a)
      0x1b, 0x01, 0x05, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3a, 0x00, 0x00, 0x00,
      // Entry 2: ResolutionUnit (0x0128), SHORT (3), count 1, value 2
      0x28, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, // Next IFD = 0 (offset 46..49)
      // XRes = 72 / 1 (offset 50..57)
      0x48, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00,
      // YRes = 72 / 1 (offset 58..65) -> TIFF len 66 -> APP1 len = 2 + 6 + 66 = 74 (0x4a)
      0x48, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x10, 0x01, 0x01, 0x11, 0x00,
      0xff, 0xd9,
    ]);
    // Set exact APP1 length = 74 (0x004a)
    exifJpeg[4] = 0x00;
    exifJpeg[5] = 0x4a;

    const before = await inspectImageMetadata(
      new File([exifJpeg], 'exif72.jpg', { type: 'image/jpeg' }),
    );
    expect(before.dpiX).toBe(72);
    expect(before.dpiSource).toBe('JPEG EXIF IFD0');

    const rewritten = rewriteImageDpiBytes(exifJpeg, 'JPEG', 300);
    const after = await inspectImageMetadata(
      new File([rewritten], 'exif300.jpg', { type: 'image/jpeg' }),
    );
    expect(after.dpiX).toBe(300);
    expect(after.dpiY).toBe(300);
    expect(after.dpiSource).toBe('JPEG EXIF IFD0');

    const oversized = {
      name: 'huge.jpg',
      size: 26 * 1024 * 1024,
    } as File;
    await expect(inspectImageMetadata(oversized)).rejects.toThrow('exceeds the 25 MB');
  });

  it('computes accurate physical print dimensions', () => {
    const dims = computePrintDimensions(3000, 2400, 300);
    expect(dims.widthInches).toBe(10);
    expect(dims.heightInches).toBe(8);
    expect(dims.megapixels).toBe(7.2);
  });

  it('extracts dominant colors sorted by area coverage via median-cut quantization', () => {
    // 60 red pixels + 40 blue pixels
    const rgba = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 60; i++) {
      rgba[i * 4] = 220;
      rgba[i * 4 + 1] = 20;
      rgba[i * 4 + 2] = 20;
      rgba[i * 4 + 3] = 255;
    }
    for (let i = 60; i < 100; i++) {
      rgba[i * 4] = 20;
      rgba[i * 4 + 1] = 60;
      rgba[i * 4 + 2] = 230;
      rgba[i * 4 + 3] = 255;
    }

    const palette = extractDominantPalette(rgba, 4);
    expect(palette.length).toBeGreaterThanOrEqual(2);
    expect(palette[0].hex).toBe('#DC1414');
    expect(palette[0].percentage).toBe(60);
    expect(palette[1].hex).toBe('#143CE6');
    expect(formatPaletteAsCss(palette)).toContain('--palette-color-1: #DC1414;');
  });

  it('validates authentic HEIC ftyp headers and rejects spoofed files', async () => {
    const validHeic = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x68, 0x65, 0x69, 0x63, // heic
      0x00, 0x00, 0x00, 0x00,
    ]);
    const okRes = await validateHeicFile(new File([validHeic], 'iphone.heic', { type: 'image/heic' }));
    expect(okRes.ok).toBe(true);

    const fakeHeic = new File([new TextEncoder().encode('not heic data')], 'fake.heic');
    const errRes = await validateHeicFile(fakeHeic);
    expect(errRes.ok).toBe(false);
  });
});
