import type { ClarificationDraft, ClarificationItem, Submission } from '../data/types';
import { firstName } from './format';

export function buildClarificationDraft(submission: Submission): ClarificationDraft | null {
  const items: ClarificationItem[] = [
    ...submission.missingItems.map<ClarificationItem>((item) => ({
      id: item.id,
      label: item.title,
      request: item.brokerQuestion,
      origin: item.kind,
    })),
    ...submission.conflicts.map<ClarificationItem>((conflict) => ({
      id: conflict.id,
      label: conflict.field,
      request: conflict.brokerQuestion,
      origin: 'conflict',
    })),
  ];

  if (items.length === 0) return null;

  const greeting = `Hi ${firstName(submission.broker.name)},`;
  const intro = `Thank you for sending the submission for ${submission.businessName} (${submission.id}) to Tarnfield Commercial Insurance. We have reviewed the packet and need the following before we can complete our review:`;
  const numbered = items.map((item, index) => `${index + 1}. ${item.request}`).join('\n\n');
  const closing =
    'Once we receive these items, we will finish the review and respond within one business day.\n\nKind regards,\nTarnfield Commercial Insurance\nUnderwriting Operations';
  const subject = `Tarnfield review: ${submission.businessName} (${submission.id}), information needed`;

  return {
    to: submission.broker.email,
    toName: submission.broker.name,
    subject,
    body: [greeting, intro, numbered, closing].join('\n\n'),
    items,
  };
}
