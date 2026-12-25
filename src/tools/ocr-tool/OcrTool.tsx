import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertTriangle,
  Download,
  RotateCcw,
  ScanText,
  Upload,
  XCircle,
} from 'lucide-react';
import type { Worker } from 'tesseract.js';
import { CopyButton } from '../../components/CopyButton';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob, downloadTextFile } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import {
  buildOcrOutputFilename,
  exportOcrToDocxBlob,
  OCR_LANGUAGES,
  runOcrExtraction,
  validateOcrFile,
  type OcrLoadedSource,
} from './ocrLogic';

export function OcrTool() {
  const [source, setSource] = useState<OcrLoadedSource | null>(null);
  const [language, setLanguage] = useState<string>('eng');
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [enhanceContrast, setEnhanceContrast] = useState<boolean>(false);
  const [extractedText, setExtractedText] = useState<string>('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [hasCompletedRun, setHasCompletedRun] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrMorphState = useMorphStatus({
    isProcessing,
    hasResult: hasCompletedRun && extractedText.trim().length > 0,
    error,
  });
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeWorkerRef = useRef<Worker | null>(null);
  const activeUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      void activeWorkerRef.current?.terminate().catch(() => undefined);
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
      }
    };
  }, []);

  async function ingestFile(file: File) {
    if (isProcessing) return;
    setError(null);
    setWarnings([]);
    setExtractedText('');
    setConfidence(null);
    setHasCompletedRun(false);

    const res = await validateOcrFile(file);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    if (res.source.previewUrl) {
      activeUrlRef.current = res.source.previewUrl;
    }

    setSource(res.source);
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

  async function handleExtract() {
    if (isProcessing) return;
    if (!source) {
      setError('Please upload a PDF, JPG, JPEG, or PNG file first.');
      return;
    }

    setError(null);
    setWarnings([]);
    setHasCompletedRun(false);
    setIsProcessing(true);
    setProgress(5);
    setStatusMessage('Starting OCR...');
    trackToolProcessingStarted();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await runOcrExtraction({
        source,
        language,
        rotationDeg,
        autoRotate,
        enhanceContrast,
        signal: controller.signal,
        onStatus: (msg, pct) => {
          setStatusMessage(msg);
          setProgress(pct);
        },
        onWorkerCreated: (w) => {
          activeWorkerRef.current = w;
        },
      });

      setExtractedText(result.combinedText);
      setConfidence(result.averageConfidence);
      setWarnings(result.warnings);
      setHasCompletedRun(true);
      trackToolProcessingSucceeded('txt');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'string' && err.trim().length > 0
            ? err
            : 'OCR text recognition failed. Please check the file and try again.';
      setError(msg);
      setProgress(0);
      trackToolProcessingFailed(msg);
    } finally {
      activeWorkerRef.current = null;
      abortControllerRef.current = null;
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  function handleCancel() {
    abortControllerRef.current?.abort();
    void activeWorkerRef.current?.terminate().catch(() => undefined);
    setStatusMessage('Cancelling...');
  }

  function handleDownloadTxt() {
    if (!source || extractedText.trim().length === 0) {
      setError('There is no extracted text to download.');
      return;
    }
    downloadTextFile(
      extractedText,
      buildOcrOutputFilename(source.file.name, 'txt'),
      'text/plain;charset=utf-8',
    );
  }

  async function handleDownloadDocx() {
    if (!source || extractedText.trim().length === 0) {
      setError('There is no extracted text to export.');
      return;
    }
    try {
      const blob = await exportOcrToDocxBlob(extractedText, source.file.name);
      downloadBlob(blob, buildOcrOutputFilename(source.file.name, 'docx'));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to build DOCX file.',
      );
    }
  }

  function handleReset() {
    if (isProcessing) return;
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setSource(null);
    setExtractedText('');
    setConfidence(null);
    setWarnings([]);
    setHasCompletedRun(false);
    setRotationDeg(0);
    setAutoRotate(true);
    setEnhanceContrast(false);
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div>
      <input
        ref={fileInputRef}
        id="ocr-file-input"
        type="file"
        accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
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
        aria-label="Upload PDF, JPG, JPEG, or PNG for OCR"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a PDF, JPG, JPEG, or PNG document here
        </div>
        <div className="field-hint">
          Supports multi-page PDFs and scanned images. Language data is loaded from CDN on first use; documents remain in your browser.
        </div>
      </div>

      {source && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{source.file.name}</span>
              <span className="file-sub" data-testid="ocr-source-meta">
                {source.kind === 'pdf'
                  ? `PDF • ${source.pageCount} page(s)`
                  : 'Image • 1 page'}{' '}
                • {formatFileSize(source.file.size)}
              </span>
            </div>
            {source.previewUrl && (
              <img
                src={source.previewUrl}
                alt="OCR uploaded preview"
                className="preview-img"
                style={{ maxHeight: '72px' }}
              />
            )}
          </div>
        </div>
      )}

      <div className="form-grid" style={{ marginTop: '18px' }}>
        <div className="field">
          <label htmlFor="ocr-language-select" className="field-label">
            Document Language
          </label>
          <select
            id="ocr-language-select"
            className="select"
            value={language}
            disabled={isProcessing}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {OCR_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="ocr-rotation-select" className="field-label">
            Manual Rotation
          </label>
          <select
            id="ocr-rotation-select"
            className="select"
            value={rotationDeg}
            disabled={isProcessing}
            onChange={(e) => setRotationDeg(Number(e.target.value))}
          >
            <option value={0}>0° (Original)</option>
            <option value={90}>90° Clockwise</option>
            <option value={180}>180° (Upside down)</option>
            <option value={270}>270° (90° Counter-clockwise)</option>
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', marginTop: '14px' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoRotate}
            disabled={isProcessing}
            onChange={(e) => setAutoRotate(e.target.checked)}
          />
          <span className="field-label">Auto-detect page orientation</span>
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={enhanceContrast}
            disabled={isProcessing}
            onChange={(e) => setEnhanceContrast(e.target.checked)}
          />
          <span className="field-label">Enhance contrast (for blurry or dim scans)</span>
        </label>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel="Extract Text (OCR)"
          loadingLabel="Recognizing"
          successLabel="Text Ready"
          errorLabel="OCR Error"
          state={ocrMorphState}
          icon={<ScanText size={16} aria-hidden="true" />}
          onClick={handleExtract}
        />

        {isProcessing && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleCancel}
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
        <div style={{ marginTop: '12px' }}>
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

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {error && source && !isProcessing && (
        <div className="actions-row" style={{ marginTop: '-4px', marginBottom: '12px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleExtract()}
            data-testid="ocr-retry-btn"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Retry OCR</span>
          </button>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="alert" style={{ backgroundColor: 'var(--warning-soft)', border: '1px solid var(--warning)', color: 'var(--text-primary)' }} role="status">
          <AlertTriangle size={18} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div className="alert-content">
            {warnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        </div>
      )}

      {hasCompletedRun && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Extracted Text (Editable)</span>
              <div className="field-hint" data-testid="ocr-confidence-summary">
                {confidence !== null && confidence > 0
                  ? `Average OCR confidence: ${confidence}%`
                  : 'No confident text detected — you can type or adjust settings and retry.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <CopyButton value={extractedText} label="Copy Text" />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownloadTxt}
                disabled={extractedText.trim().length === 0}
              >
                <Download size={14} aria-hidden="true" />
                <span>Download TXT</span>
              </button>
              <MorphDownloadButton
                label="Download DOCX"
                downloadedLabel="DOCX Ready"
                size="sm"
                disabled={extractedText.trim().length === 0}
                onDownload={handleDownloadDocx}
              />
            </div>
          </div>

          <textarea
            aria-label="Extracted OCR text"
            className="textarea"
            style={{ marginTop: '10px', minHeight: '240px', fontFamily: 'var(--font-sans)' }}
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            placeholder="Recognized text will appear here..."
          />
        </div>
      )}
    </div>
  );
}
