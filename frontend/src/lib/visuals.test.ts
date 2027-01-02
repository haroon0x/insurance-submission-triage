import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import { authorityPathModel, exposureSegments } from './visuals';

function submission(id: string) {
  const found = SUBMISSIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Missing demo submission ${id}`);
  return found;
}

describe('authority path visual model', () => {
  it('shows the appetite exception override for TAR-2026-0125', () => {
    const path = authorityPathModel(submission('TAR-2026-0125'));
    expect(path.nodes.map((node) => node.value)).toEqual([
      '$5.9M',
      'Underwriter',
      'Florida exception',
      'Chief Underwriting Officer',
    ]);
    expect(path.nodes.map((node) => node.tone)).toEqual([
      'neutral',
      'neutral',
      'danger',
      'result',
    ]);
    expect(path.nodes[1].detail).toBe('Up to $10M');
    expect(path.nodes[2].detail).toBe('Outside accepted states');
    expect(path.nodes[3].detail).toBe('Always referred');
    expect(path.note).toContain('always referred to the Chief Underwriting Officer');
  });

  it('shows value-based Underwriter authority for TAR-2026-0124', () => {
    const path = authorityPathModel(submission('TAR-2026-0124'));
    expect(path.nodes.map((node) => node.value)).toEqual([
      '$6.8M',
      'Underwriter',
      'Within guide',
      'Underwriter',
    ]);
    expect(path.nodes[2].tone).toBe('success');
    expect(path.nodes[2].detail).toBe('Industry, building, and state');
    expect(path.nodes[3].detail).toBe('Follows insured value');
    expect(path.note).toBe('No appetite exception. Required authority follows the insured value tier.');
  });
});

describe('exposure segments', () => {
  it('splits Sable exposure into building, contents, and business income', () => {
    const location = submission('TAR-2026-0125').overview.locations[0];
    const segments = exposureSegments(location.values);
    expect(segments.map((item) => item.label)).toEqual([
      'Building',
      'Contents',
      'Business income',
    ]);
    expect(segments.map((item) => item.percent)).toEqual([61, 28, 11]);
    expect(segments.reduce((sum, item) => sum + item.share, 0)).toBeCloseTo(100, 5);
  });

  it('splits Halstead exposure with rounded percentages', () => {
    const location = submission('TAR-2026-0124').overview.locations[0];
    const segments = exposureSegments(location.values);
    expect(segments.map((item) => item.percent)).toEqual([50, 32, 18]);
  });
});
