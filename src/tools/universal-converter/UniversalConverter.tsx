import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  Archive,
  ArrowRightLeft,
  Download,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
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
  AVAILABLE_OUTPUTS,
  convertUniversalFile,
  createUniversalZipBlob,
  detectAndLoadUniversalFile,
  FORMAT_META,
  type ConvertedUniversalResult,
  type DetectedUniversalFile,
  type UniversalFormat,
} from './universalConverterLogic';

interface QueuedUniversalItem {
  detected: DetectedUniversalFile;
  targetFormat: UniversalFormat;
}

export function UniversalConverter() {
  const [queue, setQueue] = useState<QueuedUniversalItem[]>([]);
  const [results, setResults] = useState<ConvertedUniversalResult[]>([]);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ucMorphState = useMorphStatus({
    isProcessing,
    hasResult: results.length > 0,
    error,
  });
  const activeUrlsRef = useRef<Set<string>>(new Set());

  function trackUrls(list: ConvertedUniversalResult[]) {
    for (const r of list) {
      if (r.previewImageUrl) {
        activeUrlsRef.current.add(r.previewImageUrl);
      }
    }
  }

  function revokeResults(list: ConvertedUniversalResult[]) {
    for (const r of list) {
      if (r.previewImageUrl) {
        URL.revokeObjectURL(r.previewImageUrl);
        activeUrlsRef.current.delete(r.previewImageUrl);
      }
    }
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

  async function ingestFiles(files: File[]) {
    if (files.length === 0 || isProcessing) return;
    setError(null);

    const added: QueuedUniversalItem[] = [];
    for (const file of files) {
      const detected = await detectAndLoadUniversalFile(file);
      if (!detected.ok) {
        setError(detected.error);
        return;
      }
      const options = AVAILABLE_OUTPUTS[detected.item.detectedFormat];
      added.push({
        detected: detected.item,
        targetFormat: options[0],
      });
    }

    revokeResults(results);
    setResults([]);
    setQueue((prev) => [...prev, ...added]);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    await ingestFiles(files);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    await ingestFiles(files);
  }

  function handleTargetChange(id: string, target: UniversalFormat) {
    setQueue((prev) =>
      prev.map((q) => (q.detected.id === id ? { ...q, targetFormat: target } : q)),
    );
    revokeResults(results);
    setResults([]);
  }

  function removeItem(id: string) {
    if (isProcessing) return;
    setQueue((prev) => prev.filter((q) => q.detected.id !== id));
    revokeResults(results);
    setResults([]);
  }

  async function handleConvertAll() {
    if (isProcessing) return;
    if (queue.length === 0) {
      setError('Please upload at least one supported file first.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(10);
    revokeResults(results);
    setResults([]);
    trackToolProcessingStarted();

    const out: ConvertedUniversalResult[] = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        const converted = await convertUniversalFile(item.detected, item.targetFormat);
        out.push(converted);
        setProgress(Math.round(((i + 1) / queue.length) * 100));
      }
      trackUrls(out);
      setResults(out);
      trackToolProcessingSucceeded(out.length > 1 ? 'zip' : out[0]?.targetFormat);
    } catch (err) {
      revokeResults(out);
      const errMsg = err instanceof Error ? err.message : 'File conversion failed.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleDownloadZip() {
    if (results.length === 0) return;
    try {
      const zipBlob = await createUniversalZipBlob(results);
      downloadBlob(zipBlob, 'toolspear-converted-files.zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to package ZIP archive.');
    }
  }

  function handleReset() {
    if (isProcessing) return;
    revokeResults(results);
    setQueue([]);
    setResults([]);
    setProgress(0);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        id="universal-converter-input"
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.txt,.html,.htm,.md,.markdown,.csv,.json"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${isDragging ? 'dragging' : ''}`}
        onClick={() => !isProcessing && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        aria-label="Upload files to convert"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop one or more files here to auto-detect &amp; convert
        </div>
        <div className="field-hint">
          Supports Images (PNG, JPG, WebP, BMP, baseline uncompressed TIFF) &amp; Text/Data (TXT, HTML, Markdown, CSV, JSON). Only verified conversion pairs are shown per file. Note: Firefox may open a converted WebP image in a new tab as well as saving it.
        </div>
      </div>

      {queue.length > 0 && (
        <div className="file-list" aria-label="Queued files for conversion">
          {queue.map((item) => {
            const available = AVAILABLE_OUTPUTS[item.detected.detectedFormat];
            return (
              <div key={item.detected.id} className="file-row">
                <div className="file-meta">
                  <span className="file-name">{item.detected.file.name}</span>
                  <span className="file-sub" data-testid={`uc-detected-${item.detected.file.name}`}>
                    Detected: {item.detected.detectedFormat.toUpperCase()} •{' '}
                    {formatFileSize(item.detected.file.size)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="select"
                    style={{ width: 'auto', minWidth: '185px', padding: '6px 10px' }}
                    aria-label={`Target format for ${item.detected.file.name}`}
                    value={item.targetFormat}
                    disabled={isProcessing}
                    onChange={(e) =>
                      handleTargetChange(item.detected.id, e.target.value as UniversalFormat)
                    }
                  >
                    {available.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        Convert to {FORMAT_META[fmt].label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => removeItem(item.detected.id)}
                    disabled={isProcessing}
                    aria-label={`Remove ${item.detected.file.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="actions-row">
        <MorphButton
          idleLabel="Convert Files"
          loadingLabel="Converting"
          successLabel="Converted"
          errorLabel="Check Files"
          state={ucMorphState}
          icon={<ArrowRightLeft size={16} aria-hidden="true" />}
          onClick={() => void handleConvertAll()}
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

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {results.length > 0 && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Converted Output Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="uc-output-summary">
                {results.length} file(s) converted successfully
              </div>
            </div>
            {results.length > 1 && (
              <MorphDownloadButton
                label="Download All as ZIP"
                downloadedLabel="ZIP Ready"
                size="sm"
                icon={<Archive size={15} aria-hidden="true" />}
                onDownload={handleDownloadZip}
              />
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }}>
            {results.map((res) => (
              <div
                key={res.sourceId}
                className="builder-subitem"
                style={{ marginBottom: 0 }}
                data-testid={`uc-result-${res.outputFilename}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{res.outputFilename}</div>
                    <div className="field-hint">
                      {res.sourceFormat.toUpperCase()} → {res.targetFormat.toUpperCase()} •{' '}
                      {formatFileSize(res.blob.size)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => downloadBlob(res.blob, res.outputFilename)}
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Download {res.targetFormat.toUpperCase()}</span>
                  </button>
                </div>

                {res.previewImageUrl && (
                  <div style={{ marginTop: '10px' }}>
                    <img
                      src={res.previewImageUrl}
                      alt={`Preview of ${res.outputFilename}`}
                      className="preview-img"
                      style={{ maxHeight: '180px' }}
                    />
                  </div>
                )}

                {res.previewText !== undefined && (
                  <pre className="doc-preview-box" style={{ marginTop: '10px', maxHeight: '180px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>
                    {res.previewText.slice(0, 4000)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

