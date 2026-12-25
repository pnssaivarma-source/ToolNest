import { useRef, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import {
  trackToolProcessingFailed,
  trackToolProcessingStarted,
  trackToolProcessingSucceeded,
} from '../../analytics/analyticsTracker';
import { downloadBlob } from '../../utils/download';
import { formatFileSize, releaseCanvasMemory } from '../../utils/fileValidation';
import { openPdfDocument, renderPdfPage } from '../../utils/pdfRenderer';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  applyPdfRedactions,
  buildPdfStudioFilename,
  type PdfRedactionBox,
} from './pdfStudioLogic';

interface DraftBox {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export function PdfRedactionPanel() {
  const [pdf, setPdf] = useState<LoadedPdfFile | null>(null);
  const [activePage, setActivePage] = useState(1);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<PdfRedactionBox[]>([]);
  const [draft, setDraft] = useState<DraftBox | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const redactionMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(outputBlob),
    error,
  });
  const stageRef = useRef<HTMLDivElement>(null);

  async function renderSelectedPage(bytes: Uint8Array, pageNum: number) {
    const opened = await openPdfDocument(bytes);
    try {
      const rendered = await renderPdfPage(opened.doc, pageNum, {
        targetWidth: 520,
        background: '#ffffff',
      });
      setPagePreviewUrl(rendered.canvas.toDataURL('image/png'));
      releaseCanvasMemory(rendered.canvas);
    } finally {
      await opened.destroy();
    }
  }

  async function ingestPdf(file: File) {
    setError(null);
    setOutputBlob(null);
    setBoxes([]);

    const valid = await validateAndLoadPdf(file);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }

    setPdf(valid.pdf);
    setActivePage(1);
    try {
      await renderSelectedPage(valid.pdf.bytes, 1);
    } catch (err) {
      setPagePreviewUrl(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to render PDF preview page.',
      );
    }
  }

  async function handlePageSwitch(nextPage: number) {
    if (!pdf) return;
    setError(null);
    setActivePage(nextPage);
    try {
      await renderSelectedPage(pdf.bytes, nextPage);
    } catch (err) {
      setPagePreviewUrl(null);
      setError(
        err instanceof Error
          ? err.message
          : `Unable to render page ${nextPage} preview.`,
      );
    }
  }

  function getPoint(clientX: number, clientY: number) {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  }

  function finishDraft() {
    if (!draft) return;
    const x = Math.min(draft.startX, draft.currentX);
    const y = Math.min(draft.startY, draft.currentY);
    const width = Math.abs(draft.currentX - draft.startX);
    const height = Math.abs(draft.currentY - draft.startY);
    setDraft(null);
    if (width >= 0.02 && height >= 0.02) {
      setOutputBlob(null);
      setBoxes((prev) => [
        ...prev,
        {
          id: `redact-${Date.now()}-${prev.length}`,
          pageNumber: activePage,
          x,
          y,
          width,
          height,
        },
      ]);
    }
  }

  async function handleApplyRedactions() {
    if (isProcessing) return;
    setError(null);
    if (!pdf) {
      setError('Please upload a valid PDF document first.');
      return;
    }
    if (boxes.length === 0) {
      setError('Draw at least one redaction rectangle over the page before applying.');
      return;
    }

    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const outBytes = await applyPdfRedactions(pdf.bytes, boxes, 150);
      setOutputBlob(new Blob([outBytes], { type: 'application/pdf' }));
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'PDF redaction failed.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    setPdf(null);
    setPagePreviewUrl(null);
    setBoxes([]);
    setDraft(null);
    setOutputBlob(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const pageBoxes = boxes.filter((b) => b.pageNumber === activePage);
  const draftBox = draft
    ? {
        x: Math.min(draft.startX, draft.currentX),
        y: Math.min(draft.startY, draft.currentY),
        width: Math.abs(draft.currentX - draft.startX),
        height: Math.abs(draft.currentY - draft.startY),
      }
    : null;

  return (
    <div className="tool-section">
      <div
        className={`upload-zone ${isDragging ? 'dragging' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Upload PDF to redact"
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
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void ingestPdf(f);
        }}
      >
        <Upload size={28} aria-hidden="true" style={{ marginBottom: '8px' }} />
        <div className="upload-title">Click or drop a PDF to redact sensitive content</div>
        <div className="upload-hint">
          Draw solid black boxes on pages. Redacted pages are rasterized so hidden text is permanently destroyed.
        </div>
        <input
          ref={fileInputRef}
          id="pdf-redaction-input"
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void ingestPdf(f);
          }}
        />
      </div>

      {pdf && pagePreviewUrl && (
        <div className="panel-card" style={{ marginTop: '16px' }}>
          <div className="section-toolbar">
            <div>
              <strong>
                Page {activePage} of {pdf.pageCount}
              </strong>
              <div className="field-hint">{boxes.length} redaction box(es) marked total</div>
            </div>
            <div className="actions-row">
              {pdf.pageCount > 1 && (
                <select
                  aria-label="Select page to redact"
                  className="select-field"
                  style={{ width: 'auto' }}
                  value={activePage}
                  onChange={(e) => void handlePageSwitch(Number(e.target.value))}
                >
                  {Array.from({ length: pdf.pageCount }, (_, i) => i + 1).map((p) => (
                    <option key={p} value={p}>
                      Page {p}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setOutputBlob(null);
                  setBoxes((prev) => [
                    ...prev,
                    {
                      id: `redact-${Date.now()}-${prev.length}`,
                      pageNumber: activePage,
                      x: 0.2,
                      y: 0.25,
                      width: 0.55,
                      height: 0.14,
                    },
                  ]);
                }}
              >
                + Add Redaction Box
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={boxes.length === 0}
                onClick={() => {
                  setOutputBlob(null);
                  setBoxes((prev) => prev.slice(0, -1));
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Undo</span>
              </button>
            </div>
          </div>

          <div
            ref={stageRef}
            data-testid="pdf-redaction-stage"
            onPointerDown={(e) => {
              const pt = getPoint(e.clientX, e.clientY);
              if (!pt) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setDraft({ startX: pt.x, startY: pt.y, currentX: pt.x, currentY: pt.y });
            }}
            onPointerMove={(e) => {
              if (!draft) return;
              const pt = getPoint(e.clientX, e.clientY);
              if (pt) setDraft((prev) => (prev ? { ...prev, currentX: pt.x, currentY: pt.y } : null));
            }}
            onPointerUp={finishDraft}
            onPointerCancel={() => setDraft(null)}
            style={{
              position: 'relative',
              display: 'inline-block',
              maxWidth: '100%',
              userSelect: 'none',
              touchAction: 'none',
              cursor: 'crosshair',
              border: '1px solid var(--border-color)',
            }}
          >
            <img
              src={pagePreviewUrl}
              alt={`PDF page ${activePage} preview`}
              draggable={false}
              style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
            />
            {pageBoxes.map((b) => (
              <div
                key={b.id}
                style={{
                  position: 'absolute',
                  left: `${b.x * 100}%`,
                  top: `${b.y * 100}%`,
                  width: `${b.width * 100}%`,
                  height: `${b.height * 100}%`,
                  background: '#0f172a',
                  opacity: 0.92,
                  pointerEvents: 'none',
                }}
              />
            ))}
            {draftBox && (
              <div
                style={{
                  position: 'absolute',
                  left: `${draftBox.x * 100}%`,
                  top: `${draftBox.y * 100}%`,
                  width: `${draftBox.width * 100}%`,
                  height: `${draftBox.height * 100}%`,
                  border: '2px dashed #dc2626',
                  background: 'rgba(15, 23, 42, 0.5)',
                  pointerEvents: 'none',
                }}
              />
            )}
          </div>
        </div>
      )}

      <div className="actions-row" style={{ marginTop: '16px' }}>
        <MorphButton
          idleLabel="Apply & Flatten Redactions"
          loadingLabel="Flattening"
          successLabel="Redacted"
          errorLabel="Check PDF"
          state={redactionMorphState}
          onClick={() => void handleApplyRedactions()}
        />
        <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={isProcessing}>
          Reset
        </button>
      </div>

      {isProcessing && (
        <div style={{ marginTop: '12px' }}>
          <div className="field-hint">Rasterizing and flattening redacted pages locally...</div>
          <div className="progress-bar-track" role="progressbar" aria-valuetext="Rasterizing and flattening redacted pages locally...">
            <div className="progress-bar-fill indeterminate" />
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {outputBlob && pdf && (
        <div className="result-card" style={{ marginTop: '18px' }} data-testid="pdf-redaction-output">
          <div className="section-toolbar" style={{ marginBottom: 0 }}>
            <div>
              <strong>{buildPdfStudioFilename(pdf.file.name, 'redacted')}</strong>
              <div className="field-sub">
                {boxes.length} redaction zone(s) flattened • {formatFileSize(outputBlob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download Redacted PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(outputBlob, buildPdfStudioFilename(pdf.file.name, 'redacted'))}
            />
          </div>
        </div>
      )}
    </div>
  );
}
