import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import {
  buildConvertedImageFilename,
  calculateSizeDeltaPercent,
  computeTargetDimensions,
  convertImageViaCanvas,
  loadImageDimensions,
  validateImageFile,
  type TargetImageFormat,
} from './imageLogic';

interface SourceImageState {
  file: File;
  detectedFormat: string;
  width: number;
  height: number;
  previewUrl: string;
}

interface ConvertedImageState {
  blob: Blob;
  previewUrl: string;
  filename: string;
  width: number;
  height: number;
  format: TargetImageFormat;
}

export function ImageConverter() {
  const [source, setSource] = useState<SourceImageState | null>(null);
  const [converted, setConverted] = useState<ConvertedImageState | null>(null);
  const [outputFormat, setOutputFormat] = useState<TargetImageFormat>('image/webp');
  const [quality, setQuality] = useState<number>(85);
  const [targetWidth, setTargetWidth] = useState<string>('');
  const [targetHeight, setTargetHeight] = useState<string>('');
  const [keepAspectRatio, setKeepAspectRatio] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const convertMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(converted),
    error,
  });

  function trackUrl(url: string) {
    activeUrlsRef.current.add(url);
  }

  function revokeTrackedUrl(url: string | undefined) {
    if (!url) return;
    URL.revokeObjectURL(url);
    activeUrlsRef.current.delete(url);
  }

  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  async function ingestFile(file: File) {
    setError(null);
    setProgress(15);

    const validation = await validateImageFile(file);
    if (!validation.ok) {
      setProgress(0);
      setError(validation.error);
      return;
    }

    try {
      const meta = await loadImageDimensions(file);
      trackUrl(meta.previewUrl);

      // Revoke previous URLs before replacing state
      revokeTrackedUrl(source?.previewUrl);
      revokeTrackedUrl(converted?.previewUrl);

      setSource({
        file,
        detectedFormat: validation.info.detectedFormat,
        width: meta.width,
        height: meta.height,
        previewUrl: meta.previewUrl,
      });
      setConverted(null);
      setTargetWidth(String(meta.width));
      setTargetHeight(String(meta.height));
      setProgress(0);
    } catch (err) {
      setProgress(0);
      setError(
        err instanceof Error ? err.message : 'Unable to decode image file.',
      );
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      await ingestFile(file);
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await ingestFile(file);
    }
  }

  function handleWidthChange(nextWidth: string) {
    setTargetWidth(nextWidth);
    if (keepAspectRatio && source) {
      const numeric = Number(nextWidth);
      if (Number.isInteger(numeric) && numeric > 0) {
        setTargetHeight(String(Math.max(1, Math.round((numeric * source.height) / source.width))));
      }
    }
  }

  function handleHeightChange(nextHeight: string) {
    setTargetHeight(nextHeight);
    if (keepAspectRatio && source) {
      const numeric = Number(nextHeight);
      if (Number.isInteger(numeric) && numeric > 0) {
        setTargetWidth(String(Math.max(1, Math.round((numeric * source.width) / source.height))));
      }
    }
  }

  async function handleConvert() {
    if (isProcessing) {
      return;
    }
    if (!source) {
      setError('Please select a valid PNG, JPEG, or WebP image first.');
      return;
    }

    const dimResult = computeTargetDimensions({
      originalWidth: source.width,
      originalHeight: source.height,
      targetWidthRaw: targetWidth,
      targetHeightRaw: targetHeight,
      keepAspectRatio,
    });

    if (!dimResult.ok) {
      setError(dimResult.error);
      trackToolProcessingFailed(dimResult.error);
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(10);
    trackToolProcessingStarted();

    try {
      const blob = await convertImageViaCanvas({
        sourceUrl: source.previewUrl,
        targetWidth: dimResult.width,
        targetHeight: dimResult.height,
        outputFormat,
        qualityPercent: quality,
        onProgress: setProgress,
      });

      const convertedPreviewUrl = URL.createObjectURL(blob);
      trackUrl(convertedPreviewUrl);
      revokeTrackedUrl(converted?.previewUrl);

      setConverted({
        blob,
        previewUrl: convertedPreviewUrl,
        filename: buildConvertedImageFilename(source.file.name, outputFormat),
        width: dimResult.width,
        height: dimResult.height,
        format: outputFormat,
      });
      trackToolProcessingSucceeded(outputFormat === 'image/webp' ? 'webp' : outputFormat === 'image/jpeg' ? 'jpg' : 'png');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to convert image.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleDownload() {
    if (!converted) {
      return;
    }
    downloadBlob(converted.blob, converted.filename);
  }

  function handleReset() {
    revokeTrackedUrl(source?.previewUrl);
    revokeTrackedUrl(converted?.previewUrl);
    setSource(null);
    setConverted(null);
    setTargetWidth('');
    setTargetHeight('');
    setQuality(85);
    setProgress(0);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const savingsPercent =
    source && converted
      ? calculateSizeDeltaPercent(source.file.size, converted.blob.size)
      : 0;

  return (
    <div>
      <input
        ref={fileInputRef}
        id="image-file-input"
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${isDragging ? 'dragging' : ''}`}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        aria-label="Upload PNG, JPEG, or WebP image"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a PNG, JPEG, or WebP image here
        </div>
        <div className="field-hint">
          Processed 100% locally in your browser (max 25 MB). Magic bytes verified automatically.
        </div>
      </div>

      {source && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{source.file.name}</span>
              <span className="file-sub">
                {source.detectedFormat.toUpperCase()} • {source.width} × {source.height} px •{' '}
                {formatFileSize(source.file.size)}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="form-grid" style={{ marginTop: '18px' }}>
        <div className="field">
          <label htmlFor="img-format-select" className="field-label">
            Output Format
          </label>
          <select
            id="img-format-select"
            className="select"
            value={outputFormat}
            onChange={(e) => setOutputFormat(e.target.value as TargetImageFormat)}
          >
            <option value="image/webp">WebP (.webp)</option>
            <option value="image/jpeg">JPEG (.jpg)</option>
            <option value="image/png">PNG (.png - lossless)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="img-quality-range" className="field-label">
            Quality ({outputFormat === 'image/png' ? 'Lossless PNG' : `${quality}%`})
          </label>
          <input
            id="img-quality-range"
            type="range"
            min={10}
            max={100}
            step={5}
            value={quality}
            disabled={outputFormat === 'image/png'}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </div>

        <div className="field">
          <label htmlFor="img-width-input" className="field-label">
            Width (px)
          </label>
          <input
            id="img-width-input"
            type="text"
            inputMode="numeric"
            className="input"
            placeholder="Original width"
            value={targetWidth}
            onChange={(e) => handleWidthChange(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="img-height-input" className="field-label">
            Height (px)
          </label>
          <input
            id="img-height-input"
            type="text"
            inputMode="numeric"
            className="input"
            placeholder="Original height"
            value={targetHeight}
            onChange={(e) => handleHeightChange(e.target.value)}
          />
        </div>
      </div>

      <div style={{ marginTop: '12px' }}>
        <label
          htmlFor="img-aspect-lock"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
        >
          <input
            id="img-aspect-lock"
            type="checkbox"
            checked={keepAspectRatio}
            onChange={(e) => setKeepAspectRatio(e.target.checked)}
          />
          <span className="field-label">Maintain aspect ratio</span>
        </label>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel="Convert & Compress"
          loadingLabel="Processing"
          successLabel="Converted"
          errorLabel="Check Image"
          state={convertMorphState}
          icon={<ImageIcon size={16} aria-hidden="true" />}
          onClick={handleConvert}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isProcessing}
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {isProcessing && (
        <div className="progress-bar-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
        </div>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {converted && source && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Converted Output Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="image-output-summary">
                {converted.width} × {converted.height} px • {formatFileSize(converted.blob.size)} (
                {savingsPercent >= 0
                  ? `${savingsPercent}% smaller`
                  : `${Math.abs(savingsPercent)}% larger`}
                )
              </div>
            </div>
            <MorphDownloadButton
              label="Download Image"
              downloadedLabel="Downloaded"
              onDownload={handleDownload}
            />
          </div>

          <div className="split-panes" style={{ marginTop: '14px' }}>
            <div>
              <div className="field-hint" style={{ marginBottom: '6px' }}>
                Original ({formatFileSize(source.file.size)})
              </div>
              <img src={source.previewUrl} alt="Original preview" className="preview-img" />
            </div>
            <div>
              <div className="field-hint" style={{ marginBottom: '6px' }}>
                Converted ({formatFileSize(converted.blob.size)})
              </div>
              <img src={converted.previewUrl} alt="Converted preview" className="preview-img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
