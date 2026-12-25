import { DOC_TOOL_SEO_DATA } from './docToolSeoData';
import { IMAGE_TOOL_SEO_DATA } from './imageToolSeoData';
import { PDF_TOOL_SEO_DATA } from './pdfToolSeoData';
import { makeFaq, type ToolSeoArticle } from './seoTypes';

export { CATEGORY_SEO, HOME_SEO, NOT_FOUND_SEO } from './homeSeoData';
export type { ToolFaqItem, ToolSeoArticle } from './seoTypes';

const OTHER_TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  '/json-csv-converter': {
    path: '/json-csv-converter',
    name: 'JSON & CSV Converter',
    categoryLabel: 'Developer & Data',
    metaTitle: 'JSON & CSV Converter, Formatter & Validator | ToolNest',
    metaDescription:
      'Format or minify JSON and convert cleanly between JSON arrays and RFC-4180 CSV with delimiter detection and file download.',
    intro:
      'Cleanly validate, prettify, minify, and transform structured JSON data and RFC-4180 CSV spreadsheets directly in your browser without exposing API payloads.',
    steps: [
      'Choose Format JSON, JSON -> CSV, or CSV -> JSON mode.',
      'Paste raw text or upload a .json / .csv file up to 5 MB.',
      'Adjust indentation or CSV delimiter/header options and click Convert.',
      'Copy formatted output or download as .json / .csv.',
    ],
    features: [
      'Strict JSON syntax validation with helpful error reporting.',
      'RFC-4180 compliant quoted CSV parsing and escaping.',
      'Supports 2-space pretty-printing or compact minification.',
      'Direct file upload and .csv / .json download.',
    ],
    supportedFormats: 'JSON (.json) and RFC-4180 CSV (.csv) up to 5 MB.',
    privacyExplanation:
      'API responses, customer exports, and config datasets are parsed strictly inside browser memory.',
    faqs: makeFaq(
      'JSON & CSV Converter',
      'No. JSON payloads and spreadsheets never leave your device.',
      'Supports UTF-8 .json and .csv files up to 5 MB.',
      {
        q: 'How are nested quotes and commas inside CSV cells handled?',
        a: 'The converter follows RFC-4180 escaping rules, properly quoting fields containing commas, quotes, or newlines.',
      },
    ),
    relatedPaths: ['/universal-file-converter', '/document-comparison', '/document-statistics', '/unit-converter'],
  },

  '/universal-file-converter': {
    path: '/universal-file-converter',
    name: 'Universal File Converter',
    categoryLabel: 'Developer & Data',
    metaTitle: 'Universal File Converter — Auto-Detect Image & Text Formats | ToolNest',
    metaDescription:
      'Auto-detect and batch-convert between PNG, JPG, WebP, BMP, baseline TIFF, TXT, HTML, Markdown, CSV, and JSON locally with ZIP export.',
    intro:
      'Convert across verified image and structured text/data pairs using signature-verified auto-detection and multi-file ZIP bundling.',
    steps: [
      'Upload one or more supported image or text files (formats are auto-detected via magic headers and syntax).',
      'Pick an available compatible target format for each queued file.',
      'Click Convert Files to inspect text or image output previews.',
      'Download files individually or save all outputs as a ZIP archive.',
    ],
    features: [
      'Binary magic-byte detection rejects spoofed extensions reliably.',
      'Only displays verified compatible output formats per file.',
      'Includes custom pure-TypeScript BMP and uncompressed RGBA TIFF codecs.',
      'Supports batch multi-file queues with ZIP export.',
    ],
    supportedFormats: 'PNG, JPG, WebP, BMP, Uncompressed TIFF, TXT, HTML, Markdown, CSV, JSON.',
    privacyExplanation:
      'Every codec, parser, and ZIP archiver executes locally inside your browser.',
    faqs: makeFaq(
      'Universal File Converter',
      'No. Format detection and conversions run 100% client-side.',
      'Supports images (PNG, JPG, WebP, BMP, baseline TIFF up to 25 MB) and text/data (TXT, HTML, MD, CSV, JSON up to 5 MB).',
      {
        q: 'Why can PNG not convert to CSV in Universal File Converter?',
        a: 'ToolNest displays only genuinely implemented compatible conversion pairs—raster images convert to image formats, and text/tabular formats convert across valid text targets.',
      },
    ),
    relatedPaths: ['/json-csv-converter', '/image-converter', '/markdown-to-html', '/heic-converter'],
  },

  '/percentage-calculator': {
    path: '/percentage-calculator',
    name: 'Percentage Calculator',
    categoryLabel: 'Calculators',
    metaTitle: 'Percentage Calculator Online — % Change, Share & Markup | ToolNest',
    metaDescription:
      'Calculate X% of Y, percentage share, percentage increase/decrease, and add/subtract percentages with exact formulas and validation.',
    intro:
      'Perform accurate percentage calculations for discounts, markups, grade shares, and growth rates with clear formula explanations and zero-division guards.',
    steps: [
      'Pick one of the four modes: X% of Y, X is what % of Y, % Change, or Add / Subtract %.',
      'Enter your numeric values cleanly.',
      'Click Calculate to view the exact rounded result and step-by-step equation.',
      'Copy the computed value to your clipboard or click Reset.',
    ],
    features: [
      'Four dedicated calculation modes in one clean interface.',
      'Displays exact underlying mathematical formula for verification.',
      'Strict numeric validation catches empty fields, NaN, and division by zero.',
      'One-click clipboard copy button.',
    ],
    supportedFormats: 'Finite numeric values including integers and decimals.',
    privacyExplanation:
      'Calculations execute instantaneously in browser JavaScript with zero tracking.',
    faqs: makeFaq(
      'Percentage Calculator',
      'No data or numbers entered are logged or sent to external servers.',
      'Accepts finite positive, zero, and negative decimal inputs where mathematically defined.',
      {
        q: 'How is percentage change computed when initial value is negative?',
        a: 'Percentage Change divides (Final − Initial) by |Initial| × 100 so growth from -50 to -25 accurately shows +50%.',
      },
    ),
    relatedPaths: ['/unit-converter', '/invoice-generator', '/json-csv-converter', '/document-statistics'],
  },

  '/unit-converter': {
    path: '/unit-converter',
    name: 'Unit Converter',
    categoryLabel: 'Calculators',
    metaTitle: 'Unit Converter — Length, Weight, Temp, Storage & Speed | ToolNest',
    metaDescription:
      'Convert metric/imperial length, weight, Celsius/Fahrenheit/Kelvin (with absolute-zero validation), SI/IEC storage units, and speed online.',
    intro:
      'Convert everyday measurements and engineering quantities reliably with instant unit swapping and physical boundary checks.',
    steps: [
      'Select a measurement category: Length, Weight, Temperature, Digital Storage, or Speed.',
      'Choose Source Unit and Target Unit (click Swap Units anytime to flip direction).',
      'Type your numeric value and click Convert.',
      'Copy the exact result or switch units smoothly.',
    ],
    features: [
      'Covers 5 essential engineering and everyday unit categories.',
      'Physical validation blocks negative lengths and temperatures below absolute zero (-273.15 °C / 0 K).',
      'Distinguishes decimal SI storage (MB/GB) and binary IEC units (MiB/GiB) clearly.',
      'Quick unit swap and clipboard copy controls.',
    ],
    supportedFormats: 'Length, Weight/Mass, Temperature, Storage (SI & IEC), and Speed.',
    privacyExplanation:
      'All unit conversion math runs offline inside browser JavaScript.',
    faqs: makeFaq(
      'Unit Converter',
      'No. All conversions happen locally in your browser.',
      'Supports standard metric, imperial, thermodynamic, and digital storage units.',
      {
        q: 'Does Digital Storage distinguish MB from MiB?',
        a: 'Yes. Base-10 SI units (KB/MB/GB) use powers of 1000 while binary IEC units (KiB/MiB/GiB) use powers of 1024.',
      },
    ),
    relatedPaths: ['/percentage-calculator', '/image-dpi-checker', '/image-resizer', '/json-csv-converter'],
  },
};

export interface InfoPageSeoEntry {
  path: string;
  metaTitle: string;
  metaDescription: string;
}

export const INFO_PAGE_SEO: Record<string, InfoPageSeoEntry> = {
  '/about': {
    path: '/about',
    metaTitle: 'About ToolNest — Client-Side Image, PDF & Document Studios | ToolNest',
    metaDescription:
      'Learn what ToolNest is, why it was built, which studio workflows are supported, and our commitment to transparent client-side usability and reliability.',
  },
  '/contact': {
    path: '/contact',
    metaTitle: 'Contact ToolNest — Support, Bug Reports & Enquiries | ToolNest',
    metaDescription:
      'How to reach ToolNest support, report tool bugs effectively, or inquire about business partnerships without uploading private files.',
  },
  '/privacy-policy': {
    path: '/privacy-policy',
    metaTitle: 'Privacy Policy — File Handling, Storage & Third-Party Disclosures | ToolNest',
    metaDescription:
      'Read how ToolNest processes files locally in your browser, which external model and OCR language downloads occur, and how browser storage and consent work.',
  },
  '/terms': {
    path: '/terms',
    metaTitle: 'Terms and Conditions — Usage Rules & Disclaimers | ToolNest',
    metaDescription:
      'Review ToolNest acceptable use rules, file backup recommendations, accuracy disclaimers, processing limits, and liability terms.',
  },
  '/cookie-policy': {
    path: '/cookie-policy',
    metaTitle: 'Cookie Policy — Essential Storage, Consent & Preferences | ToolNest',
    metaDescription:
      'Understand which cookies and local storage keys ToolNest actually uses, why analytics and ad scripts are blocked by default, and how to update consent preferences.',
  },
  '/pro': {
    path: '/pro',
    metaTitle: 'ToolNest Free vs Pro Plans (Planned Architecture) | ToolNest',
    metaDescription:
      'Compare ToolNest Free client-side tools with the planned ToolNest Pro tier architecture covering batch workflows, expanded limits, and an ad-free workspace.',
  },
};

export const TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  ...IMAGE_TOOL_SEO_DATA,
  ...PDF_TOOL_SEO_DATA,
  ...DOC_TOOL_SEO_DATA,
  ...OTHER_TOOL_SEO_DATA,
};
