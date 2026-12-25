import { describe, expect, it } from 'vitest';
import {
  buildBackgroundRemovedFilename,
  computeModnetInputSize,
  hexToRgb,
} from './bgRemoverLogic';

describe('bgRemoverLogic', () => {
  it('computes multiples of 32 scaled to shortest edge 512 and capped at 768', () => {
    const landscape = computeModnetInputSize(1200, 800);
    expect(landscape.width % 32).toBe(0);
    expect(landscape.height % 32).toBe(0);
    expect(Math.max(landscape.width, landscape.height)).toBeLessThanOrEqual(768);

    const square = computeModnetInputSize(512, 512);
    expect(square).toEqual({ width: 512, height: 512 });

    const tall = computeModnetInputSize(600, 1800);
    expect(tall.width % 32).toBe(0);
    expect(tall.height % 32).toBe(0);
    expect(tall.height).toBeLessThanOrEqual(768);
  });

  it('parses hex colors accurately', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#2563eb')).toEqual({ r: 37, g: 99, b: 235 });
  });

  it('builds transparent PNG filenames cleanly', () => {
    expect(buildBackgroundRemovedFilename('product-shot.jpg')).toBe('product-shot-no-bg.png');
    expect(buildBackgroundRemovedFilename('avatar.webp')).toBe('avatar-no-bg.png');
  });
});
