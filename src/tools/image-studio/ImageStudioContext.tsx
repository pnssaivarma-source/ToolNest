import { createContext, useContext } from 'react';
import {
  Crop,
  Droplet,
  Eraser,
  Info,
  Layers,
  LayoutGrid,
  Maximize2,
  Palette,
  Printer,
  RefreshCw,
  Scissors,
  Wrench,
} from 'lucide-react';
import type { StudioOperationMeta } from '../types';

export interface ImageStudioContextValue {
  activeOp: StudioOperationMeta | null;
  onSelectOp: (opId: string) => void;
  webpRequestToken: number;
  triggerWebPQuickAction: () => void;
}

const DEFAULT_CONTEXT: ImageStudioContextValue = {
  activeOp: null,
  onSelectOp: () => {},
  webpRequestToken: 0,
  triggerWebPQuickAction: () => {},
};

export const ImageStudioContext = createContext<ImageStudioContextValue>(DEFAULT_CONTEXT);

export function useImageStudioContext(): ImageStudioContextValue {
  return useContext(ImageStudioContext);
}

export function renderImageStudioIcon(opId: string, size = 17) {
  const props = { size, 'aria-hidden': true as const, style: { flexShrink: 0 } };
  switch (opId) {
    case 'image-converter':
      return <RefreshCw {...props} />;
    case 'image-compressor':
      return <Layers {...props} />;
    case 'image-resizer':
      return <Maximize2 {...props} />;
    case 'heic-converter':
      return (
        <span
          aria-hidden="true"
          className="heic-mini-badge"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: size > 18 ? '0.62rem' : '0.52rem',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            border: '1.5px solid currentColor',
            borderRadius: '4px',
            padding: size > 18 ? '2px 4px' : '1px 3px',
            lineHeight: 1.05,
            flexShrink: 0,
          }}
        >
          HEIC
        </span>
      );
    case 'image-cropper':
      return <Crop {...props} />;
    case 'background-remover':
      return <Scissors {...props} />;
    case 'image-watermark':
      return <Droplet {...props} />;
    case 'contact-sheet':
      return <LayoutGrid {...props} />;
    case 'image-metadata':
      return <Info {...props} />;
    case 'image-dpi':
      return <Printer {...props} />;
    case 'color-palette':
      return <Palette {...props} />;
    default:
      return <Wrench {...props} />;
  }
}

export function renderImageStudioBadgeIcon(opId: string) {
  if (opId === 'background-remover') {
    return <Eraser size={20} aria-hidden="true" />;
  }
  return renderImageStudioIcon(opId, 20);
}
