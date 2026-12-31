import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  RotateCcw,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { NextStepSuggestions } from '../../components/NextStepSuggestions';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { formatFileSize } from '../../utils/fileValidation';
import type { LoadedPdfFile } from './pdfLogic';

type PdfMode = 'merge' | 'split';

interface PdfOutputState {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function PdfTool({ lockedMode }: { lockedMode?: PdfMode } = {}) {
  const [mode, setMode] = useState<PdfMode>(lockedMode ?? 'merge');
  const [mergeFiles, setMergeFiles] = useState<LoadedPdfFile[]>([]);
  const [splitSource, setSplitSource] = useState<LoadedPdfFile | null>(null);
  const [pageRange, setPageRange] = useState<string>('1');
  const [output, setOutput] = useState<PdfOutputState | null>(null);
  const [isDraggingMerge, setIsDraggingMerge] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const pdfMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });

  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const splitInputRef = useRef<HTMLInputElement | null>(null);

  function handleModeChange(nextMode: PdfMode) {
    setMode(nextMode);
    setError(null);
    setOutput(null);
    setProgress(0);
  }

  async function ingestMergeFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }

    setError(null);
    setOutput(null);
    setIsValidating(true);
    setStatusMessage(`Validating ${files.length} PDF file(s)...`);
    const loaded: LoadedPdfFile[] = [];

    try {
      const { validateAndLoadPdf } = await import('./pdfLogic');
      for (const file of files) {
        const result = await validateAndLoadPdf(file);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        loaded.push(result.pdf);
      }
      setMergeFiles((prev) => [...prev, ...loaded]);
    } finally {
      setIsValidating(false);
      setStatusMessage('');
    }
  }

  async function handleMergeUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    await ingestMergeFiles(files);
  }

  async function ingestSplitFile(file: File | undefined) {
    if (!file) {
      return;
    }

    setError(null);
    setOutput(null);
    setIsValidating(true);
    setStatusMessage('Validating PDF file...');

    try {
      const { validateAndLoadPdf } = await import('./pdfLogic');
      const result = await validateAndLoadPdf(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSplitSource(result.pdf);
      setPageRange(result.pdf.pageCount > 1 ? `1-${result.pdf.pageCount}` : '1');
    } finally {
      setIsValidating(false);
      setStatusMessage('');
    }
  }

  async function handleSplitUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    await ingestSplitFile(file);
  }

  function moveMergeFile(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= mergeFiles.length) {
      return;
    }
    setMergeFiles((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setOutput(null);
  }

  function removeMergeFile(index: number) {
    setMergeFiles((prev) => prev.filter((_, idx) => idx !== index));
    setOutput(null);
  }

  async function handleMerge() {
    if (isProcessing) {
      return;
    }
    if (mergeFiles.length < 2) {
      setError('Please upload at least 2 PDF files to merge.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(10);
    setStatusMessage(`Merging ${mergeFiles.length} PDF files locally...`);
    trackToolProcessingStarted();

    try {
      const { mergePdfFiles } = await import('./pdfLogic');
      const res = await mergePdfFiles(mergeFiles, setProgress);
      setOutput({
        blob: res.blob,
        filename: 'toolspear-merged.pdf',
        pageCount: res.pageCount,
      });
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to merge PDF files.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  async function handleSplit() {
    if (isProcessing) {
      return;
    }
    if (!splitSource) {
      setError('Please upload a PDF file first.');
      return;
    }

    setError(null);
    setStatusMessage('Checking page range...');
    const { parsePageRanges, splitPdfFile } = await import('./pdfLogic');
    const rangeResult = parsePageRanges(pageRange, splitSource.pageCount);
    if (!rangeResult.ok) {
      setError(rangeResult.error);
      setStatusMessage('');
      setOutput(null);
      trackToolProcessingFailed(rangeResult.error);
      return;
    }

    setIsProcessing(true);
    setProgress(10);
    setStatusMessage(`Extracting ${rangeResult.oneBasedPages.length} page(s)...`);
    trackToolProcessingStarted();

    try {
      const res = await splitPdfFile(
        splitSource,
        rangeResult.zeroBasedIndices,
        setProgress,
      );
      setOutput({
        blob: res.blob,
        filename: res.filename,
        pageCount: res.pageCount,
      });
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to split PDF file.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  }

  async function handleDownload() {
    if (!output) {
      return;
    }
    const { downloadBlob } = await import('../../utils/download');
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    setMergeFiles([]);
    setSplitSource(null);
    setPageRange('1');
    setOutput(null);
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (mergeInputRef.current) mergeInputRef.current.value = '';
    if (splitInputRef.current) splitInputRef.current.value = '';
  }

  return (
    <div>
      {!lockedMode && (
        <div className="tabs" role="tablist" aria-label="PDF operations">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'merge'}
            className={`tab-btn ${mode === 'merge' ? 'active' : ''}`}
            onClick={() => handleModeChange('merge')}
          >
            Merge PDFs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'split'}
            className={`tab-btn ${mode === 'split' ? 'active' : ''}`}
            onClick={() => handleModeChange('split')}
          >
            Split / Extract Pages
          </button>
        </div>
      )}

      {mode === 'merge' ? (
        <div>
          <input
            ref={mergeInputRef}
            id="pdf-merge-input"
            type="file"
            accept="application/pdf,.pdf"
            multiple
            onChange={handleMergeUpload}
            style={{ display: 'none' }}
          />

          <div
            role="button"
            tabIndex={0}
            className={`dropzone ${isDraggingMerge ? 'dragging' : ''}`}
            onClick={() => !isProcessing && mergeInputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
                e.preventDefault();
                mergeInputRef.current?.click();
              }
            }}
            onDragOver={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              if (!isProcessing) setIsDraggingMerge(true);
            }}
            onDragLeave={() => setIsDraggingMerge(false)}
            onDrop={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              setIsDraggingMerge(false);
              if (!isProcessing) {
                void ingestMergeFiles(Array.from(e.dataTransfer.files ?? []));
              }
            }}
            aria-label="Upload PDF files to merge"
          >
            <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
            <div style={{ fontWeight: 600 }}>Select 2 or more PDF files to merge</div>
            <div className="field-hint">
              Processed locally in your browser (max 50 MB per PDF). Encrypted PDFs are rejected safely.
            </div>
          </div>

          {mergeFiles.length > 0 && (
            <>
              <div className="field-hint" style={{ marginTop: '12px' }}>
                Queued: {mergeFiles.length} PDF file(s) •{' '}
                {mergeFiles.reduce((sum, item) => sum + item.pageCount, 0)} total page(s)
              </div>
              <div className="file-list" aria-label="Queued PDF files">
              {mergeFiles.map((item, idx) => (
                <div key={item.id} className="file-row">
                  <div className="file-meta">
                    <span className="file-name">
                      {idx + 1}. {item.file.name}
                    </span>
                    <span className="file-sub">
                      {item.pageCount} page(s) • {formatFileSize(item.file.size)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => moveMergeFile(idx, -1)}
                      disabled={idx === 0 || isProcessing}
                      aria-label={`Move ${item.file.name} up`}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => moveMergeFile(idx, 1)}
                      disabled={idx === mergeFiles.length - 1 || isProcessing}
                      aria-label={`Move ${item.file.name} down`}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => removeMergeFile(idx)}
                      disabled={isProcessing}
                      aria-label={`Remove ${item.file.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
              </div>
            </>
          )}

          <div className="actions-row">
            <MorphButton
              idleLabel="Merge PDFs"
              loadingLabel="Merging"
              successLabel="Merged"
              errorLabel="Check PDFs"
              state={pdfMorphState}
              disabled={isValidating || isProcessing}
              icon={<FileText size={16} aria-hidden="true" />}
              onClick={handleMerge}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleReset}
              disabled={isValidating || isProcessing}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      ) : (
        <div>
          <input
            ref={splitInputRef}
            id="pdf-split-input"
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleSplitUpload}
            style={{ display: 'none' }}
          />

          <div
            role="button"
            tabIndex={0}
            className={`dropzone ${isDraggingSplit ? 'dragging' : ''}`}
            onClick={() => !isProcessing && splitInputRef.current?.click()}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
                e.preventDefault();
                splitInputRef.current?.click();
              }
            }}
            onDragOver={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              if (!isProcessing) setIsDraggingSplit(true);
            }}
            onDragLeave={() => setIsDraggingSplit(false)}
            onDrop={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              setIsDraggingSplit(false);
              if (!isProcessing) {
                void ingestSplitFile(e.dataTransfer.files?.[0]);
              }
            }}
            aria-label="Upload a PDF file to split"
          >
            <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
            <div style={{ fontWeight: 600 }}>Select a PDF file to extract pages</div>
            <div className="field-hint">
              Choose specific pages or ranges (e.g., 1-3, 5). Max 50 MB per PDF; runs 100% locally in your browser.
            </div>
          </div>

          {splitSource && (
            <div className="file-list">
              <div className="file-row">
                <div className="file-meta">
                  <span className="file-name">{splitSource.file.name}</span>
                  <span className="file-sub" data-testid="split-source-meta">
                    {splitSource.pageCount} page(s) • {formatFileSize(splitSource.file.size)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="field" style={{ marginTop: '16px', maxWidth: '360px' }}>
            <label htmlFor="pdf-page-range-input" className="field-label">
              Pages to Extract
            </label>
            <input
              id="pdf-page-range-input"
              type="text"
              className="input"
              placeholder="e.g. 1-3, 5"
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
            />
            <span className="field-hint">
              {splitSource
                ? `Enter page numbers between 1 and ${splitSource.pageCount}.`
                : 'Upload a PDF to see total available pages.'}
            </span>
          </div>

          <div className="actions-row">
            <MorphButton
              idleLabel="Extract Pages"
              loadingLabel="Extracting"
              successLabel="Extracted"
              errorLabel="Check Range"
              state={pdfMorphState}
              disabled={isValidating || isProcessing}
              icon={<Scissors size={16} aria-hidden="true" />}
              onClick={handleSplit}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleReset}
              disabled={isValidating || isProcessing}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}

      {!isProcessing && statusMessage && (
        <div className="field-hint" role="status" aria-live="polite" style={{ marginTop: '12px' }}>
          {statusMessage}
        </div>
      )}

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
              <span className="result-label">PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="pdf-output-summary">
                {output.filename} • {output.pageCount} page(s) • {formatFileSize(output.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download PDF"
              downloadedLabel="Downloaded"
              onDownload={handleDownload}
            />
          </div>
          <NextStepSuggestions
            links={
              mode === 'merge'
                ? [
                    { to: '/pdf-compressor', label: 'Compress PDF' },
                    { to: '/pdf-protect', label: 'Protect with Password' },
                    { to: '/pdf-page-organizer', label: 'Organize Pages' },
                  ]
                : [
                    { to: '/pdf-merge', label: 'Merge PDFs' },
                    { to: '/pdf-compressor', label: 'Compress PDF' },
                  ]
            }
          />
        </div>
      )}
    </div>
  );
}
