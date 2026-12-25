import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Upload } from 'lucide-react';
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
import { loadImageDimensions, validateImageFile } from '../image-converter/imageLogic';
import {
  convertImagesToPdf,
  type ImageToPdfInputItem,
} from './pdfStudioLogic';

export function ImageToPdfPanel() {
  const [items, setItems] = useState<ImageToPdfInputItem[]>([]);
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [marginPt, setMarginPt] = useState(24);
  const [globalFilter, setGlobalFilter] = useState<'original' | 'enhanced' | 'bw'>('original');
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageToPdfMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(outputBlob),
    error,
  });
  const itemsRef = useRef<ImageToPdfInputItem[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
  }, []);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setOutputBlob(null);

    const added: ImageToPdfInputItem[] = [];
    for (const f of Array.from(fileList)) {
      const check = await validateImageFile(f);
      if (!check.ok) {
        added.forEach((a) => URL.revokeObjectURL(a.previewUrl));
        setError(check.error);
        return;
      }
      const meta = await loadImageDimensions(f);
      added.push({
        id: `${f.name}-${Math.random().toString(36).slice(2, 7)}`,
        name: f.name,
        previewUrl: meta.previewUrl,
        width: meta.width,
        height: meta.height,
        filter: globalFilter,
      });
    }
    setItems((prev) => [...prev, ...added]);
  }

  function moveItem(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setOutputBlob(null);
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }

  async function handleBuildPdf() {
    setError(null);
    if (items.length === 0) {
      setError('Please upload at least one PNG, JPEG, or WebP image first.');
      return;
    }

    setIsProcessing(true);
    trackToolProcessingStarted();
    try {
      const sizedItems = items.map((it) => ({ ...it, filter: globalFilter }));
      const bytes = await convertImagesToPdf(sizedItems, { pageSize, marginPt });
      setOutputBlob(new Blob([bytes], { type: 'application/pdf' }));
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to convert images to PDF.';
      setError(errMsg);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    setOutputBlob(null);
    setItems((prev) => {
      prev.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      return [];
    });
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <div className="tool-section">
      <div
        className={`upload-zone ${isDragging ? 'dragging' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Upload images to combine into PDF"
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
          void handleFiles(e.dataTransfer.files);
        }}
      >
        <Upload size={28} aria-hidden="true" style={{ marginBottom: '8px' }} />
        <div className="upload-title">Click or drop images (PNG, JPEG, WebP) to create a PDF</div>
        <div className="upload-hint">
          Supports multi-page ordering and document scan contrast enhancement.
        </div>
        <input
          ref={fileInputRef}
          id="image-to-pdf-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {items.length > 0 && (
        <div className="file-list" style={{ marginTop: '14px' }}>
          {items.map((it, idx) => (
            <div key={it.id} className="file-row">
              <div className="file-meta">
                <span className="file-name">
                  {idx + 1}. {it.name}
                </span>
                <span className="file-sub">
                  {it.width} × {it.height} px
                </span>
              </div>
              <div className="actions-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label={`Move ${it.name} up`}
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                >
                  <ArrowUp size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label={`Move ${it.name} down`}
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                >
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    URL.revokeObjectURL(it.previewUrl);
                    setItems((prev) => prev.filter((x) => x.id !== it.id));
                    setOutputBlob(null);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel-card" style={{ marginTop: '16px' }}>
        <div className="form-grid-3">
          <div className="field-group">
            <label className="field-label" htmlFor="i2pdf-size">
              Page Size
            </label>
            <select
              id="i2pdf-size"
              className="select-field"
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
            >
              <option value="a4">A4 (auto portrait/landscape)</option>
              <option value="letter">US Letter (auto portrait/landscape)</option>
              <option value="fit">Fit Page to Image Dimensions</option>
            </select>
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="i2pdf-margin">
              Margin ({marginPt}pt)
            </label>
            <input
              id="i2pdf-margin"
              type="number"
              min={0}
              max={72}
              disabled={pageSize === 'fit'}
              className="input-field"
              value={marginPt}
              onChange={(e) => setMarginPt(Number(e.target.value) || 0)}
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="i2pdf-filter">
              Document Scan Filter
            </label>
            <select
              id="i2pdf-filter"
              className="select-field"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value as 'original' | 'enhanced' | 'bw')}
            >
              <option value="original">Original Colors</option>
              <option value="enhanced">Enhanced Document Contrast</option>
              <option value="bw">Black &amp; White Scan</option>
            </select>
          </div>
        </div>
      </div>

      <div className="actions-row" style={{ marginTop: '16px' }}>
        <MorphButton
          idleLabel="Create PDF"
          loadingLabel="Building PDF"
          successLabel="PDF Ready"
          errorLabel="Check Images"
          state={imageToPdfMorphState}
          onClick={() => void handleBuildPdf()}
        />
        <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={isProcessing}>
          Reset
        </button>
      </div>

      {isProcessing && (
        <div style={{ marginTop: '12px' }}>
          <div className="field-hint">Encoding images into PDF locally...</div>
          <div className="progress-bar-track" role="progressbar" aria-valuetext="Encoding images into PDF locally...">
            <div className="progress-bar-fill indeterminate" />
          </div>
        </div>
      )}

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {outputBlob && (
        <div className="result-card" style={{ marginTop: '18px' }} data-testid="image-to-pdf-output">
          <div className="section-toolbar" style={{ marginBottom: 0 }}>
            <div>
              <strong>images-combined.pdf</strong>
              <div className="field-sub">
                {items.length} page(s) • {formatFileSize(outputBlob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(outputBlob, 'images-combined.pdf')}
            />
          </div>
        </div>
      )}
    </div>
  );
}
