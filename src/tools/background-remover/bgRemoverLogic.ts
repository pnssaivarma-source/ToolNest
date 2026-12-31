import type * as OrtTypes from 'onnxruntime-web';
import { MODEL_STORAGE_CONFIG } from '../../config/modelStorageConfig';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import {
  evictCachedBinaryAsset,
  readCachedBinaryAsset,
  validateBinaryModelBytes,
  writeCachedBinaryAsset,
} from '../../utils/modelCache';
import { MODNET_QUANTIZED_SHA256, verifyBufferSha256 } from '../../utils/modelIntegrity';
import {
  assertSafeCanvasDimensions,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';
import { loadImageElement } from '../image-crop-studio/cropLogic';

export const MODNET_MODEL_URL = MODEL_STORAGE_CONFIG.modnetPrimaryUrl;
const MODNET_MIN_BYTES = 100_000;
const MAX_MODEL_EDGE = 768;

let cachedOrtModule: typeof import('onnxruntime-web/wasm') | null = null;
let cachedSessionPromise: Promise<OrtTypes.InferenceSession> | null = null;

export function computeModnetInputSize(
  origWidth: number,
  origHeight: number,
): { width: number; height: number } {
  const safeW = Math.max(1, origWidth);
  const safeH = Math.max(1, origHeight);
  const minDim = Math.min(safeW, safeH);
  const scale = 512 / minDim;

  let scaledW = safeW * scale;
  let scaledH = safeH * scale;

  const maxScaled = Math.max(scaledW, scaledH);
  if (maxScaled > MAX_MODEL_EDGE) {
    const capScale = MAX_MODEL_EDGE / maxScaled;
    scaledW *= capScale;
    scaledH *= capScale;
  }

  return {
    width: Math.max(32, Math.round(scaledW / 32) * 32),
    height: Math.max(32, Math.round(scaledH / 32) * 32),
  };
}

async function getOrt(): Promise<typeof import('onnxruntime-web/wasm')> {
  if (cachedOrtModule) return cachedOrtModule;

  const [ort, wasmMod, mjsMod] = await Promise.all([
    import('onnxruntime-web/wasm'),
    import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
    import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url'),
  ]);

  ort.env.wasm.numThreads = 1;
  if (typeof window !== 'undefined') {
    ort.env.wasm.wasmPaths = {
      wasm: new URL(wasmMod.default, window.location.origin).href,
      mjs: new URL(mjsMod.default, window.location.origin).href,
    };
  }

  cachedOrtModule = ort;
  return ort;
}

async function readResponseWithProgress(
  response: Response,
  onStatus?: (message: string, percent: number) => void,
): Promise<ArrayBuffer> {
  const totalBytes = Number(response.headers.get('content-length') || '0');
  const reader = response.body?.getReader();
  if (!reader) {
    return response.arrayBuffer();
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (totalBytes > 0) {
        const pct = 10 + Math.min(30, Math.round((received / totalBytes) * 30));
        const mbDone = (received / (1024 * 1024)).toFixed(1);
        const mbTotal = (totalBytes / (1024 * 1024)).toFixed(1);
        onStatus?.(`Downloading MODNet model (${mbDone} / ${mbTotal} MB)...`, pct);
      }
    }
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out.buffer;
}

async function fetchFromSingleOrigin(
  modelUrl: string,
  sourceLabel: string,
  onStatus?: (message: string, percent: number) => void,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (signal?.aborted) {
      throw new Error('Background removal was cancelled.');
    }
    let cleanup: (() => void) | undefined;
    try {
      const fetched = await fetchWithTimeout(modelUrl, {
        signal,
        timeoutMessage: `Segmentation model download from ${sourceLabel} timed out. Your photo stays in your browser; please check your connection and retry.`,
      });
      cleanup = fetched.cleanup;
      const response = fetched.response;
      if (!response.ok) {
        throw new Error(
          `Segmentation model download failed (HTTP ${response.status} from ${sourceLabel}).`,
        );
      }

      const buffer = await readResponseWithProgress(response, onStatus);
      const valid = validateBinaryModelBytes(buffer, MODNET_MIN_BYTES);
      if (!valid.ok) {
        throw new Error(valid.reason);
      }
      await verifyBufferSha256(buffer, MODNET_QUANTIZED_SHA256, 'MODNet segmentation model');

      return buffer;
    } catch (err) {
      lastError = err;
      if (signal?.aborted) {
        throw new Error('Background removal was cancelled.');
      }
      if (attempt < 2) {
        onStatus?.('Model download interrupted. Retrying once...', 12);
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally {
      cleanup?.();
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Network error');
}

async function fetchModelBytes(
  onStatus?: (message: string, percent: number) => void,
  signal?: AbortSignal,
): Promise<{ buffer: ArrayBuffer; cacheUrl: string }> {
  const assetVersion = MODEL_STORAGE_CONFIG.assetVersion;
  const candidates = [
    { url: MODEL_STORAGE_CONFIG.modnetPrimaryUrl, label: MODEL_STORAGE_CONFIG.modnetSourceLabel },
    ...(MODEL_STORAGE_CONFIG.modnetFallbackUrl
      ? [{ url: MODEL_STORAGE_CONFIG.modnetFallbackUrl, label: 'Hugging Face CDN' }]
      : []),
  ];

  for (const candidate of candidates) {
    const cached = await readCachedBinaryAsset({
      url: candidate.url,
      version: assetVersion,
      minBytes: MODNET_MIN_BYTES,
      expectedSha256: MODNET_QUANTIZED_SHA256,
    });
    if (cached.hit && cached.buffer) {
      onStatus?.('Loaded cached MODNet model from browser storage...', 35);
      return { buffer: cached.buffer, cacheUrl: candidate.url };
    }
  }

  let lastError: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    try {
      const buffer = await fetchFromSingleOrigin(candidate.url, candidate.label, onStatus, signal);
      await writeCachedBinaryAsset({
        url: candidate.url,
        version: assetVersion,
        buffer,
        minBytes: MODNET_MIN_BYTES,
        expectedSha256: MODNET_QUANTIZED_SHA256,
        ttlMs: MODEL_STORAGE_CONFIG.cacheTtlMs,
      });
      return { buffer, cacheUrl: candidate.url };
    } catch (err) {
      lastError = err;
      if (signal?.aborted) {
        throw new Error('Background removal was cancelled.');
      }
      if (i < candidates.length - 1) {
        onStatus?.('Primary model CDN unavailable. Falling back to mirror...', 12);
      }
    }
  }

  const reason = lastError instanceof Error ? lastError.message : 'Network error';
  throw new Error(
    `Unable to download the MODNet segmentation model from ${MODEL_STORAGE_CONFIG.modnetSourceLabel} (${reason}). Your photo stays in your browser; please check network connectivity and click Retry.`,
  );
}

async function getSegmentationSession(
  onStatus?: (message: string, percent: number) => void,
  signal?: AbortSignal,
): Promise<{ ort: typeof import('onnxruntime-web/wasm'); session: OrtTypes.InferenceSession }> {
  const ort = await getOrt();
  if (!cachedSessionPromise) {
    cachedSessionPromise = (async () => {
      onStatus?.('Loading MODNet segmentation model (~6.4 MB)...', 10);
      const { buffer, cacheUrl } = await fetchModelBytes(onStatus, signal);
      await verifyBufferSha256(buffer, MODNET_QUANTIZED_SHA256, 'MODNet segmentation model');
      onStatus?.('Initializing WASM inference session...', 42);
      try {
        return await ort.InferenceSession.create(new Uint8Array(buffer), {
          executionProviders: ['wasm'],
        });
      } catch (sessionErr) {
        // Evict potentially corrupt cached weights so Retry fetches a fresh copy.
        await evictCachedBinaryAsset(cacheUrl, MODEL_STORAGE_CONFIG.assetVersion);
        throw sessionErr;
      }
    })().catch((err) => {
      cachedSessionPromise = null;
      throw err;
    });
  }

  const session = await cachedSessionPromise;
  return { ort, session };
}

export interface SegmentationResult {
  originalCanvas: HTMLCanvasElement;
  alphaMask: Uint8ClampedArray;
  width: number;
  height: number;
}

export async function runBackgroundSegmentation(
  sourceUrl: string,
  onStatus?: (message: string, percent: number) => void,
  signal?: AbortSignal,
): Promise<SegmentationResult> {
  if (signal?.aborted) {
    throw new Error('Background removal was cancelled.');
  }

  const img = await loadImageElement(sourceUrl);
  const origW = img.naturalWidth;
  const origH = img.naturalHeight;

  if (origW <= 0 || origH <= 0) {
    throw new Error('Uploaded image has invalid dimensions.');
  }
  assertSafeCanvasDimensions(origW, origH, 'Source image');

  const origCanvas = document.createElement('canvas');
  origCanvas.width = origW;
  origCanvas.height = origH;
  const origCtx = origCanvas.getContext('2d');
  if (!origCtx) throw new Error('Browser 2D canvas context is unavailable.');
  origCtx.drawImage(img, 0, 0, origW, origH);

  const { ort, session } = await getSegmentationSession(onStatus, signal);
  if (signal?.aborted) {
    throw new Error('Background removal was cancelled.');
  }

  onStatus?.('Preprocessing image for segmentation...', 50);
  const { width: modelW, height: modelH } = computeModnetInputSize(origW, origH);

  const modelCanvas = document.createElement('canvas');
  modelCanvas.width = modelW;
  modelCanvas.height = modelH;
  const modelCtx = modelCanvas.getContext('2d');
  if (!modelCtx) throw new Error('Browser 2D canvas context is unavailable.');
  modelCtx.drawImage(img, 0, 0, modelW, modelH);

  const rgba = modelCtx.getImageData(0, 0, modelW, modelH).data;
  releaseCanvasMemory(modelCanvas);
  const planeSize = modelW * modelH;
  const inputData = new Float32Array(3 * planeSize);

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    inputData[i] = (rgba[p] / 255 - 0.5) / 0.5;
    inputData[planeSize + i] = (rgba[p + 1] / 255 - 0.5) / 0.5;
    inputData[2 * planeSize + i] = (rgba[p + 2] / 255 - 0.5) / 0.5;
  }

  onStatus?.('Running foreground segmentation...', 70);
  const inputName = session.inputNames[0] ?? 'input';
  const outputName = session.outputNames[0] ?? 'output';
  const inputTensor = new ort.Tensor('float32', inputData, [1, 3, modelH, modelW]);

  const outputs = await session.run({ [inputName]: inputTensor });
  const outputTensor = outputs[outputName];
  if (!outputTensor) {
    throw new Error('Segmentation model returned no output tensor.');
  }

  if (signal?.aborted) {
    throw new Error('Background removal was cancelled.');
  }

  onStatus?.('Generating high-resolution alpha matte...', 90);
  const matte = outputTensor.data as Float32Array;
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = modelW;
  maskCanvas.height = modelH;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) throw new Error('Browser 2D canvas context is unavailable.');

  const maskImgData = maskCtx.createImageData(modelW, modelH);
  for (let i = 0; i < planeSize; i++) {
    const alpha = Math.max(0, Math.min(255, Math.round(matte[i] * 255)));
    const p = i * 4;
    maskImgData.data[p] = alpha;
    maskImgData.data[p + 1] = alpha;
    maskImgData.data[p + 2] = alpha;
    maskImgData.data[p + 3] = 255;
  }
  maskCtx.putImageData(maskImgData, 0, 0);

  // Scale alpha matte smoothly back to original image dimensions
  const fullMaskCanvas = document.createElement('canvas');
  fullMaskCanvas.width = origW;
  fullMaskCanvas.height = origH;
  const fullMaskCtx = fullMaskCanvas.getContext('2d');
  if (!fullMaskCtx) throw new Error('Browser 2D canvas context is unavailable.');
  fullMaskCtx.imageSmoothingEnabled = true;
  fullMaskCtx.imageSmoothingQuality = 'high';
  fullMaskCtx.drawImage(maskCanvas, 0, 0, origW, origH);

  const fullMaskRgba = fullMaskCtx.getImageData(0, 0, origW, origH).data;
  releaseCanvasMemory(maskCanvas);
  releaseCanvasMemory(fullMaskCanvas);
  const alphaMask = new Uint8ClampedArray(origW * origH);
  for (let i = 0; i < alphaMask.length; i++) {
    alphaMask[i] = fullMaskRgba[i * 4];
  }

  onStatus?.('Background removed.', 100);
  return {
    originalCanvas: origCanvas,
    alphaMask,
    width: origW,
    height: origH,
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 255,
      g: parseInt(clean[1] + clean[1], 16) || 255,
      b: parseInt(clean[2] + clean[2], 16) || 255,
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  }
  return { r: 255, g: 255, b: 255 };
}

export async function composeSegmentedPngBlob(
  originalCanvas: HTMLCanvasElement,
  alphaMask: Uint8ClampedArray,
  backgroundColor: string | null,
): Promise<Blob> {
  const width = originalCanvas.width;
  const height = originalCanvas.height;

  const srcCtx = originalCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Browser 2D canvas context is unavailable.');
  const srcData = srcCtx.getImageData(0, 0, width, height);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Browser 2D canvas context is unavailable.');

  const outData = outCtx.createImageData(width, height);
  const bg = backgroundColor ? hexToRgb(backgroundColor) : null;

  for (let i = 0; i < alphaMask.length; i++) {
    const p = i * 4;
    const origAlpha = srcData.data[p + 3] / 255;
    const maskAlpha = (alphaMask[i] / 255) * origAlpha;

    if (!bg) {
      outData.data[p] = srcData.data[p];
      outData.data[p + 1] = srcData.data[p + 1];
      outData.data[p + 2] = srcData.data[p + 2];
      outData.data[p + 3] = Math.round(maskAlpha * 255);
    } else {
      outData.data[p] = Math.round(srcData.data[p] * maskAlpha + bg.r * (1 - maskAlpha));
      outData.data[p + 1] = Math.round(srcData.data[p + 1] * maskAlpha + bg.g * (1 - maskAlpha));
      outData.data[p + 2] = Math.round(srcData.data[p + 2] * maskAlpha + bg.b * (1 - maskAlpha));
      outData.data[p + 3] = 255;
    }
  }

  outCtx.putImageData(outData, 0, 0);

  return new Promise((resolve, reject) => {
    outCanvas.toBlob((blob) => {
      releaseCanvasMemory(outCanvas);
      if (!blob || blob.size === 0) {
        reject(new Error('Failed to encode PNG output.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export function buildBackgroundRemovedFilename(originalName: string): string {
  const base = stripFileExtension(originalName).trim() || 'image';
  return `${base}-no-bg.png`;
}
