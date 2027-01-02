import type { RefObject } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from '@phosphor-icons/react';
import type { Submission } from '../../data/types';
import { Z_INDEX } from '../../lib/layers';
import { DecisionPanel } from './DecisionPanel';

interface DecisionSheetProps {
  submission: Submission;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

/**
 * Right-side sheet for the human decision. Full width on phones.
 */
export function DecisionSheet({ submission, open, onOpenChange, triggerRef }: DecisionSheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" style={{ zIndex: Z_INDEX.overlay }} />
        <Dialog.Content
          className="decision-sheet"
          style={{ zIndex: Z_INDEX.modal }}
          aria-describedby="decision-sheet-description"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef?.current?.focus();
          }}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="text-lead text-ink">Human decision</Dialog.Title>
              <Dialog.Description id="decision-sheet-description" className="mt-0.5 text-meta leading-5 text-ink-muted">
                A person makes the call. The agent prepares the file and never records or suggests a decision.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close decision panel"
                className="press grid size-8 shrink-0 place-items-center rounded-control border border-line-strong bg-panel text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <X size={15} weight="regular" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <DecisionPanel submission={submission} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
