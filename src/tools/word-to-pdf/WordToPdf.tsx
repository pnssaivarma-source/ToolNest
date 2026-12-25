import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertTriangle,
  FileText,
  RotateCcw,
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
import { formatFileSize, readBlobAsArrayBuffer, releaseCanvasMemory } from '../../utils/fileValidation';
import {
  canvasToImageBlob,
  openPdfDocument,
  renderPdfPage,
  type OpenedPdfDocument,
} from '../../utils/pdfRenderer';
import {
  convertDocxToPdf,
  PAGE_DIMENSIONS,
  validateAndParseDocx,
  type PdfPageSizePreset,
  type ValidatedDocxFile,
} from './wordToPdfLogic';

interface GeneratedPdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
  warnings: string[];
  previewUrls: string[];
}

export function WordToPdf() {
  const [sourceDocx, setSourceDocx] = useState<ValidatedDocxFile | null>(null);
  const [pageSize, setPageSize] = useState<PdfPageSizePreset>('a4');
  const [output, setOutput] = useState<GeneratedPdfOutput | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const w2pMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });
  const activeUrlsRef = useRef<Set<string>>(new Set());

  function revokeUrls(urls: string[]) {
    for (const url of urls) {
      URL.revokeObjectURL(url);
      activeUrlsRef.current.delete(url);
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

  async function ingestFile(file: File) {
    if (isProcessing) return;
    setError(null);
    if (output) {
      revokeUrls(output.previewUrls);
      setOutput(null);
    }

    setIsProcessing(true);
    setStatusMessage(`Validating and reading "${file.name}"...`);
    try {
      const res = await validateAndParseDocx(file);
      if (!res.ok) {
        setError(res.error);
        return;
      }

      setSourceDocx(res.docx);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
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

  async function renderGeneratedPreviews(pdfBlob: Blob): Promise<string[]> {
    let opened: OpenedPdfDocument | null = null;
    const urls: string[] = [];
    try {
      const bytes = new Uint8Array(await readBlobAsArrayBuffer(pdfBlob));
      opened = await openPdfDocument(bytes);
      const maxPreviewPages = Math.min(opened.doc.numPages, 6);
      for (let p = 1; p <= maxPreviewPages; p++) {
        const rendered = await renderPdfPage(opened.doc, p, {
          targetWidth: 260,
          background: '#ffffff',
        });
        const thumbBlob = await canvasToImageBlob(rendered.canvas, 'image/jpeg', 0.82);
        releaseCanvasMemory(rendered.canvas);
        const url = URL.createObjectURL(thumbBlob);
        activeUrlsRef.current.add(url);
        urls.push(url);
      }
      return urls;
    } catch {
      return urls;
    } finally {
      if (opened) {
        await opened.destroy();
      }
    }
  }

  async function handleConvert() {
    if (isProcessing) return;
    if (!sourceDocx) {
      setError('Please upload a valid .docx Word document first.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(10);
    setStatusMessage('Rendering DOCX structure to PDF...');
    trackToolProcessingStarted();

    try {
      const result = await convertDocxToPdf(sourceDocx, pageSize, setProgress);
      setStatusMessage('Rendering PDF page previews...');
      const previewUrls = await renderGeneratedPreviews(result.blob);

      if (output) {
        revokeUrls(output.previewUrls);
      }

      setOutput({
        blob: result.blob,
        filename: result.filename,
        pageCount: result.pageCount,
        warnings: result.warnings,
        previewUrls,
      });
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to convert Word document to PDF.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  function handleDownload() {
    if (!output) return;
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    if (isProcessing) return;
    if (output) {
      revokeUrls(output.previewUrls);
    }
    setSourceDocx(null);
    setOutput(null);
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
        id="word-to-pdf-input"
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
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
        aria-label="Upload DOCX file to convert to PDF"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a Word (.docx) document here to convert to PDF
        </div>
        <div className="field-hint">
          Preserves headings, paragraphs, bold/italic formatting, lists, tables, and embedded images locally (max 25 MB).
        </div>
      </div>

      {sourceDocx && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{sourceDocx.file.name}</span>
              <span className="file-sub" data-testid="w2p-source-meta">
                {sourceDocx.blocks.length} content block(s) detected •{' '}
                {formatFileSize(sourceDocx.file.size)}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="form-grid" style={{ marginTop: '18px', maxWidth: '340px' }}>
        <div className="field">
          <label htmlFor="w2p-pagesize-select" className="field-label">
            PDF Page Size
          </label>
          <select
            id="w2p-pagesize-select"
            className="select"
            value={pageSize}
            disabled={isProcessing}
            onChange={(e) => setPageSize(e.target.value as PdfPageSizePreset)}
          >
            {Object.entries(PAGE_DIMENSIONS).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="alert" style={{ backgroundColor: 'var(--accent-soft)', border: '1px solid var(--border-strong)', color: 'var(--text-secondary)' }}>
        <AlertTriangle size={18} style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <div className="alert-content">
          <strong>Engine scope:</strong> Renders standard DOCX headings, paragraphs, lists, tables, and PNG/JPEG images into searchable vector PDF pages using standard PDF fonts. Complex Word headers/footers, floating textboxes, and custom fonts are simplified.
        </div>
      </div>

      <div className="actions-row">
        <MorphButton
          idleLabel="Convert Word to PDF"
          loadingLabel="Converting"
          successLabel="PDF Ready"
          errorLabel="Check DOCX"
          state={w2pMorphState}
          icon={<FileText size={16} aria-hidden="true" />}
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

      {output && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">PDF Document Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="w2p-output-summary">
                {output.filename} • {output.pageCount} page(s) • {formatFileSize(output.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download PDF"
              downloadedLabel="Downloaded"
              onDownload={handleDownload}
            />
          </div>

          {output.warnings.length > 0 && (
            <div className="field-hint" style={{ marginTop: '8px', color: 'var(--warning)' }}>
              {output.warnings.join(' ')}
            </div>
          )}

          {output.previewUrls.length > 0 && (
            <div className="thumb-grid" style={{ marginTop: '14px' }} aria-label="Generated PDF page previews">
              {output.previewUrls.map((url, idx) => (
                <div key={url} className="output-image-card">
                  <div className="thumb-img-wrap">
                    <img
                      src={url}
                      alt={`Generated PDF page ${idx + 1}`}
                      className="thumb-img"
                    />
                  </div>
                  <div className="file-sub" style={{ textAlign: 'center', marginTop: '6px' }}>
                    Page {idx + 1}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
