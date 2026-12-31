function readRuntimeEnv(key: string): string {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return (env[key] ?? '').trim();
}

export function normalizeOriginUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export const DEFAULT_MODEL_ASSET_VERSION = '2026-12';
export const UPSTREAM_MODNET_MODEL_URL =
  'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx';
export const DEFAULT_MODEL_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const configuredCdnBase = normalizeOriginUrl(readRuntimeEnv('VITE_MODEL_CDN_URL'));
const configuredVersion =
  readRuntimeEnv('VITE_MODEL_ASSET_VERSION') || DEFAULT_MODEL_ASSET_VERSION;

export interface ModelStorageConfig {
  cdnBaseUrl: string;
  assetVersion: string;
  cacheTtlMs: number;
  modnetPrimaryUrl: string;
  modnetFallbackUrl: string | null;
  modnetSourceLabel: string;
  ocrLangPath: string | undefined;
  ocrSourceLabel: string;
}

export const MODEL_STORAGE_CONFIG: ModelStorageConfig = {
  cdnBaseUrl: configuredCdnBase,
  assetVersion: configuredVersion,
  cacheTtlMs: DEFAULT_MODEL_CACHE_TTL_MS,
  modnetPrimaryUrl: configuredCdnBase
    ? `${configuredCdnBase}/models/modnet/${configuredVersion}/model_quantized.onnx`
    : UPSTREAM_MODNET_MODEL_URL,
  modnetFallbackUrl: configuredCdnBase ? UPSTREAM_MODNET_MODEL_URL : null,
  modnetSourceLabel: configuredCdnBase ? 'ToolSpear Model CDN' : 'Hugging Face CDN',
  ocrLangPath: configuredCdnBase
    ? `${configuredCdnBase}/ocr/tessdata/${configuredVersion}`
    : undefined,
  ocrSourceLabel: configuredCdnBase ? 'ToolSpear Model CDN' : 'jsDelivr Tesseract CDN',
};
