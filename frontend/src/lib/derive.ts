import type { AuditEntry, DecisionRecord, Submission } from '../data/types';
import {
  AUTHORITY_LABEL,
  DECISION_LABEL,
  routingForSubmission,
  type SubmissionStatus,
} from './authority';
import { countOpenItems, isDecisionReady } from './checks';

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  new: 'New',
  in_review: 'In review',
  awaiting_broker: 'Awaiting broker',
  awaiting_authority: 'Awaiting authority',
  decided: 'Decided',
};

export const STATUS_ORDER: SubmissionStatus[] = [
  'new',
  'in_review',
  'awaiting_broker',
  'awaiting_authority',
  'decided',
];

export function getEffectiveStatus(
  submission: Submission,
  latestDecision: DecisionRecord | undefined,
): SubmissionStatus {
  if (!latestDecision) return submission.status;
  if (latestDecision.decision === 'refer' && latestDecision.routedTo) return 'awaiting_authority';
  return 'decided';
}

export function isOpenSubmission(submission: Submission, latestDecision: DecisionRecord | undefined): boolean {
  return getEffectiveStatus(submission, latestDecision) !== 'decided';
}

export function getRouting(submission: Submission) {
  return routingForSubmission(submission);
}

export { countOpenItems, isDecisionReady };

export function decisionAuditEntry(record: DecisionRecord): AuditEntry {
  const decisionLabel = DECISION_LABEL[record.decision];
  const title =
    record.version === 1
      ? `Human decision recorded: ${decisionLabel}`
      : `Human decision revised: ${decisionLabel} (version ${record.version})`;
  let detail: string;
  if (record.decision === 'refer') {
    detail = record.routedTo
      ? `${record.actorName} (${record.actorTitle}) referred the file to ${record.routedToName}, ${AUTHORITY_LABEL[record.routedTo]}. The file is now awaiting that authority level.`
      : `${record.actorName} (${record.actorTitle}) recorded a referral.`;
  } else {
    detail = `${record.actorName} (${record.actorTitle}) recorded ${decisionLabel.toLowerCase()} as version ${record.version} of the decision.`;
  }
  return {
    id: record.id,
    at: record.at,
    actor: record.actorName,
    actorRole: record.actorTitle,
    type: 'decision',
    title,
    detail,
    infoUsed: record.infoUsed,
    decision: {
      decision: record.decision,
      reason: record.reason,
      authorityCheck: record.authorityCheck,
      routedTo: record.routedTo ? `${record.routedToName}, ${AUTHORITY_LABEL[record.routedTo]}` : undefined,
      version: record.version,
    },
  };
}

export function buildFullAudit(submission: Submission, decisions: DecisionRecord[] | undefined): AuditEntry[] {
  const decisionEntries = (decisions ?? []).map(decisionAuditEntry);
  return [...submission.audit, ...decisionEntries].sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
}
