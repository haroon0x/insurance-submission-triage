import type { LocationRecord, Submission } from '../data/types';

export const ASK_MAX_QUESTION_CHARS = 500;
export const ASK_MAX_HISTORY_TURNS = 4;

export const ASK_CITATION_LABELS = [
  'Overview',
  'Documents',
  'Review checks',
  'Flags',
  'Appetite',
  'Research',
  'Report',
  'Authority path',
  'Exposure',
] as const;

export type AskCitation = (typeof ASK_CITATION_LABELS)[number];

export type AskVisual =
  | { type: 'authority_path' }
  | { type: 'exposure_bar'; locationId: string };

export interface AskHistoryTurn {
  question: string;
  answer: string;
}

const CITATIONS_BY_KEY = new Map<string, AskCitation>(
  ASK_CITATION_LABELS.map((label) => [label.toLowerCase(), label]),
);

export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Maps a model citation to the allowlisted section label, or null when unknown. */
export function canonicalCitation(raw: string): AskCitation | null {
  return CITATIONS_BY_KEY.get(collapseWhitespace(raw).toLowerCase()) ?? null;
}

/** Suggested empty-state questions. Exposure is offered only when the file has a location. */
export function askSuggestions(submission: Submission): string[] {
  const suggestions = ['Show the authority path'];
  const first = submission.overview.locations[0];
  if (first) {
    const label = collapseWhitespace(first.label) || 'Location 1';
    suggestions.push(`Show exposure for ${label}`);
  }
  suggestions.push('What is missing on this file?');
  return suggestions;
}

export type ResolvedAskVisual =
  | { type: 'authority_path' }
  | { type: 'exposure_bar'; location: LocationRecord };

/**
 * Checks a model-chosen visual against the current file before rendering.
 * Unknown types, missing location ids, and zero-total locations render nothing.
 */
export function resolveAskVisual(
  visual: AskVisual | null,
  submission: Submission,
): ResolvedAskVisual | null {
  if (!visual) return null;
  if (visual.type === 'authority_path') return { type: 'authority_path' };
  if (visual.type === 'exposure_bar') {
    const location = submission.overview.locations.find(
      (item) => item.id === visual.locationId,
    );
    if (!location || location.values.total <= 0) return null;
    return { type: 'exposure_bar', location };
  }
  return null;
}
