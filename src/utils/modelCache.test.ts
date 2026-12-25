import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVersionedCacheKey,
  evictCachedBinaryAsset,
  isLikelyHtmlOrTextErrorPayload,
  LEGACY_MODEL_CACHE_STORES,
  MODEL_CACHE_STORE,
  readCachedBinaryAsset,
  validateBinaryModelBytes,
  writeCachedBinaryAsset,
} from './modelCache';
import {
  clearOcrLanguageCacheMeta,
  markOcrLanguageCached,
  resolveOcrCacheMethod,
} from '../tools/ocr-tool/ocrLogic';

function createMemoryCacheStorage() {
  const stores = new Map<string, Map<string, Response>>();
  const ensureStore = (name: string) => {
    let store = stores.get(name);
    if (!store) {
      store = new Map();
      stores.set(name, store);
    }
    return store;
  };

  return {
    stores,
    cacheStorage: {
      async open(name: string) {
        const store = ensureStore(name);
        return {
          async match(key: string) {
            const hit = store.get(key);
            return hit ? hit.clone() : undefined;
          },
          async put(key: string, res: Response) {
            store.set(key, res.clone());
          },
          async delete(key: string) {
            return store.delete(key);
          },
        };
      },
      async delete(name: string) {
        return stores.delete(name);
      },
    },
  };
}

describe('modelCache & version-aware caching', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('rejects truncated or HTML/JSON error payloads', () => {
    const htmlBytes = new TextEncoder().encode('<!doctype html><html>404</html>');
    expect(isLikelyHtmlOrTextErrorPayload(htmlBytes)).toBe(true);
    expect(validateBinaryModelBytes(htmlBytes.buffer, 10).ok).toBe(false);

    const truncated = new Uint8Array([0x08, 0x03, 0x12, 0x00]);
    expect(validateBinaryModelBytes(truncated.buffer, 1000).ok).toBe(false);

    const validOnnxHeader = new Uint8Array(2048);
    validOnnxHeader[0] = 0x08;
    validOnnxHeader[1] = 0x08;
    expect(isLikelyHtmlOrTextErrorPayload(validOnnxHeader)).toBe(false);
    expect(validateBinaryModelBytes(validOnnxHeader.buffer, 1024).ok).toBe(true);
  });

  it('stores versioned binaries, hits on repeat access, expires on TTL, and invalidates old versions', async () => {
    const mem = createMemoryCacheStorage();
    vi.stubGlobal('caches', mem.cacheStorage);

    try {
      mem.stores.set(LEGACY_MODEL_CACHE_STORES[0], new Map());
      const modelUrl = 'https://models.example.com/modnet/model_quantized.onnx';
      const payload = new Uint8Array(1500).fill(7);
      const t0 = 1_700_000_000_000;

      const wrote = await writeCachedBinaryAsset({
        url: modelUrl,
        version: 'v1',
        buffer: payload.buffer,
        minBytes: 1000,
        ttlMs: 10_000,
        now: t0,
      });
      expect(wrote).toBe(true);
      expect(mem.stores.has(LEGACY_MODEL_CACHE_STORES[0])).toBe(false);

      const hit = await readCachedBinaryAsset({
        url: modelUrl,
        version: 'v1',
        minBytes: 1000,
        now: t0 + 5_000,
      });
      expect(hit.hit).toBe(true);
      expect(hit.buffer?.byteLength).toBe(1500);

      // Different version forces miss cleanly
      const verMiss = await readCachedBinaryAsset({
        url: modelUrl,
        version: 'v2',
        minBytes: 1000,
        now: t0 + 5_000,
      });
      expect(verMiss.hit).toBe(false);

      // Expired TTL deletes stale cache entry
      const expired = await readCachedBinaryAsset({
        url: modelUrl,
        version: 'v1',
        minBytes: 1000,
        now: t0 + 20_000,
      });
      expect(expired.hit).toBe(false);
      expect(expired.reason).toBe('expired');
      expect(
        mem.stores.get(MODEL_CACHE_STORE)?.has(buildVersionedCacheKey(modelUrl, 'v1')),
      ).toBe(false);

      // Explicit eviction removes corrupt weights
      await writeCachedBinaryAsset({
        url: modelUrl,
        version: 'v3',
        buffer: payload.buffer,
        minBytes: 1000,
        ttlMs: 10_000,
        now: t0,
      });
      await evictCachedBinaryAsset(modelUrl, 'v3');
      const evicted = await readCachedBinaryAsset({
        url: modelUrl,
        version: 'v3',
        minBytes: 1000,
        now: t0 + 100,
      });
      expect(evicted.hit).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('tracks OCR language cache metadata with version and TTL expiration', () => {
    const t0 = 1_700_000_000_000;
    expect(resolveOcrCacheMethod('eng', '2026-12', t0)).toBe('write');

    markOcrLanguageCached('eng', '2026-12', 1000 * 60 * 60, t0);
    expect(resolveOcrCacheMethod('eng', '2026-12', t0 + 5000)).toBe('write');
    expect(resolveOcrCacheMethod('eng', '2027-01', t0 + 5000)).toBe('refresh');
    expect(resolveOcrCacheMethod('eng', '2026-12', t0 + 1000 * 60 * 61)).toBe('refresh');

    clearOcrLanguageCacheMeta('eng');
    expect(resolveOcrCacheMethod('eng', '2026-12', t0 + 1000 * 60 * 61)).toBe('write');
  });
});
