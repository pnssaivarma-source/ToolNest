import { describe, expect, it } from 'vitest';
import {
  formatCleanNumber,
  parseStrictNumber,
  roundToPrecision,
} from './numbers';

describe('parseStrictNumber', () => {
  it('parses valid integers, decimals, negatives, and scientific notation', () => {
    expect(parseStrictNumber('42', { label: 'Value' })).toEqual({
      ok: true,
      value: 42,
    });
    expect(parseStrictNumber('  -3.14159  ', { label: 'Value' })).toEqual({
      ok: true,
      value: -3.14159,
    });
    expect(parseStrictNumber('.5', { label: 'Value' })).toEqual({
      ok: true,
      value: 0.5,
    });
    expect(parseStrictNumber('1e5', { label: 'Value' })).toEqual({
      ok: true,
      value: 100000,
    });
  });

  it('rejects empty, special, unicode, and malformed inputs', () => {
    expect(parseStrictNumber('', { label: 'Amount' })).toEqual({
      ok: false,
      error: 'Amount is required.',
    });
    expect(parseStrictNumber('   ', { label: 'Amount' })).toEqual({
      ok: false,
      error: 'Amount is required.',
    });
    expect(parseStrictNumber('12abc', { label: 'Amount' }).ok).toBe(false);
    expect(parseStrictNumber('NaN', { label: 'Amount' }).ok).toBe(false);
    expect(parseStrictNumber('Infinity', { label: 'Amount' }).ok).toBe(false);
    expect(parseStrictNumber('١٢٣', { label: 'Amount' }).ok).toBe(false);
    expect(parseStrictNumber('$100', { label: 'Amount' }).ok).toBe(false);
  });

  it('enforces negative, zero, min, max, and overflow bounds', () => {
    expect(
      parseStrictNumber('-5', { label: 'Principal', allowNegative: false }),
    ).toEqual({
      ok: false,
      error: 'Principal cannot be negative.',
    });

    expect(
      parseStrictNumber('0', { label: 'Divisor', allowZero: false }),
    ).toEqual({
      ok: false,
      error: 'Divisor cannot be zero.',
    });

    expect(parseStrictNumber('1e500', { label: 'Huge' })).toEqual({
      ok: false,
      error: 'Huge is too large or out of numeric range.',
    });

    expect(parseStrictNumber('5', { label: 'Quality', min: 10, max: 100 })).toEqual({
      ok: false,
      error: 'Quality must be at least 10.',
    });
  });
});

describe('roundToPrecision & formatCleanNumber', () => {
  it('eliminates IEEE-754 floating-point noise', () => {
    expect(roundToPrecision(0.1 + 0.2, 10)).toBe(0.3);
    expect(roundToPrecision(-0, 6)).toBe(0);
    expect(formatCleanNumber(0.1 + 0.2, 6)).toBe('0.3');
  });
});
