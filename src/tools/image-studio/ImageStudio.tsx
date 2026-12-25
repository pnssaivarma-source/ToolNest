import { Suspense, useCallback, useMemo, useState } from 'react';
import { StudioShell } from '../../components/StudioShell';
import { IMAGE_TOOL_SEO_DATA } from '../../seo/imageToolSeoData';
import { getCanonicalToolPath } from '../../seo/routeCatalog';
import {
  BackgroundRemoverLazy,
  ImageBatchOpsLazy,
  ImageCropStudioLazy,
  ImageInspectPanelLazy,
} from '../lazyComponents';
import { IMAGE_STUDIO_OPS } from '../studioOperations';
import type { StudioComponentProps } from '../types';
import type { BatchImageOpId } from './ImageBatchOps';
import type { InspectImageOpId } from './ImageInspectPanel';
import { ImageStudioContext } from './ImageStudioContext';

const BATCH_OPS = new Set<string>([
  'image-converter',
  'image-compressor',
  'image-resizer',
  'image-watermark',
]);

const INSPECT_OPS = new Set<string>([
  'image-metadata',
  'image-dpi',
  'color-palette',
  'heic-converter',
  'contact-sheet',
]);

export function ImageStudio({ activeOpId, onSelectOp }: StudioComponentProps) {
  const activeOp =
    IMAGE_STUDIO_OPS.find((op) => op.id === activeOpId) ?? IMAGE_STUDIO_OPS[0];

  const [webpRequestToken, setWebpRequestToken] = useState(0);

  const handleSelect = useCallback(
    (opId: string) => {
      onSelectOp?.(opId);
    },
    [onSelectOp],
  );

  const triggerWebPQuickAction = useCallback(() => {
    setWebpRequestToken((prev) => prev + 1);
  }, []);

  const contextValue = useMemo(
    () => ({
      activeOp,
      onSelectOp: handleSelect,
      webpRequestToken,
      triggerWebPQuickAction,
    }),
    [activeOp, handleSelect, webpRequestToken, triggerWebPQuickAction],
  );

  const seoArticle = IMAGE_TOOL_SEO_DATA[getCanonicalToolPath('image-studio', activeOp.id)];

  return (
    <ImageStudioContext.Provider value={contextValue}>
      <StudioShell
        studioName="Image Studio"
        operations={IMAGE_STUDIO_OPS}
        activeOp={activeOp}
        onSelectOp={handleSelect}
        seoArticle={seoArticle}
      >
        {BATCH_OPS.has(activeOp.id) && (
          <Suspense fallback={<div className="field-hint">Loading Image workspace...</div>}>
            <ImageBatchOpsLazy key={activeOp.id} operationId={activeOp.id as BatchImageOpId} />
          </Suspense>
        )}

        {activeOp.id === 'image-cropper' && (
          <Suspense fallback={<div className="field-hint">Loading Image Cropper...</div>}>
            <ImageCropStudioLazy />
          </Suspense>
        )}

        {activeOp.id === 'background-remover' && (
          <Suspense fallback={<div className="field-hint">Loading Background Remover...</div>}>
            <BackgroundRemoverLazy />
          </Suspense>
        )}

        {INSPECT_OPS.has(activeOp.id) && (
          <Suspense fallback={<div className="field-hint">Loading Image tool...</div>}>
            <ImageInspectPanelLazy key={activeOp.id} operationId={activeOp.id as InspectImageOpId} />
          </Suspense>
        )}
      </StudioShell>
    </ImageStudioContext.Provider>
  );
}

export default ImageStudio;
