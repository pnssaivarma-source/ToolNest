import { afterEach, describe, expect, it } from 'vitest';
import {
  assertSafeCanvasDimensions,
  detectImageSignature,
  formatFileSize,
  getSafeCanvasLimits,
  isAppleMobileOrSafari,
  releaseCanvasMemory,
  stripFileExtension,
} from './fileValidation';

describe('detectImageSignature', () => {
  it('identifies PNG, JPEG, and WebP headers accurately', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectImageSignature(png)).toBe('image/png');

    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(detectImageSignature(jpeg)).toBe('image/jpeg');

    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    expect(detectImageSignature(webp)).toBe('image/webp');
  });

  it('returns null for spoofed or corrupted headers', () => {
    const textBytes = new TextEncoder().encode('Not an image');
    expect(detectImageSignature(textBytes)).toBeNull();
    expect(detectImageSignature(new Uint8Array([]))).toBeNull();
  });
});

describe('file helpers', () => {
  it('formats byte sizes and strips extensions cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(stripFileExtension('photo.vacation.png')).toBe('photo.vacation');
    expect(stripFileExtension('.hidden')).toBe('.hidden');
  });
});

describe('canvas memory and platform limits', () => {
  const originalUa = navigator.userAgent;

  afterEach(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: originalUa,
      configurable: true,
    });
  });

  it('applies stricter 16.7 MP / 4096 px canvas limits on iOS Safari WebKit', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      configurable: true,
    });
    expect(isAppleMobileOrSafari()).toBe(true);
    expect(getSafeCanvasLimits()).toEqual({
      maxEdge: 4096,
      maxPixels: 16_777_216,
      isIosWebKit: true,
    });
    expect(() => assertSafeCanvasDimensions(4500, 1000, 'Test')).toThrow(/4096 px/);
  });

  it('releases backing store memory cleanly via releaseCanvasMemory', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    releaseCanvasMemory(canvas);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });
});
