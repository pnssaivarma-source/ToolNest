import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { StudioWorkGrid } from '../../components/StudioWorkGrid';
import { UnifiedImageWorkspace } from '../../components/UnifiedImageWorkspace';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import {
  loadImageDimensions,
  validateImageFile,
} from '../image-converter/imageLogic';
import {
  ASPECT_PRESETS,
  buildCroppedFilename,
  clampCropRect,
  computeCenteredCropForAspect,
  exportCroppedImage,
  getAspectRatioValue,
  getOrientedDimensions,
  moveCropRect,
  renderOrientedPreviewBlob,
  resizeCropRect,
  rotateTransform,
  type CropAspectPreset,
  type CropExportFormat,
  type CropHandle,
  type CropRect,
  type ImageTransformState,
} from './cropLogic';

interface LoadedCropSource {
  file: File;
  detectedFormat: string;
  originalWidth: number;
  originalHeight: number;
  sourceUrl: string;
}

interface CroppedOutputState {
  blob: Blob;
  previewUrl: string;
  filename: string;
  width: number;
  height: number;
  format: CropExportFormat;
}

const DEFAULT_TRANSFORM: ImageTransformState = {
  rotation: 0,
  flipH: false,
  flipV: false,
};

const CROP_HANDLES: { id: CropHandle; label: string }[] = [
  { id: 'nw', label: 'Resize top-left corner' },
  { id: 'n', label: 'Resize top edge' },
  { id: 'ne', label: 'Resize top-right corner' },
  { id: 'e', label: 'Resize right edge' },
  { id: 'se', label: 'Resize bottom-right corner' },
  { id: 's', label: 'Resize bottom edge' },
  { id: 'sw', label: 'Resize bottom-left corner' },
  { id: 'w', label: 'Resize left edge' },
];

export function ImageCropStudio() {
  const [source, setSource] = useState<LoadedCropSource | null>(null);
  const [transform, setTransform] = useState<ImageTransformState>(DEFAULT_TRANSFORM);
  const [stageUrl, setStageUrl] = useState<string | null>(null);
  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>('free');
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 1, height: 1 });
  const [exportFormat, setExportFormat] = useState<CropExportFormat>('image/png');
  const [quality, setQuality] = useState<number>(90);
  const [output, setOutput] = useState<CroppedOutputState | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());

  function trackUrl(url: string) {
    activeUrlsRef.current.add(url);
  }

  function revokeUrl(url: string | null | undefined) {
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

  const orientedDims = useMemo(() => {
    if (!source) return { width: 1, height: 1 };
    return getOrientedDimensions(
      source.originalWidth,
      source.originalHeight,
      transform.rotation,
    );
  }, [source, transform.rotation]);

  async function refreshStagePreview(
    nextSource: LoadedCropSource,
    nextTransform: ImageTransformState,
  ) {
    if (
      nextTransform.rotation === 0 &&
      !nextTransform.flipH &&
      !nextTransform.flipV
    ) {
      if (stageUrl && stageUrl !== nextSource.sourceUrl) {
        revokeUrl(stageUrl);
      }
      setStageUrl(nextSource.sourceUrl);
      return;
    }

    try {
      const { blob } = await renderOrientedPreviewBlob(
        nextSource.sourceUrl,
        nextTransform,
      );
      const nextUrl = URL.createObjectURL(blob);
      trackUrl(nextUrl);
      if (stageUrl && stageUrl !== nextSource.sourceUrl) {
        revokeUrl(stageUrl);
      }
      setStageUrl(nextUrl);
    } catch {
      setStageUrl(nextSource.sourceUrl);
    }
  }

  async function ingestFile(file: File) {
    setError(null);
    const validation = await validateImageFile(file);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    try {
      const meta = await loadImageDimensions(file);
      trackUrl(meta.previewUrl);

      if (stageUrl && stageUrl !== source?.sourceUrl) {
        revokeUrl(stageUrl);
      }
      revokeUrl(source?.sourceUrl);
      revokeUrl(output?.previewUrl);

      const loaded: LoadedCropSource = {
        file,
        detectedFormat: validation.info.detectedFormat,
        originalWidth: meta.width,
        originalHeight: meta.height,
        sourceUrl: meta.previewUrl,
      };

      setSource(loaded);
      setTransform(DEFAULT_TRANSFORM);
      setStageUrl(meta.previewUrl);
      setAspectPreset('free');
      setCrop({ x: 0, y: 0, width: meta.width, height: meta.height });
      setOutput(null);
      setProgress(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decode image file.');
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      await ingestFile(file);
    }
  }

  async function applyTransform(nextTransform: ImageTransformState) {
    if (!source || isProcessing) return;
    setTransform(nextTransform);
    setOutput(null);

    const nextDims = getOrientedDimensions(
      source.originalWidth,
      source.originalHeight,
      nextTransform.rotation,
    );
    const ratio = getAspectRatioValue(aspectPreset);
    setCrop(computeCenteredCropForAspect(nextDims.width, nextDims.height, ratio));
    await refreshStagePreview(source, nextTransform);
  }

  function handleAspectChange(preset: CropAspectPreset) {
    setAspectPreset(preset);
    if (!source) return;
    const ratio = getAspectRatioValue(preset);
    setCrop(computeCenteredCropForAspect(orientedDims.width, orientedDims.height, ratio));
    setOutput(null);
  }

  function handleNumericCropChange(field: keyof CropRect, rawValue: string) {
    if (!source) return;
    if (!/^\d+$/.test(rawValue.trim())) return;
    const numeric = Number(rawValue.trim());
    const next: CropRect = { ...crop, [field]: numeric };
    const ratio = getAspectRatioValue(aspectPreset);

    if (ratio !== null && field === 'width') {
      next.height = Math.max(1, Math.round(numeric / ratio));
    } else if (ratio !== null && field === 'height') {
      next.width = Math.max(1, Math.round(numeric * ratio));
    }

    setCrop(clampCropRect(next, orientedDims.width, orientedDims.height));
    setOutput(null);
  }

  function beginDragInteraction(
    event: ReactPointerEvent<HTMLElement>,
    mode: 'move' | CropHandle,
  ) {
    if (!source || !stageRef.current || isProcessing) return;
    event.preventDefault();
    event.stopPropagation();

    const stageRect = stageRef.current.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) return;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startCrop = { ...crop };
    const scaleX = orientedDims.width / stageRect.width;
    const scaleY = orientedDims.height / stageRect.height;
    const activeRatio = getAspectRatioValue(aspectPreset);

    function onPointerMove(moveEvent: PointerEvent) {
      const dx = Math.round((moveEvent.clientX - startClientX) * scaleX);
      const dy = Math.round((moveEvent.clientY - startClientY) * scaleY);

      if (mode === 'move') {
        setCrop(
          moveCropRect(
            startCrop,
            dx,
            dy,
            orientedDims.width,
            orientedDims.height,
          ),
        );
      } else {
        setCrop(
          resizeCropRect(
            startCrop,
            mode,
            dx,
            dy,
            orientedDims.width,
            orientedDims.height,
            activeRatio,
          ),
        );
      }
      setOutput(null);
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  async function handleApplyCrop() {
    if (isProcessing) return;
    if (!source) {
      setError('Please upload a PNG, JPEG, or WebP image first.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(10);
    trackToolProcessingStarted();

    try {
      const result = await exportCroppedImage({
        sourceUrl: source.sourceUrl,
        transform,
        crop,
        format: exportFormat,
        qualityPercent: quality,
        onProgress: setProgress,
      });

      const previewUrl = URL.createObjectURL(result.blob);
      trackUrl(previewUrl);
      revokeUrl(output?.previewUrl);

      setOutput({
        blob: result.blob,
        previewUrl,
        filename: buildCroppedFilename(source.file.name, exportFormat),
        width: result.width,
        height: result.height,
        format: exportFormat,
      });
      trackToolProcessingSucceeded(exportFormat === 'image/jpeg' ? 'jpg' : 'png');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to crop image.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleDownload() {
    if (!output) return;
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    if (isProcessing) return;
    if (stageUrl && stageUrl !== source?.sourceUrl) {
      revokeUrl(stageUrl);
    }
    revokeUrl(source?.sourceUrl);
    revokeUrl(output?.previewUrl);
    setSource(null);
    setStageUrl(null);
    setTransform(DEFAULT_TRANSFORM);
    setAspectPreset('free');
    setCrop({ x: 0, y: 0, width: 1, height: 1 });
    setExportFormat('image/png');
    setQuality(90);
    setOutput(null);
    setProgress(0);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const cropLeftPct = (crop.x / Math.max(1, orientedDims.width)) * 100;
  const cropTopPct = (crop.y / Math.max(1, orientedDims.height)) * 100;
  const cropWidthPct = (crop.width / Math.max(1, orientedDims.width)) * 100;
  const cropHeightPct = (crop.height / Math.max(1, orientedDims.height)) * 100;

  const centerPane = (
    <UnifiedImageWorkspace
      hasSource={Boolean(source && stageUrl)}
      hasResult={Boolean(output)}
      isProcessing={isProcessing}
      isDragging={isDraggingFile}
      onTriggerUpload={() => fileInputRef.current?.click()}
      onDropFiles={(files) => {
        const f = files?.[0];
        if (f) void ingestFile(f);
      }}
      onDragStateChange={setIsDraggingFile}
      uploadAriaLabel="Upload PNG, JPEG, or WebP image for cropping"
      supportedFormatsText="Supports PNG, JPEG, and WebP • Up to 25 MB with aspect presets, rotate, flip & transparency."
      fileInput={
        <input
          ref={fileInputRef}
          id="crop-studio-file-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      }
      sourceFilename={source?.file.name}
      sourceMeta={
        source
          ? `${source.detectedFormat.toUpperCase()} • Oriented ${orientedDims.width} × ${orientedDims.height} px • ${formatFileSize(source.file.size)} • Selection: ${crop.width} × ${crop.height} px`
          : undefined
      }
      sourceMetaTestId="crop-source-meta"
      errorBanner={<ErrorBanner message={error} onDismiss={() => setError(null)} />}
      beforeUrl={stageUrl}
      afterUrl={output?.previewUrl}
      checkerboard={output ? output.format === 'image/png' : true}
      interactiveLabel="Edit Crop"
      interactiveStage={
        source && stageUrl ? (
          <div className="crop-workspace" style={{ marginTop: 0, width: '100%' }}>
            <div
              ref={stageRef}
              className="crop-stage crop-checkerboard"
              data-testid="crop-stage"
              style={{
                ['--crop-aspect' as string]: String(
                  orientedDims.width / Math.max(1, orientedDims.height),
                ),
              }}
            >
              <img
                src={stageUrl}
                alt="Interactive crop preview"
                className="crop-stage-img"
                draggable={false}
              />

              <div className="crop-stage-clip" aria-hidden="true">
                <div
                  className="crop-shade"
                  style={{
                    left: `${cropLeftPct}%`,
                    top: `${cropTopPct}%`,
                    width: `${cropWidthPct}%`,
                    height: `${cropHeightPct}%`,
                  }}
                />
              </div>

              <div
                role="region"
                aria-label="Crop selection area"
                data-testid="crop-selection-box"
                className="crop-selection"
                style={{
                  left: `${cropLeftPct}%`,
                  top: `${cropTopPct}%`,
                  width: `${cropWidthPct}%`,
                  height: `${cropHeightPct}%`,
                }}
                onPointerDown={(e) => beginDragInteraction(e, 'move')}
              >
                <div className="crop-grid-lines" aria-hidden="true" />
                {CROP_HANDLES.map((handle) => (
                  <button
                    key={handle.id}
                    type="button"
                    aria-label={handle.label}
                    data-testid={`crop-handle-${handle.id}`}
                    className={`crop-handle crop-handle-${handle.id}`}
                    onPointerDown={(e) => beginDragInteraction(e, handle.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : undefined
      }
      resultSummary={
        output
          ? `${output.filename} • ${output.width} × ${output.height} px • ${formatFileSize(output.blob.size)}`
          : undefined
      }
      resultSummaryTestId="crop-output-summary"
      onDownload={handleDownload}
      downloadLabel="Download Image"
    />
  );

  const cropMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });

  const settingsPane = (
    <>
      <div className="settings-group">
        <div className="settings-group-title">Aspect Ratio</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {ASPECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`pill-btn pill-btn-compact ${aspectPreset === preset.id ? 'active' : ''}`}
              onClick={() => handleAspectChange(preset.id)}
              disabled={isProcessing}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {source && (
        <>
          <div className="settings-group">
            <div className="settings-group-title">Orientation</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  applyTransform({
                    ...transform,
                    rotation: rotateTransform(transform.rotation, -90),
                  })
                }
                disabled={isProcessing}
                aria-label="Rotate Left 90°"
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Rotate -90°</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  applyTransform({
                    ...transform,
                    rotation: rotateTransform(transform.rotation, 90),
                  })
                }
                disabled={isProcessing}
                aria-label="Rotate Right 90°"
              >
                <RotateCw size={14} aria-hidden="true" />
                <span>Rotate +90°</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${transform.flipH ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() =>
                  applyTransform({ ...transform, flipH: !transform.flipH })
                }
                disabled={isProcessing}
                aria-pressed={transform.flipH}
              >
                <FlipHorizontal2 size={14} aria-hidden="true" />
                <span>Flip H</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${transform.flipV ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() =>
                  applyTransform({ ...transform, flipV: !transform.flipV })
                }
                disabled={isProcessing}
                aria-pressed={transform.flipV}
              >
                <FlipVertical2 size={14} aria-hidden="true" />
                <span>Flip V</span>
              </button>
            </div>
          </div>

          <div className="settings-group">
            <div className="settings-group-title">Crop Coordinates (px)</div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="crop-x-input" className="field-label">
                  Crop X (px)
                </label>
                <input
                  id="crop-x-input"
                  type="number"
                  min={0}
                  max={Math.max(0, orientedDims.width - 1)}
                  className="input"
                  value={crop.x}
                  onChange={(e) => handleNumericCropChange('x', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="crop-y-input" className="field-label">
                  Crop Y (px)
                </label>
                <input
                  id="crop-y-input"
                  type="number"
                  min={0}
                  max={Math.max(0, orientedDims.height - 1)}
                  className="input"
                  value={crop.y}
                  onChange={(e) => handleNumericCropChange('y', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="crop-width-input" className="field-label">
                  Crop Width (px)
                </label>
                <input
                  id="crop-width-input"
                  type="number"
                  min={1}
                  max={orientedDims.width}
                  className="input"
                  value={crop.width}
                  onChange={(e) => handleNumericCropChange('width', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="crop-height-input" className="field-label">
                  Crop Height (px)
                </label>
                <input
                  id="crop-height-input"
                  type="number"
                  min={1}
                  max={orientedDims.height}
                  className="input"
                  value={crop.height}
                  onChange={(e) => handleNumericCropChange('height', e.target.value)}
                />
              </div>
            </div>
          </div>
        </>
      )}

      <div className="settings-group">
        <div className="settings-group-title">Export Options</div>
        <div className="field">
          <label htmlFor="crop-format-select" className="field-label">
            Export Format
          </label>
          <select
            id="crop-format-select"
            className="select"
            value={exportFormat}
            disabled={isProcessing}
            onChange={(e) => setExportFormat(e.target.value as CropExportFormat)}
          >
            <option value="image/png">PNG (.png — preserves transparency)</option>
            <option value="image/jpeg">JPEG (.jpg — white background)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="crop-quality-range" className="field-label">
            JPEG Quality ({exportFormat === 'image/png' ? 'Lossless PNG' : `${quality}%`})
          </label>
          <input
            id="crop-quality-range"
            type="range"
            className="range-slider"
            min={10}
            max={100}
            step={5}
            value={quality}
            disabled={exportFormat === 'image/png' || isProcessing}
            onChange={(e) => setQuality(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="settings-group">
        <div className="settings-actions-stack">
          <MorphButton
            idleLabel="Apply Crop & Preview"
            loadingLabel="Cropping"
            successLabel="Crop Ready"
            errorLabel="Check Image"
            state={cropMorphState}
            fullWidth
            icon={<Crop size={16} aria-hidden="true" />}
            onClick={handleApplyCrop}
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
    </>
  );

  return <StudioWorkGrid settingsTitle="Crop Settings" center={centerPane} settings={settingsPane} />;
}
