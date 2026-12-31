import { describe, expect, it } from 'vitest';
import {
  convertCsvToJson,
  convertJsonToCsv,
  formatJsonText,
} from './jsonCsvLogic';

describe('formatJsonText', () => {
  it('formats and minifies valid JSON and rejects malformed JSON', () => {
    const pretty = formatJsonText('{"b":2,"a":1}', 2);
    expect(pretty.ok).toBe(true);
    if (pretty.ok) {
      expect(pretty.output).toBe('{\n  "b": 2,\n  "a": 1\n}');
    }

    const minified = formatJsonText('{\n  "a": 1\n}', 0);
    expect(minified.ok).toBe(true);
    if (minified.ok) {
      expect(minified.output).toBe('{"a":1}');
    }

    expect(formatJsonText('', 2)).toEqual({
      ok: false,
      error: 'JSON input is required.',
    });

    const broken = formatJsonText('{"a": ', 2);
    expect(broken.ok).toBe(false);
    if (!broken.ok) {
      expect(broken.error).toContain('Invalid JSON:');
    }
  });
});

describe('convertJsonToCsv', () => {
  it('escapes commas, quotes, newlines, sparse columns, and Unicode properly', () => {
    const input = JSON.stringify([
      { name: 'Alice, Jr.', note: 'Line 1\n"Quoted"', city: 'Zürich' },
      { name: 'Bob', city: 'Tokyo 🗼', extra: 42 },
    ]);

    const res = convertJsonToCsv(input, ',');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.output).toBe(
        [
          'name,note,city,extra',
          '"Alice, Jr.","Line 1\n""Quoted""",Zürich,',
          'Bob,,Tokyo 🗼,42',
        ].join('\n'),
      );
    }
  });

  it('rejects empty arrays, primitive JSON, and non-object rows', () => {
    expect(convertJsonToCsv('[]').ok).toBe(false);
    expect(convertJsonToCsv('123').ok).toBe(false);
    expect(convertJsonToCsv('[1, 2]').ok).toBe(false);
  });

  it('neutralizes spreadsheet formula-injection prefixes by default while preserving numeric values', () => {
    const input = JSON.stringify([
      {
        formula: '=SUM(A1:A2)',
        plus: '+cmd|calc',
        minusText: '-2+3',
        at: '@SUM(1,2)',
        tab: '\t=1',
        cr: '\r=1',
        balance: -42.5,
      },
    ]);

    const protectedRes = convertJsonToCsv(input, ',');
    expect(protectedRes.ok).toBe(true);
    if (protectedRes.ok) {
      expect(protectedRes.output).toContain("'=SUM(A1:A2)");
      expect(protectedRes.output).toContain("'+cmd|calc");
      expect(protectedRes.output).toContain("'-2+3");
      expect(protectedRes.output).toContain("'@SUM(1,2)");
      expect(protectedRes.output).toContain(`'\t=1`);
      expect(protectedRes.output).toContain(`"'\r=1"`);
      expect(protectedRes.output).toContain(',-42.5');
    }

    const rawRes = convertJsonToCsv(input, ',', false);
    expect(rawRes.ok).toBe(true);
    if (rawRes.ok) {
      expect(rawRes.output).toContain('=SUM(A1:A2)');
      expect(rawRes.output).not.toContain("'=SUM(A1:A2)");
    }
  });
});

describe('convertCsvToJson', () => {
  it('parses RFC-4180 CSV with BOM, quoted newlines, escaped quotes, and type inference', () => {
    const csv = '\uFEFFname,score,active,note\r\n"Alice, A.",98.5,true,"He said ""hi""\nNext"\r\nBob,0,false,plain';
    const res = convertCsvToJson(csv, ',', true);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(JSON.parse(res.output)).toEqual([
        { name: 'Alice, A.', score: 98.5, active: true, note: 'He said "hi"\nNext' },
        { name: 'Bob', score: 0, active: false, note: 'plain' },
      ]);
    }
  });

  it('rejects empty CSV, unclosed quotes, and extra-column rows', () => {
    expect(convertCsvToJson('').ok).toBe(false);
    expect(convertCsvToJson('a,b\n"unclosed,2').ok).toBe(false);
    expect(convertCsvToJson('a,b\n1,2,3').ok).toBe(false);
  });

  it('preserves special CSV headers such as __proto__ and constructor as own JSON keys without prototype pollution', () => {
    const csv = '__proto__,constructor,name\nevil,ctor,Alice';
    const res = convertCsvToJson(csv, ',', false);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.output).toContain('"__proto__": "evil"');
      expect(res.output).toContain('"constructor": "ctor"');
      const parsed = JSON.parse(res.output) as Array<Record<string, unknown>>;
      expect(parsed[0].name).toBe('Alice');
      expect(Object.getPrototypeOf(parsed[0])).toBe(Object.prototype);
    }
  });
});
