import modelChecksums from './modelChecksums.json';

export const MODNET_QUANTIZED_SHA256 = modelChecksums.modnetQuantizedSha256;

export const TESSERACT_BEST_INT_BASE_URL = modelChecksums.tesseractBestIntBaseUrl;

/**
 * Trusted SHA-256 digests for each supported Tesseract 4.0.0_best_int `.traineddata.gz` pack,
 * independently verified against Hugging Face LFS OID (MODNet) and jsDelivr `@tesseract.js-data` releases.
 */
export const TESSERACT_BEST_INT_SHA256: Readonly<Record<string, string>> = Object.freeze({
  ...modelChecksums.tesseractBestIntSha256,
});

const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function normalizeSha256(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  return SHA256_HEX_RE.test(trimmed) ? trimmed : null;
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SHA-256 verification is unavailable in this environment.');
  }
  const digest = await subtle.digest('SHA-256', new Uint8Array(buffer));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function getExpectedTesseractSha256(langCode: string): string {
  const normalized = normalizeSha256(TESSERACT_BEST_INT_SHA256[langCode]);
  if (!normalized) {
    throw new Error(
      `Integrity check failed: no trusted SHA-256 checksum is registered for OCR language "${langCode}".`,
    );
  }
  return normalized;
}

export async function verifyBufferSha256(
  buffer: ArrayBuffer,
  expectedSha256: string | undefined | null,
  assetLabel: string,
): Promise<string> {
  const expected = normalizeSha256(expectedSha256);
  if (!expected) {
    throw new Error(
      `${assetLabel} cannot be loaded because no valid expected SHA-256 checksum was provided.`,
    );
  }
  const actual = await sha256Hex(buffer);
  if (actual !== expected) {
    throw new Error(
      `${assetLabel} failed SHA-256 integrity verification (expected ${expected.slice(0, 12)}..., got ${actual.slice(0, 12)}...). The asset was rejected; please retry.`,
    );
  }
  return actual;
}
