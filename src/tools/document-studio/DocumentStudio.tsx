import { Suspense } from 'react';
import { StudioShell } from '../../components/StudioShell';
import { DOC_TOOL_SEO_DATA } from '../../seo/docToolSeoData';
import { getCanonicalToolPath } from '../../seo/routeCatalog';
import {
  CertificateGeneratorPanelLazy,
  DocumentStudioPanelsLazy,
  InvoiceGeneratorLazy,
  ResumeBuilderLazy,
} from '../lazyComponents';
import { DOCUMENT_STUDIO_OPS } from '../studioOperations';
import type { StudioComponentProps } from '../types';
import type { DocPanelOpId } from './DocumentStudioPanels';

const DOC_PANEL_OPS = new Set<string>([
  'document-comparison',
  'meeting-minutes',
  'document-statistics',
  'markdown-to-html',
]);

export function DocumentStudio({ activeOpId, onSelectOp }: StudioComponentProps) {
  const activeOp =
    DOCUMENT_STUDIO_OPS.find((op) => op.id === activeOpId) ?? DOCUMENT_STUDIO_OPS[0];

  const handleSelect = onSelectOp ?? (() => {});
  const seoArticle = DOC_TOOL_SEO_DATA[getCanonicalToolPath('document-studio', activeOp.id)];

  return (
    <StudioShell
      studioName="Document Studio"
      operations={DOCUMENT_STUDIO_OPS}
      activeOp={activeOp}
      onSelectOp={handleSelect}
      seoArticle={seoArticle}
    >
      <Suspense fallback={<div className="field-hint">Loading Document workspace...</div>}>
        {activeOp.id === 'resume-builder' && <ResumeBuilderLazy />}
        {activeOp.id === 'invoice-generator' && <InvoiceGeneratorLazy />}
        {activeOp.id === 'certificate-generator' && <CertificateGeneratorPanelLazy />}
        {DOC_PANEL_OPS.has(activeOp.id) && (
          <DocumentStudioPanelsLazy
            key={activeOp.id}
            operationId={activeOp.id as DocPanelOpId}
          />
        )}
      </Suspense>
    </StudioShell>
  );
}

export default DocumentStudio;
