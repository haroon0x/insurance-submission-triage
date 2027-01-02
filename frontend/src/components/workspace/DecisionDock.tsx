import { useRef, useState } from 'react';
import { Gavel } from '@phosphor-icons/react';
import type { Submission } from '../../data/types';
import { AUTHORITY_LABEL, DECISION_LABEL } from '../../lib/authority';
import { getRouting } from '../../lib/derive';
import { useDemoStore } from '../../store/useDemoStore';
import { Button } from '../ui/Button';
import { DecisionSheet } from './DecisionSheet';

/**
 * Sticky decision entry point at the foot of the file pane. The label stays neutral:
 * it opens the decision sheet and never preselects or suggests an outcome.
 */
export function DecisionDock({ submission }: { submission: Submission }) {
  const { decisionsFor } = useDemoStore();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const history = decisionsFor(submission.id);
  const latest = history.at(-1);
  const routing = getRouting(submission);

  const routed = latest ? latest.decision === 'refer' && latest.routedTo && latest.routedToName : false;
  const heading = latest
    ? routed
      ? `Referred to ${latest.routedToName}`
      : `${DECISION_LABEL[latest.decision]} recorded`
    : 'None recorded';

  const buttonLabel = !latest
    ? 'Record decision'
    : latest.decision === 'refer' && latest.routedTo
      ? 'Record next decision'
      : 'Revise decision';

  const note = latest
    ? `Version ${latest.version} by ${latest.actorName}, ${latest.actorTitle}.`
    : `The agent prepares. A person decides. Required authority: ${AUTHORITY_LABEL[routing.requiredAuthority]}.`;

  return (
    <>
      <div className="file-dock">
        <div className="file-dock-inner">
          <div className="min-w-0">
            <p className="text-meta font-semibold uppercase tracking-[0.05em] text-ink-muted">Human decision</p>
            <p className="mt-0.5 text-small font-semibold text-ink">{heading}</p>
            <p className="mt-0.5 hidden text-meta leading-5 text-ink-muted sm:block">{note}</p>
          </div>
          <Button
            ref={triggerRef}
            variant="primary"
            size="md"
            onClick={() => setOpen(true)}
            leadingIcon={<Gavel size={14} weight="regular" aria-hidden="true" />}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
      <DecisionSheet submission={submission} open={open} onOpenChange={setOpen} triggerRef={triggerRef} />
    </>
  );
}
