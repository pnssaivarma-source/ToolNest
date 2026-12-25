import { lazyWithPreload, type PreloadableComponent } from '../utils/lazyWithPreload';
import {
  ALL_STUDIO_OPS,
  DOCUMENT_STUDIO_OPS,
  IMAGE_STUDIO_OPS,
  PDF_STUDIO_OPS,
} from './studioOperations';
import type { StudioComponentProps, StudioOperationMeta, ToolDefinition } from './types';

const JsonCsvConverter = lazyWithPreload(() =>
  import('./json-csv/JsonCsvConverter').then((m) => ({ default: m.JsonCsvConverter })),
);
const PercentageCalculator = lazyWithPreload(() =>
  import('./percentage-calculator/PercentageCalculator').then((m) => ({
    default: m.PercentageCalculator,
  })),
);
const UnitConverter = lazyWithPreload(() =>
  import('./unit-converter/UnitConverter').then((m) => ({ default: m.UnitConverter })),
);

const ImageStudio = lazyWithPreload(() =>
  import('./image-studio/ImageStudio').then((m) => ({ default: m.ImageStudio })),
);
const PdfStudio = lazyWithPreload(() =>
  import('./pdf-studio/PdfStudio').then((m) => ({ default: m.PdfStudio })),
);
const DocumentStudio = lazyWithPreload(() =>
  import('./document-studio/DocumentStudio').then((m) => ({ default: m.DocumentStudio })),
);
const UniversalConverter = lazyWithPreload(() =>
  import('./universal-converter/UniversalConverter').then((m) => ({
    default: m.UniversalConverter,
  })),
);

export const PUBLISHED_TOOLS: ToolDefinition[] = [
  {
    id: 'image-studio',
    name: 'Image Studio',
    shortDescription:
      'Complete image workspace for conversion, compression, resizing, cropping, background removal, watermarking, EXIF/DPI tools, HEIC conversion, color palettes, and contact sheets.',
    category: 'Image Studio',
    keywords: [
      'image', 'studio', 'photo', 'png', 'jpg', 'webp', 'heic', 'compress',
      'resize', 'crop', 'background', 'watermark', 'metadata', 'exif', 'dpi',
      'palette', 'contact sheet',
    ],
    badge: `${IMAGE_STUDIO_OPS.length} ops`,
    operationCount: IMAGE_STUDIO_OPS.length,
    operations: IMAGE_STUDIO_OPS,
    component: ImageStudio,
  },
  {
    id: 'pdf-studio',
    name: 'PDF Studio',
    shortDescription:
      'Unified PDF workspace supporting merge, split, compress, image/Word conversions, page organization, watermarks, page numbers, OCR, signatures, redaction, booklets, forms, and AES-256 protection.',
    category: 'PDF Studio',
    keywords: [
      'pdf', 'studio', 'merge', 'split', 'compress', 'word', 'docx', 'ocr',
      'organize', 'rotate', 'watermark', 'page numbers', 'protect', 'unlock',
      'signature', 'metadata', 'redact', 'booklet', 'form',
    ],
    badge: `${PDF_STUDIO_OPS.length} ops`,
    operationCount: PDF_STUDIO_OPS.length,
    operations: PDF_STUDIO_OPS,
    component: PdfStudio,
  },
  {
    id: 'document-studio',
    name: 'Document Studio',
    shortDescription:
      'Dedicated document workspace for resumes, invoices, certificates, meeting minutes, document comparison, readability statistics, and Markdown publishing.',
    category: 'Document Studio',
    keywords: [
      'document', 'resume', 'cv', 'invoice', 'certificate', 'comparison', 'diff',
      'meeting minutes', 'statistics', 'word count', 'markdown', 'html',
    ],
    badge: `${DOCUMENT_STUDIO_OPS.length} ops`,
    operationCount: DOCUMENT_STUDIO_OPS.length,
    operations: DOCUMENT_STUDIO_OPS,
    component: DocumentStudio,
  },
  {
    id: 'json-csv-converter',
    name: 'JSON & CSV Converter',
    shortDescription:
      'Format or minify JSON and convert accurately between JSON and RFC-4180 CSV with file download.',
    category: 'Developer & Data',
    keywords: ['json', 'csv', 'format', 'validate', 'minify', 'converter', 'data'],
    badge: 'Data',
    component: JsonCsvConverter,
    supportedFormats: 'JSON (.json) and RFC-4180 CSV (.csv)',
    instructions: [
      'Paste text or upload a .json / .csv file (max 5 MB).',
      'Choose Format JSON, JSON -> CSV, or CSV -> JSON and click Convert.',
    ],
  },
  {
    id: 'universal-file-converter',
    name: 'Universal File Converter',
    shortDescription:
      'Auto-detect and batch-convert between PNG, JPG, WebP, BMP, baseline TIFF, TXT, HTML, Markdown, CSV, and JSON.',
    category: 'Developer & Data',
    keywords: [
      'universal', 'converter', 'bmp', 'tiff', 'markdown', 'html', 'txt',
      'csv', 'json', 'batch', 'zip',
    ],
    badge: 'Multi',
    component: UniversalConverter,
    supportedFormats: 'PNG, JPG, WebP, BMP, Uncompressed TIFF, TXT, HTML, Markdown, CSV, JSON',
    instructions: [
      'Upload one or more supported files — formats are auto-detected from file signatures and syntax.',
      'Choose a supported target format for each queued file from the verified conversion pairs and convert.',
    ],
  },
  {
    id: 'percentage-calculator',
    name: 'Percentage Calculator',
    shortDescription:
      'Calculate X% of Y, percentage share, percentage change, and percentage increase or decrease.',
    category: 'Calculators',
    keywords: ['percent', 'percentage', 'discount', 'change', 'markup', 'ratio', 'math'],
    badge: 'Math',
    component: PercentageCalculator,
    supportedFormats: 'Numeric values',
    instructions: [
      'Select a percentage calculation mode from the tabs.',
      'Enter your numbers and click Calculate to view the exact result and formula.',
    ],
  },
  {
    id: 'unit-converter',
    name: 'Unit Converter',
    shortDescription:
      'Convert length, weight, temperature (with absolute-zero validation), storage, and speed accurately.',
    category: 'Calculators',
    keywords: ['unit', 'length', 'weight', 'mass', 'temperature', 'celsius', 'fahrenheit', 'storage', 'speed'],
    badge: 'Units',
    component: UnitConverter,
    supportedFormats: 'Length, Weight, Temperature, Storage, and Speed',
    instructions: [
      'Choose a measurement category and source/target units.',
      'Enter a value and click Convert (or Swap Units to reverse direction).',
    ],
  },
];

export const TOOL_COUNTS = {
  workspaces: PUBLISHED_TOOLS.length,
  imageStudio:
    PUBLISHED_TOOLS.find((t) => t.id === 'image-studio')?.operations?.length ?? IMAGE_STUDIO_OPS.length,
  pdfStudio:
    PUBLISHED_TOOLS.find((t) => t.id === 'pdf-studio')?.operations?.length ?? PDF_STUDIO_OPS.length,
  documentStudio:
    PUBLISHED_TOOLS.find((t) => t.id === 'document-studio')?.operations?.length ?? DOCUMENT_STUDIO_OPS.length,
  developerData: PUBLISHED_TOOLS.filter((t) => t.category === 'Developer & Data').length,
  calculators: PUBLISHED_TOOLS.filter((t) => t.category === 'Calculators').length,
  totalTools: PUBLISHED_TOOLS.reduce(
    (sum, tool) => sum + (tool.operations && tool.operations.length > 0 ? tool.operations.length : 1),
    0,
  ),
};

export interface SearchHit {
  id: string;
  kind: 'workspace' | 'operation';
  toolId: string;
  opId?: string;
  title: string;
  description: string;
  categoryLabel: string;
  badge: string;
  score: number;
}

const STUDIO_NAMES: Record<StudioOperationMeta['studioId'], string> = {
  'image-studio': 'Image Studio',
  'pdf-studio': 'PDF Studio',
  'document-studio': 'Document Studio',
};

function scoreSearchText(queryTokens: string[], name: string, haystack: string): number {
  const lowerName = name.toLowerCase();
  const fullPhrase = queryTokens.join(' ');
  const allMatch = queryTokens.every((t) => haystack.includes(t));
  if (!allMatch) return 0;

  let score = 10;
  if (lowerName === fullPhrase) score += 100;
  else if (lowerName.includes(fullPhrase)) score += 60;
  else if (queryTokens.every((t) => lowerName.includes(t))) score += 45;
  return score;
}

export function searchPlatformItems(
  query: string,
  category: string,
): SearchHit[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [];
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const op of ALL_STUDIO_OPS) {
    const studioName = STUDIO_NAMES[op.studioId];
    if (category !== 'All' && category !== studioName) continue;
    const haystack = [op.name, op.shortDescription, op.group, studioName, ...op.keywords]
      .join(' ')
      .toLowerCase();
    const score = scoreSearchText(tokens, op.name, haystack);
    if (score > 0) {
      hits.push({
        id: `${op.studioId}:${op.id}`,
        kind: 'operation',
        toolId: op.studioId,
        opId: op.id,
        title: op.name,
        description: op.shortDescription,
        categoryLabel: `${studioName} • ${op.group}`,
        badge: op.badge,
        score,
      });
    }
  }

  // Standalone non-studio tools
  for (const tool of PUBLISHED_TOOLS) {
    if (tool.operations && tool.operations.length > 0) continue;
    if (category !== 'All' && category !== tool.category) continue;
    const haystack = [tool.name, tool.shortDescription, tool.category, ...tool.keywords]
      .join(' ')
      .toLowerCase();
    const score = scoreSearchText(tokens, tool.name, haystack);
    if (score > 0) {
      hits.push({
        id: tool.id,
        kind: 'workspace',
        toolId: tool.id,
        title: tool.name,
        description: tool.shortDescription,
        categoryLabel: tool.category,
        badge: tool.badge,
        score,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function findToolById(id: string | null): ToolDefinition | undefined {
  if (!id) return undefined;
  return PUBLISHED_TOOLS.find((tool) => tool.id === id);
}

export async function preloadToolComponent(toolId: string | null): Promise<void> {
  const tool = findToolById(toolId);
  const comp = tool?.component as PreloadableComponent<StudioComponentProps> | undefined;
  if (comp && typeof comp.preload === 'function') {
    await comp.preload();
  }
}

export function filterTools(
  tools: ToolDefinition[],
  query: string,
  category: string,
): ToolDefinition[] {
  const normalizedQuery = query.trim().toLowerCase();

  return tools.filter((tool) => {
    const matchesCategory = category === 'All' || tool.category === category;
    if (!matchesCategory) {
      return false;
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const opText = (tool.operations ?? [])
      .map((o) => `${o.name} ${o.shortDescription} ${o.keywords.join(' ')}`)
      .join(' ');

    const haystack = [tool.name, tool.shortDescription, tool.category, ...tool.keywords, opText]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}
