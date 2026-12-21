import type { Timestamp } from 'firebase/firestore';

export type ToolCategory = 'PDF' | 'Images' | 'Documents' | 'Data' | 'Utilities';

export type ToolIconName =
  | 'FileImage'
  | 'Image'
  | 'FileText'
  | 'FileType2'
  | 'Minimize2'
  | 'Eraser'
  | 'RefreshCw'
  | 'Layers'
  | 'Braces'
  | 'Table2'
  | 'Code2'
  | 'FilePlus2'
  | 'ExternalLink'
  | 'Scissors'
  | 'Wrench';

export type ToolEngine =
  | 'pdf-to-jpg'
  | 'jpg-to-pdf'
  | 'pdf-to-word'
  | 'word-to-pdf'
  | 'image-compressor'
  | 'background-remover'
  | 'image-converter'
  | 'pdf-merge-split'
  | 'csv-to-json'
  | 'json-formatter'
  | 'text-to-pdf'
  | 'markdown-to-html'
  | 'external-link';

export const TOOL_CATEGORIES: ToolCategory[] = ['PDF', 'Images', 'Documents', 'Data', 'Utilities'];

export const TOOL_ICONS: ToolIconName[] = [
  'FileImage',
  'Image',
  'FileText',
  'FileType2',
  'Minimize2',
  'Eraser',
  'RefreshCw',
  'Layers',
  'Braces',
  'Table2',
  'Code2',
  'FilePlus2',
  'ExternalLink',
  'Scissors',
  'Wrench',
];

export const TOOL_ENGINES: { value: ToolEngine; label: string; summary: string }[] = [
  { value: 'pdf-to-jpg', label: 'PDF to JPG / PNG', summary: 'Render PDF pages to high-resolution images with ZIP export.' },
  { value: 'jpg-to-pdf', label: 'Images to PDF', summary: 'Combine JPG, PNG, or WebP images into a multi-page PDF.' },
  { value: 'pdf-to-word', label: 'PDF to Word (.docx)', summary: 'Extract PDF text into an editable Word document.' },
  { value: 'word-to-pdf', label: 'Word (.docx) to PDF', summary: 'Convert Word documents into clean paginated PDF files.' },
  { value: 'image-compressor', label: 'Image Compressor', summary: 'Batch compress images with quality, resize, and format controls.' },
  { value: 'background-remover', label: 'Background Remover', summary: 'Remove solid or studio backgrounds with edge feathering and brush touch-up.' },
  { value: 'image-converter', label: 'Image Format Converter', summary: 'Batch convert between PNG, JPG, and WebP formats.' },
  { value: 'pdf-merge-split', label: 'PDF Merge & Split', summary: 'Combine multiple PDFs or extract custom page ranges.' },
  { value: 'csv-to-json', label: 'CSV to JSON', summary: 'Convert CSV spreadsheets into structured JSON arrays.' },
  { value: 'json-formatter', label: 'JSON Formatter', summary: 'Validate, pretty-print, or minify JSON payloads.' },
  { value: 'text-to-pdf', label: 'Text to PDF', summary: 'Turn plain notes or text into a downloadable PDF document.' },
  { value: 'markdown-to-html', label: 'Markdown to HTML', summary: 'Preview and export clean HTML from Markdown.' },
  { value: 'external-link', label: 'External Resource', summary: 'Link out to an approved HTTPS web tool.' },
];

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const TOOL_LIMITS = {
  titleMin: 1,
  titleMax: 80,
  slugMin: 1,
  slugMax: 80,
  slugPattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  shortDescriptionMin: 1,
  shortDescriptionMax: 180,
  longDescriptionMax: 1200,
  inputFormatMin: 1,
  inputFormatMax: 40,
  outputFormatMin: 1,
  outputFormatMax: 40,
  targetFormatMax: 20,
  qualityMin: 10,
  qualityMax: 100,
  externalUrlMax: 500,
  orderMin: 0,
  orderMax: 10000,
  emailMin: 3,
  emailMax: 200,
  noteMax: 200,
};

export interface ToolItem {
  id: string;
  title: string;
  slug: string;
  category: ToolCategory;
  shortDescription: string;
  longDescription: string;
  inputFormat: string;
  outputFormat: string;
  icon: ToolIconName;
  engine: ToolEngine;
  targetFormat: string;
  defaultQuality: number;
  externalUrl: string;
  published: boolean;
  featured: boolean;
  order: number;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  isBuiltin?: boolean;
}

export interface ToolFormInput {
  title: string;
  slug: string;
  category: ToolCategory;
  shortDescription: string;
  longDescription: string;
  inputFormat: string;
  outputFormat: string;
  icon: ToolIconName;
  engine: ToolEngine;
  targetFormat: string;
  defaultQuality: number;
  externalUrl: string;
  published: boolean;
  featured: boolean;
  order: number;
}

export interface AdminMember {
  uid: string;
  email: string;
  note: string;
  addedBy: string;
  createdAt?: Timestamp | null;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, TOOL_LIMITS.slugMax);
}

export function validateToolInput(input: ToolFormInput): string | null {
  const title = input.title.trim();
  if (title.length < TOOL_LIMITS.titleMin || title.length > TOOL_LIMITS.titleMax) {
    return `Title must be between 1 and ${TOOL_LIMITS.titleMax} characters.`;
  }
  const slug = input.slug.trim();
  if (
    slug.length < TOOL_LIMITS.slugMin ||
    slug.length > TOOL_LIMITS.slugMax ||
    !TOOL_LIMITS.slugPattern.test(slug)
  ) {
    return 'Slug must use lowercase letters, numbers, and single hyphens only.';
  }
  if (!TOOL_CATEGORIES.includes(input.category)) {
    return 'Select a valid category.';
  }
  const shortDesc = input.shortDescription.trim();
  if (
    shortDesc.length < TOOL_LIMITS.shortDescriptionMin ||
    shortDesc.length > TOOL_LIMITS.shortDescriptionMax
  ) {
    return `Short description must be 1 to ${TOOL_LIMITS.shortDescriptionMax} characters.`;
  }
  if (input.longDescription.trim().length > TOOL_LIMITS.longDescriptionMax) {
    return `Detailed description must be under ${TOOL_LIMITS.longDescriptionMax} characters.`;
  }
  if (input.inputFormat.trim().length < 1 || input.inputFormat.trim().length > TOOL_LIMITS.inputFormatMax) {
    return `Input format must be 1 to ${TOOL_LIMITS.inputFormatMax} characters.`;
  }
  if (input.outputFormat.trim().length < 1 || input.outputFormat.trim().length > TOOL_LIMITS.outputFormatMax) {
    return `Output format must be 1 to ${TOOL_LIMITS.outputFormatMax} characters.`;
  }
  if (input.externalUrl.trim()) {
    if (input.externalUrl.trim().length > TOOL_LIMITS.externalUrlMax) {
      return `External URL must be under ${TOOL_LIMITS.externalUrlMax} characters.`;
    }
    if (!input.externalUrl.trim().startsWith('https://')) {
      return 'External URL must begin with https://';
    }
  }
  if (input.engine === 'external-link' && !input.externalUrl.trim()) {
    return 'Provide an HTTPS URL for external resource tools.';
  }
  if (Number.isNaN(input.defaultQuality) || input.defaultQuality < 10 || input.defaultQuality > 100) {
    return 'Default quality must be between 10 and 100.';
  }
  if (Number.isNaN(input.order) || input.order < 0 || input.order > 10000) {
    return 'Sort order must be between 0 and 10000.';
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}
