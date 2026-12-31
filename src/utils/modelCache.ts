import { DEFAULT_MODEL_CACHE_TTL_MS } from '../config/modelStorageConfig';
import { normalizeSha256, verifyBufferSha256 } from './modelIntegrity';

export const MODEL_CACHE_STORE = 'toolspear-model-assets-v2';
export const LEGACY_MODEL_CACHE_STORES = ['toolspear-onnx-models-v1'];

export interface CachedBinaryLookupResult {
  hit: boolean;
  buffer: ArrayBuffer | null;
  reason?:
    | 'miss'
    | 'expired'
    | 'version-mismatch'
    | 'corrupted'
    | 'checksum-mismatch'
    | 'unavailable';
}

export function buildVersionedCacheKey(url: string, version: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}tl_v=${encodeURIComponent(version)}`;
}

export function isLikelyHtmlOrTextErrorPayload(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return true;
  // Inspect leading non-whitespace ASCII bytes for HTML/XML/JSON error responses
  const limit = Math.min(bytes.byteLength, 128);
  let i = 0;
  while (i < limit && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) {
    i++;
  }
  if (i >= limit) return false;
  const snippet = String.fromCharCode(...bytes.slice(i, Math.min(i + 24, limit))).toLowerCase();
  return (
    snippet.startsWith('<!doctype') ||
    snippet.startsWith('<html') ||
    snippet.startsWith('<?xml') ||
    snippet.startsWith('<error') ||
    snippet.startsWith('{"error"')
  );
}

export function validateBinaryModelBytes(
  buffer: ArrayBuffer,
  minBytes: number,
): { ok: true } | { ok: false; reason: string } {
  if (buffer.byteLength < minBytes) {
    return {
      ok: false,
      reason: `Downloaded model asset is truncated (${buffer.byteLength} bytes, expected at least ${minBytes} bytes).`,
    };
  }
  if (isLikelyHtmlOrTextErrorPayload(new Uint8Array(buffer))) {
    return {
      ok: false,
      reason: 'Server returned an HTML/error document instead of binary model weights.',
    };
  }
  return { ok: true };
}

export async function readCachedBinaryAsset(params: {
  url: string;
  version: string;
  minBytes: number;
  expectedSha256?: string;
  now?: number;
  storeName?: string;
}): Promise<CachedBinaryLookupResult> {
  const {
    url,
    version,
    minBytes,
    expectedSha256,
    now = Date.now(),
    storeName = MODEL_CACHE_STORE,
  } = params;

  if (typeof caches === 'undefined') {
    return { hit: false, buffer: null, reason: 'unavailable' };
  }

  const cacheKey = buildVersionedCacheKey(url, version);
  try {
    const cache = await caches.open(storeName);
    const cached = await cache.match(cacheKey);
    if (!cached) {
      return { hit: false, buffer: null, reason: 'miss' };
    }

    const cachedVersion = cached.headers.get('x-toolspear-version') ?? '';
    if (cachedVersion !== version) {
      await cache.delete(cacheKey).catch(() => undefined);
      return { hit: false, buffer: null, reason: 'version-mismatch' };
    }

    const expiresAtRaw = cached.headers.get('x-toolspear-expires-at');
    const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : NaN;
    if (!Number.isFinite(expiresAt) || now > expiresAt) {
      await cache.delete(cacheKey).catch(() => undefined);
      return { hit: false, buffer: null, reason: 'expired' };
    }

    const buffer = await cached.arrayBuffer();
    const valid = validateBinaryModelBytes(buffer, minBytes);
    if (!valid.ok) {
      await cache.delete(cacheKey).catch(() => undefined);
      return { hit: false, buffer: null, reason: 'corrupted' };
    }

    if (expectedSha256 !== undefined) {
      try {
        await verifyBufferSha256(buffer, expectedSha256, url);
      } catch {
        await cache.delete(cacheKey).catch(() => undefined);
        return { hit: false, buffer: null, reason: 'checksum-mismatch' };
      }
    }

    return { hit: true, buffer };
  } catch {
    return { hit: false, buffer: null, reason: 'unavailable' };
  }
}

export async function writeCachedBinaryAsset(params: {
  url: string;
  version: string;
  buffer: ArrayBuffer;
  minBytes: number;
  expectedSha256?: string;
  ttlMs?: number;
  now?: number;
  storeName?: string;
}): Promise<boolean> {
  const {
    url,
    version,
    buffer,
    minBytes,
    expectedSha256,
    ttlMs = DEFAULT_MODEL_CACHE_TTL_MS,
    now = Date.now(),
    storeName = MODEL_CACHE_STORE,
  } = params;

  if (typeof caches === 'undefined') {
    return false;
  }

  const valid = validateBinaryModelBytes(buffer, minBytes);
  if (!valid.ok) {
    return false;
  }

  if (expectedSha256 !== undefined) {
    if (!normalizeSha256(expectedSha256)) {
      return false;
    }
    try {
      await verifyBufferSha256(buffer, expectedSha256, url);
    } catch {
      return false;
    }
  }

  const cacheKey = buildVersionedCacheKey(url, version);
  try {
    const cache = await caches.open(storeName);
    await cache.put(
      cacheKey,
      new Response(buffer.slice(0), {
        headers: {
          'content-type': 'application/octet-stream',
          'x-toolspear-version': version,
          'x-toolspear-cached-at': String(now),
          'x-toolspear-expires-at': String(now + ttlMs),
        },
      }),
    );

    // Opportunistically clean up deprecated legacy cache stores.
    for (const legacyStore of LEGACY_MODEL_CACHE_STORES) {
      await caches.delete(legacyStore).catch(() => undefined);
    }
    return true;
  } catch {
    return false;
  }
}

export async function evictCachedBinaryAsset(
  url: string,
  version: string,
  storeName = MODEL_CACHE_STORE,
): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(storeName);
    await cache.delete(buildVersionedCacheKey(url, version));
  } catch {
    // Ignore cache eviction errors.
  }
}
