export type JsonCsvMode = 'format-json' | 'json-to-csv' | 'csv-to-json';

export type CsvDelimiter = ',' | ';' | '\t';

export type TextConversionResult =
  | {
      ok: true;
      output: string;
      outputExt: 'json' | 'csv';
      mimeType: string;
      summary: string;
    }
  | {
      ok: false;
      error: string;
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Formats or minifies JSON input with strict validation.
 */
export function formatJsonText(
  rawInput: string,
  indent: 2 | 4 | 0,
): TextConversionResult {
  if (rawInput.trim().length === 0) {
    return { ok: false, error: 'JSON input is required.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawInput);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON syntax.';
    return { ok: false, error: `Invalid JSON: ${detail}` };
  }

  const output = indent === 0 ? JSON.stringify(parsed) : JSON.stringify(parsed, null, indent);
  return {
    ok: true,
    output,
    outputExt: 'json',
    mimeType: 'application/json;charset=utf-8',
    summary: indent === 0 ? 'Minified valid JSON.' : `Formatted valid JSON (${indent}-space indent).`,
  };
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function neutralizeCsvFormula(str: string): string {
  if (FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(
  rawValue: unknown,
  delimiter: CsvDelimiter,
  escapeFormulas = true,
): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }

  let str =
    typeof rawValue === 'object' ? JSON.stringify(rawValue) : String(rawValue);

  if (escapeFormulas && typeof rawValue !== 'number') {
    str = neutralizeCsvFormula(str);
  }

  const needsQuotes =
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r');

  if (!needsQuotes) {
    return str;
  }

  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Converts a JSON array of objects (or a single JSON object) into RFC-4180 CSV.
 * Neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) on string cells by default.
 */
export function convertJsonToCsv(
  rawInput: string,
  delimiter: CsvDelimiter = ',',
  escapeFormulas = true,
): TextConversionResult {
  if (rawInput.trim().length === 0) {
    return { ok: false, error: 'JSON input is required.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawInput);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON syntax.';
    return { ok: false, error: `Invalid JSON: ${detail}` };
  }

  const rows: Record<string, unknown>[] = [];
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { ok: false, error: 'JSON array is empty; at least one row object is required.' };
    }
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!isPlainObject(item)) {
        return {
          ok: false,
          error: `Row ${i + 1} is not a JSON object. JSON to CSV requires an array of objects.`,
        };
      }
      rows.push(item);
    }
  } else if (isPlainObject(parsed)) {
    rows.push(parsed);
  } else {
    return {
      ok: false,
      error: 'JSON root must be an array of objects or a single JSON object.',
    };
  }

  const headers: string[] = [];
  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }

  if (headers.length === 0) {
    return { ok: false, error: 'JSON objects contain no properties to export as columns.' };
  }

  const lines: string[] = [];
  lines.push(headers.map((h) => escapeCsvCell(h, delimiter, escapeFormulas)).join(delimiter));
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h], delimiter, escapeFormulas)).join(delimiter));
  }

  return {
    ok: true,
    output: lines.join('\n'),
    outputExt: 'csv',
    mimeType: 'text/csv;charset=utf-8',
    summary: `Converted ${rows.length} row(s) and ${headers.length} column(s) to CSV.`,
  };
}

/**
 * Parses RFC-4180 CSV text into rows while rejecting unclosed quotes cleanly.
 */
function parseCsvRows(
  rawText: string,
  delimiter: CsvDelimiter,
): { ok: true; rows: string[][] } | { ok: false; error: string } {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentField.length > 0) {
        return {
          ok: false,
          error: `Unexpected quote inside unquoted CSV field at row ${rows.length + 1}.`,
        };
      }
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    return {
      ok: false,
      error: 'Malformed CSV: unclosed quoted field detected.',
    };
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Drop trailing blank lines safely
  const nonEmptyRows = rows.filter(
    (r) => !(r.length === 1 && r[0].trim() === ''),
  );

  return { ok: true, rows: nonEmptyRows };
}

function inferCellValue(raw: string): string | number | boolean | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return '';
  }
  if (trimmed === 'true') {
    return true;
  }
  if (trimmed === 'false') {
    return false;
  }
  if (trimmed === 'null') {
    return null;
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  return raw;
}

/**
 * Converts RFC-4180 CSV text into formatted JSON array of objects.
 */
export function convertCsvToJson(
  rawInput: string,
  delimiter: CsvDelimiter = ',',
  inferTypes = false,
): TextConversionResult {
  if (rawInput.trim().length === 0) {
    return { ok: false, error: 'CSV input is required.' };
  }

  const parsed = parseCsvRows(rawInput, delimiter);
  if (!parsed.ok) {
    return parsed;
  }

  const { rows } = parsed;
  if (rows.length === 0) {
    return { ok: false, error: 'CSV contains no header or data rows.' };
  }

  const headers = rows[0].map((h, idx) => {
    const trimmed = h.trim();
    return trimmed.length > 0 ? trimmed : `column_${idx + 1}`;
  });

  if (rows.length === 1) {
    return {
      ok: true,
      output: '[]',
      outputExt: 'json',
      mimeType: 'application/json;charset=utf-8',
      summary: 'CSV contained only a header row; produced an empty JSON array.',
    };
  }

  const records: Record<string, unknown>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length > headers.length) {
      return {
        ok: false,
        error: `Row ${r + 1} has ${row.length} columns, but header only has ${headers.length}.`,
      };
    }

    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const cell = row[c] ?? '';
      const val = inferTypes ? inferCellValue(cell) : cell;
      Object.defineProperty(obj, headers[c], {
        value: val,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    records.push(obj);
  }

  return {
    ok: true,
    output: JSON.stringify(records, null, 2),
    outputExt: 'json',
    mimeType: 'application/json;charset=utf-8',
    summary: `Converted ${records.length} CSV row(s) into JSON.`,
  };
}
