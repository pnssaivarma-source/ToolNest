import { describe, expect, it } from 'vitest';
import {
  buildCroppedFilename,
  clampCropRect,
  computeCenteredCropForAspect,
  getOrientedDimensions,
  moveCropRect,
  resizeCropRect,
  rotateTransform,
} from './cropLogic';

describe('cropLogic', () => {
  it('computes oriented dimensions across rotations', () => {
    expect(getOrientedDimensions(800, 600, 0)).toEqual({ width: 800, height: 600 });
    expect(getOrientedDimensions(800, 600, 90)).toEqual({ width: 600, height: 800 });
    expect(getOrientedDimensions(800, 600, 180)).toEqual({ width: 800, height: 600 });
    expect(getOrientedDimensions(800, 600, 270)).toEqual({ width: 600, height: 800 });
    expect(rotateTransform(0, -90)).toBe(270);
    expect(rotateTransform(270, 90)).toBe(0);
  });

  it('computes centered crop rects for preset aspect ratios', () => {
    expect(computeCenteredCropForAspect(800, 600, null)).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    });

    expect(computeCenteredCropForAspect(800, 600, 1)).toEqual({
      x: 100,
      y: 0,
      width: 600,
      height: 600,
    });

    const sixteenNine = computeCenteredCropForAspect(800, 600, 16 / 9);
    expect(sixteenNine.width).toBe(800);
    expect(sixteenNine.height).toBe(450);
    expect(sixteenNine.x).toBe(0);
    expect(sixteenNine.y).toBe(75);
  });

  it('clamps and moves crop rectangles within image boundaries', () => {
    const moved = moveCropRect({ x: 50, y: 50, width: 200, height: 150 }, 900, 900, 800, 600);
    expect(moved).toEqual({ x: 600, y: 450, width: 200, height: 150 });

    const clamped = clampCropRect({ x: -20, y: -10, width: 1000, height: 700 }, 800, 600);
    expect(clamped).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });

  it('resizes crop selection cleanly with free and locked aspect ratios', () => {
    const freeResized = resizeCropRect(
      { x: 100, y: 100, width: 200, height: 200 },
      'se',
      50,
      -30,
      800,
      600,
      null,
    );
    expect(freeResized).toEqual({ x: 100, y: 100, width: 250, height: 170 });

    const locked1to1 = resizeCropRect(
      { x: 100, y: 100, width: 200, height: 200 },
      'se',
      100,
      20,
      800,
      600,
      1,
    );
    expect(locked1to1.width).toBe(300);
    expect(locked1to1.height).toBe(300);
  });

  it('builds cropped output filenames correctly', () => {
    expect(buildCroppedFilename('avatar.webp', 'image/png')).toBe('avatar-cropped.png');
    expect(buildCroppedFilename('photo.png', 'image/jpeg')).toBe('photo-cropped.jpg');
  });
});
