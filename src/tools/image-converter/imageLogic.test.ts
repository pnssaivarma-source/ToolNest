import { describe, expect, it } from 'vitest';
import {
  buildConvertedImageFilename,
  calculateSizeDeltaPercent,
  computeTargetDimensions,
  validateImageFile,
} from './imageLogic';

describe('validateImageFile', () => {
  it('accepts valid PNG magic bytes regardless of browser MIME quirk', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const file = new File([pngBytes], 'sample.png', { type: 'image/png' });
    const res = await validateImageFile(file);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.info.detectedFormat).toBe('image/png');
    }
  });

  it('rejects empty files and spoofed text files renamed to .png', async () => {
    const empty = new File([], 'empty.png', { type: 'image/png' });
    expect(await validateImageFile(empty)).toEqual({
      ok: false,
      error: 'Selected image file is empty (0 bytes).',
    });

    const spoofed = new File(['hello world'], 'spoof.png', { type: 'image/png' });
    const spoofRes = await validateImageFile(spoofed);
    expect(spoofRes.ok).toBe(false);
    if (!spoofRes.ok) {
      expect(spoofRes.error).toContain('Unsupported or corrupted image file');
    }
  });
});

describe('computeTargetDimensions', () => {
  it('maintains aspect ratio when one dimension is specified and rejects invalid sizes', () => {
    expect(
      computeTargetDimensions({
        originalWidth: 800,
        originalHeight: 400,
        targetWidthRaw: '400',
        targetHeightRaw: '',
        keepAspectRatio: true,
      }),
    ).toEqual({ ok: true, width: 400, height: 200 });

    expect(
      computeTargetDimensions({
        originalWidth: 800,
        originalHeight: 400,
        targetWidthRaw: '-10',
        targetHeightRaw: '200',
        keepAspectRatio: false,
      }),
    ).toEqual({ ok: false, error: 'Target width cannot be negative.' });

    expect(
      computeTargetDimensions({
        originalWidth: 800,
        originalHeight: 400,
        targetWidthRaw: '100.5',
        targetHeightRaw: '200',
        keepAspectRatio: false,
      }),
    ).toEqual({ ok: false, error: 'Target width must be a whole number of pixels.' });
  });
});

describe('filename and size helpers', () => {
  it('builds valid extensions and computes size savings accurately', () => {
    expect(buildConvertedImageFilename('photo.png', 'image/jpeg')).toBe('photo-converted.jpg');
    expect(buildConvertedImageFilename('photo.jpeg', 'image/webp')).toBe('photo-converted.webp');
    expect(calculateSizeDeltaPercent(1000, 400)).toBe(60);
  });
});
