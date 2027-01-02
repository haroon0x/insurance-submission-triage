import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CircleNotch, Plus, WarningCircle, X } from '@phosphor-icons/react';
import {
  clearTrialCache,
  demoPacketsQueryKey,
  fetchDemoPackets,
  liveTrialsQueryKey,
  runDemoIntake,
} from '../../api/trialClient';
import { cn } from '../../lib/cn';
import { Z_INDEX } from '../../lib/layers';
import { Button } from '../ui/Button';

type Phase = 'idle' | 'pending' | 'error';

export function ReceiveDemoSubmission({ className }: { className?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const packetsQuery = useQuery({
    queryKey: demoPacketsQueryKey,
    queryFn: fetchDemoPackets,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const packets = packetsQuery.data ?? [];
  const pending = phase === 'pending';
  const selectedPacketId = packets.some((packet) => packet.id === selectedId)
    ? selectedId
    : (packets[0]?.id ?? '');

  if (packets.length === 0) return null;

  const reset = () => {
    setPhase('idle');
    setErrorMessage(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (pending && !next) return;
    setOpen(next);
    if (!next) reset();
  };

  const handleSubmit = async (packetId: string) => {
    if (pending || !packetId) return;
    setPhase('pending');
    setErrorMessage(null);
    try {
      await runDemoIntake(packetId);
      clearTrialCache();
      void queryClient.invalidateQueries({ queryKey: ['submissions'] });
      void queryClient.invalidateQueries({ queryKey: ['submission'] });
      void queryClient.invalidateQueries({ queryKey: liveTrialsQueryKey });
      reset();
      setOpen(false);
      navigate(`/submissions/${packetId}`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message ? error.message : 'Live intake failed. Try again.',
      );
      setPhase('error');
    }
  };

  return (
    <div className={className}>
      <Dialog.Root open={open} onOpenChange={handleOpenChange}>
        <Dialog.Trigger asChild>
          <Button
            variant="primary"
            size="md"
            className="w-full"
            leadingIcon={<Plus size={15} weight="bold" aria-hidden="true" />}
          >
            Receive demo submission
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" style={{ zIndex: Z_INDEX.overlay }} />
          <Dialog.Content
            className="dialog-content max-h-[calc(100dvh-2rem)] overflow-y-auto p-6"
            style={{ zIndex: Z_INDEX.modal }}
            onEscapeKeyDown={(event) => {
              if (pending) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (pending) event.preventDefault();
            }}
            onInteractOutside={(event) => {
              if (pending) event.preventDefault();
            }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <Dialog.Title className="text-section text-ink">Receive demo submission</Dialog.Title>
                <Dialog.Description className="mt-1.5 text-small leading-5 text-ink-muted">
                  Run the live triage pipeline on a demo packet and open the saved trial.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  disabled={pending}
                  aria-label="Close receive demo submission"
                  className="press -mr-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-ink-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40"
                >
                  <X size={15} weight="regular" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            {pending ? (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 rounded-[12px] border border-line bg-inset px-4 py-4"
              >
                <div className="flex items-start gap-3">
                  <CircleNotch
                    size={18}
                    weight="bold"
                    className="spin mt-0.5 shrink-0 text-ink"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-small font-semibold text-ink">Preparing live submission</p>
                    <p className="mt-1 text-meta leading-5 text-ink-soft">
                      Live model and search calls take about 30 to 50 seconds. Keep this window
                      open.
                    </p>
                    <p className="mt-1.5 font-mono text-meta text-ink-muted">{selectedPacketId}</p>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {phase === 'error' && errorMessage ? (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-[12px] border border-danger-line bg-danger-soft px-3.5 py-3"
                  >
                    <WarningCircle
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-danger"
                    />
                    <div className="min-w-0">
                      <p className="text-small font-semibold text-ink">Live intake failed</p>
                      <p className="mt-0.5 break-words text-meta leading-5 text-ink-soft">
                        {errorMessage}
                      </p>
                    </div>
                  </div>
                ) : null}

                <RadioGroup.Root
                  value={selectedPacketId}
                  onValueChange={setSelectedId}
                  aria-label="Demo packet"
                  className="mt-4 flex flex-col gap-2"
                >
                  {packets.map((packet) => {
                    const checked = packet.id === selectedPacketId;
                    const optionId = `demo-packet-${packet.id}`;
                    return (
                      <div
                        key={packet.id}
                        className={cn(
                          'rounded-[12px] border transition-colors duration-150',
                          checked
                            ? 'border-ink bg-inset'
                            : 'border-line bg-panel hover:border-line-strong',
                        )}
                      >
                        <div className="flex items-start gap-2.5 px-3 py-2.5">
                          <RadioGroup.Item
                            id={optionId}
                            value={packet.id}
                            aria-label={`${packet.id} ${packet.businessName}`}
                            className="mt-0.5 grid size-[16px] shrink-0 place-items-center rounded-full border border-line-strong bg-panel outline-none transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=checked]:border-ink"
                          >
                            <RadioGroup.Indicator className="block size-2 rounded-full bg-ink" />
                          </RadioGroup.Item>
                          <label htmlFor={optionId} className="min-w-0 flex-1 cursor-pointer">
                            <span className="block font-mono text-meta leading-4 text-ink-muted">
                              {packet.id}
                            </span>
                            <span className="mt-0.5 block text-small font-semibold leading-5 text-ink">
                              {packet.businessName}
                            </span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </RadioGroup.Root>
              </>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                size="md"
                disabled={pending}
                onClick={() => handleOpenChange(false)}
              >
                Close
              </Button>
              {phase === 'error' ? (
                <Button
                  variant="primary"
                  size="md"
                  loading={pending}
                  disabled={pending || !selectedPacketId}
                  onClick={() => {
                    void handleSubmit(selectedPacketId);
                  }}
                >
                  Retry
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  loading={pending}
                  disabled={pending || !selectedPacketId}
                  onClick={() => {
                    void handleSubmit(selectedPacketId);
                  }}
                >
                  Receive submission
                </Button>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
