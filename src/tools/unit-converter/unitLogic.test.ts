import { describe, expect, it } from 'vitest';
import { convertUnits } from './unitLogic';

describe('convertUnits', () => {
  it('converts length units using exact international factors', () => {
    const miToKm = convertUnits('length', '1', 'mi', 'km');
    expect(miToKm.ok).toBe(true);
    if (miToKm.ok) {
      expect(miToKm.numericValue).toBe(1.609344);
      expect(miToKm.formattedWithUnit).toBe('1.609344 km');
    }

    const inToCm = convertUnits('length', '10', 'in', 'cm');
    expect(inToCm.ok).toBe(true);
    if (inToCm.ok) {
      expect(inToCm.numericValue).toBe(25.4);
    }
  });

  it('converts mass units accurately', () => {
    const lbToKg = convertUnits('mass', '1', 'lb', 'kg');
    expect(lbToKg.ok).toBe(true);
    if (lbToKg.ok) {
      expect(lbToKg.numericValue).toBe(0.45359237);
    }
  });

  it('converts temperature with exact offset formulas and enforces absolute zero', () => {
    const cToF = convertUnits('temperature', '100', 'c', 'f');
    expect(cToF.ok).toBe(true);
    if (cToF.ok) {
      expect(cToF.numericValue).toBe(212);
      expect(cToF.formattedWithUnit).toBe('212 °F');
    }

    const fToC = convertUnits('temperature', '-40', 'f', 'c');
    expect(fToC.ok).toBe(true);
    if (fToC.ok) {
      expect(fToC.numericValue).toBe(-40);
    }

    const cToK = convertUnits('temperature', '0', 'c', 'k');
    expect(cToK.ok).toBe(true);
    if (cToK.ok) {
      expect(cToK.numericValue).toBe(273.15);
    }

    const belowAbsoluteZero = convertUnits('temperature', '-300', 'c', 'k');
    expect(belowAbsoluteZero).toEqual({
      ok: false,
      error: 'Temperature cannot be below absolute zero (-273.15 °C).',
    });

    const negativeKelvin = convertUnits('temperature', '-1', 'k', 'c');
    expect(negativeKelvin).toEqual({
      ok: false,
      error: 'Temperature cannot be below absolute zero (0 K).',
    });
  });

  it('distinguishes SI decimal storage units from IEC binary units', () => {
    const kibToB = convertUnits('storage', '1', 'kib', 'b');
    expect(kibToB.ok).toBe(true);
    if (kibToB.ok) {
      expect(kibToB.numericValue).toBe(1024);
    }

    const kbToB = convertUnits('storage', '1', 'kb', 'b');
    expect(kbToB.ok).toBe(true);
    if (kbToB.ok) {
      expect(kbToB.numericValue).toBe(1000);
    }
  });

  it('converts speed units accurately', () => {
    const msToKmh = convertUnits('speed', '10', 'ms', 'kmh');
    expect(msToKmh.ok).toBe(true);
    if (msToKmh.ok) {
      expect(msToKmh.numericValue).toBe(36);
    }
  });

  it('rejects empty, invalid, negative physical quantities, and overflow inputs', () => {
    expect(convertUnits('length', '', 'm', 'km')).toEqual({
      ok: false,
      error: 'Input value is required.',
    });

    expect(convertUnits('length', '-5', 'm', 'km')).toEqual({
      ok: false,
      error: 'Input value cannot be negative.',
    });

    expect(convertUnits('mass', 'abc', 'kg', 'g')).toEqual({
      ok: false,
      error: 'Input value must be a valid number.',
    });

    expect(convertUnits('storage', '1e308', 'tb', 'b')).toEqual({
      ok: false,
      error: 'Converted value exceeds supported numeric range.',
    });
  });
});
