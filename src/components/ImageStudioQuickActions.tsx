import { Crop, FileImage, Layers, Maximize2 } from 'lucide-react';
import { useImageStudioContext } from '../tools/image-studio/ImageStudioContext';
import { StaggerGroup, StaggerItem } from './StaggerReveal';

interface ImageStudioQuickActionsProps {
  onConvertToWebP?: () => void;
}

/**
 * Compact 2x2 Quick Actions grid displayed inside the Image Studio right panel.
 * Every card maps directly to a real Image Studio operation.
 */
export function ImageStudioQuickActions({ onConvertToWebP }: ImageStudioQuickActionsProps) {
  const { activeOp, onSelectOp, triggerWebPQuickAction } = useImageStudioContext();

  function handleWebPClick() {
    if (onConvertToWebP) {
      onConvertToWebP();
      return;
    }
    triggerWebPQuickAction();
    if (activeOp?.id !== 'image-converter') {
      onSelectOp('image-converter');
    }
  }

  return (
    <div className="quick-actions-section" aria-label="Quick Actions">
      <div className="quick-actions-heading">Quick Actions</div>
      <StaggerGroup
        animateKey={activeOp?.studioId ?? 'quick-actions'}
        className="quick-actions-grid"
        staggerMs={120}
        durationMs={520}
        baseDelayMs={120}
      >
        <StaggerItem index={0}>
          <button
            type="button"
            className={`quick-action-card ${activeOp?.id === 'image-compressor' ? 'is-current' : ''}`}
            onClick={() => onSelectOp('image-compressor')}
          >
            <span className="quick-action-icon quick-action-icon-green" aria-hidden="true">
              <Layers size={18} />
            </span>
            <span className="quick-action-label">Image Compressor</span>
          </button>
        </StaggerItem>

        <StaggerItem index={1}>
          <button
            type="button"
            className={`quick-action-card ${activeOp?.id === 'image-resizer' ? 'is-current' : ''}`}
            onClick={() => onSelectOp('image-resizer')}
          >
            <span className="quick-action-icon quick-action-icon-purple" aria-hidden="true">
              <Maximize2 size={18} />
            </span>
            <span className="quick-action-label">Image Resizer</span>
          </button>
        </StaggerItem>

        <StaggerItem index={2}>
          <button
            type="button"
            className={`quick-action-card ${activeOp?.id === 'image-cropper' ? 'is-current' : ''}`}
            onClick={() => onSelectOp('image-cropper')}
          >
            <span className="quick-action-icon quick-action-icon-amber" aria-hidden="true">
              <Crop size={18} />
            </span>
            <span className="quick-action-label">Image Cropper</span>
          </button>
        </StaggerItem>

        <StaggerItem index={3}>
          <button
            type="button"
            className="quick-action-card"
            onClick={handleWebPClick}
          >
            <span className="quick-action-icon quick-action-icon-teal" aria-hidden="true">
              <FileImage size={18} />
            </span>
            <span className="quick-action-label">Convert to WebP</span>
          </button>
        </StaggerItem>
      </StaggerGroup>
    </div>
  );
}
