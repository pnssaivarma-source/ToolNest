import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  FileText,
  Maximize2,
  RotateCcw,
  RotateCw,
  Scan,
  Trash2,
  Upload,
} from 'lucide-react';
import { ErrorBanner } from '../../components/ErrorBanner';
import { MorphButton, MorphDownloadButton } from '../../components/MorphButton';
import { useMorphStatus } from '../../components/useMorphStatus';
import { downloadBlob } from '../../utils/download';
import { formatFileSize } from '../../utils/fileValidation';
import {
  loadImageDimensions,
  validateImageFile,
} from '../image-converter/imageLogic';
import {
  renderOrientedPreviewBlob,
  rotateTransform,
} from '../image-crop-studio/cropLogic';
import { reorderPages } from '../pdf-page-organizer/pdfOrganizerLogic';
import {
  clampNormalizedPoint,
  cloneQuad,
  DEFAULT_FULL_QUAD,
  detectInitialQuadForUrl,
  exportScannedPagesToPdf,
  processScannedDocumentCanvas,
  type ScanEnhancementMode,
  type ScannedPageState,
} from './scannerLogic';

interface ScannerPdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
}

const CORNER_LABELS = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'];

interface UiScannedPage extends ScannedPageState {
  orientedSourceUrl: string;
}

export function DocumentScanner() {
  const [pages, setPages] = useState<UiScannedPage[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [pdfOutput, setPdfOutput] = useState<ScannerPdfOutput | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scannerMorphState = useMorphStatus({
    isProcessing,
    hasResult: Boolean(pdfOutput),
    error,
  });
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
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

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0] ?? null;

  async function ingestFiles(files: File[]) {
    if (files.length === 0 || isProcessing) return;
    setError(null);
    setPdfOutput(null);
    setIsProcessing(true);
    setProgress(10);

    const added: UiScannedPage[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const validation = await validateImageFile(file);
        if (!validation.ok) {
          setError(validation.error);
          return;
        }

        const meta = await loadImageDimensions(file);
        trackUrl(meta.previewUrl);

        const detected = await detectInitialQuadForUrl(meta.previewUrl, 0);
        const processed = await processScannedDocumentCanvas({
          sourceUrl: meta.previewUrl,
          rotation: 0,
          quad: detected.quad,
          enhancement: 'enhanced',
        });

        const processedUrl = URL.createObjectURL(processed.blob);
        trackUrl(processedUrl);

        added.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID?.() ?? String(Math.random())}`,
          fileName: file.name,
          sourceUrl: meta.previewUrl,
          orientedSourceUrl: meta.previewUrl,
          originalWidth: meta.width,
          originalHeight: meta.height,
          rotation: 0,
          quad: detected.quad,
          autoDetected: detected.detected,
          enhancement: 'enhanced',
          processedPreviewUrl: processedUrl,
          processedWidth: processed.width,
          processedHeight: processed.height,
          processedBlob: processed.blob,
        });

        setProgress(Math.round(((i + 1) / files.length) * 100));
      }

      setPages((prev) => [...prev, ...added]);
      if (added.length > 0 && !activePageId) {
        setActivePageId(added[0].id);
      }
    } catch (err) {
      for (const item of added) {
        revokeUrl(item.sourceUrl);
        if (item.orientedSourceUrl !== item.sourceUrl) {
          revokeUrl(item.orientedSourceUrl);
        }
        revokeUrl(item.processedPreviewUrl);
      }
      setError(err instanceof Error ? err.message : 'Unable to process document photo.');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setProgress(0), 150);
    }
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

  async function reprocessPage(
    pageId: string,
    patch: Partial<Pick<ScannedPageState, 'rotation' | 'quad' | 'enhancement' | 'autoDetected'>>,
  ) {
    const target = pages.find((p) => p.id === pageId);
    if (!target) return;

    const nextRotation = patch.rotation ?? target.rotation;
    const nextQuad = patch.quad ?? target.quad;
    const nextEnhancement = patch.enhancement ?? target.enhancement;

    try {
      let nextOrientedUrl = target.orientedSourceUrl;
      if (patch.rotation !== undefined) {
        if (nextRotation === 0) {
          if (target.orientedSourceUrl !== target.sourceUrl) {
            revokeUrl(target.orientedSourceUrl);
          }
          nextOrientedUrl = target.sourceUrl;
        } else {
          const rendered = await renderOrientedPreviewBlob(target.sourceUrl, {
            rotation: nextRotation,
            flipH: false,
            flipV: false,
          });
          nextOrientedUrl = URL.createObjectURL(rendered.blob);
          trackUrl(nextOrientedUrl);
          if (target.orientedSourceUrl !== target.sourceUrl) {
            revokeUrl(target.orientedSourceUrl);
          }
        }
      }

      const processed = await processScannedDocumentCanvas({
        sourceUrl: target.sourceUrl,
        rotation: nextRotation,
        quad: nextQuad,
        enhancement: nextEnhancement,
      });
      const nextPreviewUrl = URL.createObjectURL(processed.blob);
      trackUrl(nextPreviewUrl);

      setPages((prev) =>
        prev.map((p) => {
          if (p.id !== pageId) return p;
          revokeUrl(p.processedPreviewUrl);
          return {
            ...p,
            ...patch,
            orientedSourceUrl: nextOrientedUrl,
            processedPreviewUrl: nextPreviewUrl,
            processedWidth: processed.width,
            processedHeight: processed.height,
            processedBlob: processed.blob,
          };
        }),
      );
      setPdfOutput(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update scanned page.');
    }
  }

  function handleCornerDrag(
    event: ReactPointerEvent<HTMLButtonElement>,
    page: ScannedPageState,
    cornerIndex: 0 | 1 | 2 | 3,
  ) {
    if (!stageRef.current || isProcessing) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startQuad = cloneQuad(page.quad);

    function onMove(moveEvent: PointerEvent) {
      const nx = (moveEvent.clientX - rect.left) / rect.width;
      const ny = (moveEvent.clientY - rect.top) / rect.height;
      const updated = cloneQuad(startQuad);
      updated[cornerIndex] = clampNormalizedPoint({ x: nx, y: ny });

      setPages((prev) =>
        prev.map((p) => (p.id === page.id ? { ...p, quad: updated } : p)),
      );
    }

    function onUp(upEvent: PointerEvent) {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);

      const nx = (upEvent.clientX - rect.left) / rect.width;
      const ny = (upEvent.clientY - rect.top) / rect.height;
      const finalQuad = cloneQuad(startQuad);
      finalQuad[cornerIndex] = clampNormalizedPoint({ x: nx, y: ny });
      void reprocessPage(page.id, { quad: finalQuad, autoDetected: false });
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  async function handleRotateActive(delta: 90 | -90) {
    if (!activePage || isProcessing) return;
    const nextRot = rotateTransform(activePage.rotation, delta);
    const detected = await detectInitialQuadForUrl(activePage.sourceUrl, nextRot);
    await reprocessPage(activePage.id, {
      rotation: nextRot,
      quad: detected.quad,
      autoDetected: detected.detected,
    });
  }

  async function handleAutoDetectActive() {
    if (!activePage || isProcessing) return;
    const detected = await detectInitialQuadForUrl(activePage.sourceUrl, activePage.rotation);
    await reprocessPage(activePage.id, {
      quad: detected.quad,
      autoDetected: detected.detected,
    });
  }

  async function handleFullFrameActive() {
    if (!activePage || isProcessing) return;
    await reprocessPage(activePage.id, {
      quad: cloneQuad(DEFAULT_FULL_QUAD),
      autoDetected: false,
    });
  }

  function handleMovePage(index: number, delta: -1 | 1) {
    setPages((prev) => reorderPages(prev, index, index + delta));
    setPdfOutput(null);
  }

  function handleDeletePage(pageId: string) {
    const target = pages.find((p) => p.id === pageId);
    if (target) {
      revokeUrl(target.sourceUrl);
      if (target.orientedSourceUrl !== target.sourceUrl) {
        revokeUrl(target.orientedSourceUrl);
      }
      revokeUrl(target.processedPreviewUrl);
    }
    const nextPages = pages.filter((p) => p.id !== pageId);
    setPages(nextPages);
    if (activePageId === pageId) {
      setActivePageId(nextPages[0]?.id ?? null);
    }
    setPdfOutput(null);
  }

  async function handleExportPdf() {
    if (isProcessing) return;
    if (pages.length === 0) {
      setError('Please upload at least one document photograph first.');
      return;
    }

    setError(null);
    setIsProcessing(true);
    setProgress(15);

    try {
      const res = await exportScannedPagesToPdf(pages, setProgress);
      setPdfOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build scanned PDF.');
      setProgress(0);
    } finally {
      setIsProcessing(false);
    }
  }

  function handleReset() {
    if (isProcessing) return;
    for (const p of pages) {
      revokeUrl(p.sourceUrl);
      if (p.orientedSourceUrl !== p.sourceUrl) {
        revokeUrl(p.orientedSourceUrl);
      }
      revokeUrl(p.processedPreviewUrl);
    }
    setPages([]);
    setActivePageId(null);
    setPdfOutput(null);
    setProgress(0);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }

  const activeOrientedW = activePage
    ? activePage.rotation === 90 || activePage.rotation === 270
      ? activePage.originalHeight
      : activePage.originalWidth
    : 1;
  const activeOrientedH = activePage
    ? activePage.rotation === 90 || activePage.rotation === 270
      ? activePage.originalWidth
      : activePage.originalHeight
    : 1;

  return (
    <div>
      <input
        ref={fileInputRef}
        id="doc-scanner-input"
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />
      <input
        ref={cameraInputRef}
        id="doc-scanner-camera-input"
        type="file"
        accept="image/*"
        capture="environment"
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
        aria-label="Upload document photos to scan"
      >
        <Upload size={26} style={{ marginBottom: '8px', color: 'var(--accent)' }} aria-hidden="true" />
        <div style={{ fontWeight: 600 }}>
          Click or drop document photographs here (PNG, JPG, WebP)
        </div>
        <div className="field-hint">
          Automatically detects boundaries, corrects perspective distortion, enhances contrast, and combines pages into a PDF.
        </div>
      </div>

      <div className="actions-row" style={{ marginTop: '12px' }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => cameraInputRef.current?.click()}
          disabled={isProcessing}
        >
          <Camera size={15} aria-hidden="true" />
          <span>Capture via Camera</span>
        </button>
      </div>

      {pages.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <div className="section-toolbar">
            <div>
              <span className="field-label" data-testid="scanner-page-count">
                Scanned Pages ({pages.length})
              </span>
              <span className="field-hint" style={{ marginLeft: '10px' }}>
                Click a page to adjust corners, rotation, or enhancement
              </span>
            </div>
          </div>

          <div className="file-list">
            {pages.map((p, idx) => (
              <div
                key={p.id}
                className="file-row"
                style={{
                  borderColor: activePage?.id === p.id ? 'var(--accent)' : undefined,
                  backgroundColor: activePage?.id === p.id ? 'var(--accent-soft)' : undefined,
                }}
              >
                <button
                  type="button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    textAlign: 'left',
                    flex: 1,
                    minWidth: 0,
                  }}
                  onClick={() => setActivePageId(p.id)}
                >
                  <img
                    src={p.processedPreviewUrl}
                    alt={`Scanned page ${idx + 1}`}
                    style={{ width: '42px', height: '52px', objectFit: 'cover', borderRadius: '4px' }}
                  />
                  <div className="file-meta">
                    <span className="file-name">
                      Page {idx + 1}: {p.fileName}
                    </span>
                    <span className="file-sub">
                      {p.processedWidth} × {p.processedHeight} px • {p.enhancement.toUpperCase()}
                      {p.rotation !== 0 ? ` • ${p.rotation}°` : ''}
                    </span>
                  </div>
                </button>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMovePage(idx, -1)}
                    disabled={idx === 0 || isProcessing}
                    aria-label={`Move page ${idx + 1} earlier`}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleMovePage(idx, 1)}
                    disabled={idx === pages.length - 1 || isProcessing}
                    aria-label={`Move page ${idx + 1} later`}
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeletePage(p.id)}
                    disabled={isProcessing}
                    aria-label={`Remove page ${idx + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {activePage && (
            <div style={{ marginTop: '20px' }}>
              <div className="section-toolbar">
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="field-label">Filter:</span>
                  {(['original', 'enhanced', 'bw'] as ScanEnhancementMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`pill-btn ${activePage.enhancement === mode ? 'active' : ''}`}
                      onClick={() => void reprocessPage(activePage.id, { enhancement: mode })}
                      disabled={isProcessing}
                    >
                      {mode === 'original'
                        ? 'Original'
                        : mode === 'enhanced'
                          ? 'Enhanced Color'
                          : 'B&W Scan'}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleRotateActive(-90)}
                    disabled={isProcessing}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>Rotate -90°</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleRotateActive(90)}
                    disabled={isProcessing}
                  >
                    <RotateCw size={14} aria-hidden="true" />
                    <span>Rotate +90°</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleAutoDetectActive()}
                    disabled={isProcessing}
                  >
                    <Scan size={14} aria-hidden="true" />
                    <span>Auto-Detect</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleFullFrameActive()}
                    disabled={isProcessing}
                  >
                    <Maximize2 size={14} aria-hidden="true" />
                    <span>Full Frame</span>
                  </button>
                </div>
              </div>

              <div className="split-panes">
                <div className="crop-workspace" style={{ flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <div className="field-hint">
                    Drag the 4 corner points to adjust perspective crop ({activePage.autoDetected ? 'Auto-detected' : 'Manual frame'})
                  </div>
                  <div
                    ref={stageRef}
                    className="crop-stage"
                    data-testid="scanner-quad-stage"
                    style={{
                      ['--crop-aspect' as string]: String(
                        activeOrientedW / Math.max(1, activeOrientedH),
                      ),
                    }}
                  >
                    <img
                      src={activePage.orientedSourceUrl}
                      alt="Document boundary editor"
                      className="crop-stage-img"
                      draggable={false}
                    />
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                      }}
                    >
                      <polygon
                        points={activePage.quad
                          .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                          .join(' ')}
                        fill="rgba(37, 99, 235, 0.14)"
                        stroke="#2563eb"
                        strokeWidth="0.9"
                      />
                    </svg>
                    {activePage.quad.map((pt, cIdx) => (
                      <button
                        key={cIdx}
                        type="button"
                        aria-label={`Adjust ${CORNER_LABELS[cIdx]} corner`}
                        data-testid={`scanner-corner-${cIdx}`}
                        className="scanner-corner-handle"
                        style={{
                          left: `${pt.x * 100}%`,
                          top: `${pt.y * 100}%`,
                        }}
                        onPointerDown={(e) =>
                          handleCornerDrag(e, activePage, cIdx as 0 | 1 | 2 | 3)
                        }
                      />
                    ))}
                  </div>
                </div>

                <div className="crop-workspace" style={{ flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <div className="field-hint">
                    Straightened &amp; Enhanced Scan Preview ({activePage.processedWidth} × {activePage.processedHeight} px)
                  </div>
                  <img
                    src={activePage.processedPreviewUrl}
                    alt="Straightened document preview"
                    className="preview-img"
                    style={{ maxHeight: '420px' }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="actions-row">
        <MorphButton
          idleLabel="Create Scanned PDF"
          loadingLabel="Building PDF"
          successLabel="PDF Ready"
          errorLabel="Check Scans"
          state={scannerMorphState}
          icon={<FileText size={16} aria-hidden="true" />}
          onClick={handleExportPdf}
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

      {pdfOutput && (
        <div className="result-box" aria-live="polite">
          <div className="result-header">
            <div>
              <span className="result-label">Scanned PDF Ready</span>
              <div style={{ fontWeight: 700, marginTop: '4px' }} data-testid="scanner-output-summary">
                {pdfOutput.filename} • {pdfOutput.pageCount} page(s) • {formatFileSize(pdfOutput.blob.size)}
              </div>
            </div>
            <MorphDownloadButton
              label="Download Scanned PDF"
              downloadedLabel="Downloaded"
              onDownload={() => downloadBlob(pdfOutput.blob, pdfOutput.filename)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
