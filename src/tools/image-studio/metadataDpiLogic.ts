import { MAX_IMAGE_FILE_BYTES, readBlobAsArrayBuffer } from '../../utils/fileValidation';
import { roundToPrecision } from '../../utils/numbers';

export interface ImageMetadataEntry {
  key: string;
  value: string;
}

export interface ImageMetadataReport {
  fileName: string;
  fileSizeBytes: number;
  containerFormat: 'PNG' | 'JPEG' | 'WebP' | 'BMP' | 'TIFF' | 'HEIC' | 'Unknown';
  width: number | null;
  height: number | null;
  dpiX: number | null;
  dpiY: number | null;
  dpiSource: string;
  hasAlpha: boolean | null;
  colorDepthBits: number | null;
  hasExif: boolean;
  hasGpsTag: boolean;
  entries: ImageMetadataEntry[];
}

export interface PrintDimensionInfo {
  widthInches: number;
  heightInches: number;
  widthCm: number;
  heightCm: number;
  megapixels: number;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  return littleEndian
    ? bytes[offset] | (bytes[offset + 1] << 8)
    : (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) {
    return (
      (bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)) >>>
      0
    );
  }
  return readUint32BE(bytes, offset);
}

function decodeAscii(bytes: Uint8Array, start: number, length: number): string {
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const ch = bytes[i];
    if (ch === 0) break;
    if (ch >= 32 && ch <= 126) {
      out += String.fromCharCode(ch);
    }
  }
  return out.trim();
}

const TIFF_TYPE_SIZES: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  7: 1, // UNDEFINED
  9: 4, // SLONG
  10: 8, // SRATIONAL
};

const EXIF_TAG_NAMES: Record<number, string> = {
  0x010f: 'Camera Make',
  0x0110: 'Camera Model',
  0x0112: 'Orientation',
  0x011a: 'X Resolution',
  0x011b: 'Y Resolution',
  0x0128: 'Resolution Unit',
  0x0131: 'Software',
  0x0132: 'Modified Date',
  0x829a: 'Exposure Time',
  0x829d: 'Aperture (F-Number)',
  0x8827: 'ISO Speed',
  0x9003: 'Date Taken',
  0x920a: 'Focal Length',
  0xa001: 'Color Space',
  0xa002: 'Pixel Width',
  0xa003: 'Pixel Height',
};

function readExifValue(
  tiff: Uint8Array,
  littleEndian: boolean,
  type: number,
  count: number,
  valueOffsetBytes: number,
): string | number | null {
  const unitSize = TIFF_TYPE_SIZES[type] ?? 0;
  if (!unitSize || count <= 0) return null;
  const totalBytes = unitSize * count;
  const dataStart =
    totalBytes <= 4 ? valueOffsetBytes : readUint32(tiff, valueOffsetBytes, littleEndian);
  if (dataStart < 0 || dataStart + totalBytes > tiff.length) {
    return null;
  }

  if (type === 2) {
    return decodeAscii(tiff, dataStart, totalBytes);
  }
  if (type === 3 && count >= 1) {
    return readUint16(tiff, dataStart, littleEndian);
  }
  if (type === 4 && count >= 1) {
    return readUint32(tiff, dataStart, littleEndian);
  }
  if (type === 5 && count >= 1 && dataStart + 8 <= tiff.length) {
    const num = readUint32(tiff, dataStart, littleEndian);
    const den = readUint32(tiff, dataStart + 4, littleEndian);
    if (den === 0) return null;
    return num / den;
  }
  if (type === 10 && count >= 1 && dataStart + 8 <= tiff.length) {
    const num = readUint32(tiff, dataStart, littleEndian) | 0;
    const den = readUint32(tiff, dataStart + 4, littleEndian) | 0;
    if (den === 0) return null;
    return num / den;
  }
  return null;
}

interface ParsedTiffInfo {
  entries: ImageMetadataEntry[];
  dpiX: number | null;
  dpiY: number | null;
  hasGpsTag: boolean;
}

function parseTiffPayload(tiff: Uint8Array): ParsedTiffInfo {
  const entries: ImageMetadataEntry[] = [];
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let resolutionUnit = 2; // TIFF default: inches
  let hasGpsTag = false;

  if (tiff.length < 8) {
    return { entries, dpiX, dpiY, hasGpsTag };
  }

  const littleEndian = tiff[0] === 0x49 && tiff[1] === 0x49;
  const bigEndian = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!littleEndian && !bigEndian) {
    return { entries, dpiX, dpiY, hasGpsTag };
  }

  const magic42 = readUint16(tiff, 2, littleEndian);
  if (magic42 !== 42) {
    return { entries, dpiX, dpiY, hasGpsTag };
  }

  const ifd0Offset = readUint32(tiff, 4, littleEndian);
  const visitedOffsets = new Set<number>();

  let rawXRes: number | null = null;
  let rawYRes: number | null = null;

  function walkIfd(offset: number) {
    if (offset < 8 || offset + 2 > tiff.length || visitedOffsets.has(offset)) return;
    visitedOffsets.add(offset);
    const count = readUint16(tiff, offset, littleEndian);
    const subIfds: number[] = [];

    for (let i = 0; i < count; i++) {
      const entryOffset = offset + 2 + i * 12;
      if (entryOffset + 12 > tiff.length) break;
      const tag = readUint16(tiff, entryOffset, littleEndian);
      const type = readUint16(tiff, entryOffset + 2, littleEndian);
      const valCount = readUint32(tiff, entryOffset + 4, littleEndian);
      const valueFieldOffset = entryOffset + 8;

      if (tag === 0x8769) {
        // ExifIFD pointer
        const ptr = readUint32(tiff, valueFieldOffset, littleEndian);
        subIfds.push(ptr);
        continue;
      }
      if (tag === 0x8825) {
        hasGpsTag = true;
        entries.push({ key: 'GPS Metadata', value: 'Present in EXIF' });
        continue;
      }

      const value = readExifValue(tiff, littleEndian, type, valCount, valueFieldOffset);
      if (value === null || value === '') continue;

      if (tag === 0x011a && typeof value === 'number') {
        rawXRes = value;
      } else if (tag === 0x011b && typeof value === 'number') {
        rawYRes = value;
      } else if (tag === 0x0128 && typeof value === 'number') {
        resolutionUnit = value;
      }

      const name = EXIF_TAG_NAMES[tag];
      if (name) {
        let formatted = String(value);
        if (tag === 0x829a && typeof value === 'number') {
          formatted = value < 1 && value > 0 ? `1/${Math.round(1 / value)} s` : `${roundToPrecision(value, 3)} s`;
        } else if (tag === 0x829d && typeof value === 'number') {
          formatted = `f/${roundToPrecision(value, 1)}`;
        } else if (tag === 0x920a && typeof value === 'number') {
          formatted = `${roundToPrecision(value, 1)} mm`;
        } else if (tag === 0x0128 && typeof value === 'number') {
          formatted = value === 2 ? 'Inches (DPI)' : value === 3 ? 'Centimeters (DPCM)' : String(value);
        } else if (tag === 0xa001 && typeof value === 'number') {
          formatted = value === 1 ? 'sRGB' : value === 65535 ? 'Uncalibrated' : String(value);
        } else if (typeof value === 'number') {
          formatted = String(roundToPrecision(value, 2));
        }
        entries.push({ key: name, value: formatted });
      }
    }

    for (const subOffset of subIfds) {
      walkIfd(subOffset);
    }
  }

  walkIfd(ifd0Offset);

  if (rawXRes !== null && rawXRes > 0) {
    dpiX =
      resolutionUnit === 3
        ? roundToPrecision(rawXRes * 2.54, 1)
        : resolutionUnit === 2
          ? roundToPrecision(rawXRes, 1)
          : null;
  }
  if (rawYRes !== null && rawYRes > 0) {
    dpiY =
      resolutionUnit === 3
        ? roundToPrecision(rawYRes * 2.54, 1)
        : resolutionUnit === 2
          ? roundToPrecision(rawYRes, 1)
          : null;
  }

  return { entries, dpiX, dpiY, hasGpsTag };
}

function parsePngMetadata(bytes: Uint8Array, base: ImageMetadataReport): ImageMetadataReport {
  const report = { ...base, containerFormat: 'PNG' as const, entries: [...base.entries] };
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = decodeAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'IHDR' && length >= 13) {
      report.width = readUint32BE(bytes, dataStart);
      report.height = readUint32BE(bytes, dataStart + 4);
      const bitDepth = bytes[dataStart + 8];
      const colorType = bytes[dataStart + 9];
      report.colorDepthBits = bitDepth;
      report.hasAlpha = colorType === 4 || colorType === 6;
      const colorNames: Record<number, string> = {
        0: 'Grayscale',
        2: 'RGB',
        3: 'Indexed Palette',
        4: 'Grayscale + Alpha',
        6: 'RGBA (Truecolor + Alpha)',
      };
      report.entries.push({
        key: 'Color Type',
        value: `${colorNames[colorType] ?? `Type ${colorType}`} (${bitDepth}-bit)`,
      });
    } else if (type === 'pHYs' && length >= 9) {
      const ppuX = readUint32BE(bytes, dataStart);
      const ppuY = readUint32BE(bytes, dataStart + 4);
      const unit = bytes[dataStart + 8];
      if (unit === 1 && ppuX > 0 && ppuY > 0) {
        report.dpiX = Math.round(ppuX * 0.0254);
        report.dpiY = Math.round(ppuY * 0.0254);
        report.dpiSource = 'PNG pHYs chunk';
        report.entries.push({
          key: 'Physical Pixel Density',
          value: `${ppuX} x ${ppuY} px/m (${report.dpiX} x ${report.dpiY} DPI)`,
        });
      }
    } else if (type === 'tEXt' && length > 0) {
      const chunkBytes = bytes.subarray(dataStart, dataEnd);
      const nul = chunkBytes.indexOf(0);
      if (nul > 0) {
        const key = decodeAscii(chunkBytes, 0, nul);
        const val = decodeAscii(chunkBytes, nul + 1, chunkBytes.length - nul - 1);
        if (key && val) {
          report.entries.push({ key: `PNG Text: ${key}`, value: val.slice(0, 180) });
        }
      }
    } else if (type === 'eXIf' && length >= 8) {
      report.hasExif = true;
      const parsed = parseTiffPayload(bytes.subarray(dataStart, dataEnd));
      report.entries.push(...parsed.entries);
      if (parsed.hasGpsTag) report.hasGpsTag = true;
      if (report.dpiX === null && parsed.dpiX !== null) {
        report.dpiX = parsed.dpiX;
        report.dpiY = parsed.dpiY;
        report.dpiSource = 'PNG eXIf chunk';
      }
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  return report;
}

function parseJpegMetadata(bytes: Uint8Array, base: ImageMetadataReport): ImageMetadataReport {
  const report = {
    ...base,
    containerFormat: 'JPEG' as const,
    hasAlpha: false,
    entries: [...base.entries],
  };

  let offset = 2;
  let jfifDpiX: number | null = null;
  let jfifDpiY: number | null = null;
  let exifDpiX: number | null = null;
  let exifDpiY: number | null = null;

  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker >= 0xd0 && marker <= 0xd8) continue;
    if (offset + 2 > bytes.length) break;
    const segLen = readUint16BE(bytes, offset);
    if (segLen < 2 || offset + segLen > bytes.length) break;
    const segStart = offset + 2;

    if (marker === 0xe0 && segLen >= 16) {
      // APP0 JFIF
      const sig = decodeAscii(bytes, segStart, 5);
      if (sig === 'JFIF') {
        const units = bytes[segStart + 7];
        const xDensity = readUint16BE(bytes, segStart + 8);
        const yDensity = readUint16BE(bytes, segStart + 10);
        if (units === 1 && xDensity > 0 && yDensity > 0) {
          jfifDpiX = xDensity;
          jfifDpiY = yDensity;
        } else if (units === 2 && xDensity > 0 && yDensity > 0) {
          jfifDpiX = roundToPrecision(xDensity * 2.54, 1);
          jfifDpiY = roundToPrecision(yDensity * 2.54, 1);
        }
      }
    } else if (marker === 0xe1 && segLen >= 10) {
      const sig = decodeAscii(bytes, segStart, 6);
      if (sig === 'Exif') {
        report.hasExif = true;
        const parsed = parseTiffPayload(bytes.subarray(segStart + 6, offset + segLen));
        report.entries.push(...parsed.entries);
        if (parsed.hasGpsTag) report.hasGpsTag = true;
        if (parsed.dpiX !== null) {
          exifDpiX = parsed.dpiX;
          exifDpiY = parsed.dpiY;
        }
      }
    } else if (
      (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) &&
      segLen >= 9
    ) {
      report.colorDepthBits = bytes[segStart];
      report.height = readUint16BE(bytes, segStart + 1);
      report.width = readUint16BE(bytes, segStart + 3);
      const components = bytes[segStart + 5];
      report.entries.push({
        key: 'JPEG Encoding',
        value: `${marker === 0xc2 ? 'Progressive' : 'Baseline'} (${components} channel${components === 1 ? '' : 's'})`,
      });
    }

    offset += segLen;
  }

  if (exifDpiX !== null) {
    report.dpiX = exifDpiX;
    report.dpiY = exifDpiY ?? exifDpiX;
    report.dpiSource = 'JPEG EXIF IFD0';
  } else if (jfifDpiX !== null) {
    report.dpiX = jfifDpiX;
    report.dpiY = jfifDpiY ?? jfifDpiX;
    report.dpiSource = 'JPEG JFIF APP0';
  }

  return report;
}

function parseWebpMetadata(bytes: Uint8Array, base: ImageMetadataReport): ImageMetadataReport {
  const report = { ...base, containerFormat: 'WebP' as const, entries: [...base.entries] };
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourcc = decodeAscii(bytes, offset, 4);
    const chunkSize = readUint32(bytes, offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(bytes.length, dataStart + chunkSize);

    if (fourcc === 'VP8X' && chunkSize >= 10 && dataStart + 10 <= bytes.length) {
      const flags = bytes[dataStart];
      report.hasAlpha = (flags & 0x10) !== 0;
      const wMinus1 =
        bytes[dataStart + 4] | (bytes[dataStart + 5] << 8) | (bytes[dataStart + 6] << 16);
      const hMinus1 =
        bytes[dataStart + 7] | (bytes[dataStart + 8] << 8) | (bytes[dataStart + 9] << 16);
      report.width = wMinus1 + 1;
      report.height = hMinus1 + 1;
    } else if (fourcc === 'VP8 ' && chunkSize >= 10 && dataStart + 10 <= bytes.length) {
      if (
        bytes[dataStart + 3] === 0x9d &&
        bytes[dataStart + 4] === 0x01 &&
        bytes[dataStart + 5] === 0x2a
      ) {
        report.width = readUint16(bytes, dataStart + 6, true) & 0x3fff;
        report.height = readUint16(bytes, dataStart + 8, true) & 0x3fff;
        if (report.hasAlpha === null) report.hasAlpha = false;
      }
    } else if (fourcc === 'VP8L' && chunkSize >= 5 && dataStart + 5 <= bytes.length) {
      const bits = readUint32(bytes, dataStart + 1, true);
      report.width = (bits & 0x3fff) + 1;
      report.height = ((bits >> 14) & 0x3fff) + 1;
      report.hasAlpha = ((bits >> 28) & 1) === 1;
    } else if (fourcc === 'EXIF' && chunkSize >= 8) {
      report.hasExif = true;
      const exifSlice =
        decodeAscii(bytes, dataStart, 4) === 'Exif'
          ? bytes.subarray(dataStart + 6, dataEnd)
          : bytes.subarray(dataStart, dataEnd);
      const parsed = parseTiffPayload(exifSlice);
      report.entries.push(...parsed.entries);
      if (parsed.hasGpsTag) report.hasGpsTag = true;
      if (parsed.dpiX !== null) {
        report.dpiX = parsed.dpiX;
        report.dpiY = parsed.dpiY;
        report.dpiSource = 'WebP EXIF chunk';
      }
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return report;
}

function parseBmpMetadata(bytes: Uint8Array, base: ImageMetadataReport): ImageMetadataReport {
  const report = { ...base, containerFormat: 'BMP' as const, entries: [...base.entries] };
  if (bytes.length >= 46) {
    report.width = readUint32(bytes, 18, true);
    report.height = Math.abs(readUint32(bytes, 22, true) | 0);
    report.colorDepthBits = readUint16(bytes, 28, true);
    report.hasAlpha = report.colorDepthBits === 32;
    const xPpm = readUint32(bytes, 38, true);
    const yPpm = readUint32(bytes, 42, true);
    if (xPpm > 0 && yPpm > 0) {
      report.dpiX = Math.round(xPpm * 0.0254);
      report.dpiY = Math.round(yPpm * 0.0254);
      report.dpiSource = 'BMP DIB header';
    }
  }
  return report;
}

export async function inspectImageMetadata(file: File): Promise<ImageMetadataReport> {
  if (file.size === 0) {
    throw new Error(`${file.name} is empty (0 bytes).`);
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error(`${file.name} exceeds the 25 MB browser limit.`);
  }
  const bytes = new Uint8Array(await readBlobAsArrayBuffer(file));
  const base: ImageMetadataReport = {
    fileName: file.name,
    fileSizeBytes: file.size,
    containerFormat: 'Unknown',
    width: null,
    height: null,
    dpiX: null,
    dpiY: null,
    dpiSource: 'Not embedded (standard screen default: 72 or 96 DPI)',
    hasAlpha: null,
    colorDepthBits: null,
    hasExif: false,
    hasGpsTag: false,
    entries: [],
  };

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return parsePngMetadata(bytes, base);
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return parseJpegMetadata(bytes, base);
  }

  if (
    bytes.length >= 12 &&
    decodeAscii(bytes, 0, 4) === 'RIFF' &&
    decodeAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return parseWebpMetadata(bytes, base);
  }

  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return parseBmpMetadata(bytes, base);
  }

  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
  ) {
    const parsed = parseTiffPayload(bytes);
    return {
      ...base,
      containerFormat: 'TIFF',
      dpiX: parsed.dpiX,
      dpiY: parsed.dpiY,
      dpiSource: parsed.dpiX ? 'TIFF IFD0 tags' : base.dpiSource,
      hasExif: parsed.entries.length > 0,
      hasGpsTag: parsed.hasGpsTag,
      entries: parsed.entries,
    };
  }

  if (bytes.length >= 12 && decodeAscii(bytes, 4, 4) === 'ftyp') {
    const brand = decodeAscii(bytes, 8, 4);
    return {
      ...base,
      containerFormat: 'HEIC',
      entries: [{ key: 'ISO BMFF Brand', value: brand || 'heic' }],
    };
  }

  return base;
}

export function computePrintDimensions(
  widthPx: number,
  heightPx: number,
  dpi: number,
): PrintDimensionInfo {
  const safeDpi = Math.max(1, dpi);
  const widthInches = roundToPrecision(widthPx / safeDpi, 2);
  const heightInches = roundToPrecision(heightPx / safeDpi, 2);
  return {
    widthInches,
    heightInches,
    widthCm: roundToPrecision(widthInches * 2.54, 2),
    heightCm: roundToPrecision(heightInches * 2.54, 2),
    megapixels: roundToPrecision((widthPx * heightPx) / 1_000_000, 2),
  };
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ ((crc & 1) !== 0 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildPngPhysChunk(dpi: number): Uint8Array {
  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9, false);
  chunk[4] = 0x70; // 'p'
  chunk[5] = 0x48; // 'H'
  chunk[6] = 0x59; // 'Y'
  chunk[7] = 0x73; // 's'
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  chunk[16] = 1; // meter
  const crc = crc32(chunk.subarray(4, 17));
  view.setUint32(17, crc, false);
  return chunk;
}

/**
 * Updates or embeds physical DPI metadata directly into PNG (pHYs) or JPEG (APP0 JFIF)
 * without re-encoding image pixels.
 */
function updateExifDpiInTiff(tiff: Uint8Array, dpi: number): void {
  if (tiff.length < 10) return;
  const endian = decodeAscii(tiff, 0, 2);
  const littleEndian = endian === 'II';
  if (!littleEndian && endian !== 'MM') return;
  if (readUint16(tiff, 2, littleEndian) !== 42) return;

  const ifd0Offset = readUint32(tiff, 4, littleEndian);
  if (ifd0Offset < 8 || ifd0Offset + 2 > tiff.length) return;
  const count = readUint16(tiff, ifd0Offset, littleEndian);

  const writeUint16 = (pos: number, value: number) => {
    if (pos + 2 > tiff.length) return;
    if (littleEndian) {
      tiff[pos] = value & 0xff;
      tiff[pos + 1] = (value >> 8) & 0xff;
    } else {
      tiff[pos] = (value >> 8) & 0xff;
      tiff[pos + 1] = value & 0xff;
    }
  };

  const writeUint32 = (pos: number, value: number) => {
    if (pos + 4 > tiff.length) return;
    if (littleEndian) {
      tiff[pos] = value & 0xff;
      tiff[pos + 1] = (value >> 8) & 0xff;
      tiff[pos + 2] = (value >> 16) & 0xff;
      tiff[pos + 3] = (value >> 24) & 0xff;
    } else {
      tiff[pos] = (value >> 24) & 0xff;
      tiff[pos + 1] = (value >> 16) & 0xff;
      tiff[pos + 2] = (value >> 8) & 0xff;
      tiff[pos + 3] = value & 0xff;
    }
  };

  for (let i = 0; i < count; i++) {
    const entryOffset = ifd0Offset + 2 + i * 12;
    if (entryOffset + 12 > tiff.length) break;
    const tag = readUint16(tiff, entryOffset, littleEndian);
    const type = readUint16(tiff, entryOffset + 2, littleEndian);
    const valCount = readUint32(tiff, entryOffset + 4, littleEndian);
    const valueFieldOffset = entryOffset + 8;

    if ((tag === 0x011a || tag === 0x011b) && type === 5 && valCount === 1) {
      const valOffset = readUint32(tiff, valueFieldOffset, littleEndian);
      if (valOffset + 8 <= tiff.length) {
        writeUint32(valOffset, dpi);
        writeUint32(valOffset + 4, 1);
      }
    } else if (tag === 0x0128 && type === 3 && valCount === 1) {
      writeUint16(valueFieldOffset, 2); // 2 = Inches (DPI)
    }
  }
}

function updateJpegExifDpiSegments(jpegBytes: Uint8Array, dpi: number): void {
  let offset = 2;
  while (offset + 4 <= jpegBytes.length) {
    if (jpegBytes[offset] !== 0xff) break;
    while (offset < jpegBytes.length && jpegBytes[offset] === 0xff) offset++;
    if (offset >= jpegBytes.length) break;
    const marker = jpegBytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd8) continue;
    if (offset + 2 > jpegBytes.length) break;
    const segLen = readUint16BE(jpegBytes, offset);
    if (segLen < 2 || offset + segLen > jpegBytes.length) break;
    const segStart = offset + 2;
    if (marker === 0xe1 && segLen >= 10 && decodeAscii(jpegBytes, segStart, 6) === 'Exif') {
      updateExifDpiInTiff(jpegBytes.subarray(segStart + 6, offset + segLen), dpi);
    }
    offset += segLen;
  }
}

export function rewriteImageDpiBytes(
  bytes: Uint8Array,
  format: 'PNG' | 'JPEG',
  targetDpi: number,
): Uint8Array {
  const clampedDpi = Math.max(1, Math.min(2400, Math.round(targetDpi)));

  if (format === 'PNG') {
    const parts: Uint8Array[] = [bytes.subarray(0, 8)];
    let offset = 8;
    let physWritten = false;
    const physChunk = buildPngPhysChunk(clampedDpi);

    while (offset + 12 <= bytes.length) {
      const length = readUint32BE(bytes, offset);
      const type = decodeAscii(bytes, offset + 4, 4);
      const totalChunkLen = 12 + length;
      if (offset + totalChunkLen > bytes.length) break;

      if (type === 'pHYs') {
        if (!physWritten) {
          parts.push(physChunk);
          physWritten = true;
        }
      } else {
        parts.push(bytes.subarray(offset, offset + totalChunkLen));
        if (type === 'IHDR' && !physWritten) {
          parts.push(physChunk);
          physWritten = true;
        }
      }
      offset += totalChunkLen;
    }

    const totalSize = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(totalSize);
    let cursor = 0;
    for (const part of parts) {
      out.set(part, cursor);
      cursor += part.length;
    }
    return out;
  }

  // JPEG: build clean 18-byte JFIF APP0 marker and replace existing APP0 or insert after SOI
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // v1.1
    0x01, // units = DPI
    (clampedDpi >> 8) & 0xff, clampedDpi & 0xff,
    (clampedDpi >> 8) & 0xff, clampedDpi & 0xff,
    0x00, 0x00,
  ]);

  let pos = 2;
  if (
    bytes.length >= 6 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    decodeAscii(bytes, 6, 5) === 'JFIF'
  ) {
    const existingLen = readUint16BE(bytes, 4);
    pos = 4 + existingLen;
  }

  const tail = bytes.subarray(pos);
  const out = new Uint8Array(2 + app0.length + tail.length);
  out.set([0xff, 0xd8], 0);
  out.set(app0, 2);
  out.set(tail, 2 + app0.length);
  updateJpegExifDpiSegments(out, clampedDpi);
  return out;
}
