import type { ReportBlock, ReportBlockType } from '../data/types';

export const REPORT_BLOCK_TYPES: readonly ReportBlockType[] = [
  'summary',
  'extracted_facts',
  'business_context',
  'appetite',
  'conflicts',
  'open_items',
];

interface BlockMeta {
  label: string;
  navLabel: string;
  anchor: string;
}

const BLOCK_META: Record<ReportBlockType, BlockMeta> = {
  summary: { label: 'Summary', navLabel: 'Report', anchor: 'report' },
  extracted_facts: { label: 'Extracted overview', navLabel: 'Overview', anchor: 'overview' },
  business_context: { label: 'Business context', navLabel: 'Business context', anchor: 'business-context' },
  appetite: { label: 'Appetite check', navLabel: 'Appetite', anchor: 'appetite' },
  conflicts: { label: 'Form versus schedule', navLabel: 'Conflicts', anchor: 'conflicts' },
  open_items: { label: 'Open items', navLabel: 'Open items', anchor: 'open-items' },
};

export function isReportBlockType(value: string): value is ReportBlockType {
  return value in BLOCK_META;
}

export function reportBlockMeta(type: ReportBlockType): BlockMeta {
  return BLOCK_META[type];
}

export function reportBlockLabel(type: ReportBlockType): string {
  return BLOCK_META[type].label;
}

export function reportBlockNavLabel(type: ReportBlockType): string {
  return BLOCK_META[type].navLabel;
}

export function reportBlockAnchor(type: ReportBlockType): string {
  return BLOCK_META[type].anchor;
}

/** Comma-separated labels for the blocks the agent chose to include, used in the audit entry. */
export function reportBlockSummary(blocks: ReportBlock[]): string {
  return blocks.map((block) => BLOCK_META[block.type].label).join(', ');
}
