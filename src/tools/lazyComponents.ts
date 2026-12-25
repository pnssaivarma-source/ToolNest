import { lazyWithPreload } from '../utils/lazyWithPreload';

export const ImageCropStudioLazy = lazyWithPreload(() =>
  import('./image-crop-studio/ImageCropStudio').then((m) => ({ default: m.ImageCropStudio })),
);
export const BackgroundRemoverLazy = lazyWithPreload(() =>
  import('./background-remover/BackgroundRemover').then((m) => ({
    default: m.BackgroundRemover,
  })),
);

export const PdfToolLazy = lazyWithPreload(() =>
  import('./pdf-tools/PdfTool').then((m) => ({ default: m.PdfTool })),
);
export const PdfToImageLazy = lazyWithPreload(() =>
  import('./pdf-to-image/PdfToImage').then((m) => ({ default: m.PdfToImage })),
);
export const PdfPageOrganizerLazy = lazyWithPreload(() =>
  import('./pdf-page-organizer/PdfPageOrganizer').then((m) => ({
    default: m.PdfPageOrganizer,
  })),
);
export const PdfToWordLazy = lazyWithPreload(() =>
  import('./pdf-to-word/PdfToWord').then((m) => ({ default: m.PdfToWord })),
);
export const WordToPdfLazy = lazyWithPreload(() =>
  import('./word-to-pdf/WordToPdf').then((m) => ({ default: m.WordToPdf })),
);
export const OcrToolLazy = lazyWithPreload(() =>
  import('./ocr-tool/OcrTool').then((m) => ({ default: m.OcrTool })),
);
export const DigitalSignatureCreatorLazy = lazyWithPreload(() =>
  import('./digital-signature/DigitalSignatureCreator').then((m) => ({
    default: m.DigitalSignatureCreator,
  })),
);
export const PdfProtectToolLazy = lazyWithPreload(() =>
  import('./pdf-protect/PdfProtectTool').then((m) => ({
    default: m.PdfProtectTool,
  })),
);

export const ResumeBuilderLazy = lazyWithPreload(() =>
  import('./resume-builder/ResumeBuilder').then((m) => ({ default: m.ResumeBuilder })),
);
export const InvoiceGeneratorLazy = lazyWithPreload(() =>
  import('./invoice-generator/InvoiceGenerator').then((m) => ({
    default: m.InvoiceGenerator,
  })),
);

export const ImageBatchOpsLazy = lazyWithPreload(() =>
  import('./image-studio/ImageBatchOps').then((m) => ({ default: m.ImageBatchOps })),
);

export const ImageInspectPanelLazy = lazyWithPreload(() =>
  import('./image-studio/ImageInspectPanel').then((m) => ({ default: m.ImageInspectPanel })),
);

export const ImageToPdfPanelLazy = lazyWithPreload(() =>
  import('./pdf-studio/ImageToPdfPanel').then((m) => ({ default: m.ImageToPdfPanel })),
);

export const PdfDocumentOpsPanelLazy = lazyWithPreload(() =>
  import('./pdf-studio/PdfDocumentOpsPanel').then((m) => ({ default: m.PdfDocumentOpsPanel })),
);

export const PdfRedactionPanelLazy = lazyWithPreload(() =>
  import('./pdf-studio/PdfRedactionPanel').then((m) => ({ default: m.PdfRedactionPanel })),
);

export const CertificateGeneratorPanelLazy = lazyWithPreload(() =>
  import('./document-studio/CertificateGeneratorPanel').then((m) => ({
    default: m.CertificateGeneratorPanel,
  })),
);

export const DocumentStudioPanelsLazy = lazyWithPreload(() =>
  import('./document-studio/DocumentStudioPanels').then((m) => ({
    default: m.DocumentStudioPanels,
  })),
);

export const StandaloneToolSeoFooterLazy = lazyWithPreload(() =>
  import('../components/StandaloneToolSeoFooter').then((m) => ({
    default: m.StandaloneToolSeoFooter,
  })),
);

export const AboutPageLazy = lazyWithPreload(() =>
  import('../pages/TrustAndLegalPages').then((m) => ({ default: m.AboutPage })),
);
export const ContactPageLazy = lazyWithPreload(() =>
  import('../pages/TrustAndLegalPages').then((m) => ({ default: m.ContactPage })),
);
export const PrivacyPolicyPageLazy = lazyWithPreload(() =>
  import('../pages/TrustAndLegalPages').then((m) => ({ default: m.PrivacyPolicyPage })),
);
export const TermsPageLazy = lazyWithPreload(() =>
  import('../pages/TrustAndLegalPages').then((m) => ({ default: m.TermsPage })),
);
export const CookiePolicyPageLazy = lazyWithPreload(() =>
  import('../pages/TrustAndLegalPages').then((m) => ({ default: m.CookiePolicyPage })),
);
export const ProPlanPageLazy = lazyWithPreload(() =>
  import('../pages/ProPlanPage').then((m) => ({ default: m.ProPlanPage })),
);
export const InternalTelemetryDashboardLazy = lazyWithPreload(() =>
  import('../pages/InternalTelemetryDashboard').then((m) => ({
    default: m.InternalTelemetryDashboard,
  })),
);
export const NotFoundPageLazy = lazyWithPreload(() =>
  import('../components/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export async function preloadImageOperation(opId?: string): Promise<void> {
  if (opId === 'image-cropper') {
    await ImageCropStudioLazy.preload();
  } else if (opId === 'background-remover') {
    await BackgroundRemoverLazy.preload();
  } else if (
    opId === 'heic-converter' ||
    opId === 'image-metadata' ||
    opId === 'image-dpi' ||
    opId === 'color-palette' ||
    opId === 'contact-sheet'
  ) {
    await ImageInspectPanelLazy.preload();
  } else {
    await ImageBatchOpsLazy.preload();
  }
}

export async function preloadPdfOperation(opId?: string): Promise<void> {
  switch (opId ?? 'pdf-merge') {
    case 'pdf-merge':
    case 'pdf-split':
      await PdfToolLazy.preload();
      break;
    case 'pdf-page-organizer':
      await PdfPageOrganizerLazy.preload();
      break;
    case 'pdf-to-image':
      await PdfToImageLazy.preload();
      break;
    case 'image-to-pdf':
      await ImageToPdfPanelLazy.preload();
      break;
    case 'pdf-to-word':
      await PdfToWordLazy.preload();
      break;
    case 'word-to-pdf':
      await WordToPdfLazy.preload();
      break;
    case 'pdf-ocr':
      await OcrToolLazy.preload();
      break;
    case 'pdf-redaction':
      await PdfRedactionPanelLazy.preload();
      break;
    case 'pdf-signature':
      await DigitalSignatureCreatorLazy.preload();
      break;
    case 'pdf-protect':
    case 'pdf-unlock':
      await PdfProtectToolLazy.preload();
      break;
    case 'pdf-compressor':
    case 'pdf-watermark':
    case 'pdf-page-numbers':
    case 'pdf-metadata':
    case 'pdf-booklet':
    case 'pdf-form-filler':
      await PdfDocumentOpsPanelLazy.preload();
      break;
    default:
      break;
  }
}

export async function preloadDocumentOperation(opId?: string): Promise<void> {
  if ((opId ?? 'resume-builder') === 'resume-builder') {
    await ResumeBuilderLazy.preload();
  } else if (opId === 'invoice-generator') {
    await InvoiceGeneratorLazy.preload();
  } else if (opId === 'certificate-generator') {
    await CertificateGeneratorPanelLazy.preload();
  } else {
    await DocumentStudioPanelsLazy.preload();
  }
}
