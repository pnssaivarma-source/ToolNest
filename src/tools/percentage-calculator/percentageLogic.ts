import {
  formatCleanNumber,
  parseStrictNumber,
  roundToPrecision,
} from '../../utils/numbers';

export type PercentageMode =
  | 'percent-of'
  | 'what-percent'
  | 'percent-change'
  | 'adjust-by-percent';

export type AdjustDirection = 'increase' | 'decrease';

export interface PercentageCalculationInput {
  mode: PercentageMode;
  firstValue: string;
  secondValue: string;
  direction?: AdjustDirection;
}

export interface PercentageCalculationSuccess {
  ok: true;
  numericValue: number;
  formattedValue: string;
  unit: '%' | 'value';
  formulaText: string;
  summaryText: string;
}

export interface PercentageCalculationFailure {
  ok: false;
  error: string;
}

export type PercentageCalculationResult =
  | PercentageCalculationSuccess
  | PercentageCalculationFailure;

/**
 * Computes exact percentage operations with strict validation, division-by-zero checks,
 * overflow protection, and IEEE-754 floating-point precision mitigation.
 */
export function calculatePercentage(
  input: PercentageCalculationInput,
): PercentageCalculationResult {
  const { mode, firstValue, secondValue, direction = 'increase' } = input;

  if (mode === 'percent-of') {
    const pct = parseStrictNumber(firstValue, { label: 'Percentage (%)' });
    if (!pct.ok) {
      return pct;
    }

    const base = parseStrictNumber(secondValue, { label: 'Base value' });
    if (!base.ok) {
      return base;
    }

    const raw = (pct.value / 100) * base.value;
    if (!Number.isFinite(raw)) {
      return { ok: false, error: 'Calculated result exceeds supported numeric range.' };
    }

    const rounded = roundToPrecision(raw, 8);
    const formattedValue = formatCleanNumber(rounded, 8);
    return {
      ok: true,
      numericValue: rounded,
      formattedValue,
      unit: 'value',
      formulaText: `(${formatCleanNumber(pct.value, 8)} / 100) × ${formatCleanNumber(base.value, 8)} = ${formattedValue}`,
      summaryText: formattedValue,
    };
  }

  if (mode === 'what-percent') {
    const part = parseStrictNumber(firstValue, { label: 'Part value (X)' });
    if (!part.ok) {
      return part;
    }

    const whole = parseStrictNumber(secondValue, {
      label: 'Total value (Y)',
      allowZero: false,
    });
    if (!whole.ok) {
      return whole;
    }

    const raw = (part.value / whole.value) * 100;
    if (!Number.isFinite(raw)) {
      return { ok: false, error: 'Calculated result exceeds supported numeric range.' };
    }

    const rounded = roundToPrecision(raw, 8);
    const formattedValue = `${formatCleanNumber(rounded, 6)}%`;
    return {
      ok: true,
      numericValue: rounded,
      formattedValue,
      unit: '%',
      formulaText: `(${formatCleanNumber(part.value, 8)} / ${formatCleanNumber(whole.value, 8)}) × 100 = ${formattedValue}`,
      summaryText: formattedValue,
    };
  }

  if (mode === 'percent-change') {
    const initial = parseStrictNumber(firstValue, {
      label: 'Initial value',
      allowZero: false,
    });
    if (!initial.ok) {
      return initial;
    }

    const finalVal = parseStrictNumber(secondValue, { label: 'Final value' });
    if (!finalVal.ok) {
      return finalVal;
    }

    // Percentage change relative to |initial| correctly preserves sign when initial < 0.
    const raw = ((finalVal.value - initial.value) / Math.abs(initial.value)) * 100;
    if (!Number.isFinite(raw)) {
      return { ok: false, error: 'Calculated result exceeds supported numeric range.' };
    }

    const rounded = roundToPrecision(raw, 8);
    const signPrefix = rounded > 0 ? '+' : '';
    const formattedValue = `${signPrefix}${formatCleanNumber(rounded, 6)}%`;
    const directionWord =
      rounded > 0 ? 'increase' : rounded < 0 ? 'decrease' : 'no change';

    return {
      ok: true,
      numericValue: rounded,
      formattedValue,
      unit: '%',
      formulaText: `((${formatCleanNumber(finalVal.value, 8)} - ${formatCleanNumber(initial.value, 8)}) / |${formatCleanNumber(initial.value, 8)}|) × 100 = ${formattedValue} (${directionWord})`,
      summaryText: formattedValue,
    };
  }

  // mode === 'adjust-by-percent'
  const base = parseStrictNumber(firstValue, { label: 'Original value' });
  if (!base.ok) {
    return base;
  }

  const pct = parseStrictNumber(secondValue, {
    label: 'Percentage (%)',
    allowNegative: false,
  });
  if (!pct.ok) {
    return pct;
  }

  const factor = direction === 'increase' ? 1 + pct.value / 100 : 1 - pct.value / 100;
  const raw = base.value * factor;
  if (!Number.isFinite(raw)) {
    return { ok: false, error: 'Calculated result exceeds supported numeric range.' };
  }

  const rounded = roundToPrecision(raw, 8);
  const formattedValue = formatCleanNumber(rounded, 8);
  const op = direction === 'increase' ? '+' : '-';

  return {
    ok: true,
    numericValue: rounded,
    formattedValue,
    unit: 'value',
    formulaText: `${formatCleanNumber(base.value, 8)} × (1 ${op} ${formatCleanNumber(pct.value, 8)} / 100) = ${formattedValue}`,
    summaryText: formattedValue,
  };
}
