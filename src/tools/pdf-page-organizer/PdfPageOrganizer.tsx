import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  FileText,
  GripVertical,
  RotateCcw,
  RotateCw,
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
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import type { LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  deletePagesByIds,
  exportOrganizedPdf,
  loadPdfForOrganizer,
  reorderPages,
  rotatePageById,
  type OrganizerPageItem,
} from './pdfOrganizerLogic';

interface OrganizedOutputState {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function PdfPageOrganizer() {
  const [sourcePdf, setSourcePdf] = useState<LoadedPdfFile | null>(null);
  const [pages, setPages] = useState<OrganizerPageItem[]>([]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [showFinalPreview, setShowFinalPreview] = useState<boolean>(false);
  const [output, setOutput] = useState<OrganizedOutputState | null>(null);
  const [isDropzoneDragging, setIsDropzoneDragging] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const organizerMorphState = useMorphStatus({
    isProcessing: isExporting,
    hasResult: Boolean(output),
    error,
  });
  const activeUrlsRef = useRef<Set<string>>(new Set());

  function trackUrls(urls: string[]) {
    for (const url of urls) {
      activeUrlsRef.current.add(url);
    }
  }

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

  const isBusy = isLoading || isExporting;

  const selectedPages = useMemo(
    () => pages.filter((p) => p.selected),
    [pages],
  );

  async function ingestPdf(file: File) {
    if (isBusy) return;
    setError(null);
    setPendingDeleteIds(null);
    setOutput(null);
    setShowFinalPreview(false);
    setIsLoading(true);
    setProgress(10);
    setStatusMessage(`Rendering page thumbnails for "${file.name}"...`);

    try {
      const result = await loadPdfForOrganizer(file, (done, total) => {
        setProgress(Math.round((done / Math.max(1, total)) * 100));
      });
      if (!result.ok) {
        setError(result.error);
        setProgress(0);
        return;
      }

      revokeUrls(pages.map((p) => p.thumbnailUrl));
      trackUrls(result.pages.map((p) => p.thumbnailUrl));
      setSourcePdf(result.pdf);
      setPages(result.pages);
    } finally {
      setIsLoading(false);
      setStatusMessage('');
      setTimeout(() => setProgress(0), 150);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      await ingestPdf(file);
    }
  }

  async function handleDropzoneDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDropzoneDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await ingestPdf(file);
    }
  }

  function handleRotate(pageId: string, delta: 90 | -90) {
    if (isBusy) return;
    setPages((prev) => rotatePageById(prev, pageId, delta));
    setOutput(null);
  }

  function handleMove(fromIndex: number, toIndex: number) {
    if (isBusy) return;
    setPages((prev) => reorderPages(prev, fromIndex, toIndex));
    setOutput(null);
  }

  function handleCardDragStart(event: DragEvent<HTMLDivElement>, index: number) {
    if (isBusy) return;
    setDraggedIndex(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  }

  function handleCardDragOver(event: DragEvent<HTMLDivElement>, index: number) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  }

  function handleCardDrop(event: DragEvent<HTMLDivElement>, dropIndex: number) {
    event.preventDefault();
    const rawFrom = event.dataTransfer.getData('text/plain');
    const parsedFrom = rawFrom !== '' ? Number(rawFrom) : draggedIndex;
    if (parsedFrom !== null && Number.isInteger(parsedFrom) && parsedFrom !== dropIndex) {
      handleMove(parsedFrom, dropIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  function handleCardDragEnd() {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  function togglePageSelected(pageId: string) {
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, selected: !p.selected } : p)),
    );
    setPendingDeleteIds(null);
  }

  function setAllSelected(selected: boolean) {
    setPages((prev) => prev.map((p) => ({ ...p, selected })));
    setPendingDeleteIds(null);
  }

  function requestDeleteIds(ids: string[]) {
    setError(null);
    if (ids.length === 0) {
      setError('Please select at least one page to delete.');
      return;
    }
    if (pages.length - ids.length < 1) {
      setError('Cannot delete all pages. At least 1 page must remain in the PDF.');
      setPendingDeleteIds(null);
      return;
    }
    setPendingDeleteIds(ids);
  }

  function confirmDelete() {
    if (!pendingDeleteIds) return;
    const result = deletePagesByIds(pages, new Set(pendingDeleteIds));
    if (!result.ok) {
      setError(result.error);
      setPendingDeleteIds(null);
      return;
    }

    revokeUrls(result.removed.map((p) => p.thumbnailUrl));
    setPages(result.remaining);
    setPendingDeleteIds(null);
    setOutput(null);
    setError(null);
  }

  async function handleExport() {
    if (isBusy) return;
    if (!sourcePdf || pages.length === 0) {
      setError('Please upload a valid PDF file first.');
      return;
    }

    setError(null);
    setPendingDeleteIds(null);
    setIsExporting(true);
    setProgress(10);
    setStatusMessage('Building modified PDF...');
    trackToolProcessingStarted();

    try {
      const res = await exportOrganizedPdf(sourcePdf, pages, setProgress);
      setOutput(res);
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to export modified PDF.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsExporting(false);
      setStatusMessage('');
    }
  }

  function handleDownload() {
    if (!output) return;
    downloadBlob(output.blob, output.filename);
  }

  function handleReset() {
    if (isBusy) return;
    revokeUrls(pages.map((p) => p.thumbnailUrl));
    setSourcePdf(null);
    setPages([]);
    setPendingDeleteIds(null);
    setShowFinalPreview(false);
    setOutput(null);
    setProgress(0);
    setStatusMessage('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const finalOrderSummary = pages
    .map((p) => `P${p.originalPageNumber}${p.rotation !== 0 ? ` (${p.rotation}°)` : ''}`)
    .join(' → ');

  return (
    <div>
      <input
        ref={fileInputRef}
        id="pdf-organizer-input"
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div
        role="button"
        tabIndex={0}
        className={`dropzone ${isDropzoneDragging ? 'dragging' : ''}`}
        onClick={() => !isBusy && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy) setIsDropzoneDragging(true);
        }}
        onDragLeave={() => setIsDropzoneDragging(false)}
        onDrop={handleDropzoneDrop}
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop a PDF file here to rotate, reorder, or delete pages
        </div>
        <div className="field-hint">
          Processed 100% locally in your browser (max 50 MB). Drag and drop page thumbnails to rearrange order.
        </div>
      </div>

      {sourcePdf && (
        <div className="file-list">
          <div className="file-row">
            <div className="file-meta">
              <span className="file-name">{sourcePdf.file.name}</span>
              <span className="file-sub" data-testid="organizer-source-meta">
                {pages.length} of {sourcePdf.pageCount} page(s) remaining • {formatFileSize(sourcePdf.file.size)}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowFinalPreview((prev) => !prev)}
              disabled={pages.length === 0 || isBusy}
            >
              <Eye size={14} aria-hidden="true" />
              <span>{showFinalPreview ? 'Hide Final Order Preview' : 'Preview Final Order'}</span>
            </button>
          </div>
        </div>
      )}

      {pages.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <div className="section-toolbar">
            <div>
              <span className="field-label">Page Thumbnails</span>
              <span className="field-hint" style={{ marginLeft: '10px' }} data-testid="organizer-order-summary">
                Order: {finalOrderSummary}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllSelected(true)}
                disabled={isBusy}
              >
                Select All
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAllSelected(false)}
                disabled={isBusy || selectedPages.length === 0}
              >
                Clear Selection
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => requestDeleteIds(selectedPages.map((p) => p.id))}
                disabled={isBusy || selectedPages.length === 0}
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>Delete Selected ({selectedPages.length})</span>
              </button>
            </div>
          </div>

          {pendingDeleteIds && (
            <div
              className="confirm-bar"
              role="alertdialog"
              aria-label="Confirm page deletion"
            >
              <div>
                <strong>Confirm deletion:</strong> Delete {pendingDeleteIds.length} selected page(s)?{' '}
                {pages.length - pendingDeleteIds.length} page(s) will remain.
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={confirmDelete}
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPendingDeleteIds(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="thumb-grid" aria-label="PDF page thumbnails">
            {pages.map((page, index) => (
              <div
                key={page.id}
                draggable={!isBusy}
                onDragStart={(e) => handleCardDragStart(e, index)}
                onDragOver={(e) => handleCardDragOver(e, index)}
                onDrop={(e) => handleCardDrop(e, index)}
                onDragEnd={handleCardDragEnd}
                data-testid={`organizer-page-card-${page.originalPageNumber}`}
                className={`organizer-card ${page.selected ? 'selected' : ''} ${
                  dragOverIndex === index && draggedIndex !== index ? 'drag-over' : ''
                }`}
              >
                <div className="thumb-card-header">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={page.selected}
                      onChange={() => togglePageSelected(page.id)}
                      aria-label={`Select original page ${page.originalPageNumber}`}
                    />
                    <span className="thumb-title">
                      #{index + 1} (Orig P{page.originalPageNumber})
                    </span>
                  </label>
                  <span
                    className="drag-handle"
                    title="Drag to reorder"
                    aria-hidden="true"
                  >
                    <GripVertical size={15} />
                  </span>
                </div>

                <div className="organizer-thumb-box">
                  <img
                    src={page.thumbnailUrl}
                    alt={`Page ${page.originalPageNumber} thumbnail`}
                    className="organizer-thumb-img"
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                  />
                  {page.rotation !== 0 && (
                    <span className="rotation-pill" data-testid={`rotation-badge-${page.originalPageNumber}`}>
                      {page.rotation}°
                    </span>
                  )}
                </div>

                <div className="organizer-controls">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRotate(page.id, -90)}
                    disabled={isBusy}
                    aria-label={`Rotate page ${page.originalPageNumber} left`}
                    title="Rotate left 90°"
                  >
                    <RotateCcw size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRotate(page.id, 90)}
                    disabled={isBusy}
                    aria-label={`Rotate page ${page.originalPageNumber} right`}
                    title="Rotate right 90°"
                  >
                    <RotateCw size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMove(index, index - 1)}
                    disabled={index === 0 || isBusy}
                    aria-label={`Move page ${page.originalPageNumber} earlier`}
                    title="Move earlier"
                  >
                    <ArrowLeft size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMove(index, index + 1)}
                    disabled={index === pages.length - 1 || isBusy}
                    aria-label={`Move page ${page.originalPageNumber} later`}
                    title="Move later"
                  >
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => requestDeleteIds([page.id])}
                    disabled={isBusy}
                    aria-label={`Delete page ${page.originalPageNumber}`}
                    title="Delete page"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {showFinalPreview && (
            <div className="result-box" data-testid="final-order-preview">
              <div className="result-header">
                <div>
                  <span className="result-label">Final Page Order Preview</span>
                  <div style={{ fontWeight: 600, marginTop: '4px' }}>
                    {pages.length} page(s) in export sequence: {finalOrderSummary}
                  </div>
                </div>
              </div>
              <div className="preview-strip">
                {pages.map((page, index) => (
                  <div key={`preview-${page.id}`} className="preview-strip-item">
                    <div className="organizer-thumb-box" style={{ height: '130px' }}>
                      <img
                        src={page.thumbnailUrl}
                        alt={`Final page ${index + 1} from original page ${page.originalPageNumber}`}
                        className="organizer-thumb-img"
                        style={{ maxWidth: '100px', maxHeight: '100px', transform: `rotate(${page.rotation}deg)` }}
                      />
                    </div>
                    <div className="file-sub" style={{ textAlign: 'center', marginTop: '4px' }}>
                      Final {index + 1} (Orig P{page.originalPageNumber}
                      {page.rotation !== 0 ? `, ${page.rotation}°` : ''})
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="actions-row">
        <MorphButton
          idleLabel="Export Modified PDF"
          loadingLabel="Exporting"
          successLabel="PDF Ready"
          errorLabel="Check PDF"
          state={organizerMorphState}
          disabled={isBusy}
          icon={<FileText size={16} aria-hidden="true" />}
          onClick={handleExport}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleReset}
          disabled={isBusy}
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {isBusy && (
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
              <span className="result-label">Modified PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="organizer-output-summary">
                {output.filename} • {output.pageCount} page(s) • {formatFileSize(output.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download Modified PDF"
              downloadedLabel="Downloaded"
              onDownload={handleDownload}
            />
          </div>
          <NextStepSuggestions
            links={[
              { to: '/pdf-compressor', label: 'Compress PDF' },
              { to: '/pdf-protect', label: 'Protect PDF' },
              { to: '/pdf-merge', label: 'Merge with Another PDF' },
            ]}
          />
        </div>
      )}
    </div>
  );
}
