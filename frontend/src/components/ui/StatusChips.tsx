import { ArrowUpRight, CheckCircle, Prohibit } from '@phosphor-icons/react';
import { DECISION_LABEL, type DecisionType } from '../../lib/authority';
import { Chip } from './Chip';

const DECISION_STYLE: Record<
  DecisionType,
  { tone: 'positive' | 'critical' | 'attention'; icon: typeof CheckCircle }
> = {
  quote: { tone: 'positive', icon: CheckCircle },
  decline: { tone: 'critical', icon: Prohibit },
  refer: { tone: 'attention', icon: ArrowUpRight },
};

export function DecisionChip({
  decision,
  size = 'sm',
  pastTense = false,
}: {
  decision: DecisionType;
  size?: 'sm' | 'md';
  pastTense?: boolean;
}) {
  const style = DECISION_STYLE[decision];
  const Icon = style.icon;
  const label = pastTense
    ? decision === 'quote'
      ? 'Quoted'
      : decision === 'decline'
        ? 'Declined'
        : 'Referred'
    : DECISION_LABEL[decision];
  return (
    <Chip tone={style.tone} size={size} icon={<Icon size={12} weight="bold" aria-hidden="true" />}>
      {label}
    </Chip>
  );
}
