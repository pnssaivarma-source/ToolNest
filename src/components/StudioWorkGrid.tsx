import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Settings, SlidersHorizontal } from 'lucide-react';
import { useImageStudioContext } from '../tools/image-studio/ImageStudioContext';
import { ImageStudioQuickActions } from './ImageStudioQuickActions';

interface StudioWorkGridProps {
  settingsTitle?: string;
  center: ReactNode;
  settings: ReactNode;
  quickActions?: ReactNode;
}

/**
 * Shared responsive center-workspace + 280px right-settings layout.
 * Collapses cleanly on tablet/mobile while preserving all accessible controls.
 */
export function StudioWorkGrid({
  settingsTitle = 'Operation Settings',
  center,
  settings,
  quickActions,
}: StudioWorkGridProps) {
  const [settingsOpen, setSettingsOpen] = useState(true);
  const { activeOp } = useImageStudioContext();
  const showQuickActions = quickActions !== undefined ? quickActions : activeOp !== null ? <ImageStudioQuickActions /> : null;

  return (
    <div className={`studio-work-grid ${settingsOpen ? 'settings-open' : 'settings-collapsed'}`}>
      <div className="studio-center-pane">{center}</div>

      <aside className="studio-right-panel" aria-label={settingsTitle}>
        <button
          type="button"
          className="studio-settings-toggle"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((prev) => !prev)}
        >
          <span className="studio-settings-toggle-label">
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>{settingsTitle}</span>
          </span>
          {settingsOpen ? (
            <ChevronUp size={16} aria-hidden="true" />
          ) : (
            <ChevronDown size={16} aria-hidden="true" />
          )}
        </button>

        <div className="studio-right-heading-desktop">
          <Settings size={17} className="studio-right-heading-icon" aria-hidden="true" />
          <span>{settingsTitle}</span>
        </div>

        <div className={`studio-right-body ${settingsOpen ? 'open' : 'collapsed'}`}>
          {settings}
          {showQuickActions}
        </div>
      </aside>
    </div>
  );
}
