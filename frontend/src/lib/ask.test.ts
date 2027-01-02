import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import { askSuggestions, canonicalCitation, resolveAskVisual, type AskVisual } from './ask';

function submission(id: string): Submission {
  const found = SUBMISSIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Missing demo submission ${id}`);
  return found;
}

describe('ask suggestions', () => {
  it('offers authority path, first location exposure, and missing items', () => {
    expect(askSuggestions(submission('TAR-2026-0125'))).toEqual([
      'Show the authority path',
      'Show exposure for Location 1',
      'What is missing on this file?',
    ]);
  });

  it('omits exposure when a file has no locations', () => {
    const sable = submission('TAR-2026-0125');
    const withoutLocations: Submission = {
      ...sable,
      overview: { ...sable.overview, locations: [] },
    };
    expect(askSuggestions(withoutLocations)).toEqual([
      'Show the authority path',
      'What is missing on this file?',
    ]);
  });

  it('uses the first location label', () => {
    const sable = submission('TAR-2026-0125');
    const first = sable.overview.locations[0];
    const renamed: Submission = {
      ...sable,
      overview: {
        ...sable.overview,
        locations: [{ ...first, label: 'Tampa warehouse' }],
      },
    };
    expect(askSuggestions(renamed)[1]).toBe('Show exposure for Tampa warehouse');
  });
});

describe('ask citations', () => {
  it('maps known labels case-insensitively and trims whitespace', () => {
    expect(canonicalCitation('review   checks')).toBe('Review checks');
    expect(canonicalCitation(' AUTHORITY PATH ')).toBe('Authority path');
    expect(canonicalCitation('Exposure')).toBe('Exposure');
  });

  it('drops labels outside the allowlist', () => {
    expect(canonicalCitation('Weather')).toBeNull();
    expect(canonicalCitation('')).toBeNull();
  });
});

describe('ask visual resolution', () => {
  const sable = submission('TAR-2026-0125');

  it('accepts the authority path for any file', () => {
    expect(resolveAskVisual({ type: 'authority_path' }, sable)).toEqual({
      type: 'authority_path',
    });
  });

  it('resolves an exposure bar only for a known location', () => {
    const resolved = resolveAskVisual(
      { type: 'exposure_bar', locationId: 'sable-loc-1' },
      sable,
    );
    expect(resolved?.type).toBe('exposure_bar');
    if (resolved?.type === 'exposure_bar') {
      expect(resolved.location.label).toBe('Location 1');
      expect(resolved.location.address).toBe('3902 West Kennedy Boulevard');
    }
    expect(
      resolveAskVisual({ type: 'exposure_bar', locationId: 'unknown-loc' }, sable),
    ).toBeNull();
  });

  it('drops exposure for a location with no total value', () => {
    const first = sable.overview.locations[0];
    const emptyLocation = {
      ...first,
      values: { building: 0, contents: 0, businessIncome: 0, total: 0 },
    };
    const zeroFile: Submission = {
      ...sable,
      overview: { ...sable.overview, locations: [emptyLocation] },
    };
    expect(
      resolveAskVisual({ type: 'exposure_bar', locationId: first.id }, zeroFile),
    ).toBeNull();
  });

  it('renders nothing for null or unknown visual types', () => {
    expect(resolveAskVisual(null, sable)).toBeNull();
    expect(resolveAskVisual({ type: 'pie_chart' } as unknown as AskVisual, sable)).toBeNull();
  });
});
