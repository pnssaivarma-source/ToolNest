import type { Worker } from 'tesseract.js';
import { MODEL_STORAGE_CONFIG } from '../../config/modelStorageConfig';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import {
  readCachedBinaryAsset,
  validateBinaryModelBytes,
  writeCachedBinaryAsset,
} from '../../utils/modelCache';
import {
  getExpectedTesseractSha256,
  TESSERACT_BEST_INT_BASE_URL,
  verifyBufferSha256,
} from '../../utils/modelIntegrity';
import { buildDocxBlobFromPlainText } from '../../utils/docxExport';
import {
  assertSafeCanvasDimensions,
  hasPdfMagicHeader,
  releaseCanvasMemory,
  stripFileExtension,
} from '../../utils/fileValidation';
import {
  normalizeDegrees,
  openPdfDocument,
  renderPdfPage,
  type OpenedPdfDocument,
} from '../../utils/pdfRenderer';
import {
  loadImageDimensions,
  validateImageFile,
} from '../image-converter/imageLogic';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';

export interface OcrLanguageOption {
  code: string;
  label: string;
}

export const OCR_LANGUAGES: OcrLanguageOption[] = [
  { code: 'eng', label: 'English' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'por', label: 'Portuguese' },
  { code: 'ita', label: 'Italian' },
  { code: 'hin', label: 'Hindi' },
  { code: 'ara', label: 'Arabic' },
  { code: 'jpn', label: 'Japanese' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
  { code: 'eng+spa', label: 'English + Spanish' },
  { code: 'eng+fra', label: 'English + French' },
];

export type OcrSourceKind = 'image' | 'pdf';

export interface OcrLoadedSource {
  kind: OcrSourceKind;
  file: File;
  pageCount: number;
  previewUrl?: string;
  pdf?: LoadedPdfFile;
}

export interface OcrPageResult {
  pageNumber: number;
  text: string;
  confidence: number;
  isEmpty: boolean;
}

export interface OcrRunResult {
  pages: OcrPageResult[];
  combinedText: string;
  averageConfidence: number;
  warnings: string[];
}

export function cleanRecognizedText(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join(' '),
    )
    .filter((block) => block.length > 0);
  return blocks.join('\n\n');
}

export async function validateOcrFile(
  file: File,
): Promise<{ ok: true; source: OcrLoadedSource } | { ok: false; error: string }> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  const lower = file.name.toLowerCase();
  let isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  if (!isPdf) {
    try {
      isPdf = await hasPdfMagicHeader(file);
    } catch {
      isPdf = false;
    }
  }

  if (isPdf) {
    const pdfRes = await validateAndLoadPdf(file);
    if (!pdfRes.ok) {
      return pdfRes;
    }
    return {
      ok: true,
      source: {
        kind: 'pdf',
        file,
        pageCount: pdfRes.pdf.pageCount,
        pdf: pdfRes.pdf,
      },
    };
  }

  const imgRes = await validateImageFile(file);
  if (!imgRes.ok) {
    return {
      ok: false,
      error: `"${file.name}" is not a supported PDF, JPG, JPEG, or PNG file.`,
    };
  }

  if (
    imgRes.info.detectedFormat !== 'image/png' &&
    imgRes.info.detectedFormat !== 'image/jpeg'
  ) {
    return {
      ok: false,
      error: `OCR supports PDF, JPG, JPEG, and PNG files ("${file.name}" appears to be ${imgRes.info.detectedFormat}).`,
    };
  }

  try {
    const meta = await loadImageDimensions(file);
    return {
      ok: true,
      source: {
        kind: 'image',
        file,
        pageCount: 1,
        previewUrl: meta.previewUrl,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `Unable to decode "${file.name}".`,
    };
  }
}

export function applyContrastAndGrayscale(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const contrastFactor = 1.45;

  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const enhanced = Math.max(
      0,
      Math.min(255, Math.round((gray - 128) * contrastFactor + 128)),
    );
    data[i] = enhanced;
    data[i + 1] = enhanced;
    data[i + 2] = enhanced;
  }

  ctx.putImageData(imageData, 0, 0);
}

export async function renderImageUrlToOcrCanvas(
  sourceUrl: string,
  rotationDeg: number,
  enhanceContrast: boolean,
): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for OCR.'));
    el.src = sourceUrl;
  });

  const normalizedRot = normalizeDegrees(rotationDeg);
  const swapped = normalizedRot === 90 || normalizedRot === 270;
  const width = swapped ? img.naturalHeight : img.naturalWidth;
  const height = swapped ? img.naturalWidth : img.naturalHeight;

  assertSafeCanvasDimensions(width, height, 'OCR image');

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser 2D canvas context is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRot * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  if (enhanceContrast) {
    applyContrastAndGrayscale(canvas);
  }

  return canvas;
}

const OCR_CACHE_META_KEY = 'toolspear-ocr-cache-meta-v1';

interface OcrCacheEntryMeta {
  version: string;
  cachedAt: number;
  expiresAt: number;
}

function readOcrCacheMeta(): Record<string, OcrCacheEntryMeta> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(OCR_CACHE_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OcrCacheEntryMeta>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeOcrCacheMeta(next: Record<string, OcrCacheEntryMeta>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OCR_CACHE_META_KEY, JSON.stringify(next));
  } catch {
    // Storage quota or restricted mode; cache metadata remains optional.
  }
}

export function resolveOcrCacheMethod(
  language: string,
  version = MODEL_STORAGE_CONFIG.assetVersion,
  now = Date.now(),
): 'write' | 'refresh' {
  const meta = readOcrCacheMeta();
  const langs = language.split('+').filter(Boolean);
  for (const code of langs) {
    const entry = meta[code];
    if (entry && (entry.version !== version || now > entry.expiresAt)) {
      return 'refresh';
    }
  }
  return 'write';
}

export function markOcrLanguageCached(
  language: string,
  version = MODEL_STORAGE_CONFIG.assetVersion,
  ttlMs = MODEL_STORAGE_CONFIG.cacheTtlMs,
  now = Date.now(),
): void {
  const meta = readOcrCacheMeta();
  for (const code of language.split('+').filter(Boolean)) {
    meta[code] = { version, cachedAt: now, expiresAt: now + ttlMs };
  }
  writeOcrCacheMeta(meta);
}

export function clearOcrLanguageCacheMeta(language: string): void {
  const meta = readOcrCacheMeta();
  for (const code of language.split('+').filter(Boolean)) {
    delete meta[code];
  }
  writeOcrCacheMeta(meta);
}

async function getTesseractWorkerOptions(): Promise<{
  workerPath?: string;
  corePath?: string;
  langPath?: string;
  cachePath: string;
  workerBlobURL: boolean;
}> {
  const baseCachePath = `toolspear-${MODEL_STORAGE_CONFIG.assetVersion}`;
  if (typeof window === 'undefined') {
    return {
      workerBlobURL: false,
      cachePath: baseCachePath,
      ...(MODEL_STORAGE_CONFIG.ocrLangPath ? { langPath: MODEL_STORAGE_CONFIG.ocrLangPath } : {}),
    };
  }
  const [workerMod, coreMod] = await Promise.all([
    import('tesseract.js/dist/worker.min.js?url'),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'),
  ]);
  return {
    workerPath: new URL(workerMod.default, window.location.origin).href,
    corePath: new URL(coreMod.default, window.location.origin).href,
    ...(MODEL_STORAGE_CONFIG.ocrLangPath ? { langPath: MODEL_STORAGE_CONFIG.ocrLangPath } : {}),
    cachePath: baseCachePath,
    workerBlobURL: false,
  };
}

function toErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim().length > 0) return err;
  return fallback;
}

function openTesseractKeyvalStore(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const openReq = indexedDB.open('keyval-store');
    openReq.onupgradeneeded = () => {
      if (!openReq.result.objectStoreNames.contains('keyval')) {
        openReq.result.createObjectStore('keyval');
      }
    };
    openReq.onerror = () => reject(openReq.error ?? new Error('Failed to open keyval-store'));
    openReq.onsuccess = () => {
      const db = openReq.result;
      try {
        const tx = db.transaction('keyval', mode);
        const store = tx.objectStore('keyval');
        const req = fn(store);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onabort = tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction failed'));
        };
      } catch (err) {
        db.close();
        reject(err);
      }
    };
  });
}

async function stageTesseractKeyvalEntry(key: string, bytes: Uint8Array): Promise<boolean> {
  try {
    await openTesseractKeyvalStore('readwrite', (store) => store.put(bytes, key));
    return true;
  } catch {
    return false;
  }
}

async function deleteTesseractKeyvalEntry(key: string): Promise<void> {
  try {
    await openTesseractKeyvalStore('readwrite', (store) => store.delete(key));
  } catch {
    // Ignore cleanup errors.
  }
}

async function fetchVerifiedTesseractLangBytes(
  langCode: string,
  signal?: AbortSignal,
  onStatus?: (message: string, percent: number) => void,
): Promise<Uint8Array> {
  const expectedSha256 = getExpectedTesseractSha256(langCode);
  const version = MODEL_STORAGE_CONFIG.assetVersion;
  const candidates = [
    ...(MODEL_STORAGE_CONFIG.ocrLangPath
      ? [
          {
            url: `${MODEL_STORAGE_CONFIG.ocrLangPath.replace(/\/+$/, '')}/${langCode}.traineddata.gz`,
            label: 'ToolSpear model CDN',
          },
        ]
      : []),
    {
      url: `${TESSERACT_BEST_INT_BASE_URL}/${langCode}/4.0.0_best_int/${langCode}.traineddata.gz`,
      label: 'jsDelivr Tesseract CDN',
    },
  ];

  for (const candidate of candidates) {
    const cached = await readCachedBinaryAsset({
      url: candidate.url,
      version,
      minBytes: 1024,
      expectedSha256,
    });
    if (cached.hit && cached.buffer) {
      onStatus?.(`Loaded verified ${langCode} OCR pack from browser cache...`, 16);
      return new Uint8Array(cached.buffer);
    }
  }

  let lastError: unknown = null;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    if (signal?.aborted) {
      throw new Error('OCR processing was cancelled.');
    }
    let cleanup: (() => void) | undefined;
    try {
      onStatus?.(`Downloading ${langCode} OCR language pack from ${candidate.label}...`, 8);
      const fetched = await fetchWithTimeout(candidate.url, {
        signal,
        timeoutMessage: `OCR language pack download from ${candidate.label} timed out. Your file stays in your browser; please check your connection and retry.`,
      });
      cleanup = fetched.cleanup;
      const res = fetched.response;
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${candidate.label}`);
      }
      const buffer = await res.arrayBuffer();
      const valid = validateBinaryModelBytes(buffer, 1024);
      if (!valid.ok) {
        throw new Error(valid.reason);
      }
      await verifyBufferSha256(buffer, expectedSha256, `OCR language model (${langCode})`);
      await writeCachedBinaryAsset({
        url: candidate.url,
        version,
        buffer,
        minBytes: 1024,
        expectedSha256,
        ttlMs: MODEL_STORAGE_CONFIG.cacheTtlMs,
      });
      return new Uint8Array(buffer);
    } catch (err) {
      lastError = err;
      if (signal?.aborted) {
        throw new Error('OCR processing was cancelled.');
      }
      if (i < candidates.length - 1) {
        onStatus?.(`Primary OCR CDN unavailable; trying mirror for ${langCode}...`, 10);
      }
    } finally {
      cleanup?.();
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Failed to load verified ${langCode} OCR language pack.`);
}

export async function runOcrExtraction(params: {
  source: OcrLoadedSource;
  language: string;
  rotationDeg: number;
  autoRotate: boolean;
  enhanceContrast: boolean;
  signal?: AbortSignal;
  onStatus?: (message: string, percent: number) => void;
  onWorkerCreated?: (worker: Worker) => void;
}): Promise<OcrRunResult> {
  const {
    source,
    language,
    rotationDeg,
    autoRotate,
    enhanceContrast,
    signal,
    onStatus,
    onWorkerCreated,
  } = params;

  if (signal?.aborted) {
    throw new Error('OCR processing was cancelled.');
  }

  onStatus?.(`Initializing OCR engine (${language})...`, 5);

  const workerPaths = await getTesseractWorkerOptions();
  const stagedKeys: string[] = [];
  let worker: Worker | null = null;
  let rejectWorkerError: ((err: Error) => void) | null = null;
  const workerErrorPromise = new Promise<never>((_, reject) => {
    rejectWorkerError = reject;
  });
  const onAbort = () => rejectWorkerError?.(new Error('OCR processing was cancelled.'));
  signal?.addEventListener('abort', onAbort, { once: true });
  const loadTimeout = setTimeout(() => {
    rejectWorkerError?.(
      new Error(`Timed out loading "${language}" OCR language pack from CDN.`),
    );
  }, 25000);

  try {
    const langCodes = language.split('+').filter(Boolean);
    const verifiedCachePath = `toolspear-verified-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    for (const code of langCodes) {
      const verifiedBytes = await fetchVerifiedTesseractLangBytes(code, signal, onStatus);
      const key = `${verifiedCachePath}/${code}.traineddata`;
      const staged = await stageTesseractKeyvalEntry(key, verifiedBytes);
      if (!staged) {
        throw new Error(
          'Browser IndexedDB storage is required to supply SHA-256-verified OCR language models.',
        );
      }
      stagedKeys.push(key);
    }

    const { createWorker, OEM } = await import('tesseract.js');
    worker = await Promise.race([
      createWorker(language, OEM.LSTM_ONLY, {
        workerPath: workerPaths.workerPath,
        corePath: workerPaths.corePath,
        workerBlobURL: workerPaths.workerBlobURL,
        cachePath: verifiedCachePath,
        cacheMethod: 'write',
        logger: (msg) => {
          if (msg.status === 'initializing api') {
            onStatus?.(
              `Initializing ${language} OCR engine...`,
              Math.max(15, Math.min(20, Math.round(15 + (msg.progress ?? 0) * 5))),
            );
          }
        },
        errorHandler: (e) => {
          rejectWorkerError?.(new Error(toErrorMessage(e, 'OCR worker error.')));
        },
      }),
      workerErrorPromise,
    ]);
    markOcrLanguageCached(language);
  } catch (err) {
    if (worker) {
      await (worker as Worker).terminate().catch(() => undefined);
    }
    clearOcrLanguageCacheMeta(language);
    const detail = toErrorMessage(
      err,
      'Failed to initialize OCR engine or download language data.',
    );
    throw new Error(
      `Unable to load OCR language model ("${language}"). The Tesseract worker & WASM core are self-hosted, but uncached language data requires network access on first use (${detail}). Your document stayed in your browser.`,
    );
  } finally {
    clearTimeout(loadTimeout);
    signal?.removeEventListener('abort', onAbort);
    await Promise.all(stagedKeys.map((key) => deleteTesseractKeyvalEntry(key)));
  }
  onWorkerCreated?.(worker);
  await worker.setParameters({ user_defined_dpi: '300' });

  let openedPdf: OpenedPdfDocument | null = null;
  const pageResults: OcrPageResult[] = [];
  const warnings: string[] = [];

  try {
    if (source.kind === 'pdf' && source.pdf) {
      openedPdf = await openPdfDocument(source.pdf.bytes);
      const total = openedPdf.doc.numPages;

      for (let pageNum = 1; pageNum <= total; pageNum++) {
        if (signal?.aborted) {
          throw new Error('OCR processing was cancelled.');
        }

        const basePct = 20 + Math.round(((pageNum - 1) / total) * 75);
        onStatus?.(`Recognizing PDF page ${pageNum} of ${total}...`, basePct);

        const rendered = await renderPdfPage(openedPdf.doc, pageNum, {
          scale: 2.5,
          rotationOffset: rotationDeg,
          background: '#ffffff',
        });

        if (enhanceContrast) {
          applyContrastAndGrayscale(rendered.canvas);
        }

        const result = await worker.recognize(rendered.canvas, {
          rotateAuto: autoRotate,
        });
        releaseCanvasMemory(rendered.canvas);

        const cleaned = cleanRecognizedText(result.data.text ?? '');
        const conf = Math.round(result.data.confidence ?? 0);

        if (cleaned.length === 0) {
          warnings.push(`Page ${pageNum} appears blank or contains no recognizable text.`);
        } else if (conf < 45) {
          warnings.push(
            `Page ${pageNum} had low OCR confidence (${conf}%). Try enabling contrast enhancement or checking document orientation.`,
          );
        }

        pageResults.push({
          pageNumber: pageNum,
          text: cleaned,
          confidence: conf,
          isEmpty: cleaned.length === 0,
        });
      }
    } else if (source.kind === 'image' && source.previewUrl) {
      onStatus?.('Preparing image for OCR...', 25);
      const canvas = await renderImageUrlToOcrCanvas(
        source.previewUrl,
        rotationDeg,
        enhanceContrast,
      );

      if (signal?.aborted) {
        throw new Error('OCR processing was cancelled.');
      }

      onStatus?.('Recognizing text from image...', 50);
      const result = await worker.recognize(canvas, {
        rotateAuto: autoRotate,
      });
      releaseCanvasMemory(canvas);

      const cleaned = cleanRecognizedText(result.data.text ?? '');
      const conf = Math.round(result.data.confidence ?? 0);

      if (cleaned.length === 0) {
        warnings.push(
          'No readable text was detected. The image may be blank, too blurry, or in a different language.',
        );
      } else if (conf < 45) {
        warnings.push(
          `Low recognition confidence (${conf}%). Enabling "Enhance contrast" or rotating the image may improve accuracy.`,
        );
      }

      pageResults.push({
        pageNumber: 1,
        text: cleaned,
        confidence: conf,
        isEmpty: cleaned.length === 0,
      });
    } else {
      throw new Error('No valid image or PDF source loaded for OCR.');
    }

    onStatus?.('OCR complete.', 100);

    const nonEmptyPages = pageResults.filter((p) => !p.isEmpty);
    const combinedText =
      pageResults.length > 1
        ? pageResults
            .map((p) =>
              p.isEmpty
                ? `[Page ${p.pageNumber}: No text detected]`
                : `--- Page ${p.pageNumber} ---\n${p.text}`,
            )
            .join('\n\n')
        : (pageResults[0]?.text ?? '');

    const avgConf =
      nonEmptyPages.length > 0
        ? Math.round(
            nonEmptyPages.reduce((sum, p) => sum + p.confidence, 0) /
              nonEmptyPages.length,
          )
        : 0;

    return {
      pages: pageResults,
      combinedText,
      averageConfidence: avgConf,
      warnings,
    };
  } finally {
    await worker.terminate().catch(() => undefined);
    if (openedPdf) {
      await openedPdf.destroy();
    }
  }
}

export function buildOcrOutputFilename(
  originalName: string,
  ext: 'txt' | 'docx',
): string {
  const base = stripFileExtension(originalName).trim() || 'ocr-output';
  return `${base}-ocr.${ext}`;
}

export async function exportOcrToDocxBlob(
  text: string,
  sourceName: string,
): Promise<Blob> {
  return buildDocxBlobFromPlainText(text, `OCR - ${sourceName}`);
}
