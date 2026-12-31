import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Info } from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { ImageStudioQuickActions } from '../../components/ImageStudioQuickActions';
import { StudioWorkGrid } from '../../components/StudioWorkGrid';
import { UnifiedImageWorkspace } from '../../components/UnifiedImageWorkspace';
import { downloadBlob } from '../../utils/download';
import {
  formatFileSize,
  sanitizeZipEntryName,
  stripFileExtension,
} from '../../utils/fileValidation';
import {
  calculateSizeDeltaPercent,
  computeTargetDimensions,
  convertImageViaCanvas,
  getExtensionForFormat,
  loadImageDimensions,
  validateImageFile,
  type TargetImageFormat,
} from '../image-converter/imageLogic';
import { useImageStudioContext } from './ImageStudioContext';
import {
  applyImageWatermark,
  type WatermarkPosition,
} from './imageStudioLogic';

export type BatchImageOpId =
  | 'image-converter'
  | 'image-compressor'
  | 'image-resizer'
  | 'image-watermark';

type ConverterResizePreset =
  | 'original'
  | 'scale-75'
  | 'scale-50'
  | 'max-1920'
  | 'max-1280'
  | 'max-800'
  | 'custom';

interface LoadedBatchImage {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  formatLabel: string;
}

interface ProcessedBatchItem {
  id: string;
  sourceName: string;
  sourceUrl: string;
  sourceSize: number;
  sourceDims: string;
  outputFilename: string;
  outputBlob: Blob;
  outputUrl: string;
  outputSize: number;
  outputDims: string;
}

interface ImageBatchOpsProps {
  operationId: BatchImageOpId;
}

const POSITION_OPTIONS: Array<{ value: WatermarkPosition; label: string }> = [
  { value: 'bottom-right', label: 'Bottom Right' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-center', label: 'Bottom Center' },
  { value: 'center', label: 'Center' },
  { value: 'top-left', label: 'Top Left' },
  { value: 'top-right', label: 'Top Right' },
  { value: 'top-center', label: 'Top Center' },
  { value: 'middle-left', label: 'Middle Left' },
  { value: 'middle-right', label: 'Middle Right' },
  { value: 'tile', label: 'Tiled Diagonal Grid' },
];

function resolveConverterPresetDimensions(
  item: LoadedBatchImage,
  preset: ConverterResizePreset,
  customW: string,
  customH: string,
  keepAspectRatio: boolean,
): { ok: true; width: number; height: number } | { ok: false; error: string } {
  if (preset === 'original') {
    return { ok: true, width: item.width, height: item.height };
  }
  if (preset === 'scale-75') {
    return {
      ok: true,
      width: Math.max(1, Math.round(item.width * 0.75)),
      height: Math.max(1, Math.round(item.height * 0.75)),
    };
  }
  if (preset === 'scale-50') {
    return {
      ok: true,
      width: Math.max(1, Math.round(item.width * 0.5)),
      height: Math.max(1, Math.round(item.height * 0.5)),
    };
  }
  if (preset === 'max-1920' || preset === 'max-1280' || preset === 'max-800') {
    const maxW = preset === 'max-1920' ? 1920 : preset === 'max-1280' ? 1280 : 800;
    if (item.width <= maxW) {
      return { ok: true, width: item.width, height: item.height };
    }
    const ratio = maxW / item.width;
    return {
      ok: true,
      width: maxW,
      height: Math.max(1, Math.round(item.height * ratio)),
    };
  }
  return computeTargetDimensions({
    originalWidth: item.width,
    originalHeight: item.height,
    targetWidthRaw: customW,
    targetHeightRaw: customH,
    keepAspectRatio,
  });
}

export function ImageBatchOps({ operationId }: ImageBatchOpsProps) {
  const { webpRequestToken } = useImageStudioContext();
  const [items, setItems] = useState<LoadedBatchImage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [results, setResults] = useState<ProcessedBatchItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [outputFormat, setOutputFormat] = useState<TargetImageFormat>(
    operationId === 'image-compressor' || operationId === 'image-converter'
      ? 'image/jpeg'
      : 'image/png',
  );
  const [qualityPercent, setQualityPercent] = useState(
    operationId === 'image-compressor' ? 68 : 90,
  );
  const [converterResizePreset, setConverterResizePreset] =
    useState<ConverterResizePreset>('original');

  // Resizer & custom resize state
  const [targetWidth, setTargetWidth] = useState('');
  const [targetHeight, setTargetHeight] = useState('');
  const [keepAspectRatio, setKeepAspectRatio] = useState(true);

  // Watermark state
  const [wmMode, setWmMode] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState('ToolSpear Draft');
  const [wmFontSize, setWmFontSize] = useState(36);
  const [wmColor, setWmColor] = useState('#ffffff');
  const [wmOpacity, setWmOpacity] = useState(0.55);
  const [wmRotation, setWmRotation] = useState(-20);
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('bottom-right');
  const [wmLogoUrl, setWmLogoUrl] = useState<string | null>(null);
  const [wmLogoName, setWmLogoName] = useState('');
  const [wmLogoScale, setWmLogoScale] = useState(20);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<LoadedBatchImage[]>([]);
  const resultsRef = useRef<ProcessedBatchItem[]>([]);
  const logoUrlRef = useRef<string | null>(null);
  const replaceOnNextUploadRef = useRef(false);
  const autoRunIdRef = useRef(0);
  const lastWebpTokenRef = useRef(webpRequestToken);

  itemsRef.current = items;
  resultsRef.current = results;
  logoUrlRef.current = wmLogoUrl;

  useEffect(() => {
    const defaultFmt: TargetImageFormat =
      operationId === 'image-converter' && webpRequestToken > 0
        ? 'image/webp'
        : operationId === 'image-compressor' || operationId === 'image-converter'
          ? 'image/jpeg'
          : 'image/png';
    setOutputFormat(defaultFmt);
    setQualityPercent(operationId === 'image-compressor' ? 68 : 90);
    setConverterResizePreset('original');
    setResults((prev) => {
      prev.forEach((r) => URL.revokeObjectURL(r.outputUrl));
      return [];
    });
    setError(null);
    setProgress(0);
  }, [operationId, webpRequestToken]);

  useEffect(() => {
    if (webpRequestToken !== lastWebpTokenRef.current) {
      lastWebpTokenRef.current = webpRequestToken;
      if (operationId === 'image-converter') {
        setOutputFormat('image/webp');
      }
    }
  }, [webpRequestToken, operationId]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      resultsRef.current.forEach((r) => URL.revokeObjectURL(r.outputUrl));
      if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    };
  }, []);

  function clearResults() {
    setResults((prev) => {
      prev.forEach((r) => URL.revokeObjectURL(r.outputUrl));
      return [];
    });
  }

  const runBatchConversion = useCallback(
    async (
      sourceItems: LoadedBatchImage[],
      fmt: TargetImageFormat,
      quality: number,
      preset: ConverterResizePreset,
      customW: string,
      customH: string,
      lockAspect: boolean,
    ) => {
      if (sourceItems.length === 0) return;
      const runId = ++autoRunIdRef.current;
      setError(null);
      setIsProcessing(true);
      setProgress(12);
      trackToolProcessingStarted();

      const nextResults: ProcessedBatchItem[] = [];
      try {
        for (let i = 0; i < sourceItems.length; i++) {
          const item = sourceItems[i];
          const dimCheck = resolveConverterPresetDimensions(
            item,
            preset,
            customW,
            customH,
            lockAspect,
          );
          if (!dimCheck.ok) {
            throw new Error(dimCheck.error);
          }

          const outBlob = await convertImageViaCanvas({
            sourceUrl: item.previewUrl,
            targetWidth: dimCheck.width,
            targetHeight: dimCheck.height,
            outputFormat: fmt,
            qualityPercent: quality,
          });

          if (runId !== autoRunIdRef.current) {
            nextResults.forEach((r) => URL.revokeObjectURL(r.outputUrl));
            return;
          }

          const ext = getExtensionForFormat(fmt);
          const base = stripFileExtension(item.file.name) || 'image';
          nextResults.push({
            id: `${item.id}-out`,
            sourceName: item.file.name,
            sourceUrl: item.previewUrl,
            sourceSize: item.sizeBytes,
            sourceDims: `${item.width} × ${item.height}`,
            outputFilename: `${base}-converted.${ext}`,
            outputBlob: outBlob,
            outputUrl: URL.createObjectURL(outBlob),
            outputSize: outBlob.size,
            outputDims: `${dimCheck.width} × ${dimCheck.height}`,
          });
          setProgress(Math.round(((i + 1) / sourceItems.length) * 100));
        }

        if (runId !== autoRunIdRef.current) {
          nextResults.forEach((r) => URL.revokeObjectURL(r.outputUrl));
          return;
        }

        setResults((prev) => {
          prev.forEach((r) => URL.revokeObjectURL(r.outputUrl));
          return nextResults;
        });
        trackToolProcessingSucceeded(
          nextResults.length > 1 ? 'zip' : getExtensionForFormat(fmt),
        );
      } catch (err) {
        nextResults.forEach((r) => URL.revokeObjectURL(r.outputUrl));
        if (runId === autoRunIdRef.current) {
          const errMsg = err instanceof Error ? err.message : 'Conversion failed.';
          setError(errMsg);
          trackToolProcessingFailed(errMsg);
        }
      } finally {
        if (runId === autoRunIdRef.current) {
          setIsProcessing(false);
        }
      }
    },
    [],
  );

  // Auto-convert cleanly in Image Converter mode whenever uploaded items or settings change
  useEffect(() => {
    if (operationId !== 'image-converter' || items.length === 0) return;
    const timer = window.setTimeout(() => {
      void runBatchConversion(
        items,
        outputFormat,
        qualityPercent,
        converterResizePreset,
        targetWidth,
        targetHeight,
        keepAspectRatio,
      );
    }, 90);
    return () => window.clearTimeout(timer);
  }, [
    operationId,
    items,
    outputFormat,
    qualityPercent,
    converterResizePreset,
    targetWidth,
    targetHeight,
    keepAspectRatio,
    runBatchConversion,
  ]);

  async function handleFilesAdded(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    clearResults();

    const loaded: LoadedBatchImage[] = [];
    for (const file of Array.from(fileList)) {
      const check = await validateImageFile(file);
      if (!check.ok) {
        loaded.forEach((it) => URL.revokeObjectURL(it.previewUrl));
        replaceOnNextUploadRef.current = false;
        setError(check.error);
        return;
      }
      try {
        const meta = await loadImageDimensions(file);
        loaded.push({
          id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: meta.previewUrl,
          width: meta.width,
          height: meta.height,
          sizeBytes: file.size,
          formatLabel: check.info.detectedFormat.replace('image/', '').toUpperCase(),
        });
      } catch (err) {
        loaded.forEach((it) => URL.revokeObjectURL(it.previewUrl));
        replaceOnNextUploadRef.current = false;
        setError(err instanceof Error ? err.message : 'Unable to decode uploaded image.');
        return;
      }
    }

    const shouldReplace = replaceOnNextUploadRef.current;
    replaceOnNextUploadRef.current = false;

    setItems((prev) => {
      let combined: LoadedBatchImage[];
      if (shouldReplace) {
        prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
        combined = loaded;
        setActiveIndex(0);
      } else {
        combined = [...prev, ...loaded];
        setActiveIndex(0);
      }
      if (combined.length > 0 && (operationId === 'image-resizer' || operationId === 'image-converter')) {
        setTargetWidth(String(combined[0].width));
        setTargetHeight(String(combined[0].height));
      }
      return combined;
    });
  }

  async function handleLogoUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const check = await validateImageFile(file);
    if (!check.ok) {
      setError(check.error);
      return;
    }
    try {
      const meta = await loadImageDimensions(file);
      setWmLogoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return meta.previewUrl;
      });
      setWmLogoName(file.name);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load watermark logo.');
    }
  }

  function applyScalePreset(percent: number) {
    const first = items[0];
    if (!first) return;
    setTargetWidth(String(Math.max(1, Math.round((first.width * percent) / 100))));
    setTargetHeight(String(Math.max(1, Math.round((first.height * percent) / 100))));
  }

  function removeItem(id: string) {
    clearResults();
    setItems((prev) => {
      const victim = prev.find((it) => it.id === id);
      if (victim) URL.revokeObjectURL(victim.previewUrl);
      const next = prev.filter((it) => it.id !== id);
      setActiveIndex(0);
      return next;
    });
  }

  async function handleProcess() {
    setError(null);
    if (items.length === 0) {
      setError('Please upload at least one valid PNG, JPEG, or WebP image first.');
      return;
    }

    if (operationId === 'image-converter') {
      await runBatchConversion(
        items,
        outputFormat,
        qualityPercent,
        converterResizePreset,
        targetWidth,
        targetHeight,
        keepAspectRatio,
      );
      return;
    }

    setIsProcessing(true);
    setProgress(8);
    clearResults();
    trackToolProcessingStarted();

    const nextResults: ProcessedBatchItem[] = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let outBlob: Blob;
        let outW = item.width;
        let outH = item.height;
        const ext = getExtensionForFormat(outputFormat);
        const base = stripFileExtension(item.file.name) || 'image';

        if (operationId === 'image-watermark') {
          const fmt: 'image/png' | 'image/jpeg' =
            outputFormat === 'image/jpeg' ? 'image/jpeg' : 'image/png';
          outBlob = await applyImageWatermark(item.previewUrl, {
            mode: wmMode,
            text: wmText,
            fontSizePx: wmFontSize,
            textColor: wmColor,
            logoUrl: wmLogoUrl ?? undefined,
            logoScalePercent: wmLogoScale,
            opacity: wmOpacity,
            rotationDeg: wmRotation,
            position: wmPosition,
            marginPx: 24,
            outputFormat: fmt,
            qualityPercent,
          });
        } else {
          if (operationId === 'image-resizer') {
            const dimCheck = computeTargetDimensions({
              originalWidth: item.width,
              originalHeight: item.height,
              targetWidthRaw: targetWidth,
              targetHeightRaw: targetHeight,
              keepAspectRatio,
            });
            if (!dimCheck.ok) {
              throw new Error(dimCheck.error);
            }
            outW = dimCheck.width;
            outH = dimCheck.height;
          }

          outBlob = await convertImageViaCanvas({
            sourceUrl: item.previewUrl,
            targetWidth: outW,
            targetHeight: outH,
            outputFormat,
            qualityPercent,
          });
        }

        const outUrl = URL.createObjectURL(outBlob);
        const suffix =
          operationId === 'image-compressor'
            ? 'compressed'
            : operationId === 'image-resizer'
              ? `${outW}x${outH}`
              : 'watermarked';

        nextResults.push({
          id: `${item.id}-out`,
          sourceName: item.file.name,
          sourceUrl: item.previewUrl,
          sourceSize: item.sizeBytes,
          sourceDims: `${item.width} × ${item.height}`,
          outputFilename: `${base}-${suffix}.${
            operationId === 'image-watermark' && outputFormat === 'image/webp' ? 'png' : ext
          }`,
          outputBlob: outBlob,
          outputUrl: outUrl,
          outputSize: outBlob.size,
          outputDims: `${outW} × ${outH}`,
        });

        setProgress(Math.round(((i + 1) / items.length) * 100));
      }

      setResults(nextResults);
      setActiveIndex(0);
      trackToolProcessingSucceeded(
        nextResults.length > 1 ? 'zip' : getExtensionForFormat(outputFormat),
      );
    } catch (err) {
      nextResults.forEach((r) => URL.revokeObjectURL(r.outputUrl));
      const errMsg = err instanceof Error ? err.message : 'Processing failed.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleDownloadAllZip() {
    if (results.length === 0) return;
    setError(null);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const used = new Set<string>();
      for (const r of results) {
        const safeName = sanitizeZipEntryName(r.outputFilename, 'image.png');
        let name = safeName;
        let idx = 2;
        while (used.has(name)) {
          const dot = safeName.lastIndexOf('.');
          name =
            dot > 0
              ? `${safeName.slice(0, dot)}-${idx}${safeName.slice(dot)}`
              : `${safeName}-${idx}`;
          idx++;
        }
        used.add(name);
        zip.file(name, r.outputBlob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `toolspear-${operationId}-batch.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to package ZIP archive.');
    }
  }

  function handleReset() {
    autoRunIdRef.current++;
    clearResults();
    setItems((prev) => {
      prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      return [];
    });
    setActiveIndex(0);
    setTargetWidth('');
    setTargetHeight('');
    setConverterResizePreset('original');
    setError(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleConvertAnother() {
    replaceOnNextUploadRef.current = true;
    fileInputRef.current?.click();
  }

  const actionLabel =
    operationId === 'image-converter'
      ? items.length > 1
        ? `Convert ${items.length} Images`
        : 'Convert Image'
      : operationId === 'image-compressor'
        ? items.length > 1
          ? `Compress ${items.length} Images`
          : 'Compress Image'
        : operationId === 'image-resizer'
          ? items.length > 1
            ? `Resize ${items.length} Images`
            : 'Resize Image'
          : items.length > 1
            ? `Watermark ${items.length} Images`
            : 'Apply Watermark';

  const settingsTitle =
    operationId === 'image-converter'
      ? 'Conversion Settings'
      : operationId === 'image-compressor'
        ? 'Compression Settings'
        : operationId === 'image-resizer'
          ? 'Resize Settings'
          : 'Watermark Settings';

  const safeIdx = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeSource = items[safeIdx];
  const activeResult = results[safeIdx];
  const batchMorphState = useMorphStatus({
    isProcessing,
    hasResult: results.length > 0,
    error,
  });

  const batchComparisonSummary = activeResult
    ? (() => {
        const savings = calculateSizeDeltaPercent(
          activeResult.sourceSize,
          activeResult.outputSize,
        );
        const deltaText =
          savings > 0
            ? `${savings}% smaller`
            : savings < 0
              ? `${Math.abs(savings)}% larger`
              : 'same size';
        return results.length === 1
          ? `${results[0].outputFilename} (${results.length} image(s) processed) • Before: ${activeResult.sourceDims} (${formatFileSize(activeResult.sourceSize)}) → After: ${activeResult.outputDims} (${formatFileSize(activeResult.outputSize)}, ${deltaText})`
          : `Output Ready (${results.length} image(s) processed) • Active: Before ${activeResult.sourceDims} (${formatFileSize(activeResult.sourceSize)}) → After ${activeResult.outputDims} (${formatFileSize(activeResult.outputSize)}, ${deltaText})`;
      })()
    : undefined;

  const centerPane = (
    <UnifiedImageWorkspace
      hasSource={items.length > 0}
      hasResult={results.length > 0}
      isProcessing={isProcessing}
      isDragging={isDragging}
      onTriggerUpload={() => {
        replaceOnNextUploadRef.current = false;
        fileInputRef.current?.click();
      }}
      onConvertAnother={handleConvertAnother}
      onDropFiles={(files) => {
        replaceOnNextUploadRef.current = false;
        void handleFilesAdded(files);
      }}
      onDragStateChange={setIsDragging}
      uploadAriaLabel="Upload images for studio operation"
      supportedFormatsText="Supports: JPG, PNG, WebP • Max Size: 25 MB (Processed 100% locally)"
      allowMultiple
      fileInput={
        <input
          ref={fileInputRef}
          id={`studio-batch-input-${operationId}`}
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          onChange={(e) => {
            void handleFilesAdded(e.target.files);
            e.target.value = '';
          }}
        />
      }
      sourceFilename={
        activeResult ? activeResult.outputFilename : activeSource?.file.name
      }
      sourceMeta={
        activeResult
          ? `${activeResult.outputDims} | ${formatFileSize(activeResult.outputSize)}`
          : activeSource
            ? `${activeSource.width} × ${activeSource.height} | ${formatFileSize(activeSource.sizeBytes)}`
            : undefined
      }
      queueContent={
        items.length > 1 ? (
          <div className="file-list">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="file-row"
                style={{
                  borderColor: idx === safeIdx ? 'var(--accent)' : undefined,
                }}
              >
                <button
                  type="button"
                  className="file-meta"
                  onClick={() => setActiveIndex(idx)}
                  aria-pressed={idx === safeIdx}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    textAlign: 'left',
                    cursor: 'pointer',
                    flex: 1,
                    minWidth: 0,
                    color: 'inherit',
                  }}
                >
                  <span className="file-name">{item.file.name}</span>
                  <span className="file-sub">
                    {item.formatLabel} • {item.width} × {item.height} px •{' '}
                    {formatFileSize(item.sizeBytes)}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => removeItem(item.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : undefined
      }
      errorBanner={
        error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : undefined
      }
      beforeUrl={activeSource?.previewUrl}
      afterUrl={activeResult?.outputUrl}
      checkerboard={outputFormat === 'image/png'}
      resultSummary={batchComparisonSummary}
      resultSummaryTestId="batch-comparison-meta"
      resultPanelTestId="studio-batch-results"
      onDownload={
        results.length === 1
          ? () => downloadBlob(results[0].outputBlob, results[0].outputFilename)
          : results.length > 1
            ? () => void handleDownloadAllZip()
            : undefined
      }
      downloadLabel={results.length > 1 ? 'Download All (ZIP)' : 'Download Image'}
      secondaryActionLabel={
        operationId === 'image-converter' ? 'Convert Another' : 'Process Another'
      }
      nextStepLinks={
        operationId === 'image-converter'
          ? [
              { to: '/image-resizer', label: 'Resize Image' },
              { to: '/image-compressor', label: 'Compress Image' },
            ]
          : operationId === 'image-compressor'
            ? [
                { to: '/image-converter', label: 'Convert Format' },
                { to: '/image-resizer', label: 'Resize Image' },
              ]
            : operationId === 'image-resizer'
              ? [
                  { to: '/image-compressor', label: 'Compress Image' },
                  { to: '/image-cropper', label: 'Crop Image' },
                ]
              : [{ to: '/image-compressor', label: 'Compress Image' }]
      }
      supplementalResultContent={
        results.length > 1 ? (
          <div className="file-list">
            {results.map((r) => (
              <div key={r.id} className="file-row">
                <div className="file-meta">
                  <span className="file-name">{r.outputFilename}</span>
                  <span className="file-sub">
                    {r.outputDims} • {formatFileSize(r.outputSize)}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => downloadBlob(r.outputBlob, r.outputFilename)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>Download Image</span>
                </button>
              </div>
            ))}
          </div>
        ) : undefined
      }
    />
  );

  const infoMessage =
    outputFormat === 'image/png'
      ? 'Lossless PNG encoding preserves full alpha transparency.'
      : outputFormat === 'image/webp'
        ? 'Modern WebP format delivers smaller files at high quality.'
        : 'High quality conversion with optimized file size.';

  const settingsPane = (
    <>
      <div className="settings-group">
        <div className="field-group">
          <label className="field-label" htmlFor={`batch-fmt-${operationId}`}>
            Output Format
          </label>
          <select
            id={`batch-fmt-${operationId}`}
            className="select-field"
            value={outputFormat}
            onChange={(e) => setOutputFormat(e.target.value as TargetImageFormat)}
          >
            <option value="image/jpeg">JPG (.jpg)</option>
            <option value="image/png">PNG (.png — lossless)</option>
            {operationId !== 'image-watermark' && (
              <option value="image/webp">WebP (.webp)</option>
            )}
          </select>
        </div>

        <div className="field-group">
          <div className="slider-label-row">
            <label className="field-label" htmlFor={`batch-quality-${operationId}`}>
              Quality
            </label>
            <span className="slider-value-readout">
              {outputFormat === 'image/png' ? 'Lossless' : `${qualityPercent}%`}
            </span>
          </div>
          <input
            id={`batch-quality-${operationId}`}
            type="range"
            className="range-slider"
            min={15}
            max={100}
            value={qualityPercent}
            disabled={outputFormat === 'image/png'}
            onChange={(e) => setQualityPercent(Number(e.target.value))}
          />
        </div>

        {operationId === 'image-converter' && (
          <>
            <div className="field-group">
              <label className="field-label" htmlFor="converter-resize-preset">
                Resize (Optional)
              </label>
              <select
                id="converter-resize-preset"
                className="select-field"
                value={converterResizePreset}
                onChange={(e) =>
                  setConverterResizePreset(e.target.value as ConverterResizePreset)
                }
              >
                <option value="original">Keep Original Size</option>
                <option value="scale-75">75% Scale</option>
                <option value="scale-50">50% Scale</option>
                <option value="max-1920">Max Width 1920px</option>
                <option value="max-1280">Max Width 1280px</option>
                <option value="max-800">Max Width 800px</option>
                <option value="custom">Custom Dimensions</option>
              </select>
            </div>

            {converterResizePreset === 'custom' && (
              <div className="form-grid" style={{ gap: '10px' }}>
                <div className="field-group">
                  <label className="field-label" htmlFor="converter-custom-w">
                    Width (px)
                  </label>
                  <input
                    id="converter-custom-w"
                    type="number"
                    min={1}
                    max={8192}
                    className="input-field"
                    value={targetWidth}
                    onChange={(e) => {
                      const nextW = e.target.value;
                      setTargetWidth(nextW);
                      if (keepAspectRatio && items[0] && nextW.trim() !== '') {
                        const n = Number(nextW);
                        if (Number.isFinite(n) && n > 0) {
                          setTargetHeight(
                            String(
                              Math.max(1, Math.round((n * items[0].height) / items[0].width)),
                            ),
                          );
                        }
                      }
                    }}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="converter-custom-h">
                    Height (px)
                  </label>
                  <input
                    id="converter-custom-h"
                    type="number"
                    min={1}
                    max={8192}
                    className="input-field"
                    value={targetHeight}
                    onChange={(e) => {
                      const nextH = e.target.value;
                      setTargetHeight(nextH);
                      if (keepAspectRatio && items[0] && nextH.trim() !== '') {
                        const n = Number(nextH);
                        if (Number.isFinite(n) && n > 0) {
                          setTargetWidth(
                            String(
                              Math.max(1, Math.round((n * items[0].width) / items[0].height)),
                            ),
                          );
                        }
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {operationId === 'image-compressor' && (
          <div className="field-group">
            <span className="field-label">Quick Presets</span>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setOutputFormat('image/jpeg');
                  setQualityPercent(82);
                }}
              >
                Balanced (82%)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setOutputFormat('image/webp');
                  setQualityPercent(60);
                }}
              >
                High Savings
              </button>
            </div>
          </div>
        )}

        <div className="settings-info-box">
          <Info size={16} className="settings-info-icon" aria-hidden="true" />
          <span>{infoMessage}</span>
        </div>
      </div>

      {operationId === 'image-resizer' && (
        <div className="settings-group">
          <div className="settings-group-title">Target Dimensions</div>
          <div className="field-group">
            <label className="field-label" htmlFor="resizer-width">
              Target Width (px)
            </label>
            <input
              id="resizer-width"
              type="number"
              min={1}
              max={8192}
              className="input-field"
              placeholder={items[0] ? String(items[0].width) : 'Auto'}
              value={targetWidth}
              onChange={(e) => {
                const nextW = e.target.value;
                setTargetWidth(nextW);
                if (keepAspectRatio && items[0] && nextW.trim() !== '') {
                  const n = Number(nextW);
                  if (Number.isFinite(n) && n > 0) {
                    setTargetHeight(
                      String(Math.max(1, Math.round((n * items[0].height) / items[0].width))),
                    );
                  }
                }
              }}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="resizer-height">
              Target Height (px)
            </label>
            <input
              id="resizer-height"
              type="number"
              min={1}
              max={8192}
              className="input-field"
              placeholder={items[0] ? String(items[0].height) : 'Auto'}
              value={targetHeight}
              onChange={(e) => {
                const nextH = e.target.value;
                setTargetHeight(nextH);
                if (keepAspectRatio && items[0] && nextH.trim() !== '') {
                  const n = Number(nextH);
                  if (Number.isFinite(n) && n > 0) {
                    setTargetWidth(
                      String(Math.max(1, Math.round((n * items[0].width) / items[0].height))),
                    );
                  }
                }
              }}
            />
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={keepAspectRatio}
              onChange={(e) => setKeepAspectRatio(e.target.checked)}
            />
            <span>Lock Aspect Ratio</span>
          </label>

          {items.length > 0 && (
            <div className="field-group">
              <span className="field-label">Quick Scale</span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[25, 50, 75, 150, 200].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyScalePreset(pct)}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {operationId === 'image-watermark' && (
        <div className="settings-group">
          <div className="settings-group-title">Watermark Content</div>
          <div className="tabs" role="tablist" aria-label="Watermark type" style={{ marginBottom: 0 }}>
            <button
              type="button"
              role="tab"
              aria-selected={wmMode === 'text'}
              className={`tab-btn ${wmMode === 'text' ? 'active' : ''}`}
              onClick={() => setWmMode('text')}
            >
              Text
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={wmMode === 'image'}
              className={`tab-btn ${wmMode === 'image' ? 'active' : ''}`}
              onClick={() => setWmMode('image')}
            >
              Logo
            </button>
          </div>

          {wmMode === 'text' ? (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="wm-text">
                  Watermark Text
                </label>
                <input
                  id="wm-text"
                  type="text"
                  className="input-field"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                />
              </div>
              <div className="form-grid">
                <div className="field-group">
                  <label className="field-label" htmlFor="wm-fontsize">
                    Size (px)
                  </label>
                  <input
                    id="wm-fontsize"
                    type="number"
                    min={8}
                    max={300}
                    className="input-field"
                    value={wmFontSize}
                    onChange={(e) => setWmFontSize(Number(e.target.value) || 24)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="wm-color">
                    Color
                  </label>
                  <input
                    id="wm-color"
                    type="color"
                    className="input-field"
                    style={{ padding: '4px', height: '40px' }}
                    value={wmColor}
                    onChange={(e) => setWmColor(e.target.value)}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="field-group">
                <span className="field-label">Watermark Logo</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => logoInputRef.current?.click()}
                >
                  {wmLogoName ? `Logo: ${wmLogoName}` : 'Upload Logo (PNG/JPG)'}
                </button>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => {
                    void handleLogoUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="wm-logo-scale">
                  Logo Width ({wmLogoScale}%)
                </label>
                <input
                  id="wm-logo-scale"
                  type="range"
                  className="range-slider"
                  min={5}
                  max={60}
                  value={wmLogoScale}
                  onChange={(e) => setWmLogoScale(Number(e.target.value))}
                />
              </div>
            </>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="wm-position">
              Placement
            </label>
            <select
              id="wm-position"
              className="select-field"
              value={wmPosition}
              onChange={(e) => setWmPosition(e.target.value as WatermarkPosition)}
            >
              {POSITION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="wm-opacity">
              Opacity ({Math.round(wmOpacity * 100)}%)
            </label>
            <input
              id="wm-opacity"
              type="range"
              className="range-slider"
              min={10}
              max={100}
              value={Math.round(wmOpacity * 100)}
              onChange={(e) => setWmOpacity(Number(e.target.value) / 100)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="wm-rotation">
              Rotation ({wmRotation}°)
            </label>
            <input
              id="wm-rotation"
              type="range"
              className="range-slider"
              min={-90}
              max={90}
              value={wmRotation}
              onChange={(e) => setWmRotation(Number(e.target.value))}
            />
          </div>
        </div>
      )}

      {operationId !== 'image-converter' && (
        <div className="settings-group">
          <div className="settings-actions-stack">
            <MorphButton
              idleLabel={actionLabel}
              loadingLabel="Processing"
              successLabel={
                operationId === 'image-compressor'
                  ? 'Compressed'
                  : operationId === 'image-resizer'
                    ? 'Resized'
                    : 'Applied'
              }
              errorLabel="Check Input"
              state={batchMorphState}
              fullWidth
              onClick={() => void handleProcess()}
            />

            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              Reset
            </button>
          </div>

          {isProcessing && (
            <div
              className="progress-bar-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <StudioWorkGrid
      settingsTitle={settingsTitle}
      center={centerPane}
      settings={settingsPane}
      quickActions={
        <ImageStudioQuickActions
          onConvertToWebP={
            operationId === 'image-converter'
              ? () => setOutputFormat('image/webp')
              : undefined
          }
        />
      }
    />
  );
}
