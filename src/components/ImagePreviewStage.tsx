import { useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { PixelRevealImage } from './PixelRevealImage';

type CompareMode = 'split' | 'after' | 'before';
type ZoomLevel = 'fit' | 50 | 100 | 150 | 200;

const ZOOM_STEPS: ZoomLevel[] = ['fit', 50, 100, 150, 200];

interface ImagePreviewStageProps {
  title?: string;
  subtitle?: string;
  beforeUrl?: string | null;
  afterUrl?: string | null;
  beforeAlt?: string;
  afterAlt?: string;
  checkerboard?: boolean;
  emptyPlaceholder?: string;
}

export function ImagePreviewStage({
  title = 'Image Preview',
  subtitle,
  beforeUrl,
  afterUrl,
  beforeAlt = 'Original image preview',
  afterAlt = 'Processed image preview',
  checkerboard = false,
  emptyPlaceholder = 'Upload an image to preview it here.',
}: ImagePreviewStageProps) {
  const [zoom, setZoom] = useState<ZoomLevel>('fit');
  const [compareMode, setCompareMode] = useState<CompareMode>('split');

  const hasBefore = Boolean(beforeUrl);
  const hasAfter = Boolean(afterUrl);
  const canCompare = hasBefore && hasAfter;

  function stepZoom(delta: -1 | 1) {
    const currentIndex = ZOOM_STEPS.indexOf(zoom);
    const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, currentIndex + delta));
    setZoom(ZOOM_STEPS[nextIdx]);
  }

  function renderImgStyle(): React.CSSProperties {
    if (zoom === 'fit') {
      return {
        maxWidth: '100%',
        maxHeight: '460px',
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

  return (
    <div className="image-stage-card">
      <div className="image-stage-toolbar">
        <div>
          <div className="image-stage-title">{title}</div>
          {subtitle && <div className="field-sub">{subtitle}</div>}
        </div>

        {(hasBefore || hasAfter) && (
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
                className="btn btn-secondary btn-sm"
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
                className="btn btn-secondary btn-sm"
                aria-label="Zoom in"
                disabled={zoom === 200}
                onClick={() => stepZoom(1)}
              >
                <ZoomIn size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {!hasBefore && !hasAfter ? (
        <div className="image-stage-empty">{emptyPlaceholder}</div>
      ) : canCompare && compareMode === 'split' ? (
        <div className="split-panes" style={{ gap: '16px' }}>
          <div className="image-stage-pane">
            <div className="image-stage-caption">Before (Original)</div>
            <div className={`image-stage-canvas ${checkerboard ? 'crop-checkerboard' : ''}`}>
              <PixelRevealImage src={beforeUrl!} alt={beforeAlt} style={renderImgStyle()} />
            </div>
          </div>
          <div className="image-stage-pane">
            <div className="image-stage-caption">After (Result)</div>
            <div className={`image-stage-canvas ${checkerboard ? 'crop-checkerboard' : ''}`}>
              <img src={afterUrl!} alt={afterAlt} style={renderImgStyle()} />
            </div>
          </div>
        </div>
      ) : (
        <div className={`image-stage-canvas ${checkerboard ? 'crop-checkerboard' : ''}`}>
          <PixelRevealImage
            src={(compareMode === 'before' && hasBefore ? beforeUrl : afterUrl ?? beforeUrl)!}
            alt={compareMode === 'before' && hasBefore ? beforeAlt : afterAlt}
            style={renderImgStyle()}
          />
        </div>
      )}
    </div>
  );
}
