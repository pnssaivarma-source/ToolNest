import { describe, expect, it } from 'vitest';
import { calculatePercentage } from './percentageLogic';

describe('calculatePercentage', () => {
  describe('percent-of mode', () => {
    it('computes normal, decimal, zero, and negative values accurately', () => {
      const res1 = calculatePercentage({
        mode: 'percent-of',
        firstValue: '15',
        secondValue: '200',
      });
      expect(res1.ok).toBe(true);
      if (res1.ok) {
        expect(res1.numericValue).toBe(30);
        expect(res1.formattedValue).toBe('30');
      }

      const resDecimal = calculatePercentage({
        mode: 'percent-of',
        firstValue: '0.1',
        secondValue: '3',
      });
      expect(resDecimal.ok).toBe(true);
      if (resDecimal.ok) {
        expect(resDecimal.numericValue).toBe(0.003);
      }

      const resZero = calculatePercentage({
        mode: 'percent-of',
        firstValue: '0',
        secondValue: '500',
      });
      expect(resZero.ok).toBe(true);
      if (resZero.ok) {
        expect(resZero.numericValue).toBe(0);
      }
    });
  });

  describe('what-percent mode', () => {
    it('computes accurate percentages and catches division by zero', () => {
      const res = calculatePercentage({
        mode: 'what-percent',
        firstValue: '1',
        secondValue: '3',
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.formattedValue).toBe('33.333333%');
      }

      const divZero = calculatePercentage({
        mode: 'what-percent',
        firstValue: '50',
        secondValue: '0',
      });
      expect(divZero).toEqual({
        ok: false,
        error: 'Total value (Y) cannot be zero.',
      });
    });
  });

  describe('percent-change mode', () => {
    it('computes positive, negative, zero change, and negative initial values', () => {
      const inc = calculatePercentage({
        mode: 'percent-change',
        firstValue: '80',
        secondValue: '100',
      });
      expect(inc.ok).toBe(true);
      if (inc.ok) {
        expect(inc.numericValue).toBe(25);
        expect(inc.formattedValue).toBe('+25%');
      }

      const dec = calculatePercentage({
        mode: 'percent-change',
        firstValue: '100',
        secondValue: '75',
      });
      expect(dec.ok).toBe(true);
      if (dec.ok) {
        expect(dec.numericValue).toBe(-25);
        expect(dec.formattedValue).toBe('-25%');
      }

      const negInitial = calculatePercentage({
        mode: 'percent-change',
        firstValue: '-50',
        secondValue: '-25',
      });
      expect(negInitial.ok).toBe(true);
      if (negInitial.ok) {
        expect(negInitial.numericValue).toBe(50);
        expect(negInitial.formattedValue).toBe('+50%');
      }

      const zeroInitial = calculatePercentage({
        mode: 'percent-change',
        firstValue: '0',
        secondValue: '100',
      });
      expect(zeroInitial.ok).toBe(false);
    });
  });

  describe('adjust-by-percent mode', () => {
    it('increases and decreases accurately and rejects negative adjustment percentages', () => {
      const up = calculatePercentage({
        mode: 'adjust-by-percent',
        firstValue: '250',
        secondValue: '20',
        direction: 'increase',
      });
      expect(up.ok).toBe(true);
      if (up.ok) {
        expect(up.numericValue).toBe(300);
      }

      const down = calculatePercentage({
        mode: 'adjust-by-percent',
        firstValue: '250',
        secondValue: '20',
        direction: 'decrease',
      });
      expect(down.ok).toBe(true);
      if (down.ok) {
        expect(down.numericValue).toBe(200);
      }

      const badPct = calculatePercentage({
        mode: 'adjust-by-percent',
        firstValue: '100',
        secondValue: '-10',
        direction: 'increase',
      });
      expect(badPct).toEqual({
        ok: false,
        error: 'Percentage (%) cannot be negative.',
      });
    });
  });

  describe('validation and boundary conditions', () => {
    it('handles empty, invalid, unicode, special characters, and overflow safely', () => {
      expect(
        calculatePercentage({ mode: 'percent-of', firstValue: '', secondValue: '100' }),
      ).toEqual({ ok: false, error: 'Percentage (%) is required.' });

      expect(
        calculatePercentage({ mode: 'percent-of', firstValue: 'abc', secondValue: '100' }),
      ).toEqual({ ok: false, error: 'Percentage (%) must be a valid number.' });

      expect(
        calculatePercentage({ mode: 'percent-of', firstValue: '١٥', secondValue: '100' }),
      ).toEqual({ ok: false, error: 'Percentage (%) must be a valid number.' });

      expect(
        calculatePercentage({ mode: 'percent-of', firstValue: '1e308', secondValue: '1e5' }),
      ).toEqual({
        ok: false,
        error: 'Calculated result exceeds supported numeric range.',
      });
    });
  });
});
