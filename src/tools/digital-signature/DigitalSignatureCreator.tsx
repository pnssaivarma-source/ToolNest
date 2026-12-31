import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  FileSignature,
  Image as ImageIcon,
  PenTool,
  RotateCcw,
  Type,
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
import { validateImageFile } from '../image-converter/imageLogic';
import { validateAndLoadPdf, type LoadedPdfFile } from '../pdf-tools/pdfLogic';
import {
  applySignatureToPdf,
  clampPlacement,
  normalizeUploadedSignatureToPng,
  renderPdfPagePreviewsForSigning,
  renderTypedSignatureToPngBlob,
  SIGNATURE_FONTS,
  type NormalizedPlacement,
  type PdfRenderedPagePreview,
  type SignatureInputMode,
} from './signatureLogic';

interface ActiveSignatureState {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

interface SignedPdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
}

export function DigitalSignatureCreator() {
  const [sigMode, setSigMode] = useState<SignatureInputMode>('draw');
  const [inkColor, setInkColor] = useState<string>('#0f172a');
  const [typedText, setTypedText] = useState<string>('');
  const [typedFontId, setTypedFontId] = useState<string>('script');
  const [removeUploadBg, setRemoveUploadBg] = useState<boolean>(true);
  const [hasDrawnStrokes, setHasDrawnStrokes] = useState<boolean>(false);
  const [signature, setSignature] = useState<ActiveSignatureState | null>(null);

  const [pdfFile, setPdfFile] = useState<LoadedPdfFile | null>(null);
  const [pagePreviews, setPagePreviews] = useState<PdfRenderedPagePreview[]>([]);
  const [placement, setPlacement] = useState<NormalizedPlacement>({
    pageNumber: 1,
    xPct: 0.58,
    yPct: 0.72,
    widthPct: 0.3,
  });
  const [output, setOutput] = useState<SignedPdfOutput | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(output),
    error,
  });
  const isDrawingRef = useRef<boolean>(false);
  const drawGenerationRef = useRef<number>(0);
  const sigUploadRef = useRef<HTMLInputElement | null>(null);
  const pdfUploadRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());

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
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  function setNewSignature(blob: Blob, width: number, height: number) {
    const url = URL.createObjectURL(blob);
    trackUrl(url);
    revokeUrl(signature?.previewUrl);
    setSignature({ blob, previewUrl: url, width, height });
    setOutput(null);
  }

  // Drawing Canvas handlers
  function getCanvasCoords(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  }

  function handleDrawStart(event: ReactPointerEvent<HTMLCanvasElement>) {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    event.currentTarget.setPointerCapture?.(event.pointerId);
    const pt = getCanvasCoords(event);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    isDrawingRef.current = true;
    setHasDrawnStrokes(true);
  }

  function handleDrawMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current || !drawCanvasRef.current) return;
    const ctx = drawCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasCoords(event);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function handleDrawEnd() {
    if (!isDrawingRef.current || !drawCanvasRef.current) return;
    isDrawingRef.current = false;
    const gen = drawGenerationRef.current;
    drawCanvasRef.current.toBlob((blob) => {
      if (gen !== drawGenerationRef.current) return;
      if (blob && blob.size > 0 && drawCanvasRef.current) {
        setNewSignature(
          blob,
          drawCanvasRef.current.width,
          drawCanvasRef.current.height,
        );
      }
    }, 'image/png');
  }

  function handleClearDraw() {
    drawGenerationRef.current++;
    isDrawingRef.current = false;
    const canvas = drawCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnStrokes(false);
    revokeUrl(signature?.previewUrl);
    setSignature(null);
    setOutput(null);
  }

  async function handleApplyTypedSignature() {
    setError(null);
    try {
      const res = await renderTypedSignatureToPngBlob(typedText, typedFontId, inkColor);
      setNewSignature(res.blob, res.width, res.height);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate typed signature.');
    }
  }

  async function handleSignatureImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    const valid = await validateImageFile(file);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    try {
      const normalized = await normalizeUploadedSignatureToPng(tempUrl, removeUploadBg);
      setNewSignature(normalized.blob, normalized.width, normalized.height);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load signature image.');
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  async function ingestPdfFile(file: File | undefined) {
    if (!file) return;

    setError(null);
    setOutput(null);
    setIsProcessing(true);
    setProgress(20);

    try {
      const loaded = await validateAndLoadPdf(file);
      if (!loaded.ok) {
        setError(loaded.error);
        setProgress(0);
        return;
      }

      let previews: PdfRenderedPagePreview[] = [];
      try {
        previews = await renderPdfPagePreviewsForSigning(loaded.pdf);
      } catch {
        // Fallback placeholder dimensions if canvas preview unavailable in test environment
        previews = Array.from({ length: loaded.pdf.pageCount }, (_, idx) => ({
          pageNumber: idx + 1,
          previewUrl: '',
          width: 595,
          height: 842,
        }));
      }

      for (const old of pagePreviews) {
        if (old.previewUrl) revokeUrl(old.previewUrl);
      }
      for (const item of previews) {
        if (item.previewUrl) trackUrl(item.previewUrl);
      }

      setPdfFile(loaded.pdf);
      setPagePreviews(previews);
      setPlacement({
        pageNumber: 1,
        xPct: 0.58,
        yPct: 0.72,
        widthPct: 0.3,
      });
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load PDF.');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setProgress(0), 150);
    }
  }

  async function handlePdfUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    await ingestPdfFile(file);
  }

  const activePreview =
    pagePreviews.find((p) => p.pageNumber === placement.pageNumber) ?? pagePreviews[0] ?? null;

  function beginPlacementDrag(
    event: ReactPointerEvent<HTMLElement>,
    mode: 'move' | 'resize',
  ) {
    if (!stageRef.current || !signature || !activePreview) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startX = event.clientX;
    const startY = event.clientY;
    const startPlacement = { ...placement };
    const sigAspect = signature.width / Math.max(1, signature.height);
    const pageAspect = activePreview.width / Math.max(1, activePreview.height);

    function onMove(moveEvent: PointerEvent) {
      const dxPct = (moveEvent.clientX - startX) / rect.width;
      const dyPct = (moveEvent.clientY - startY) / rect.height;

      if (mode === 'move') {
        setPlacement(
          clampPlacement(
            {
              ...startPlacement,
              xPct: startPlacement.xPct + dxPct,
              yPct: startPlacement.yPct + dyPct,
            },
            sigAspect,
            pageAspect,
          ),
        );
      } else {
        setPlacement(
          clampPlacement(
            {
              ...startPlacement,
              widthPct: startPlacement.widthPct + dxPct,
            },
            sigAspect,
            pageAspect,
          ),
        );
      }
      setOutput(null);
    }

    function onUp() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  async function handleExportSignedPdf() {
    if (isProcessing) return;
    if (!signature) {
      setError('Please draw, type, or upload a signature first.');
      return;
    }
    if (!pdfFile) {
      setError('Please upload a PDF document to sign first.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(15);
    trackToolProcessingStarted();

    try {
      const res = await applySignatureToPdf({
        pdf: pdfFile,
        signaturePngBlob: signature.blob,
        signatureWidth: signature.width,
        signatureHeight: signature.height,
        placement,
        onProgress: setProgress,
      });
      setOutput(res);
      trackToolProcessingSucceeded('pdf');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to export signed PDF.';
      setError(errMsg);
      setProgress(0);
      trackToolProcessingFailed(errMsg);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    if (isProcessing) return;
    handleClearDraw();
    for (const p of pagePreviews) {
      if (p.previewUrl) revokeUrl(p.previewUrl);
    }
    setPdfFile(null);
    setPagePreviews([]);
    setTypedText('');
    setOutput(null);
    setProgress(0);
    setError(null);
    if (sigUploadRef.current) sigUploadRef.current.value = '';
    if (pdfUploadRef.current) pdfUploadRef.current.value = '';
  }

  const sigBoxHeightPct =
    signature && activePreview
      ? (placement.widthPct / Math.max(0.1, signature.width / Math.max(1, signature.height))) *
        (activePreview.width / Math.max(1, activePreview.height))
      : 0.1;

  return (
    <div>
      <div
        className="alert"
        style={{
          backgroundColor: 'var(--warning-soft)',
          border: '1px solid var(--warning)',
          color: 'var(--text-primary)',
          marginTop: 0,
          marginBottom: '18px',
        }}
        role="note"
      >
        <AlertTriangle size={18} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <div className="alert-content">
          <strong>Signature disclaimer:</strong> Drawn, typed, or uploaded signatures are visual placements only. They are <strong>not</strong> automatically legally certified digital signatures and do not perform PKI cryptographic signing or identity verification.
        </div>
      </div>

      {/* Step 1: Create or Upload Signature */}
      <div className="tabs" role="tablist" aria-label="Signature creation method">
        <button
          type="button"
          role="tab"
          aria-selected={sigMode === 'draw'}
          className={`tab-btn ${sigMode === 'draw' ? 'active' : ''}`}
          onClick={() => setSigMode('draw')}
        >
          <PenTool size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} aria-hidden="true" />
          Draw Signature
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sigMode === 'type'}
          className={`tab-btn ${sigMode === 'type' ? 'active' : ''}`}
          onClick={() => setSigMode('type')}
        >
          <Type size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} aria-hidden="true" />
          Type Signature
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sigMode === 'upload'}
          className={`tab-btn ${sigMode === 'upload' ? 'active' : ''}`}
          onClick={() => setSigMode('upload')}
        >
          <ImageIcon size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} aria-hidden="true" />
          Upload Image
        </button>
      </div>

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
        <span className="field-label">Ink Color:</span>
        {[
          { hex: '#0f172a', name: 'Black' },
          { hex: '#1d4ed8', name: 'Blue' },
          { hex: '#dc2626', name: 'Red' },
        ].map((c) => (
          <button
            key={c.hex}
            type="button"
            className={`pill-btn ${inkColor === c.hex ? 'active' : ''}`}
            onClick={() => setInkColor(c.hex)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {sigMode === 'draw' && (
        <div>
          <div className="sig-pad-wrap crop-checkerboard">
            <canvas
              ref={drawCanvasRef}
              width={600}
              height={180}
              data-testid="sig-draw-canvas"
              aria-label="Signature drawing pad"
              className="sig-pad-canvas"
              onPointerDown={handleDrawStart}
              onPointerMove={handleDrawMove}
              onPointerUp={handleDrawEnd}
              onPointerLeave={handleDrawEnd}
            />
          </div>
          <div className="actions-row" style={{ marginTop: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleClearDraw}
              disabled={!hasDrawnStrokes && !signature}
            >
              Clear Pad
            </button>
          </div>
        </div>
      )}

      {sigMode === 'type' && (
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sig-typed-input" className="field-label">
              Full Name or Initials
            </label>
            <input
              id="sig-typed-input"
              type="text"
              className="input"
              placeholder="e.g. Alex Morgan"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sig-font-select" className="field-label">
              Signature Font
            </label>
            <select
              id="sig-font-select"
              className="select"
              value={typedFontId}
              onChange={(e) => setTypedFontId(e.target.value)}
            >
              {SIGNATURE_FONTS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleApplyTypedSignature()}
            >
              Generate Typed Signature
            </button>
          </div>
        </div>
      )}

      {sigMode === 'upload' && (
        <div>
          <input
            ref={sigUploadRef}
            id="sig-image-upload-input"
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            onChange={handleSignatureImageUpload}
            style={{ display: 'none' }}
          />
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => sigUploadRef.current?.click()}
            >
              <Upload size={16} aria-hidden="true" />
              <span>Upload Signature Image</span>
            </button>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={removeUploadBg}
                onChange={(e) => setRemoveUploadBg(e.target.checked)}
              />
              <span className="field-label">Make white paper background transparent</span>
            </label>
          </div>
        </div>
      )}

      {signature && (
        <div className="result-box" style={{ marginTop: '14px' }}>
          <span className="result-label">Signature Preview</span>
          <div className="crop-checkerboard" style={{ marginTop: '8px', display: 'inline-block', padding: '10px', borderRadius: '8px' }}>
            <img
              src={signature.previewUrl}
              alt="Active signature preview"
              data-testid="sig-preview-img"
              style={{ maxHeight: '84px', display: 'block' }}
            />
          </div>
        </div>
      )}

      {/* Step 2: Upload PDF and Place Signature */}
      <div style={{ marginTop: '22px' }}>
        <input
          ref={pdfUploadRef}
          id="sig-pdf-upload-input"
          type="file"
          accept="application/pdf,.pdf"
          onChange={handlePdfUpload}
          style={{ display: 'none' }}
        />

        <div
          role="button"
          tabIndex={0}
          className={`dropzone ${isDraggingPdf ? 'dragging' : ''}`}
          onClick={() => !isProcessing && pdfUploadRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
              e.preventDefault();
              pdfUploadRef.current?.click();
            }
          }}
          onDragOver={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            if (!isProcessing) setIsDraggingPdf(true);
          }}
          onDragLeave={() => setIsDraggingPdf(false)}
          onDrop={(e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setIsDraggingPdf(false);
            if (!isProcessing) {
              void ingestPdfFile(e.dataTransfer.files?.[0]);
            }
          }}
          aria-label="Upload PDF document to sign"
        >
          <Upload size={24} style={{ marginBottom: '6px', color: 'var(--accent)' }} aria-hidden="true" />
          <div style={{ fontWeight: 600 }}>
            {pdfFile
              ? `Loaded: ${pdfFile.file.name} (${pdfFile.pageCount} page(s)) — click to replace`
              : 'Click to upload a PDF document to place your signature'}
          </div>
        </div>
      </div>

      {pdfFile && activePreview && (
        <div style={{ marginTop: '18px' }}>
          <div className="form-grid" style={{ marginBottom: '14px' }}>
            <div className="field">
              <label htmlFor="sig-page-select" className="field-label">
                Target Page
              </label>
              <select
                id="sig-page-select"
                className="select"
                value={placement.pageNumber}
                onChange={(e) =>
                  setPlacement((prev) => ({
                    ...prev,
                    pageNumber: Number(e.target.value),
                  }))
                }
              >
                {pagePreviews.map((p) => (
                  <option key={p.pageNumber} value={p.pageNumber}>
                    Page {p.pageNumber} of {pdfFile.pageCount}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="sig-size-range" className="field-label">
                Signature Width ({Math.round(placement.widthPct * 100)}% of page)
              </label>
              <input
                id="sig-size-range"
                type="range"
                min={10}
                max={75}
                value={Math.round(placement.widthPct * 100)}
                onChange={(e) => {
                  const nextW = Number(e.target.value) / 100;
                  const sigAspect = signature ? signature.width / Math.max(1, signature.height) : 3;
                  const pageAspect = activePreview.width / Math.max(1, activePreview.height);
                  setPlacement((prev) =>
                    clampPlacement({ ...prev, widthPct: nextW }, sigAspect, pageAspect),
                  );
                  setOutput(null);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="sig-x-input" className="field-label">
                Horizontal X (%)
              </label>
              <input
                id="sig-x-input"
                type="number"
                min={0}
                max={90}
                className="input"
                value={Math.round(placement.xPct * 100)}
                onChange={(e) => {
                  const sigAspect = signature ? signature.width / Math.max(1, signature.height) : 3;
                  const pageAspect = activePreview.width / Math.max(1, activePreview.height);
                  setPlacement((prev) =>
                    clampPlacement(
                      { ...prev, xPct: Number(e.target.value) / 100 },
                      sigAspect,
                      pageAspect,
                    ),
                  );
                  setOutput(null);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="sig-y-input" className="field-label">
                Vertical Y (%)
              </label>
              <input
                id="sig-y-input"
                type="number"
                min={0}
                max={95}
                className="input"
                value={Math.round(placement.yPct * 100)}
                onChange={(e) => {
                  const sigAspect = signature ? signature.width / Math.max(1, signature.height) : 3;
                  const pageAspect = activePreview.width / Math.max(1, activePreview.height);
                  setPlacement((prev) =>
                    clampPlacement(
                      { ...prev, yPct: Number(e.target.value) / 100 },
                      sigAspect,
                      pageAspect,
                    ),
                  );
                  setOutput(null);
                }}
              />
            </div>
          </div>

          <div className="crop-workspace" style={{ flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <div className="field-hint">
              Drag the signature box to reposition it on Page {activePreview.pageNumber} before saving
            </div>
            <div
              ref={stageRef}
              className="crop-stage"
              data-testid="sig-placement-stage"
              style={{
                ['--crop-aspect' as string]: String(
                  activePreview.width / Math.max(1, activePreview.height),
                ),
                backgroundColor: '#ffffff',
              }}
            >
              {activePreview.previewUrl ? (
                <img
                  src={activePreview.previewUrl}
                  alt={`PDF Page ${activePreview.pageNumber} preview`}
                  className="crop-stage-img"
                  draggable={false}
                />
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  Page {activePreview.pageNumber}
                </div>
              )}

              {signature && (
                <div
                  role="region"
                  aria-label="Signature placement box"
                  data-testid="sig-placement-box"
                  className="sig-placement-box"
                  style={{
                    left: `${placement.xPct * 100}%`,
                    top: `${placement.yPct * 100}%`,
                    width: `${placement.widthPct * 100}%`,
                    height: `${sigBoxHeightPct * 100}%`,
                  }}
                  onPointerDown={(e) => beginPlacementDrag(e, 'move')}
                >
                  <img
                    src={signature.previewUrl}
                    alt="Placed signature"
                    style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                    draggable={false}
                  />
                  <button
                    type="button"
                    aria-label="Resize signature"
                    className="crop-handle crop-handle-se"
                    onPointerDown={(e) => beginPlacementDrag(e, 'resize')}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="actions-row">
        <MorphButton
          idleLabel="Export Signed PDF"
          loadingLabel="Signing"
          successLabel="Signed PDF Ready"
          errorLabel="Check Signature"
          state={sigMorphState}
          icon={<FileSignature size={16} aria-hidden="true" />}
          onClick={handleExportSignedPdf}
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

      {output && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Signed PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="sig-output-summary">
                {output.filename} • {output.pageCount} page(s) • {formatFileSize(output.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download Signed PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(output.blob, output.filename)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
