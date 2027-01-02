import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import {
  REPORT_BLOCK_TYPES,
  isReportBlockType,
  reportBlockAnchor,
  reportBlockLabel,
  reportBlockNavLabel,
  reportBlockSummary,
} from './report';

describe('report block metadata', () => {
  it('maps every block type to a label, navigation label, and unique anchor', () => {
    expect(REPORT_BLOCK_TYPES).toHaveLength(6);
    const anchors = REPORT_BLOCK_TYPES.map((type) => reportBlockAnchor(type));
    expect(new Set(anchors).size).toBe(REPORT_BLOCK_TYPES.length);
    for (const type of REPORT_BLOCK_TYPES) {
      expect(reportBlockLabel(type).length).toBeGreaterThan(0);
      expect(reportBlockNavLabel(type).length).toBeGreaterThan(0);
      expect(reportBlockAnchor(type)).toMatch(/^[a-z-]+$/);
    }
  });

  it('recognizes only the six allowed block types', () => {
    for (const type of REPORT_BLOCK_TYPES) {
      expect(isReportBlockType(type)).toBe(true);
    }
    expect(isReportBlockType('recommendation')).toBe(false);
    expect(isReportBlockType('decision')).toBe(false);
    expect(isReportBlockType('raw_html')).toBe(false);
  });

  it('summarizes the blocks chosen for each demo report in order', () => {
    const halstead = SUBMISSIONS.find((item) => item.id === 'TAR-2026-0124');
    const wren = SUBMISSIONS.find((item) => item.id === 'TAR-2026-0122');
    expect(halstead).toBeDefined();
    expect(wren).toBeDefined();
    expect(reportBlockSummary(halstead!.report.blocks)).toContain('Summary');
    expect(reportBlockSummary(halstead!.report.blocks)).toContain('Business context');
    expect(reportBlockSummary(wren!.report.blocks)).toContain('Form versus schedule');
  });
});
