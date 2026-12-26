import { TOOL_COUNTS } from '../tools/registry';

export const HOME_SEO = {
  path: '/',
  metaTitle: 'ToolNest — Free Online Image, PDF, Document & Developer Studios',
  metaDescription:
    'Process images, PDFs, Word documents, data formats, and calculations directly in your browser. Fast, accurate, privacy-first utilities on ToolNest.',
  ogTitle: 'ToolNest - Free Online Tools',
  ogDescription: 'Free tools for images, PDFs, documents and more.',
};

export const NOT_FOUND_SEO = {
  path: '/404',
  metaTitle: '404 Page Not Found | ToolNest',
  metaDescription:
    'The requested ToolNest page or utility URL could not be found. Browse our Image Studio, PDF Studio, Document Studio, Developer Data, or Calculators workspaces.',
};

export const CATEGORY_SEO: Record<
  string,
  {
    path: string;
    name: string;
    metaTitle: string;
    metaDescription: string;
    intro: string;
  }
> = {
  '/image-studio': {
    path: '/image-studio',
    name: 'Image Studio',
    metaTitle: 'Image Studio — Online Image Editor, Converter & Compressor | ToolNest',
    metaDescription:
      'Convert, compress, resize, crop, remove backgrounds, watermark, inspect EXIF/DPI, convert HEIC, extract palettes, and build contact sheets online.',
    intro: `Unified browser-based workspace with ${TOOL_COUNTS.imageStudio} dedicated image editing, optimization, and inspection operations.`,
  },
  '/pdf-studio': {
    path: '/pdf-studio',
    name: 'PDF Studio',
    metaTitle: 'PDF Studio — Merge, Split, Compress, Convert & Sign PDFs | ToolNest',
    metaDescription:
      'Complete client-side PDF toolkit: merge, split, compress, convert PDF to Word or Image, organize pages, OCR, redact, sign, watermark, fill forms, and AES-256 protect.',
    intro: `Complete ${TOOL_COUNTS.pdfStudio}-tool browser workspace for combining, converting, organizing, annotating, redacting, and protecting PDF files locally.`,
  },
  '/document-studio': {
    path: '/document-studio',
    name: 'Document Studio',
    metaTitle: 'Document Studio — Resume, Invoice, Certificate & Text Tools | ToolNest',
    metaDescription:
      'Create ATS-friendly resumes, multi-currency invoices, printable certificates, meeting minutes, line-by-line document comparisons, writing stats, and Markdown to HTML exports.',
    intro: `Focused workspace with ${TOOL_COUNTS.documentStudio} business, writing, and comparison tools built for clean PDF, DOCX, Markdown, and HTML output.`,
  },
  '/developer-data': {
    path: '/developer-data',
    name: 'Developer & Data',
    metaTitle: 'Developer & Data Converters — JSON, CSV & File Converter | ToolNest',
    metaDescription:
      'Validate, format, and convert JSON, RFC-4180 CSV, Markdown, HTML, plain text, PNG, JPEG, WebP, BMP, and uncompressed TIFF locally in your browser.',
    intro:
      'Clean formatting and validated structured data/file conversion utilities designed for engineers, analysts, and everyday workflows.',
  },
  '/calculators': {
    path: '/calculators',
    name: 'Calculators',
    metaTitle: 'Online Calculators — Percentage Calculator & Unit Converter | ToolNest',
    metaDescription:
      'Compute percentages, percentage change, markups, and exact length, weight, temperature, storage, and speed unit conversions with validation.',
    intro:
      'Precision calculators and measurement converters featuring strict numeric input validation and clear step-by-step formulas.',
  },
};
