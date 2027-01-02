import { describe, expect, it } from 'vitest';
import { formatDate, formatMonthYear } from './format';

describe('calendar date formatting in the desk timezone', () => {
  it('keeps date-only strings on the same calendar day', () => {
    expect(formatDate('2026-12-12')).toBe('Dec 12, 2026');
    expect(formatDate('2026-12-09')).toBe('Dec 9, 2026');
    expect(formatMonthYear('2021-12-01')).toBe('Dec 2021');
    expect(formatMonthYear('2026-11-30')).toBe('Nov 2026');
  });

  it('formats timestamps with an offset in Central Time', () => {
    expect(formatDate('2026-12-12T09:00:00-06:00')).toBe('Dec 12, 2026');
    expect(formatDate('2026-12-13T01:00:00Z')).toBe('Dec 12, 2026');
  });
});
