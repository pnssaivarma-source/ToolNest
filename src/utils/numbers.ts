export interface NumberParseOptions {
  label: string;
  required?: boolean;
  allowNegative?: boolean;
  allowZero?: boolean;
  min?: number;
  max?: number;
}

export type NumberParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

const STRICT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parses a user-entered numeric string strictly without silently truncating
 * trailing characters (unlike parseFloat) or treating empty strings as zero.
 */
export function parseStrictNumber(
  rawInput: string,
  options: NumberParseOptions,
): NumberParseResult {
  const trimmed = rawInput.trim();

  if (trimmed.length === 0) {
    return {
      ok: false,
      error: `${options.label} is required.`,
    };
  }

  // Strip optional thousands separators only when properly grouped or reject ambiguity?
  // Reject non-standard characters cleanly so special/unicode chars fail predictably.
  if (!STRICT_NUMBER_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: `${options.label} must be a valid number.`,
    };
  }

  const parsed = Number(trimmed);

  if (!Number.isFinite(parsed)) {
    return {
      ok: false,
      error: `${options.label} is too large or out of numeric range.`,
    };
  }

  if (options.allowNegative === false && parsed < 0) {
    return {
      ok: false,
      error: `${options.label} cannot be negative.`,
    };
  }

  if (options.allowZero === false && parsed === 0) {
    return {
      ok: false,
      error: `${options.label} cannot be zero.`,
    };
  }

  if (options.min !== undefined && parsed < options.min) {
    return {
      ok: false,
      error: `${options.label} must be at least ${options.min}.`,
    };
  }

  if (options.max !== undefined && parsed > options.max) {
    return {
      ok: false,
      error: `${options.label} must be at most ${options.max}.`,
    };
  }

  return { ok: true, value: Object.is(parsed, -0) ? 0 : parsed };
}

/**
 * Rounds a finite floating-point number to mitigate IEEE-754 representation artifacts
 * such as 0.1 + 0.2 = 0.30000000000000004.
 */
export function roundToPrecision(value: number, maxDecimals = 10): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const normalized = Number(value.toPrecision(14));
  const factor = 10 ** maxDecimals;
  const rounded = Math.round((normalized + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats a finite number cleanly without unnecessary trailing zeros.
 */
export function formatCleanNumber(value: number, maxDecimals = 6): string {
  if (!Number.isFinite(value)) {
    return 'Error';
  }
  const rounded = roundToPrecision(value, maxDecimals);
  if (Math.abs(rounded) >= 1e15 || (rounded !== 0 && Math.abs(rounded) < 1e-9)) {
    return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxDecimals,
    useGrouping: true,
  }).format(rounded);
}
