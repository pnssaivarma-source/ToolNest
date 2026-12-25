import { describe, expect, it, vi } from 'vitest';
import { OCR_LANGUAGES } from '../tools/ocr-tool/ocrLogic';
import {
  readCachedBinaryAsset,
  writeCachedBinaryAsset,
} from './modelCache';
import {
  getExpectedTesseractSha256,
  MODNET_QUANTIZED_SHA256,
  normalizeSha256,
  sha256Hex,
  TESSERACT_BEST_INT_SHA256,
  verifyBufferSha256,
} from './modelIntegrity';

function createMemoryCacheStorage() {
  const stores = new Map<string, Map<string, Response>>();
  return {
    stores,
    cacheStorage: {
      async open(name: string) {
        let store = stores.get(name);
        if (!store) {
          store = new Map();
          stores.set(name, store);
        }
        return {
          async match(key: string) {
            const hit = store!.get(key);
            return hit ? hit.clone() : undefined;
          },
          async put(key: string, res: Response) {
            store!.set(key, res.clone());
          },
          async delete(key: string) {
            return store!.delete(key);
          },
        };
      },
      async delete(name: string) {
        return stores.delete(name);
      },
    },
  };
}

describe('modelIntegrity SHA-256 verification', () => {
  it('registers valid 64-hex SHA-256 digests for MODNet and all supported OCR languages', () => {
    expect(normalizeSha256(MODNET_QUANTIZED_SHA256)).toBe(MODNET_QUANTIZED_SHA256);

    for (const option of OCR_LANGUAGES) {
      for (const code of option.code.split('+')) {
        const expected = getExpectedTesseractSha256(code);
        expect(expected).toMatch(/^[0-9a-f]{64}$/);
        expect(TESSERACT_BEST_INT_SHA256[code]).toBe(expected);
      }
    }

    expect(() => getExpectedTesseractSha256('unknown_lang')).toThrow(
      /no trusted SHA-256 checksum/i,
    );
  });

  it('verifies matching SHA-256 digests and rejects missing or mismatched checksums', async () => {
    const payload = new Uint8Array(2048).fill(42);
    const actualHex = await sha256Hex(payload.buffer);

    await expect(
      verifyBufferSha256(payload.buffer, actualHex.toUpperCase(), 'Test Model'),
    ).resolves.toBe(actualHex);

    await expect(
      verifyBufferSha256(payload.buffer, '', 'Test Model'),
    ).rejects.toThrow(/no valid expected SHA-256 checksum/i);

    await expect(
      verifyBufferSha256(payload.buffer, undefined, 'Test Model'),
    ).rejects.toThrow(/no valid expected SHA-256 checksum/i);

    const wrongHash = '0'.repeat(64);
    await expect(
      verifyBufferSha256(payload.buffer, wrongHash, 'Test Model'),
    ).rejects.toThrow(/failed SHA-256 integrity verification/i);
  });

  it('rejects mismatched or missing checksums when reading or writing modelCache', async () => {
    const mem = createMemoryCacheStorage();
    vi.stubGlobal('caches', mem.cacheStorage);

    try {
      const payload = new Uint8Array(2048).fill(9);
      const validHash = await sha256Hex(payload.buffer);
      const wrongHash = 'f'.repeat(64);
      const url = 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx';

      // Writing with wrong or empty hash is rejected
      await expect(
        writeCachedBinaryAsset({
          url,
          version: 'v2',
          buffer: payload.buffer,
          minBytes: 1000,
          expectedSha256: wrongHash,
        }),
      ).resolves.toBe(false);

      await expect(
        writeCachedBinaryAsset({
          url,
          version: 'v2',
          buffer: payload.buffer,
          minBytes: 1000,
          expectedSha256: '',
        }),
      ).resolves.toBe(false);

      // Writing with matching hash succeeds
      const now = 1_700_000_000_000;
      await expect(
        writeCachedBinaryAsset({
          url,
          version: 'v2',
          buffer: payload.buffer,
          minBytes: 1000,
          expectedSha256: validHash,
          ttlMs: 60_000,
          now,
        }),
      ).resolves.toBe(true);

      // Reading with matching hash hits
      const okRead = await readCachedBinaryAsset({
        url,
        version: 'v2',
        minBytes: 1000,
        expectedSha256: validHash,
        now: now + 1000,
      });
      expect(okRead.hit).toBe(true);

      // Reading with wrong hash rejects & evicts cache entry
      const tamperedRead = await readCachedBinaryAsset({
        url,
        version: 'v2',
        minBytes: 1000,
        expectedSha256: wrongHash,
        now: now + 1000,
      });
      expect(tamperedRead.hit).toBe(false);
      expect(tamperedRead.reason).toBe('checksum-mismatch');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
