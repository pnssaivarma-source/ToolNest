import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  FolderOpen,
  Image as ImageIcon,
  Maximize2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  renderImageStudioBadgeIcon,
  useImageStudioContext,
} from '../tools/image-studio/ImageStudioContext';
import { MorphButton, MorphDownloadButton } from './MorphButton';
import { NextStepSuggestions, type NextStepLink } from './NextStepSuggestions';
import { PixelRevealImage } from './PixelRevealImage';

type CompareMode = 'split' | 'after' | 'before';
type ZoomLevel = 'fit' | 50 | 100 | 150 | 200;

const ZOOM_STEPS: ZoomLevel[] = ['fit', 50, 100, 150, 200];

export interface UnifiedImageWorkspaceProps {
  hasSource: boolean;
  hasResult: boolean;
  isProcessing?: boolean;
  isDragging?: boolean;
  onTriggerUpload: () => void;
  onConvertAnother?: () => void;
  onDropFiles: (files: FileList | null) => void;
  onDragStateChange: (dragging: boolean) => void;
  uploadAriaLabel: string;
  supportedFormatsText: string;
  allowMultiple?: boolean;
  fileInput: ReactNode;

  /** Primary uploaded file metadata shown in the unified workspace preview bar. */
  sourceFilename?: string;
  sourceMeta?: string;
  sourceMetaTestId?: string;
  /** Result metadata shown after processing completes. */
  resultSummary?: string;
  resultSummaryTestId?: string;
  resultPanelTestId?: string;

  /** Preview URLs (when using standard single/before-after preview). */
  beforeUrl?: string | null;
  afterUrl?: string | null;
  beforeAlt?: string;
  afterAlt?: string;
  checkerboard?: boolean;

  /** Custom interactive canvas (e.g. Cropper editor) rendered in the same unified stage. */
  interactiveStage?: ReactNode;
  interactiveLabel?: string;

  /** Optional compact queue/metadata/palette blocks rendered cleanly inside the same workspace card. */
  queueContent?: ReactNode;
  topNotice?: ReactNode;
  errorBanner?: ReactNode;
  retryControl?: ReactNode;
  supplementalResultContent?: ReactNode;

  /** Primary download action rendered directly below the processed preview. */
  onDownload?: () => void;
  downloadLabel?: string;
  secondaryActionLabel?: string;
  extraDownloadActions?: ReactNode;
  nextStepLinks?: NextStepLink[];
}

export function UnifiedImageWorkspace({
  hasSource,
  hasResult,
  isProcessing = false,
  isDragging = false,
  onTriggerUpload,
  onConvertAnother,
  onDropFiles,
  onDragStateChange,
  uploadAriaLabel,
  supportedFormatsText,
  allowMultiple = false,
  fileInput,
  sourceFilename,
  sourceMeta,
  sourceMetaTestId,
  resultSummary,
  resultSummaryTestId,
  resultPanelTestId,
  beforeUrl,
  afterUrl,
  beforeAlt = 'Uploaded image preview',
  afterAlt = 'Processed image preview',
  checkerboard = false,
  interactiveStage,
  interactiveLabel = 'Interactive Editor',
  queueContent,
  topNotice,
  errorBanner,
  retryControl,
  supplementalResultContent,
  onDownload,
  downloadLabel = 'Download Image',
  secondaryActionLabel,
  extraDownloadActions,
  nextStepLinks,
}: UnifiedImageWorkspaceProps) {
  const { activeOp } = useImageStudioContext();
  const [zoom, setZoom] = useState<ZoomLevel>('fit');
  const [compareMode, setCompareMode] = useState<CompareMode>('after');
  const [showEditorOverlay, setShowEditorOverlay] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const lightboxPrevFocusRef = useRef<HTMLElement | null>(null);

  // Switch cleanly to processed result view whenever a new result arrives
  useEffect(() => {
    if (hasResult) {
      setShowEditorOverlay(false);
    }
  }, [hasResult, afterUrl]);

  // Reset editor toggle when file clears
  useEffect(() => {
    if (!hasSource) {
      setZoom('fit');
      setCompareMode('after');
      setShowEditorOverlay(false);
      setFullscreenOpen(false);
    }
  }, [hasSource]);

  useEffect(() => {
    if (fullscreenOpen) {
      lightboxPrevFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      requestAnimationFrame(() => {
        const closeBtn = lightboxRef.current?.querySelector<HTMLButtonElement>('button');
        closeBtn?.focus();
      });
    } else if (lightboxPrevFocusRef.current) {
      const target = lightboxPrevFocusRef.current;
      lightboxPrevFocusRef.current = null;
      requestAnimationFrame(() => target.focus());
    }
  }, [fullscreenOpen]);

  useEffect(() => {
    if (!fullscreenOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setFullscreenOpen(false);
        return;
      }
      if (e.key === 'Tab' && lightboxRef.current) {
        const focusables = Array.from(
          lightboxRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenOpen]);

  const hasBefore = Boolean(beforeUrl);
  const hasAfter = Boolean(afterUrl);
  const canCompare = hasBefore && hasAfter;
  const displayingInteractiveStage = Boolean(interactiveStage && (!hasResult || showEditorOverlay));
  const activePreviewUrl =
    compareMode === 'before' && hasBefore ? beforeUrl : afterUrl ?? beforeUrl ?? null;

  function stepZoom(delta: -1 | 1) {
    const idx = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + delta));
    setZoom(ZOOM_STEPS[nextIdx]);
  }

  function renderImgStyle(): React.CSSProperties {
    if (zoom === 'fit') {
      return {
        maxWidth: '100%',
        maxHeight: '340px',
        width: 'auto',
        height: 'auto',
        objectFit: 'contain',
        display: 'block',
      };
    }
    return {
      width: `${zoom}%`,
      maxWidth: 'none',
      height: 'auto',
      objectFit: 'contain',
      display: 'block',
    };
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!isProcessing) {
      onDragStateChange(true);
    }
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
      return;
    }
    onDragStateChange(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    onDragStateChange(false);
    if (!isProcessing) {
      onDropFiles(e.dataTransfer.files);
    }
  }

  const resolvedSecondaryLabel =
    secondaryActionLabel ??
    (allowMultiple && activeOp?.id !== 'image-converter' ? 'Upload More Images' : 'Convert Another');

  return (
    <div
      className={`unified-image-card ${!hasSource ? 'is-empty' : 'has-preview'} ${
        isDragging ? 'is-dragging' : ''
      }`}
      data-testid="unified-image-workspace"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {fileInput}

      {activeOp && (
        <div className="unified-tool-header">
          <div className="unified-tool-header-left">
            <div className="unified-tool-icon-box" aria-hidden="true">
              {renderImageStudioBadgeIcon(activeOp.id)}
            </div>
            <div className="unified-tool-copy">
              <h1 className="studio-op-title unified-tool-title" data-testid="studio-active-op-title">
                {activeOp.name}
              </h1>
              <p className="unified-tool-desc">{activeOp.shortDescription}</p>
            </div>
          </div>
          <div className="unified-tool-status-pill" aria-hidden="true">
            <Zap size={13} />
            <span>Fast &amp; Easy</span>
          </div>
        </div>
      )}

      {/* Always-accessible Drag & Drop Upload Box inside the unified center card */}
      <div
        className={`unified-upload-zone ${hasSource ? 'is-compact' : ''} ${
          isDragging ? 'is-dragging' : ''
        }`}
        aria-label={uploadAriaLabel}
        data-testid="unified-upload-zone"
        onClick={() => !isProcessing && onTriggerUpload()}
      >
        <div className="unified-upload-icon-ring" aria-hidden="true">
          <CloudUpload size={hasSource ? 30 : 40} strokeWidth={1.9} />
        </div>

        <h2 className="unified-upload-heading">Drag &amp; drop your image here</h2>

        <div className="unified-upload-or" aria-hidden="true">
          <span className="unified-upload-or-line" />
          <span>or</span>
          <span className="unified-upload-or-line" />
        </div>

        <MorphButton
          idleLabel="Choose Image"
          loadingLabel="Processing"
          state={isProcessing ? 'loading' : 'idle'}
          icon={<FolderOpen size={16} aria-hidden="true" />}
          className="unified-choose-btn"
          disabled={isProcessing}
          onClick={(e) => {
            e.stopPropagation();
            if (!isProcessing) onTriggerUpload();
          }}
        />

        <p className="unified-upload-formats">{supportedFormatsText}</p>
      </div>

      {queueContent && <div className="unified-queue-wrap">{queueContent}</div>}
      {topNotice}
      {errorBanner}
      {retryControl}

      {hasSource && (
        <>
          {(displayingInteractiveStage || hasBefore || hasAfter) && (
            <div className="unified-preview-shell">
              <div className="unified-preview-toolbar">
                <div className="unified-preview-status">
                  <span className={`unified-ready-pill ${hasResult ? 'is-ready' : 'is-loaded'}`}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{hasResult ? 'Image Ready' : 'Preview Ready'}</span>
                  </span>
                  {isProcessing && <span className="unified-processing-pill">Processing...</span>}
                </div>

                <div className="unified-stage-toolbar-actions">
                  {interactiveStage && hasResult && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowEditorOverlay((prev) => !prev)}
                    >
                      {showEditorOverlay ? (
                        <>
                          <RotateCcw size={14} aria-hidden="true" />
                          <span>Result Preview</span>
                        </>
                      ) : (
                        <>
                          <SlidersHorizontal size={14} aria-hidden="true" />
                          <span>{interactiveLabel}</span>
                        </>
                      )}
                    </button>
                  )}

                  {!displayingInteractiveStage && (hasBefore || hasAfter) && (
                    <div className="image-stage-controls">
                      {canCompare && (
                        <div className="compare-toggle-group" role="group" aria-label="Comparison view">
                          <button
                            type="button"
                            className={`pill-btn pill-btn-compact ${compareMode === 'split' ? 'active' : ''}`}
                            onClick={() => setCompareMode('split')}
                          >
                            Side by Side
                          </button>
                          <button
                            type="button"
                            className={`pill-btn pill-btn-compact ${compareMode === 'before' ? 'active' : ''}`}
                            onClick={() => setCompareMode('before')}
                          >
                            Before
                          </button>
                          <button
                            type="button"
                            className={`pill-btn pill-btn-compact ${compareMode === 'after' ? 'active' : ''}`}
                            onClick={() => setCompareMode('after')}
                          >
                            After
                          </button>
                        </div>
                      )}

                      <div className="zoom-controls-group" role="group" aria-label="Preview zoom">
                        <button
                          type="button"
                          className="preview-circle-btn"
                          aria-label="Zoom out"
                          disabled={zoom === 'fit'}
                          onClick={() => stepZoom(-1)}
                        >
                          <ZoomOut size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={`pill-btn pill-btn-compact ${zoom === 'fit' ? 'active' : ''}`}
                          onClick={() => setZoom('fit')}
                        >
                          Fit
                        </button>
                        <span className="zoom-readout">{zoom === 'fit' ? 'Auto' : `${zoom}%`}</span>
                        <button
                          type="button"
                          className="preview-circle-btn"
                          aria-label="Zoom in"
                          disabled={zoom === 200}
                          onClick={() => stepZoom(1)}
                        >
                          <ZoomIn size={14} aria-hidden="true" />
                        </button>
                        {activePreviewUrl && (
                          <button
                            type="button"
                            className="preview-circle-btn"
                            aria-label="Fullscreen preview"
                            title="Fullscreen preview"
                            onClick={() => setFullscreenOpen(true)}
                          >
                            <Maximize2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {displayingInteractiveStage ? (
                <div className="unified-stage-viewport">{interactiveStage}</div>
              ) : (
                <div className="unified-stage-viewport">
                  {canCompare && compareMode === 'split' ? (
                    <div className="split-panes" style={{ gap: '14px', width: '100%' }}>
                      <div className="image-stage-pane">
                        <div className="image-stage-caption">Before (Original)</div>
                        <div className={`image-stage-canvas ${checkerboard ? 'crop-checkerboard' : ''}`}>
                          <PixelRevealImage src={beforeUrl!} alt={beforeAlt} style={renderImgStyle()} isProcessing={isProcessing} />
                        </div>
                      </div>
                      <div className="image-stage-pane">
                        <div className="image-stage-caption">After (Processed)</div>
                        <div className={`image-stage-canvas ${checkerboard ? 'crop-checkerboard' : ''}`}>
                          <img src={afterUrl!} alt={afterAlt} style={renderImgStyle()} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`image-stage-canvas unified-single-canvas ${
                        checkerboard ? 'crop-checkerboard' : ''
                      }`}
                    >
                      <PixelRevealImage
                        src={activePreviewUrl!}
                        alt={compareMode === 'before' && hasBefore ? beforeAlt : afterAlt}
                        style={renderImgStyle()}
                        isProcessing={isProcessing}
                      />
                    </div>
                  )}
                </div>
              )}

              {(sourceFilename || sourceMeta) && (
                <div className="unified-preview-meta-bar">
                  <ImageIcon size={15} className="unified-meta-icon" aria-hidden="true" />
                  {sourceFilename && <span className="unified-meta-name">{sourceFilename}</span>}
                  {sourceFilename && sourceMeta && (
                    <span className="unified-meta-sep" aria-hidden="true">
                      |
                    </span>
                  )}
                  {sourceMeta && (
                    <span className="unified-meta-details" data-testid={sourceMetaTestId}>
                      {sourceMeta}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {supplementalResultContent}

          {hasResult && (
            <div
              className="unified-download-footer"
              data-testid={resultPanelTestId}
              aria-live="polite"
            >
              {resultSummary && (
                <div className="unified-result-summary" data-testid={resultSummaryTestId}>
                  {resultSummary}
                </div>
              )}

              <div className="unified-download-actions">
                {onDownload && (
                  <MorphDownloadButton
                    label={downloadLabel}
                    downloadedLabel="Downloaded"
                    className="unified-download-btn"
                    onDownload={onDownload}
                  />
                )}
                {extraDownloadActions}
                <button
                  type="button"
                  className="btn btn-secondary unified-convert-another-btn"
                  disabled={isProcessing}
                  onClick={onConvertAnother ?? onTriggerUpload}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>{resolvedSecondaryLabel}</span>
                </button>
              </div>
              {nextStepLinks && nextStepLinks.length > 0 && (
                <NextStepSuggestions links={nextStepLinks} centered />
              )}
            </div>
          )}
        </>
      )}

      {fullscreenOpen && activePreviewUrl && (
        <div
          ref={lightboxRef}
          className="preview-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen image preview"
          onClick={() => setFullscreenOpen(false)}
        >
          <div className="preview-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="preview-lightbox-header">
              <span className="unified-meta-name">{sourceFilename ?? 'Image Preview'}</span>
              <button
                type="button"
                className="icon-btn icon-btn-circle"
                aria-label="Close fullscreen preview"
                onClick={() => setFullscreenOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className={`preview-lightbox-body ${checkerboard ? 'crop-checkerboard' : ''}`}>
              <img src={activePreviewUrl} alt={afterAlt} className="preview-lightbox-img" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
