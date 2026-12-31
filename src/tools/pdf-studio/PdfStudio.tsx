import { Suspense } from 'react';
import { StudioShell } from '../../components/StudioShell';
import { PDF_TOOL_SEO_DATA } from '../../seo/pdfToolSeoData';
import { getCanonicalToolPath } from '../../seo/routeCatalog';
import {
  DigitalSignatureCreatorLazy,
  ImageToPdfPanelLazy,
  OcrToolLazy,
  PdfDocumentOpsPanelLazy,
  PdfPageOrganizerLazy,
  PdfProtectToolLazy,
  PdfRedactionPanelLazy,
  PdfToImageLazy,
  PdfToolLazy,
  PdfToWordLazy,
  WordToPdfLazy,
} from '../lazyComponents';
import { PDF_STUDIO_OPS } from '../studioOperations';
import type { StudioComponentProps } from '../types';
import type { PdfDocumentOpId } from './PdfDocumentOpsPanel';

const DOC_OPS_SET = new Set<string>([
  'pdf-compressor',
  'pdf-watermark',
  'pdf-page-numbers',
  'pdf-metadata',
  'pdf-booklet',
  'pdf-form-filler',
]);

export function PdfStudio({ activeOpId, onSelectOp }: StudioComponentProps) {
  const activeOp =
    PDF_STUDIO_OPS.find((op) => op.id === activeOpId) ?? PDF_STUDIO_OPS[0];

  const handleSelect = onSelectOp ?? (() => {});
  const seoArticle = PDF_TOOL_SEO_DATA[getCanonicalToolPath('pdf-studio', activeOp.id)];

  return (
    <StudioShell
      studioName="PDF Studio"
      operations={PDF_STUDIO_OPS}
      activeOp={activeOp}
      onSelectOp={handleSelect}
      seoArticle={seoArticle}
    >
      <Suspense fallback={<div className="field-hint">Loading PDF workspace...</div>}>
        {activeOp.id === 'pdf-merge' && <PdfToolLazy key="pdf-merge" lockedMode="merge" />}
        {activeOp.id === 'pdf-split' && <PdfToolLazy key="pdf-split" lockedMode="split" />}
        {activeOp.id === 'pdf-page-organizer' && <PdfPageOrganizerLazy />}
        {activeOp.id === 'pdf-to-image' && <PdfToImageLazy />}
        {activeOp.id === 'image-to-pdf' && <ImageToPdfPanelLazy />}
        {activeOp.id === 'pdf-to-word' && <PdfToWordLazy />}
        {activeOp.id === 'word-to-pdf' && <WordToPdfLazy />}
        {activeOp.id === 'pdf-ocr' && <OcrToolLazy />}
        {activeOp.id === 'pdf-redaction' && <PdfRedactionPanelLazy />}
        {activeOp.id === 'pdf-signature' && <DigitalSignatureCreatorLazy />}
        {activeOp.id === 'pdf-protect' && (
          <PdfProtectToolLazy key="pdf-protect" lockedMode="protect" />
        )}
        {activeOp.id === 'pdf-unlock' && (
          <PdfProtectToolLazy key="pdf-unlock" lockedMode="unlock" />
        )}
        {DOC_OPS_SET.has(activeOp.id) && (
          <PdfDocumentOpsPanelLazy
            key={activeOp.id}
            operationId={activeOp.id as PdfDocumentOpId}
          />
        )}
      </Suspense>
    </StudioShell>
  );
}

export default PdfStudio;
