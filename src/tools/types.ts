import type { ComponentType } from 'react';

export type ToolCategory =
  | 'Image Studio'
  | 'PDF Studio'
  | 'Document Studio'
  | 'Developer & Data'
  | 'Calculators';

export const CATEGORY_ORDER: ToolCategory[] = [
  'Image Studio',
  'PDF Studio',
  'Document Studio',
  'Developer & Data',
  'Calculators',
];

export interface StudioComponentProps {
  activeOpId?: string;
  onSelectOp?: (opId: string) => void;
}

export interface StudioOperationMeta {
  id: string;
  studioId: 'image-studio' | 'pdf-studio' | 'document-studio';
  group: string;
  name: string;
  shortDescription: string;
  keywords: string[];
  badge: string;
  supportedFormats?: string;
  privacyNote?: string;
}

export interface ToolDefinition {
  id: string;
  name: string;
  shortDescription: string;
  category: ToolCategory;
  keywords: string[];
  badge: string;
  component: ComponentType<StudioComponentProps>;
  operationCount?: number;
  operations?: StudioOperationMeta[];
  supportedFormats?: string;
  instructions?: string[];
  privacyNote?: string;
  isNew?: boolean;
}
