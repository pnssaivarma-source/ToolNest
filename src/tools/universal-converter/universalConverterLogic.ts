import {
  assertSafeCanvasDimensions,
  detectImageSignature,
  MAX_IMAGE_FILE_BYTES,
  MAX_TEXT_FILE_BYTES,
  readBlobAsArrayBuffer,
  readFileHeaderBytes,
  releaseCanvasMemory,
  sanitizeZipEntryName,
  stripFileExtension,
} from '../../utils/fileValidation';
import { convertCsvToJson, convertJsonToCsv } from '../json-csv/jsonCsvLogic';

export type UniversalFormat =
  | 'png'
  | 'jpg'
  | 'webp'
  | 'bmp'
  | 'tiff'
  | 'txt'
  | 'html'
  | 'md'
  | 'csv'
  | 'json';

export interface FormatMeta {
  id: UniversalFormat;
  label: string;
  ext: string;
  mimeType: string;
  kind: 'image' | 'text';
}

export const FORMAT_META: Record<UniversalFormat, FormatMeta> = {
  png: { id: 'png', label: 'PNG Image (.png)', ext: 'png', mimeType: 'image/png', kind: 'image' },
  jpg: { id: 'jpg', label: 'JPEG Image (.jpg)', ext: 'jpg', mimeType: 'image/jpeg', kind: 'image' },
  webp: { id: 'webp', label: 'WebP Image (.webp)', ext: 'webp', mimeType: 'image/webp', kind: 'image' },
  bmp: { id: 'bmp', label: 'BMP Bitmap (.bmp)', ext: 'bmp', mimeType: 'image/bmp', kind: 'image' },
  tiff: { id: 'tiff', label: 'TIFF Image (.tiff)', ext: 'tiff', mimeType: 'image/tiff', kind: 'image' },
  txt: { id: 'txt', label: 'Plain Text (.txt)', ext: 'txt', mimeType: 'text/plain;charset=utf-8', kind: 'text' },
  html: { id: 'html', label: 'HTML Document (.html)', ext: 'html', mimeType: 'text/html;charset=utf-8', kind: 'text' },
  md: { id: 'md', label: 'Markdown (.md)', ext: 'md', mimeType: 'text/markdown;charset=utf-8', kind: 'text' },
  csv: { id: 'csv', label: 'CSV Spreadsheet (.csv)', ext: 'csv', mimeType: 'text/csv;charset=utf-8', kind: 'text' },
  json: { id: 'json', label: 'JSON Data (.json)', ext: 'json', mimeType: 'application/json;charset=utf-8', kind: 'text' },
};

export const AVAILABLE_OUTPUTS: Record<UniversalFormat, UniversalFormat[]> = {
  png: ['jpg', 'webp', 'bmp', 'tiff'],
  jpg: ['png', 'webp', 'bmp', 'tiff'],
  webp: ['png', 'jpg', 'bmp', 'tiff'],
  bmp: ['png', 'jpg', 'webp', 'tiff'],
  tiff: ['png', 'jpg', 'webp', 'bmp'],
  md: ['html', 'txt'],
  html: ['md', 'txt'],
  txt: ['html', 'md'],
  csv: ['json', 'html', 'md'],
  json: ['csv', 'html', 'md', 'txt'],
};

export interface DetectedUniversalFile {
  id: string;
  file: File;
  detectedFormat: UniversalFormat;
  bytes: Uint8Array;
  textContent?: string;
}

export interface ConvertedUniversalResult {
  sourceId: string;
  sourceName: string;
  sourceFormat: UniversalFormat;
  targetFormat: UniversalFormat;
  outputFilename: string;
  blob: Blob;
  previewText?: string;
  previewImageUrl?: string;
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tif', 'tiff']);

function getLowerExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function detectBmpOrTiffSignature(bytes: Uint8Array): 'bmp' | 'tiff' | null {
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp';
  }
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
  ) {
    return 'tiff';
  }
  return null;
}

export async function detectAndLoadUniversalFile(
  file: File,
): Promise<{ ok: true; item: DetectedUniversalFile } | { ok: false; error: string }> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  const ext = getLowerExtension(file.name);
  const header = await readFileHeaderBytes(file, 16);

  const imgSig = detectImageSignature(header);
  const bmpTiff = detectBmpOrTiffSignature(header);
  const detectedImageFmt: UniversalFormat | null =
    imgSig === 'image/png'
      ? 'png'
      : imgSig === 'image/jpeg'
        ? 'jpg'
        : imgSig === 'image/webp'
          ? 'webp'
          : bmpTiff;

  if (detectedImageFmt) {
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      return {
        ok: false,
        error: `"${file.name}" exceeds the 25 MB image processing limit.`,
      };
    }
    const bytes = new Uint8Array(await readBlobAsArrayBuffer(file));
    return {
      ok: true,
      item: {
        id: `${file.name}-${file.size}-${crypto.randomUUID?.() ?? String(Math.random())}`,
        file,
        detectedFormat: detectedImageFmt,
        bytes,
      },
    };
  }

  if (IMAGE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `"${file.name}" has a .${ext} extension but does not contain a valid image signature.`,
    };
  }

  if (file.size > MAX_TEXT_FILE_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" exceeds the 5 MB text/data conversion limit.`,
    };
  }

  const bytes = new Uint8Array(await readBlobAsArrayBuffer(file));
  // Reject binary files with NUL bytes
  for (let i = 0; i < Math.min(bytes.length, 4096); i++) {
    if (bytes[i] === 0) {
      return {
        ok: false,
        error: `"${file.name}" is a binary or unsupported file format.`,
      };
    }
  }

  let textContent: string;
  try {
    textContent = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      error: `"${file.name}" could not be decoded as valid UTF-8 text.`,
    };
  }

  const trimmed = textContent.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: `"${file.name}" contains no readable text content.`,
    };
  }

  let detectedTextFmt: UniversalFormat | null = null;
  if (ext === 'json') {
    try {
      JSON.parse(trimmed);
      detectedTextFmt = 'json';
    } catch {
      return { ok: false, error: `"${file.name}" has invalid JSON syntax.` };
    }
  } else if (ext === 'html' || ext === 'htm') {
    detectedTextFmt = 'html';
  } else if (ext === 'md' || ext === 'markdown') {
    detectedTextFmt = 'md';
  } else if (ext === 'csv') {
    detectedTextFmt = 'csv';
  } else if (ext === 'txt') {
    detectedTextFmt = 'txt';
  } else {
    // Content-based detection fallback
    if (
      (trimmed.startsWith('{') || trimmed.startsWith('[')) &&
      (() => {
        try {
          JSON.parse(trimmed);
          return true;
        } catch {
          return false;
        }
      })()
    ) {
      detectedTextFmt = 'json';
    } else if (/^<!doctype\s+html|<html[\s>]|<(body|table|h1|p)[\s>]/i.test(trimmed)) {
      detectedTextFmt = 'html';
    } else if (/^#{1,6}\s|^\s*[-*]\s|\*\*.+\*\*/m.test(trimmed)) {
      detectedTextFmt = 'md';
    } else if (trimmed.includes('\n') && trimmed.split('\n')[0].includes(',')) {
      detectedTextFmt = 'csv';
    } else {
      detectedTextFmt = 'txt';
    }
  }

  return {
    ok: true,
    item: {
      id: `${file.name}-${file.size}-${crypto.randomUUID?.() ?? String(Math.random())}`,
      file,
      detectedFormat: detectedTextFmt,
      bytes,
      textContent,
    },
  };
}

// ---------- BMP CODEC (24-bit & 32-bit uncompressed) ----------

export function decodeBmpToRgba(bytes: Uint8Array): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error('Invalid BMP file header.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pixelOffset = view.getUint32(10, true);
  const dibSize = view.getUint32(14, true);
  if (dibSize < 40) {
    throw new Error('Unsupported BMP DIB header version.');
  }
  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);
  const bpp = view.getUint16(28, true);
  const compression = view.getUint32(30, true);

  if (width <= 0 || height <= 0 || width > 8192 || height > 8192) {
    throw new Error('BMP dimensions are invalid or exceed 8192 px.');
  }
  if (compression !== 0 && !(compression === 3 && bpp === 32)) {
    throw new Error('Compressed BMP variants are not supported (only uncompressed 24/32-bit BMP).');
  }
  if (bpp !== 24 && bpp !== 32) {
    throw new Error(`Unsupported BMP bit depth (${bpp}-bit). Only 24-bit and 32-bit BMP are supported.`);
  }

  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;
  if (pixelOffset + rowSize * height > bytes.length) {
    throw new Error('BMP pixel data is truncated or corrupted.');
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  const bytesPerPx = bpp / 8;

  for (let row = 0; row < height; row++) {
    const srcRow = topDown ? row : height - 1 - row;
    const srcRowOffset = pixelOffset + srcRow * rowSize;
    for (let x = 0; x < width; x++) {
      const s = srcRowOffset + x * bytesPerPx;
      const d = (row * width + x) * 4;
      rgba[d] = bytes[s + 2];
      rgba[d + 1] = bytes[s + 1];
      rgba[d + 2] = bytes[s];
      rgba[d + 3] = bpp === 32 ? bytes[s + 3] : 255;
    }
  }

  return { width, height, rgba };
}

export function encodeRgbaToBmpBlob(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
): Blob {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowStride * height;
  const fileSize = 54 + pixelBytes;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // B
  out[1] = 0x4d; // M
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // 24-bit BGR
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelBytes, true);

  for (let y = 0; y < height; y++) {
    const dstRow = height - 1 - y;
    const dstOffset = 54 + dstRow * rowStride;
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const a = rgba[s + 3] / 255;
      const r = Math.round(rgba[s] * a + 255 * (1 - a));
      const g = Math.round(rgba[s + 1] * a + 255 * (1 - a));
      const b = Math.round(rgba[s + 2] * a + 255 * (1 - a));
      const d = dstOffset + x * 3;
      out[d] = b;
      out[d + 1] = g;
      out[d + 2] = r;
    }
  }

  return new Blob([out], { type: 'image/bmp' });
}

// ---------- TIFF CODEC (Baseline Uncompressed 8-bit Grayscale/RGB/RGBA) ----------

export function decodeTiffToRgba(bytes: Uint8Array): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  if (bytes.length < 8) {
    throw new Error('Invalid TIFF file header.');
  }
  const littleEndian =
    bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00;
  const bigEndian =
    bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a;
  if (!littleEndian && !bigEndian) {
    throw new Error('Invalid TIFF byte order signature.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ifdOffset = view.getUint32(4, littleEndian);
  if (ifdOffset + 2 > bytes.length) {
    throw new Error('TIFF IFD offset is out of bounds.');
  }

  const entryCount = view.getUint16(ifdOffset, littleEndian);
  let width = 0;
  let height = 0;
  let compression = 1;
  let photometric = 2;
  let samplesPerPixel = 3;
  let bitsPerSample: number[] = [];
  let stripOffsets: number[] = [];
  let stripByteCounts: number[] = [];

  function readTagValues(type: number, count: number, valueOrOffset: number): number[] {
    const typeSize = type === 3 ? 2 : type === 4 ? 4 : 1;
    const totalBytes = count * typeSize;
    const out: number[] = [];

    if (totalBytes <= 4) {
      if (type === 3) {
        if (littleEndian) {
          for (let i = 0; i < count; i++) {
            out.push((valueOrOffset >>> (i * 16)) & 0xffff);
          }
        } else {
          for (let i = 0; i < count; i++) {
            out.push((valueOrOffset >>> ((1 - i) * 16)) & 0xffff);
          }
        }
      } else {
        out.push(valueOrOffset);
      }
      return out;
    }

    if (valueOrOffset + totalBytes > bytes.length) {
      throw new Error('TIFF tag value offset is out of bounds.');
    }
    for (let i = 0; i < count; i++) {
      const pos = valueOrOffset + i * typeSize;
      if (type === 3) out.push(view.getUint16(pos, littleEndian));
      else if (type === 4) out.push(view.getUint32(pos, littleEndian));
      else out.push(bytes[pos]);
    }
    return out;
  }

  for (let i = 0; i < entryCount; i++) {
    const base = ifdOffset + 2 + i * 12;
    if (base + 12 > bytes.length) break;
    const tag = view.getUint16(base, littleEndian);
    const type = view.getUint16(base + 2, littleEndian);
    const count = view.getUint32(base + 4, littleEndian);
    const rawVal =
      type === 3 && count === 1
        ? view.getUint16(base + 8, littleEndian)
        : view.getUint32(base + 8, littleEndian);

    if (tag === 256) width = rawVal;
    else if (tag === 257) height = rawVal;
    else if (tag === 258) bitsPerSample = readTagValues(type, count, view.getUint32(base + 8, littleEndian));
    else if (tag === 259) compression = rawVal;
    else if (tag === 262) photometric = rawVal;
    else if (tag === 273) stripOffsets = readTagValues(type, count, view.getUint32(base + 8, littleEndian));
    else if (tag === 277) samplesPerPixel = rawVal;
    else if (tag === 279) stripByteCounts = readTagValues(type, count, view.getUint32(base + 8, littleEndian));
  }

  if (bitsPerSample.length > 0 && bitsPerSample.some((b) => b !== 8)) {
    throw new Error(
      `Unsupported TIFF bit depth (${bitsPerSample.join('/')}-bit). Only uncompressed 8-bit baseline TIFF is supported.`,
    );
  }

  if (compression !== 1) {
    throw new Error(
      `Compressed TIFF (compression=${compression}) is not supported. Please use uncompressed 8-bit baseline TIFF.`,
    );
  }
  if (width <= 0 || height <= 0 || width > 8192 || height > 8192) {
    throw new Error('TIFF dimensions are invalid or exceed 8192 px.');
  }
  if (stripOffsets.length === 0) {
    throw new Error('TIFF image contains no pixel strips.');
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  let pixelCursor = 0;
  const totalPixels = width * height;

  for (let sIdx = 0; sIdx < stripOffsets.length; sIdx++) {
    const start = stripOffsets[sIdx];
    const len = stripByteCounts[sIdx] ?? bytes.length - start;
    const end = Math.min(bytes.length, start + len);
    let pos = start;

    while (pos + samplesPerPixel <= end && pixelCursor < totalPixels) {
      const d = pixelCursor * 4;
      if (samplesPerPixel === 1) {
        const g = photometric === 0 ? 255 - bytes[pos] : bytes[pos];
        rgba[d] = g;
        rgba[d + 1] = g;
        rgba[d + 2] = g;
        rgba[d + 3] = 255;
      } else if (samplesPerPixel >= 3) {
        rgba[d] = bytes[pos];
        rgba[d + 1] = bytes[pos + 1];
        rgba[d + 2] = bytes[pos + 2];
        rgba[d + 3] = samplesPerPixel >= 4 ? bytes[pos + 3] : 255;
      }
      pos += samplesPerPixel;
      pixelCursor++;
    }
  }

  if (pixelCursor === 0) {
    throw new Error('TIFF pixel data could not be decoded.');
  }

  return { width, height, rgba };
}

export function encodeRgbaToTiffBlob(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
): Blob {
  const pixelByteCount = width * height * 4;
  const headerSize = 8;
  const pixelDataOffset = headerSize;
  const ifdOffset = pixelDataOffset + pixelByteCount;
  const tagCount = 10;
  const ifdSize = 2 + tagCount * 12 + 4;
  const extraOffset = ifdOffset + ifdSize;
  const bitsPerSampleBytes = 8; // 4 x uint16
  const totalSize = extraOffset + bitsPerSampleBytes;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // Header: Little-endian II * 42, first IFD offset
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  // Copy RGBA pixels
  out.set(rgba.subarray(0, pixelByteCount), pixelDataOffset);

  // BitsPerSample [8, 8, 8, 8]
  for (let i = 0; i < 4; i++) {
    view.setUint16(extraOffset + i * 2, 8, true);
  }

  // Write IFD entries in ascending tag order
  view.setUint16(ifdOffset, tagCount, true);
  let pos = ifdOffset + 2;
  const writeTag = (tag: number, type: number, count: number, val: number) => {
    view.setUint16(pos, tag, true);
    view.setUint16(pos + 2, type, true);
    view.setUint32(pos + 4, count, true);
    if (type === 3 && count === 1) {
      view.setUint16(pos + 8, val, true);
    } else {
      view.setUint32(pos + 8, val, true);
    }
    pos += 12;
  };

  writeTag(256, 4, 1, width); // ImageWidth
  writeTag(257, 4, 1, height); // ImageLength
  writeTag(258, 3, 4, extraOffset); // BitsPerSample
  writeTag(259, 3, 1, 1); // Compression = None
  writeTag(262, 3, 1, 2); // PhotometricInterpretation = RGB
  writeTag(273, 4, 1, pixelDataOffset); // StripOffsets
  writeTag(277, 3, 1, 4); // SamplesPerPixel = 4 (RGBA)
  writeTag(278, 4, 1, height); // RowsPerStrip
  writeTag(279, 4, 1, pixelByteCount); // StripByteCounts
  writeTag(338, 3, 1, 2); // ExtraSamples = Unassociated Alpha

  view.setUint32(pos, 0, true); // Next IFD = 0

  return new Blob([out], { type: 'image/tiff' });
}

// ---------- IMAGE PIPELINE ----------

async function decodeImageFileToRgba(
  detected: DetectedUniversalFile,
): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
  if (detected.detectedFormat === 'bmp') {
    return decodeBmpToRgba(detected.bytes);
  }
  if (detected.detectedFormat === 'tiff') {
    return decodeTiffToRgba(detected.bytes);
  }

  const blob = new Blob([new Uint8Array(detected.bytes)], {
    type: FORMAT_META[detected.detectedFormat].mimeType,
  });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image data is corrupted and could not be decoded.'));
      el.src = url;
    });

    assertSafeCanvasDimensions(
      Math.max(1, img.naturalWidth),
      Math.max(1, img.naturalHeight),
      'Source image',
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth);
    canvas.height = Math.max(1, img.naturalHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvasMemory(canvas);
      throw new Error('Browser 2D canvas context is unavailable.');
    }
    try {
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return {
        width: canvas.width,
        height: canvas.height,
        rgba: imgData.data,
      };
    } finally {
      releaseCanvasMemory(canvas);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encodeRgbaToTargetImage(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  target: 'png' | 'jpg' | 'webp' | 'bmp' | 'tiff',
): Promise<Blob> {
  if (target === 'bmp') {
    return encodeRgbaToBmpBlob(width, height, rgba);
  }
  if (target === 'tiff') {
    return encodeRgbaToTiffBlob(width, height, rgba);
  }

  assertSafeCanvasDimensions(width, height, 'Target image');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  const imgData = ctx.createImageData(width, height);
  if (target === 'jpg') {
    for (let i = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3] / 255;
      imgData.data[i] = Math.round(rgba[i] * a + 255 * (1 - a));
      imgData.data[i + 1] = Math.round(rgba[i + 1] * a + 255 * (1 - a));
      imgData.data[i + 2] = Math.round(rgba[i + 2] * a + 255 * (1 - a));
      imgData.data[i + 3] = 255;
    }
  } else {
    imgData.data.set(rgba);
  }
  ctx.putImageData(imgData, 0, 0);

  const mime = FORMAT_META[target].mimeType;
  try {
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size === 0) {
            reject(new Error(`Failed to encode ${target.toUpperCase()} image.`));
            return;
          }
          resolve(blob);
        },
        mime,
        target === 'png' ? undefined : 0.92,
      );
    });
  } finally {
    releaseCanvasMemory(canvas);
  }
}

// ---------- TEXT / DOCUMENT / DATA CONVERTERS ----------

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function sanitizeHref(url: string): string {
  const decoded = unescapeHtmlEntities(url).trim();
  if (/^https?:\/\//i.test(decoded) || /^mailto:/i.test(decoded) || decoded.startsWith('#')) {
    return escapeHtml(decoded);
  }
  return '#';
}

function formatInlineMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, url: string) => {
    const safeUrl = sanitizeHref(url);
    const isExternal = /^https?:\/\//i.test(safeUrl);
    const targetAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${safeUrl}"${targetAttrs}>${label}</a>`;
  });
  return out;
}

export function markdownToHtmlBody(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      closeLists();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        inCode = false;
        htmlParts.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
      }
      continue;
    }

    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (trimmed.length === 0) {
      closeLists();
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      closeLists();
      const lvl = headingMatch[1].length;
      htmlParts.push(`<h${lvl}>${formatInlineMarkdown(headingMatch[2])}</h${lvl}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      closeLists();
      htmlParts.push(`<blockquote>${formatInlineMarkdown(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(trimmed.replace(/^[-*+]\s+/, ''))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
      continue;
    }

    closeLists();
    htmlParts.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  closeLists();
  if (inCode) {
    htmlParts.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  }

  return htmlParts.join('\n');
}

export function markdownToHtmlDocument(md: string, title = 'Converted Document'): string {
  const body = markdownToHtmlBody(md);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#0f172a}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}pre{background:#f1f5f9;padding:12px;border-radius:6px;overflow:auto}</style>
</head>
<body>
${body}
</body>
</html>`;
}

export function markdownToPlainText(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?/, '').replace(/```$/, ''))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function isSafeMarkdownHref(href: string): boolean {
  const trimmed = href.trim();
  return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) || trimmed.startsWith('#');
}

const IGNORED_HTML_TAGS = new Set(['script', 'style', 'noscript', 'template']);

export function htmlToMarkdown(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  function inlineWalk(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent ?? '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (IGNORED_HTML_TAGS.has(tag)) return '';
    const inner = Array.from(el.childNodes).map(inlineWalk).join('');
    if (tag === 'strong' || tag === 'b') return `**${inner.trim()}**`;
    if (tag === 'em' || tag === 'i') return `*${inner.trim()}*`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'a') {
      const href = el.getAttribute('href') ?? '';
      return href && isSafeMarkdownHref(href) ? `[${inner.trim()}](${href.trim()})` : inner;
    }
    if (tag === 'br') return '\n';
    return inner;
  }

  const blocks: string[] = [];
  for (const el of Array.from(doc.body.children)) {
    const tag = el.tagName.toLowerCase();
    if (IGNORED_HTML_TAGS.has(tag)) continue;
    if (/^h[1-6]$/.test(tag)) {
      const hashes = '#'.repeat(Number(tag[1]));
      blocks.push(`${hashes} ${inlineWalk(el).trim()}`);
    } else if (tag === 'p') {
      const txt = inlineWalk(el).trim();
      if (txt) blocks.push(txt);
    } else if (tag === 'blockquote') {
      blocks.push(`> ${inlineWalk(el).trim()}`);
    } else if (tag === 'pre') {
      blocks.push(`\`\`\`\n${(el.textContent ?? '').trim()}\n\`\`\``);
    } else if (tag === 'ul') {
      const items = Array.from(el.querySelectorAll(':scope > li')).map(
        (li) => `- ${inlineWalk(li).trim()}`,
      );
      if (items.length) blocks.push(items.join('\n'));
    } else if (tag === 'ol') {
      const items = Array.from(el.querySelectorAll(':scope > li')).map(
        (li, idx) => `${idx + 1}. ${inlineWalk(li).trim()}`,
      );
      if (items.length) blocks.push(items.join('\n'));
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
        Array.from(tr.children).map((c) => (c.textContent ?? '').trim()),
      );
      if (rows.length > 0) {
        const header = `| ${rows[0].join(' | ')} |`;
        const sep = `| ${rows[0].map(() => '---').join(' | ')} |`;
        const body = rows.slice(1).map((r) => `| ${r.join(' | ')} |`);
        blocks.push([header, sep, ...body].join('\n'));
      }
    } else {
      const txt = inlineWalk(el).trim();
      if (txt) blocks.push(txt);
    }
  }

  return blocks.join('\n\n').trim() || (doc.body.textContent ?? '').trim();
}

export function htmlToPlainText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.body.querySelectorAll('script, style, noscript, template').forEach((node) => node.remove());
  const lines: string[] = [];
  for (const el of Array.from(doc.body.children)) {
    const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (txt) lines.push(txt);
  }
  return lines.join('\n\n') || (doc.body.textContent ?? '').trim();
}

function rowsToHtmlDocument(headers: string[], rows: Record<string, unknown>[], title: string): string {
  const thead = `<tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const tbody = rows
    .map(
      (r) =>
        `<tr>${headers.map((h) => `<td>${escapeHtml(String(r[h] ?? ''))}</td>`).join('')}</tr>`,
    )
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}th{background:#f1f5f9}</style>
</head>
<body>
<table>
<thead>${thead}</thead>
<tbody>
${tbody}
</tbody>
</table>
</body>
</html>`;
}

function rowsToMarkdownTable(headers: string[], rows: Record<string, unknown>[]): string {
  const escapePipe = (v: unknown) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const headerLine = `| ${headers.map(escapePipe).join(' | ')} |`;
  const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const bodyLines = rows.map(
    (r) => `| ${headers.map((h) => escapePipe(r[h])).join(' | ')} |`,
  );
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export async function convertUniversalFile(
  detected: DetectedUniversalFile,
  targetFormat: UniversalFormat,
): Promise<ConvertedUniversalResult> {
  const allowed = AVAILABLE_OUTPUTS[detected.detectedFormat];
  if (!allowed.includes(targetFormat)) {
    throw new Error(
      `Conversion from ${detected.detectedFormat.toUpperCase()} to ${targetFormat.toUpperCase()} is not supported.`,
    );
  }

  const baseName = stripFileExtension(detected.file.name).trim() || 'converted';
  const targetMeta = FORMAT_META[targetFormat];
  const outputFilename = `${baseName}.${targetMeta.ext}`;

  if (FORMAT_META[detected.detectedFormat].kind === 'image' && targetMeta.kind === 'image') {
    const decoded = await decodeImageFileToRgba(detected);
    const blob = await encodeRgbaToTargetImage(
      decoded.width,
      decoded.height,
      decoded.rgba,
      targetFormat as 'png' | 'jpg' | 'webp' | 'bmp' | 'tiff',
    );
    const previewImageUrl =
      targetFormat === 'png' || targetFormat === 'jpg' || targetFormat === 'webp' || targetFormat === 'bmp'
        ? URL.createObjectURL(blob)
        : undefined;

    return {
      sourceId: detected.id,
      sourceName: detected.file.name,
      sourceFormat: detected.detectedFormat,
      targetFormat,
      outputFilename,
      blob,
      previewImageUrl,
    };
  }

  const text = detected.textContent ?? '';
  let outputText = '';

  if (detected.detectedFormat === 'md') {
    outputText =
      targetFormat === 'html'
        ? markdownToHtmlDocument(text, baseName)
        : markdownToPlainText(text);
  } else if (detected.detectedFormat === 'html') {
    outputText = targetFormat === 'md' ? htmlToMarkdown(text) : htmlToPlainText(text);
  } else if (detected.detectedFormat === 'txt') {
    if (targetFormat === 'html') {
      const paras = text
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br />')}</p>`)
        .join('\n');
      outputText = `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="UTF-8" /><title>${escapeHtml(baseName)}</title></head>\n<body>\n${paras}\n</body>\n</html>`;
    } else {
      outputText = text.replace(/\r\n/g, '\n').trim();
    }
  } else if (detected.detectedFormat === 'csv') {
    const jsonRes = convertCsvToJson(text, ',', true);
    if (!jsonRes.ok) throw new Error(jsonRes.error);
    if (targetFormat === 'json') {
      outputText = jsonRes.output;
    } else {
      const rows = JSON.parse(jsonRes.output) as Record<string, unknown>[];
      const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
      if (headers.length === 0) throw new Error('CSV contains no tabular columns to convert.');
      outputText =
        targetFormat === 'html'
          ? rowsToHtmlDocument(headers, rows, baseName)
          : rowsToMarkdownTable(headers, rows);
    }
  } else if (detected.detectedFormat === 'json') {
    const parsed = JSON.parse(text) as unknown;
    if (targetFormat === 'csv') {
      const csvRes = convertJsonToCsv(text, ',');
      if (!csvRes.ok) throw new Error(csvRes.error);
      outputText = csvRes.output;
    } else if (targetFormat === 'txt') {
      outputText = JSON.stringify(parsed, null, 2);
    } else if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      typeof parsed[0] === 'object' &&
      parsed[0] !== null
    ) {
      const rows = parsed as Record<string, unknown>[];
      const headers = Array.from(
        new Set(rows.flatMap((r) => (typeof r === 'object' && r ? Object.keys(r) : []))),
      );
      outputText =
        targetFormat === 'html'
          ? rowsToHtmlDocument(headers, rows, baseName)
          : rowsToMarkdownTable(headers, rows);
    } else {
      const pretty = JSON.stringify(parsed, null, 2);
      outputText =
        targetFormat === 'html'
          ? `<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8" /><title>${escapeHtml(baseName)}</title></head><body><pre><code>${escapeHtml(pretty)}</code></pre></body></html>`
          : `\`\`\`json\n${pretty}\n\`\`\``;
    }
  }

  const blob = new Blob([outputText], { type: targetMeta.mimeType });
  return {
    sourceId: detected.id,
    sourceName: detected.file.name,
    sourceFormat: detected.detectedFormat,
    targetFormat,
    outputFilename,
    blob,
    previewText: outputText,
  };
}

export async function createUniversalZipBlob(
  results: ConvertedUniversalResult[],
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const r of results) {
    let name = sanitizeZipEntryName(r.outputFilename, 'converted-file');
    if (used.has(name)) {
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let n = 2;
      while (used.has(`${stem}-${n}${ext}`)) n++;
      name = `${stem}-${n}${ext}`;
    }
    used.add(name);
    zip.file(name, r.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

