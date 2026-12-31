import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {
  AlertTriangle,
  Eraser,
  RotateCcw,
  XCircle,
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
import { formatFileSize, releaseCanvasMemory } from '../../utils/fileValidation';
import {
  loadImageDimensions,
  validateImageFile,
} from '../image-converter/imageLogic';
import {
  buildBackgroundRemovedFilename,
  composeSegmentedPngBlob,
  runBackgroundSegmentation,
  type SegmentationResult,
} from './bgRemoverLogic';

interface SourceState {
  file: File;
  detectedFormat: string;
  width: number;
  height: number;
  previewUrl: string;
}

interface BgOutputState {
  blob: Blob;
  previewUrl: string;
  filename: string;
}

type BackgroundChoice = 'transparent' | '#ffffff' | '#0f172a' | '#2563eb' | 'custom';

export function BackgroundRemover() {
  const [source, setSource] = useState<SourceState | null>(null);
  const [segmentation, setSegmentation] = useState<SegmentationResult | null>(null);
  const [bgChoice, setBgChoice] = useState<BackgroundChoice>('transparent');
  const [customColor, setCustomColor] = useState<string>('#10b981');
  const [output, setOutput] = useState<BgOutputState | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const segCanvasRef = useRef<HTMLCanvasElement | null>(null);

  function trackUrl(url: string) {
    activeUrlsRef.current.add(url);
  }

  function revokeUrl(url: string | undefined) {
    if (!url) return;
    URL.revokeObjectURL(url);
    activeUrlsRef.current.delete(url);
  }

  useEffect(() => {
    const urls = activeUrlsRef.current;

    return () => {
      abortRef.current?.abort();
      releaseCanvasMemory(segCanvasRef.current);
      segCanvasRef.current = null;
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  function resolveBgColor(choice: BackgroundChoice, custom: string): string | null {
    if (choice === 'transparent') return null;
    if (choice === 'custom') return custom;
    return choice;
  }

  async function ingestFile(file: File) {
    if (isProcessing) return;
    setError(null);

    const validation = await validateImageFile(file);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    try {
      const meta = await loadImageDimensions(file);
      trackUrl(meta.previewUrl);

      revokeUrl(source?.previewUrl);
      revokeUrl(output?.previewUrl);
      releaseCanvasMemory(segCanvasRef.current);
      segCanvasRef.current = null;

      setSource({
        file,
        detectedFormat: validation.info.detectedFormat,
        width: meta.width,
        height: meta.height,
        previewUrl: meta.previewUrl,
      });
      setSegmentation(null);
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

  async function recomposeWithColor(
    seg: SegmentationResult,
    fileName: string,
    choice: BackgroundChoice,
    custom: string,
  ) {
    const color = resolveBgColor(choice, custom);
    const blob = await composeSegmentedPngBlob(seg.originalCanvas, seg.alphaMask, color);
    const url = URL.createObjectURL(blob);
    trackUrl(url);
    revokeUrl(output?.previewUrl);

    setOutput({
      blob,
      previewUrl: url,
      filename: buildBackgroundRemovedFilename(fileName),
    });
  }

  async function handleRemoveBackground() {
    if (isProcessing) return;
    if (!source) {
      setError('Please upload a PNG, JPEG, or WebP image first.');
      return;
    }

    setError(null);
    setOutput(null);
    releaseCanvasMemory(segCanvasRef.current);
    segCanvasRef.current = null;
    setSegmentation(null);
    setIsProcessing(true);
    setProgress(5);
    setStatusMessage('Preparing image segmentation...');
    trackToolProcessingStarted();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const seg = await runBackgroundSegmentation(
        source.previewUrl,
        (msg, pct) => {
          setStatusMessage(msg);
          setProgress(pct);
        },
        controller.signal,
      );
      segCanvasRef.current = seg.originalCanvas;
      setSegmentation(seg);
      await recomposeWithColor(seg, source.file.name, bgChoice, customColor);
      trackToolProcessingSucceeded('png');
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Background removal failed. Please verify network access for the model download and try again.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      abortRef.current = null;
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  async function handleBgChoiceChange(nextChoice: BackgroundChoice) {
    setBgChoice(nextChoice);
    if (segmentation && source) {
      try {
        await recomposeWithColor(segmentation, source.file.name, nextChoice, customColor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to recompose background color.');
      }
    }
  }

  async function handleCustomColorChange(nextColor: string) {
    setCustomColor(nextColor);
    setBgChoice('custom');
    if (segmentation && source) {
      try {
        await recomposeWithColor(segmentation, source.file.name, 'custom', nextColor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to recompose custom background.');
      }
    }
  }

  function handleDownload() {
    if (!output) return;
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    if (isProcessing) return;
    revokeUrl(source?.previewUrl);
    revokeUrl(output?.previewUrl);
    releaseCanvasMemory(segCanvasRef.current);
    segCanvasRef.current = null;
    setSource(null);
    setSegmentation(null);
    setOutput(null);
    setBgChoice('transparent');
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const centerPane = (
    <UnifiedImageWorkspace
      hasSource={Boolean(source)}
      hasResult={Boolean(output && source)}
      isProcessing={isProcessing}
      isDragging={isDragging}
      onTriggerUpload={() => fileInputRef.current?.click()}
      onDropFiles={(files) => {
        const f = files?.[0];
        if (f) void ingestFile(f);
      }}
      onDragStateChange={setIsDragging}
      uploadAriaLabel="Upload JPG, PNG, or WebP image to remove background"
      supportedFormatsText="Supports PNG, JPEG, and WebP • Up to 25 MB / 8192 px (runs MODNet ONNX locally)."
      fileInput={
        <input
          ref={fileInputRef}
          id="bg-remover-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      }
      sourceFilename={source?.file.name}
      sourceMeta={
        source
          ? `${source.detectedFormat.toUpperCase()} • ${source.width} × ${source.height} px • ${formatFileSize(source.file.size)}`
          : undefined
      }
      sourceMetaTestId="bg-source-meta"
      topNotice={
        source ? (
          <div
            className="alert"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <AlertTriangle
              size={18}
              style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: '2px' }}
              aria-hidden="true"
            />
            <div className="alert-content">
              <strong>Model &amp; size limits:</strong> Downloads the ~6.4 MB MODNet segmentation model from Hugging Face CDN on first run (cached afterward). Your image never leaves your browser. Inference scales to ~512 px internally and exports at original dimensions.
            </div>
          </div>
        ) : undefined
      }
      errorBanner={<ErrorBanner message={error} onDismiss={() => setError(null)} />}
      retryControl={
        error && source && !isProcessing ? (
          <div className="actions-row" style={{ marginTop: '-4px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleRemoveBackground()}
              data-testid="bg-retry-btn"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Retry Background Removal</span>
            </button>
          </div>
        ) : undefined
      }
      beforeUrl={source?.previewUrl}
      afterUrl={output?.previewUrl}
      beforeAlt="Original upload"
      afterAlt="Background removed preview"
      checkerboard={bgChoice === 'transparent'}
      resultSummary={
        output && source
          ? `${output.filename} • ${source.width} × ${source.height} px • ${formatFileSize(output.blob.size)}`
          : undefined
      }
      resultSummaryTestId="bg-output-summary"
      onDownload={handleDownload}
      downloadLabel="Download Image"
    />
  );

  const bgMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });

  const settingsPane = (
    <>
      <div className="settings-group">
        <div className="settings-group-title">Background Fill</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className={`pill-btn pill-btn-compact ${bgChoice === 'transparent' ? 'active' : ''}`}
            onClick={() => void handleBgChoiceChange('transparent')}
            disabled={isProcessing}
          >
            Transparent
          </button>
          <button
            type="button"
            className={`pill-btn pill-btn-compact ${bgChoice === '#ffffff' ? 'active' : ''}`}
            onClick={() => void handleBgChoiceChange('#ffffff')}
            disabled={isProcessing}
          >
            White
          </button>
          <button
            type="button"
            className={`pill-btn pill-btn-compact ${bgChoice === '#0f172a' ? 'active' : ''}`}
            onClick={() => void handleBgChoiceChange('#0f172a')}
            disabled={isProcessing}
          >
            Dark Slate
          </button>
          <button
            type="button"
            className={`pill-btn pill-btn-compact ${bgChoice === '#2563eb' ? 'active' : ''}`}
            onClick={() => void handleBgChoiceChange('#2563eb')}
            disabled={isProcessing}
          >
            Blue
          </button>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
          <span>Custom Color:</span>
          <input
            type="color"
            aria-label="Custom background color"
            value={customColor}
            disabled={isProcessing}
            onChange={(e) => void handleCustomColorChange(e.target.value)}
          />
        </label>
      </div>

      <div className="settings-group">
        <div className="settings-actions-stack">
          <MorphButton
            idleLabel="Remove Background"
            loadingLabel="Removing"
            successLabel="Removed"
            errorLabel="Check Image"
            state={bgMorphState}
            fullWidth
            icon={<Eraser size={16} aria-hidden="true" />}
            onClick={handleRemoveBackground}
          />

          {isProcessing && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => abortRef.current?.abort()}
            >
              <XCircle size={16} aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}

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
          <div>
            {statusMessage && <div className="field-hint">{statusMessage}</div>}
            <div
              className="progress-bar-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>
    </>
  );

  return <StudioWorkGrid settingsTitle="Background Options" center={centerPane} settings={settingsPane} />;
}
