import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import { buildClarificationDraft } from './clarification';

function byId(id: string): Submission {
  const submission = SUBMISSIONS.find((item) => item.id === id);
  if (!submission) throw new Error(`Missing demo submission ${id}`);
  return submission;
}

const sycamore = byId('TAR-2026-0123');
const wren = byId('TAR-2026-0122');
const marlowe = byId('TAR-2026-0118');
const oakhaven = byId('TAR-2026-0121');

describe('buildClarificationDraft', () => {
  it('returns null when a file has no open broker items', () => {
    expect(buildClarificationDraft(byId('TAR-2026-0124'))).toBeNull();
    expect(buildClarificationDraft(byId('TAR-2026-0125'))).toBeNull();
    expect(buildClarificationDraft(byId('TAR-2026-0120'))).toBeNull();
    expect(buildClarificationDraft(byId('TAR-2026-0119'))).toBeNull();
  });

  it('turns a missing building detail into a ready-to-copy broker email', () => {
    const draft = buildClarificationDraft(sycamore);
    expect(draft).not.toBeNull();
    if (!draft) return;

    expect(draft.to).toBe(sycamore.broker.email);
    expect(draft.toName).toBe(sycamore.broker.name);
    expect(draft.subject).toBe(
      'Tarnfield review: Sycamore & Salt Provisions (TAR-2026-0123), information needed',
    );
    expect(draft.items).toHaveLength(1);
    expect(draft.items[0]).toMatchObject({
      id: 'sycamore-building-details',
      label: 'Building details missing for Location 2',
      request: sycamore.missingItems[0]?.brokerQuestion,
      origin: 'missing',
    });

    expect(draft.body).toContain('Hi Darnell,');
    expect(draft.body).toContain('Sycamore & Salt Provisions (TAR-2026-0123)');
    expect(draft.body).toContain('1. For Location 2 (1187 Russell Cave Road');
    expect(draft.body).toContain('Kind regards,\nTarnfield Commercial Insurance\nUnderwriting Operations');
  });

  it('maps missing, stale, and conflicting items to their own origins and questions', () => {
    const oakhavenDraft = buildClarificationDraft(oakhaven);
    expect(oakhavenDraft?.items).toHaveLength(1);
    expect(oakhavenDraft?.items[0]?.origin).toBe('missing');
    expect(oakhavenDraft?.items[0]?.request).toBe(oakhaven.missingItems[0]?.brokerQuestion);

    const marloweDraft = buildClarificationDraft(marlowe);
    expect(marloweDraft?.items).toHaveLength(1);
    expect(marloweDraft?.items[0]?.origin).toBe('stale');
    expect(marloweDraft?.items[0]?.label).toContain('138 days old');
    expect(marloweDraft?.body).toContain('1. The claims history we received was issued on August 14, 2026');

    const wrenDraft = buildClarificationDraft(wren);
    expect(wrenDraft?.items).toHaveLength(1);
    expect(wrenDraft?.items[0]).toMatchObject({
      id: 'wren-conflict-tiv',
      label: 'Total insured value',
      request: wren.conflicts[0]?.brokerQuestion,
      origin: 'conflict',
    });
    expect(wrenDraft?.body).toContain('Hi Tessa,');
    expect(wrenDraft?.body).toContain('1. Please confirm the correct insured values for Location 2');
  });

  it('numbers multiple requests in order, with gaps first and conflicts second', () => {
    const combined: Submission = {
      ...wren,
      missingItems: sycamore.missingItems,
      conflicts: wren.conflicts,
    };
    const draft = buildClarificationDraft(combined);
    expect(draft).not.toBeNull();
    if (!draft) return;

    expect(draft.items.map((item) => item.origin)).toEqual(['missing', 'conflict']);
    expect(draft.items.map((item) => item.id)).toEqual(['sycamore-building-details', 'wren-conflict-tiv']);
    expect(draft.body).toContain(`1. ${sycamore.missingItems[0]?.brokerQuestion}`);
    expect(draft.body).toContain(`2. ${wren.conflicts[0]?.brokerQuestion}`);
    expect(draft.body.indexOf('1. For Location 2')).toBeLessThan(draft.body.indexOf('2. Please confirm the correct insured values'));
    expect(draft.body.match(/^[0-9]+\. /gm)).toHaveLength(2);
  });
});
