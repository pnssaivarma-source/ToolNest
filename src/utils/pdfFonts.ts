import type {
  PDFFont,
  PDFDocument,
  PDFPage,
  RGB,
} from 'pdf-lib';

type PdfLibModule = typeof import('pdf-lib');
let pdfLibPromise: Promise<PdfLibModule> | null = null;
let cachedPdfLib: PdfLibModule | null = null;
function getPdfLib(): Promise<PdfLibModule> {
  if (!pdfLibPromise) {
    pdfLibPromise = import('pdf-lib').then((mod) => {
      cachedPdfLib = mod;
      return mod;
    });
  }
  return pdfLibPromise;
}

export type FontScript = 'base' | 'devanagari' | 'telugu';

export interface ScriptSegment {
  script: FontScript;
  text: string;
}

export interface UnicodePdfFontBundle {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  devanagariRegular?: PDFFont;
  devanagariBold?: PDFFont;
  teluguRegular?: PDFFont;
  teluguBold?: PDFFont;
  warnings: string[];
  isUnicodeEmbedded: boolean;
}

const WINANSI_SAFE_REPLACEMENTS: Record<string, string> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '--',
  '\u2026': '...',
  '\u2022': '*',
  '\u00A0': ' ',
  '\u200B': '',
  '\u2192': '->',
  '\u2190': '<-',
  '\u2264': '<=',
  '\u2265': '>=',
  '\u00B7': '*',
};

const FONT_BYTES_CACHE = new Map<string, Uint8Array>();

export function detectRequiredScripts(text: string): {
  needsUnicode: boolean;
  needsDevanagari: boolean;
  needsTelugu: boolean;
} {
  let needsUnicode = false;
  let needsDevanagari = false;
  let needsTelugu = false;

  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x0900 && cp <= 0x097f) {
      needsUnicode = true;
      needsDevanagari = true;
    } else if (cp >= 0x0c00 && cp <= 0x0c7f) {
      needsUnicode = true;
      needsTelugu = true;
    } else if (
      cp > 0xff ||
      (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d)
    ) {
      needsUnicode = true;
    }
  }

  return { needsUnicode, needsDevanagari, needsTelugu };
}

export function classifyCharScript(ch: string): FontScript {
  const cp = ch.codePointAt(0) ?? 0;
  if (cp >= 0x0900 && cp <= 0x097f) return 'devanagari';
  if (cp >= 0x0c00 && cp <= 0x0c7f) return 'telugu';
  return 'base';
}

export function splitTextByScript(text: string): ScriptSegment[] {
  const clean = text.replace(/\u200B/g, '');
  if (!clean) return [];

  const segments: ScriptSegment[] = [];
  let currentScript = classifyCharScript(clean[0]);
  let buffer = '';

  for (const ch of clean) {
    const nextScript = classifyCharScript(ch);
    // Keep spaces/ASCII joining inside Devanagari/Telugu only if single-script; otherwise split cleanly
    if (nextScript === currentScript) {
      buffer += ch;
    } else {
      if (buffer) segments.push({ script: currentScript, text: buffer });
      currentScript = nextScript;
      buffer = ch;
    }
  }
  if (buffer) {
    segments.push({ script: currentScript, text: buffer });
  }
  return segments;
}

async function fetchFontBytes(
  cacheKey: string,
  nodeRelativePath: string,
  urlLoader: () => Promise<{ default: string }>,
): Promise<Uint8Array> {
  const cached = FONT_BYTES_CACHE.get(cacheKey);
  if (cached) return cached;

  if (typeof process !== 'undefined' && process.versions?.node) {
    const fsModName = 'node:fs/promises';
    const pathModName = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsModName)) as typeof import('node:fs/promises');
    const path = (await import(/* @vite-ignore */ pathModName)) as typeof import('node:path');
    const absPath = path.resolve(process.cwd(), nodeRelativePath);
    const buf = await fs.readFile(absPath);
    const bytes = new Uint8Array(buf);
    FONT_BYTES_CACHE.set(cacheKey, bytes);
    return bytes;
  }

  const mod = await urlLoader();
  const assetUrl = mod.default;
  const resolvedUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? new URL(assetUrl, window.location.origin).href
      : assetUrl;

  const response = await fetch(resolvedUrl);
  if (!response.ok) {
    throw new Error(`Unable to download PDF font asset (${cacheKey}: HTTP ${response.status}).`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  FONT_BYTES_CACHE.set(cacheKey, bytes);
  return bytes;
}

function sanitizeFallbackWinAnsi(text: string): { text: string; replaced: boolean } {
  let out = '';
  let replaced = false;
  for (const ch of text) {
    if (ch in WINANSI_SAFE_REPLACEMENTS) {
      out += WINANSI_SAFE_REPLACEMENTS[ch];
      continue;
    }
    const cp = ch.codePointAt(0) ?? 0;
    if (
      cp === 0x09 ||
      cp === 0x0a ||
      cp === 0x0d ||
      (cp >= 0x20 && cp <= 0x7e) ||
      (cp >= 0xa0 && cp <= 0xff)
    ) {
      out += ch;
    } else {
      replaced = true;
      out += '?';
    }
  }
  return { text: out, replaced };
}

export async function preparePdfFontBundle(
  doc: PDFDocument,
  sampleText: string,
  preferSerif = false,
): Promise<UnicodePdfFontBundle> {
  const { StandardFonts } = await getPdfLib();
  const detection = detectRequiredScripts(sampleText);
  const warnings: string[] = [];

  if (!detection.needsUnicode) {
    const regular = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica,
    );
    const bold = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold,
    );
    const italic = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique,
    );
    const boldItalic = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanBoldItalic : StandardFonts.HelveticaBoldOblique,
    );
    return {
      regular,
      bold,
      italic,
      boldItalic,
      warnings,
      isUnicodeEmbedded: false,
    };
  }

  try {
    await import('regenerator-runtime/runtime');
    const fontkitMod = await import('@pdf-lib/fontkit');
    const fontkit = (fontkitMod.default ?? fontkitMod) as Parameters<
      PDFDocument['registerFontkit']
    >[0];
    doc.registerFontkit(fontkit);

    const [regBytes, boldBytes, italicBytes] = await Promise.all([
      fetchFontBytes(
        'noto-sans-400',
        'node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf',
        () => import('@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url'),
      ),
      fetchFontBytes(
        'noto-sans-700',
        'node_modules/@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf',
        () => import('@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url'),
      ),
      fetchFontBytes(
        'noto-sans-400i',
        'node_modules/@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf',
        () =>
          import(
            '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf?url'
          ),
      ),
    ]);

    // Embed full Latin/symbol Noto Sans TTFs (subset: false) because NotoSans uses 32-bit loca offsets
    // (indexToLocFormat = 1, 4503 glyphs) which @pdf-lib/fontkit's TTFSubset corrupts visually.
    const [regular, bold, italic] = await Promise.all([
      doc.embedFont(regBytes, { subset: false }),
      doc.embedFont(boldBytes, { subset: false }),
      doc.embedFont(italicBytes, { subset: false }),
    ]);

    let devanagariRegular: PDFFont | undefined;
    let devanagariBold: PDFFont | undefined;
    if (detection.needsDevanagari) {
      const [hiRegBytes, hiBoldBytes] = await Promise.all([
        fetchFontBytes(
          'noto-devanagari-400',
          'node_modules/@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf',
          () =>
            import(
              '@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf?url'
            ),
        ),
        fetchFontBytes(
          'noto-devanagari-700',
          'node_modules/@expo-google-fonts/noto-sans-devanagari/700Bold/NotoSansDevanagari_700Bold.ttf',
          () =>
            import(
              '@expo-google-fonts/noto-sans-devanagari/700Bold/NotoSansDevanagari_700Bold.ttf?url'
            ),
        ),
      ]);
      // Devanagari uses 16-bit loca (indexToLocFormat = 0); subsetting preserves GSUB conjuncts and ToUnicode.
      [devanagariRegular, devanagariBold] = await Promise.all([
        doc.embedFont(hiRegBytes, { subset: true }),
        doc.embedFont(hiBoldBytes, { subset: true }),
      ]);
    }

    let teluguRegular: PDFFont | undefined;
    let teluguBold: PDFFont | undefined;
    if (detection.needsTelugu) {
      const [teRegBytes, teBoldBytes] = await Promise.all([
        fetchFontBytes(
          'noto-telugu-400',
          'node_modules/@expo-google-fonts/noto-sans-telugu/400Regular/NotoSansTelugu_400Regular.ttf',
          () =>
            import(
              '@expo-google-fonts/noto-sans-telugu/400Regular/NotoSansTelugu_400Regular.ttf?url'
            ),
        ),
        fetchFontBytes(
          'noto-telugu-700',
          'node_modules/@expo-google-fonts/noto-sans-telugu/700Bold/NotoSansTelugu_700Bold.ttf',
          () =>
            import(
              '@expo-google-fonts/noto-sans-telugu/700Bold/NotoSansTelugu_700Bold.ttf?url'
            ),
        ),
      ]);
      // Telugu uses 16-bit loca (indexToLocFormat = 0); subsetting preserves GSUB conjuncts and ToUnicode.
      [teluguRegular, teluguBold] = await Promise.all([
        doc.embedFont(teRegBytes, { subset: true }),
        doc.embedFont(teBoldBytes, { subset: true }),
      ]);
    }

    return {
      regular,
      bold,
      italic,
      boldItalic: bold,
      devanagariRegular,
      devanagariBold,
      teluguRegular,
      teluguBold,
      warnings,
      isUnicodeEmbedded: true,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to load Unicode PDF font assets.';
    warnings.push(
      `Unicode font loading failed (${message}). Fell back to standard PDF fonts; non-Latin characters may be replaced with "?".`,
    );

    const regular = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica,
    );
    const bold = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold,
    );
    const italic = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique,
    );
    const boldItalic = await doc.embedFont(
      preferSerif ? StandardFonts.TimesRomanBoldItalic : StandardFonts.HelveticaBoldOblique,
    );
    return {
      regular,
      bold,
      italic,
      boldItalic,
      warnings,
      isUnicodeEmbedded: false,
    };
  }
}

function pickFontForSegment(
  bundle: UnicodePdfFontBundle,
  script: FontScript,
  options: { bold?: boolean; italic?: boolean },
): PDFFont {
  const { bold = false, italic = false } = options;
  if (script === 'devanagari' && bundle.devanagariRegular) {
    return bold && bundle.devanagariBold ? bundle.devanagariBold : bundle.devanagariRegular;
  }
  if (script === 'telugu' && bundle.teluguRegular) {
    return bold && bundle.teluguBold ? bundle.teluguBold : bundle.teluguRegular;
  }
  if (bold && italic) return bundle.boldItalic;
  if (bold) return bundle.bold;
  if (italic) return bundle.italic;
  return bundle.regular;
}

function safeSegmentForFont(
  segmentText: string,
  font: PDFFont,
  isUnicodeEmbedded: boolean,
  warnings: string[],
): string {
  if (!isUnicodeEmbedded) {
    const fb = sanitizeFallbackWinAnsi(segmentText);
    if (fb.replaced && !warnings.some((w) => w.includes('non-Latin'))) {
      warnings.push('Some Unicode characters were replaced under WinAnsi fallback.');
    }
    return fb.text;
  }

  try {
    font.encodeText(segmentText);
    return segmentText;
  } catch {
    // Fall back to character-level sanitization if an unsupported character appears in the run.
  }

  let out = '';
  let missingGlyph = false;
  for (const ch of segmentText) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      missingGlyph = true;
      out += '?';
    }
  }
  if (missingGlyph && !warnings.some((w) => w.includes('missing glyph'))) {
    warnings.push(
      'Some characters use scripts outside the embedded Noto Sans / Devanagari / Telugu font subsets and rendered as "?".',
    );
  }
  return out;
}

export function measurePdfTextWidth(
  bundle: UnicodePdfFontBundle,
  text: string,
  size: number,
  options: { bold?: boolean; italic?: boolean } = {},
): number {
  const segments = splitTextByScript(text);
  let total = 0;
  for (const seg of segments) {
    const font = pickFontForSegment(bundle, seg.script, options);
    const safe = safeSegmentForFont(seg.text, font, bundle.isUnicodeEmbedded, bundle.warnings);
    total += font.widthOfTextAtSize(safe, size);
  }
  return total;
}

export function wrapPdfUnicodeText(
  bundle: UnicodePdfFontBundle,
  text: string,
  size: number,
  maxWidth: number,
  options: { bold?: boolean; italic?: boolean; preserveBlankLines?: boolean } = {},
): string[] {
  const { preserveBlankLines = true } = options;
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (preserveBlankLines) lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measurePdfTextWidth(bundle, candidate, size, options) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

export function drawPdfUnicodeText(
  page: PDFPage,
  bundle: UnicodePdfFontBundle,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    color?: RGB;
    opacity?: number;
    bold?: boolean;
    italic?: boolean;
    rotateDeg?: number;
  },
): number {
  const segments = splitTextByScript(text);
  const rad = opts.rotateDeg ? (opts.rotateDeg * Math.PI) / 180 : 0;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  let advance = 0;

  for (const seg of segments) {
    const font = pickFontForSegment(bundle, seg.script, {
      bold: opts.bold,
      italic: opts.italic,
    });
    const safe = safeSegmentForFont(seg.text, font, bundle.isUnicodeEmbedded, bundle.warnings);
    if (!safe) continue;
    page.drawText(safe, {
      x: opts.x + advance * cosR,
      y: opts.y + advance * sinR,
      size: opts.size,
      font,
      color: opts.color ?? cachedPdfLib?.rgb(0.08, 0.12, 0.2),
      opacity: opts.opacity,
      rotate: opts.rotateDeg && cachedPdfLib ? cachedPdfLib.degrees(opts.rotateDeg) : undefined,
    });
    advance += font.widthOfTextAtSize(safe, opts.size);
  }

  return advance;
}
