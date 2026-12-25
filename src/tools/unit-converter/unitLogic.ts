import {
  formatCleanNumber,
  parseStrictNumber,
  roundToPrecision,
} from '../../utils/numbers';

export type UnitCategoryId =
  | 'length'
  | 'mass'
  | 'temperature'
  | 'storage'
  | 'speed';

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  /** Factor to convert 1 unit into the category base unit (unused for temperature). */
  toBaseFactor: number;
}

export interface UnitCategoryDefinition {
  id: UnitCategoryId;
  label: string;
  allowNegative: boolean;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDefinition[];
}

export const UNIT_CATEGORIES: UnitCategoryDefinition[] = [
  {
    id: 'length',
    label: 'Length',
    allowNegative: false,
    defaultFrom: 'km',
    defaultTo: 'mi',
    units: [
      { id: 'mm', label: 'Millimeter', symbol: 'mm', toBaseFactor: 0.001 },
      { id: 'cm', label: 'Centimeter', symbol: 'cm', toBaseFactor: 0.01 },
      { id: 'm', label: 'Meter', symbol: 'm', toBaseFactor: 1 },
      { id: 'km', label: 'Kilometer', symbol: 'km', toBaseFactor: 1000 },
      { id: 'in', label: 'Inch', symbol: 'in', toBaseFactor: 0.0254 },
      { id: 'ft', label: 'Foot', symbol: 'ft', toBaseFactor: 0.3048 },
      { id: 'yd', label: 'Yard', symbol: 'yd', toBaseFactor: 0.9144 },
      { id: 'mi', label: 'Mile', symbol: 'mi', toBaseFactor: 1609.344 },
    ],
  },
  {
    id: 'mass',
    label: 'Weight / Mass',
    allowNegative: false,
    defaultFrom: 'kg',
    defaultTo: 'lb',
    units: [
      { id: 'mg', label: 'Milligram', symbol: 'mg', toBaseFactor: 1e-6 },
      { id: 'g', label: 'Gram', symbol: 'g', toBaseFactor: 0.001 },
      { id: 'kg', label: 'Kilogram', symbol: 'kg', toBaseFactor: 1 },
      { id: 't', label: 'Metric Ton', symbol: 't', toBaseFactor: 1000 },
      { id: 'oz', label: 'Ounce', symbol: 'oz', toBaseFactor: 0.028349523125 },
      { id: 'lb', label: 'Pound', symbol: 'lb', toBaseFactor: 0.45359237 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    allowNegative: true,
    defaultFrom: 'c',
    defaultTo: 'f',
    units: [
      { id: 'c', label: 'Celsius', symbol: '°C', toBaseFactor: 1 },
      { id: 'f', label: 'Fahrenheit', symbol: '°F', toBaseFactor: 1 },
      { id: 'k', label: 'Kelvin', symbol: 'K', toBaseFactor: 1 },
    ],
  },
  {
    id: 'storage',
    label: 'Digital Storage',
    allowNegative: false,
    defaultFrom: 'gb',
    defaultTo: 'gib',
    units: [
      { id: 'b', label: 'Byte', symbol: 'B', toBaseFactor: 1 },
      { id: 'kb', label: 'Kilobyte (1000 B)', symbol: 'KB', toBaseFactor: 1000 },
      { id: 'mb', label: 'Megabyte (1000² B)', symbol: 'MB', toBaseFactor: 1_000_000 },
      { id: 'gb', label: 'Gigabyte (1000³ B)', symbol: 'GB', toBaseFactor: 1_000_000_000 },
      { id: 'tb', label: 'Terabyte (1000⁴ B)', symbol: 'TB', toBaseFactor: 1_000_000_000_000 },
      { id: 'kib', label: 'Kibibyte (1024 B)', symbol: 'KiB', toBaseFactor: 1024 },
      { id: 'mib', label: 'Mebibyte (1024² B)', symbol: 'MiB', toBaseFactor: 1_048_576 },
      { id: 'gib', label: 'Gibibyte (1024³ B)', symbol: 'GiB', toBaseFactor: 1_073_741_824 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    allowNegative: false,
    defaultFrom: 'kmh',
    defaultTo: 'mph',
    units: [
      { id: 'ms', label: 'Meters per second', symbol: 'm/s', toBaseFactor: 1 },
      { id: 'kmh', label: 'Kilometers per hour', symbol: 'km/h', toBaseFactor: 1 / 3.6 },
      { id: 'mph', label: 'Miles per hour', symbol: 'mph', toBaseFactor: 0.44704 },
      { id: 'kn', label: 'Knot', symbol: 'kn', toBaseFactor: 1852 / 3600 },
    ],
  },
];

export interface UnitConversionSuccess {
  ok: true;
  numericValue: number;
  formattedValue: string;
  formattedWithUnit: string;
  formulaText: string;
}

export interface UnitConversionFailure {
  ok: false;
  error: string;
}

export type UnitConversionResult = UnitConversionSuccess | UnitConversionFailure;

function convertTemperatureValue(
  value: number,
  fromId: string,
  toId: string,
): { ok: true; value: number } | { ok: false; error: string } {
  if (fromId === 'k' && value < 0) {
    return {
      ok: false,
      error: 'Temperature cannot be below absolute zero (0 K).',
    };
  }
  if (fromId === 'c' && value < -273.15) {
    return {
      ok: false,
      error: 'Temperature cannot be below absolute zero (-273.15 °C).',
    };
  }
  if (fromId === 'f' && value < -459.67) {
    return {
      ok: false,
      error: 'Temperature cannot be below absolute zero (-459.67 °F).',
    };
  }

  if (fromId === toId) {
    return { ok: true, value };
  }

  let celsius: number;
  if (fromId === 'c') {
    celsius = value;
  } else if (fromId === 'f') {
    celsius = ((value - 32) * 5) / 9;
  } else if (fromId === 'k') {
    celsius = value - 273.15;
  } else {
    return { ok: false, error: 'Unsupported source temperature unit.' };
  }

  if (toId === 'c') {
    return { ok: true, value: celsius };
  }
  if (toId === 'f') {
    return { ok: true, value: (celsius * 9) / 5 + 32 };
  }
  if (toId === 'k') {
    return { ok: true, value: celsius + 273.15 };
  }
  return { ok: false, error: 'Unsupported target temperature unit.' };
}

/**
 * Converts a validated numeric input between two units in a category.
 */
export function convertUnits(
  categoryId: UnitCategoryId,
  rawValue: string,
  fromUnitId: string,
  toUnitId: string,
): UnitConversionResult {
  const category = UNIT_CATEGORIES.find((cat) => cat.id === categoryId);
  if (!category) {
    return { ok: false, error: 'Unsupported unit category.' };
  }

  const fromUnit = category.units.find((u) => u.id === fromUnitId);
  const toUnit = category.units.find((u) => u.id === toUnitId);
  if (!fromUnit || !toUnit) {
    return { ok: false, error: 'Invalid unit selection.' };
  }

  const parsed = parseStrictNumber(rawValue, {
    label: 'Input value',
    allowNegative: category.allowNegative,
  });
  if (!parsed.ok) {
    return parsed;
  }

  let convertedRaw: number;
  if (category.id === 'temperature') {
    const tempResult = convertTemperatureValue(parsed.value, fromUnit.id, toUnit.id);
    if (!tempResult.ok) {
      return tempResult;
    }
    convertedRaw = tempResult.value;
  } else if (fromUnit.id === toUnit.id) {
    convertedRaw = parsed.value;
  } else {
    convertedRaw = (parsed.value * fromUnit.toBaseFactor) / toUnit.toBaseFactor;
  }

  if (!Number.isFinite(convertedRaw)) {
    return { ok: false, error: 'Converted value exceeds supported numeric range.' };
  }

  const rounded = roundToPrecision(convertedRaw, 8);
  const formattedValue = formatCleanNumber(rounded, 8);
  const formattedWithUnit = `${formattedValue} ${toUnit.symbol}`;
  const inputDisplay = formatCleanNumber(roundToPrecision(parsed.value, 8), 8);

  return {
    ok: true,
    numericValue: rounded,
    formattedValue,
    formattedWithUnit,
    formulaText: `${inputDisplay} ${fromUnit.symbol} = ${formattedWithUnit}`,
  };
}
