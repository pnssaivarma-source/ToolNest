export interface ToolFaqItem {
  question: string;
  answer: string;
}

export interface ToolSeoArticle {
  path: string;
  name: string;
  categoryLabel: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  steps: string[];
  features: string[];
  supportedFormats: string;
  privacyExplanation: string;
  faqs: ToolFaqItem[];
  relatedPaths: string[];
}

export function makeFaq(
  toolName: string,
  privacySummary: string,
  formatSummary: string,
  extraQ: { q: string; a: string },
): ToolFaqItem[] {
  return [
    {
      question: `Are files uploaded to a server when using ${toolName}?`,
      answer: privacySummary,
    },
    {
      question: `What file formats and limits are supported?`,
      answer: formatSummary,
    },
    {
      question: extraQ.q,
      answer: extraQ.a,
    },
  ];
}

export const TOOL_LINK_META: Record<string, { name: string; categoryLabel: string }> = {
  '/image-converter': { name: 'Image Converter', categoryLabel: 'Image Studio' },
  '/image-compressor': { name: 'Image Compressor', categoryLabel: 'Image Studio' },
  '/image-resizer': { name: 'Image Resizer', categoryLabel: 'Image Studio' },
  '/heic-converter': { name: 'HEIC Converter', categoryLabel: 'Image Studio' },
  '/image-cropper': { name: 'Image Cropper', categoryLabel: 'Image Studio' },
  '/background-remover': { name: 'Background Remover', categoryLabel: 'Image Studio' },
  '/image-watermark': { name: 'Image Watermark', categoryLabel: 'Image Studio' },
  '/image-metadata-inspector': { name: 'Image Metadata Inspector', categoryLabel: 'Image Studio' },
  '/image-dpi-checker': { name: 'Image DPI Checker', categoryLabel: 'Image Studio' },
  '/color-palette-extractor': { name: 'Color Palette Extractor', categoryLabel: 'Image Studio' },
  '/contact-sheet-generator': { name: 'Contact Sheet Generator', categoryLabel: 'Image Studio' },
  '/pdf-merge': { name: 'PDF Merge', categoryLabel: 'PDF Studio' },
  '/pdf-split': { name: 'PDF Split', categoryLabel: 'PDF Studio' },
  '/pdf-page-organizer': { name: 'PDF Page Organizer', categoryLabel: 'PDF Studio' },
  '/pdf-compressor': { name: 'PDF Compressor', categoryLabel: 'PDF Studio' },
  '/pdf-booklet-maker': { name: 'PDF Booklet Maker', categoryLabel: 'PDF Studio' },
  '/pdf-to-image': { name: 'PDF to Image', categoryLabel: 'PDF Studio' },
  '/image-to-pdf': { name: 'Image to PDF', categoryLabel: 'PDF Studio' },
  '/pdf-to-word': { name: 'PDF to Word', categoryLabel: 'PDF Studio' },
  '/word-to-pdf': { name: 'Word to PDF', categoryLabel: 'PDF Studio' },
  '/pdf-ocr': { name: 'PDF OCR', categoryLabel: 'PDF Studio' },
  '/pdf-watermark': { name: 'PDF Watermark', categoryLabel: 'PDF Studio' },
  '/pdf-page-numbering': { name: 'PDF Page Numbering', categoryLabel: 'PDF Studio' },
  '/pdf-metadata-editor': { name: 'PDF Metadata Editor', categoryLabel: 'PDF Studio' },
  '/pdf-redaction': { name: 'PDF Redaction', categoryLabel: 'PDF Studio' },
  '/pdf-signature': { name: 'PDF Signature', categoryLabel: 'PDF Studio' },
  '/pdf-form-filler': { name: 'PDF Form Filler', categoryLabel: 'PDF Studio' },
  '/pdf-protect': { name: 'PDF Protect', categoryLabel: 'PDF Studio' },
  '/pdf-unlock': { name: 'PDF Unlock', categoryLabel: 'PDF Studio' },
  '/resume-builder': { name: 'Resume Builder', categoryLabel: 'Document Studio' },
  '/invoice-generator': { name: 'Invoice Generator', categoryLabel: 'Document Studio' },
  '/certificate-generator': { name: 'Certificate Generator', categoryLabel: 'Document Studio' },
  '/document-comparison': { name: 'Document Comparison', categoryLabel: 'Document Studio' },
  '/meeting-minutes-maker': { name: 'Meeting Minutes Maker', categoryLabel: 'Document Studio' },
  '/document-statistics': { name: 'Document Statistics', categoryLabel: 'Document Studio' },
  '/markdown-to-html': { name: 'Markdown to HTML', categoryLabel: 'Document Studio' },
  '/json-csv-converter': { name: 'JSON & CSV Converter', categoryLabel: 'Developer & Data' },
  '/universal-file-converter': { name: 'Universal File Converter', categoryLabel: 'Developer & Data' },
  '/percentage-calculator': { name: 'Percentage Calculator', categoryLabel: 'Calculators' },
  '/unit-converter': { name: 'Unit Converter', categoryLabel: 'Calculators' },
};
