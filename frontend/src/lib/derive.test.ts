import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { DecisionRecord, Submission } from '../data/types';
import { USERS } from './authority';
import {
  STATUS_LABEL,
  STATUS_ORDER,
  buildFullAudit,
  decisionAuditEntry,
  getEffectiveStatus,
  isOpenSubmission,
} from './derive';

function byId(id: string): Submission {
  const submission = SUBMISSIONS.find((item) => item.id === id);
  if (!submission) throw new Error(`Missing demo submission ${id}`);
  return submission;
}

function record(overrides: Partial<DecisionRecord> = {}): DecisionRecord {
  return {
    id: 'TAR-2026-0124-D1-2026-12-30T17:41:00.000Z',
    submissionId: 'TAR-2026-0124',
    version: 1,
    decision: 'quote',
    reason: 'Clean five-year loss record and complete building details.',
    at: '2026-12-30T17:41:00.000Z',
    actorId: 'underwriter',
    actorName: USERS.underwriter.name,
    actorTitle: USERS.underwriter.title,
    valueAuthority: 'underwriter',
    requiredAuthority: 'underwriter',
    authorityCheck: 'Passed: Underwriter holds authority for $6.8M insured value (up to $10M).',
    routedTo: null,
    routedToName: null,
    readinessAtDecision: 'ready',
    openItemsAtDecision: 0,
    infoUsed: ['Application form: TAR-2026-0124-Application.pdf'],
    ...overrides,
  };
}

describe('effective submission status', () => {
  it('keeps the seeded workflow status until a human records a decision', () => {
    const sable = byId('TAR-2026-0125');
    const marlowe = byId('TAR-2026-0118');
    expect(getEffectiveStatus(sable, undefined)).toBe('new');
    expect(getEffectiveStatus(marlowe, undefined)).toBe('awaiting_broker');
    expect(isOpenSubmission(sable, undefined)).toBe(true);
  });

  it('moves a quoted or declined file to decided', () => {
    const halstead = byId('TAR-2026-0124');
    const quote = record();
    const decline = record({ id: 'decline', decision: 'decline' });
    expect(getEffectiveStatus(halstead, quote)).toBe('decided');
    expect(getEffectiveStatus(halstead, decline)).toBe('decided');
    expect(isOpenSubmission(halstead, quote)).toBe(false);
  });

  it('moves a routed referral to awaiting authority and keeps it open', () => {
    const calderon = byId('TAR-2026-0120');
    const referral = record({
      id: 'calderon-refer',
      submissionId: calderon.id,
      decision: 'refer',
      routedTo: 'cuo',
      routedToName: USERS.cuo.name,
    });
    expect(getEffectiveStatus(calderon, referral)).toBe('awaiting_authority');
    expect(isOpenSubmission(calderon, referral)).toBe(true);
  });

  it('treats a referral without a routing target as decided', () => {
    const calderon = byId('TAR-2026-0120');
    const referral = record({ decision: 'refer', routedTo: null, routedToName: null });
    expect(getEffectiveStatus(calderon, referral)).toBe('decided');
    expect(isOpenSubmission(calderon, referral)).toBe(false);
  });

  it('exposes every workflow status label in queue filter order', () => {
    expect(STATUS_ORDER).toEqual(['new', 'in_review', 'awaiting_broker', 'awaiting_authority', 'decided']);
    for (const status of STATUS_ORDER) {
      expect(STATUS_LABEL[status]).toBeTruthy();
    }
    expect(STATUS_LABEL.awaiting_authority).toBe('Awaiting authority');
    expect(STATUS_LABEL.awaiting_broker).toBe('Awaiting broker');
  });
});

describe('decisionAuditEntry', () => {
  it('records the decision maker, reason, authority check, and information used for a first quote', () => {
    const entry = decisionAuditEntry(record());
    expect(entry.id).toBe('TAR-2026-0124-D1-2026-12-30T17:41:00.000Z');
    expect(entry.type).toBe('decision');
    expect(entry.actor).toBe('Marcus Delgado');
    expect(entry.actorRole).toBe('Underwriter');
    expect(entry.title).toBe('Human decision recorded: Quote');
    expect(entry.detail).toContain('Marcus Delgado (Underwriter) recorded quote as version 1 of the decision.');
    expect(entry.infoUsed).toEqual(['Application form: TAR-2026-0124-Application.pdf']);
    expect(entry.decision).toEqual({
      decision: 'quote',
      reason: 'Clean five-year loss record and complete building details.',
      authorityCheck: 'Passed: Underwriter holds authority for $6.8M insured value (up to $10M).',
      routedTo: undefined,
      version: 1,
    });
  });

  it('labels later versions as revisions and preserves the routed authority for referrals', () => {
    const referral = decisionAuditEntry(
      record({
        id: 'calderon-D1',
        submissionId: 'TAR-2026-0120',
        version: 1,
        decision: 'refer',
        actorId: 'underwriter',
        actorName: USERS.underwriter.name,
        actorTitle: USERS.underwriter.title,
        valueAuthority: 'senior',
        requiredAuthority: 'senior',
        routedTo: 'senior',
        routedToName: USERS.senior.name,
        authorityCheck: 'Referral required: Underwriter could not quote or decline at $24.6M insured value. Routed to Senior Underwriter.',
      }),
    );
    expect(referral.title).toBe('Human decision recorded: Refer');
    expect(referral.detail).toBe(
      'Marcus Delgado (Underwriter) referred the file to Elaine Okafor, Senior Underwriter. The file is now awaiting that authority level.',
    );
    expect(referral.decision?.routedTo).toBe('Elaine Okafor, Senior Underwriter');

    const revised = decisionAuditEntry(
      record({
        id: 'calderon-D2',
        version: 2,
        decision: 'decline',
        actorId: 'senior',
        actorName: USERS.senior.name,
        actorTitle: USERS.senior.title,
      }),
    );
    expect(revised.title).toBe('Human decision revised: Decline (version 2)');
    expect(revised.detail).toContain('Elaine Okafor (Senior Underwriter) recorded decline as version 2');
    expect(revised.decision?.routedTo).toBeUndefined();
  });

  it('falls back cleanly when a referral has no routing target', () => {
    const entry = decisionAuditEntry(record({ decision: 'refer', routedTo: null, routedToName: null }));
    expect(entry.detail).toBe('Marcus Delgado (Underwriter) recorded a referral.');
    expect(entry.decision?.routedTo).toBeUndefined();
  });
});

describe('buildFullAudit', () => {
  it('returns the seeded audit unchanged when no human decisions exist', () => {
    const halstead = byId('TAR-2026-0124');
    const entries = buildFullAudit(halstead, undefined);
    expect(entries).toHaveLength(halstead.audit.length);
    expect(entries.map((entry) => entry.id)).toEqual(halstead.audit.map((entry) => entry.id));
  });

  it('appends decision entries and sorts the merged trail oldest first', () => {
    const halstead = byId('TAR-2026-0124');
    const first = record({ id: 'halstead-D1', at: '2026-12-30T17:41:00.000Z', version: 1 });
    const second = record({
      id: 'halstead-D2',
      at: '2026-12-30T18:02:00.000Z',
      version: 2,
      decision: 'decline',
      reason: 'Revised after reviewing the broker reply.',
    });

    const entries = buildFullAudit(halstead, [second, first]);
    expect(entries).toHaveLength(halstead.audit.length + 2);
    expect(entries.map((entry) => entry.id)).toEqual([
      ...halstead.audit.map((entry) => entry.id),
      'halstead-D1',
      'halstead-D2',
    ]);
    expect(entries.at(-1)?.decision?.version).toBe(2);
    expect(entries.at(-1)?.decision?.decision).toBe('decline');

    const times = entries.map((entry) => new Date(entry.at).getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});
