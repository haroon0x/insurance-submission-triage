import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  CheckCircle,
  Files,
  Gavel,
  Info,
  LockSimple,
  PencilSimple,
  Prohibit,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import type { DecisionRecord, Submission } from '../../data/types';
import {
  AUTHORITY_LABEL,
  DECISION_DESCRIPTION,
  DECISION_LABEL,
  evaluateDecision,
  type DecisionType,
} from '../../lib/authority';
import { countOpenItems } from '../../lib/checks';
import { cn } from '../../lib/cn';
import { formatDateTimeWithZone, pluralize } from '../../lib/format';
import { Z_INDEX } from '../../lib/layers';
import { useDemoStore } from '../../store/useDemoStore';
import { useToast } from '../../store/useToast';
import { Button } from '../ui/Button';
import { DecisionChip } from '../ui/StatusChips';

const decisionSchema = z.object({
  decision: z.enum(['quote', 'decline', 'refer'], {
    errorMap: () => ({ message: 'Choose quote, decline, or refer before recording.' }),
  }),
  reason: z
    .string()
    .trim()
    .min(12, 'Enter a reason of at least 12 characters.')
    .max(600, 'Use 600 characters or fewer.'),
});

type DecisionFormValues = z.infer<typeof decisionSchema>;

const DECISION_OPTIONS: Array<{ value: DecisionType; label: string }> = [
  { value: 'quote', label: DECISION_LABEL.quote },
  { value: 'decline', label: DECISION_LABEL.decline },
  { value: 'refer', label: DECISION_LABEL.refer },
];

const NOTICE_STYLE = {
  positive: {
    box: 'border-success-line bg-success-soft',
    iconColor: 'text-success',
    Icon: CheckCircle,
  },
  warning: {
    box: 'border-warn-line bg-warn-soft',
    iconColor: 'text-warn',
    Icon: WarningCircle,
  },
  info: {
    box: 'border-line bg-inset',
    iconColor: 'text-ink-soft',
    Icon: Info,
  },
} as const;

const RESULT_STYLE: Record<
  DecisionType,
  { box: string; icon: typeof CheckCircle; iconColor: string }
> = {
  quote: {
    box: 'border-success-line bg-success-soft/60',
    icon: CheckCircle,
    iconColor: 'text-success',
  },
  decline: {
    box: 'border-danger-line bg-danger-soft/60',
    icon: Prohibit,
    iconColor: 'text-danger',
  },
  refer: {
    box: 'border-warn-line bg-warn-soft/60',
    icon: ArrowUpRight,
    iconColor: 'text-warn',
  },
};

function optionDescription(
  decision: DecisionType,
  evaluation: ReturnType<typeof evaluateDecision>,
): string {
  if (decision === 'refer') {
    if (evaluation.referTargetName && evaluation.referTarget) {
      return `Route the file to ${evaluation.referTargetName}, ${AUTHORITY_LABEL[evaluation.referTarget]}.`;
    }
    return DECISION_DESCRIPTION.refer;
  }
  return DECISION_DESCRIPTION[decision];
}

function DecisionResult({ record }: { record: DecisionRecord }) {
  const reduceMotion = useReducedMotion();
  const style = RESULT_STYLE[record.decision];
  const Icon = style.icon;
  const routed = record.decision === 'refer' && record.routedTo && record.routedToName;

  const heading = routed ? `Referred to ${record.routedToName}` : `${DECISION_LABEL[record.decision]} recorded`;

  let summary: string;
  if (routed) {
    summary = `${record.actorName} referred the file to ${record.routedToName}, ${record.routedTo ? AUTHORITY_LABEL[record.routedTo] : 'the next authority level'}.`;
  } else if (record.version > 1) {
    summary = `Version ${record.version} replaces the earlier decision. Earlier versions stay in the audit trail.`;
  } else if (record.decision === 'refer') {
    summary = 'Referral recorded in the audit trail.';
  } else {
    summary = 'The file now shows as decided in the queue.';
  }

  const body = (
    <div className={cn('rounded-control border px-3.5 py-3', style.box)}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon size={16} weight="bold" aria-hidden="true" className={cn('mt-0.5 shrink-0', style.iconColor)} />
          <div className="min-w-0">
            <p className="text-meta text-ink-muted">Recorded, version {record.version}</p>
            <h3 className="mt-0.5 text-lead text-ink">{heading}</h3>
          </div>
        </div>
        <DecisionChip decision={record.decision} pastTense />
      </div>

      <p className="mt-2 text-meta leading-5 text-ink-soft">{summary}</p>

      {routed && record.routedTo ? (
        <p className="mt-2 flex items-start gap-2 rounded-control border border-warn-line bg-panel px-3 py-2 text-meta leading-5 text-ink-soft">
          <ArrowUpRight size={14} weight="bold" aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
          <span>
            <span className="font-semibold text-ink">Awaiting {AUTHORITY_LABEL[record.routedTo]}:</span>{' '}
            {record.routedToName}. The file stays open for their decision.
          </span>
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        <div>
          <dt className="text-meta text-ink-muted">Recorded by</dt>
          <dd className="mt-0.5 text-meta font-medium text-ink">
            {record.actorName}, {record.actorTitle}
          </dd>
        </div>
        <div>
          <dt className="text-meta text-ink-muted">Recorded at</dt>
          <dd className="mt-0.5 text-meta font-medium text-ink">{formatDateTimeWithZone(record.at)}</dd>
        </div>
      </dl>

      {record.openItemsAtDecision > 0 ? (
        <p className="mt-2 text-meta leading-5 text-warn">
          Recorded with {pluralize(record.openItemsAtDecision, 'open item')} on file.
        </p>
      ) : null}

      <div className="mt-2.5">
        <p className="text-meta font-medium text-ink-muted">Reason recorded</p>
        <p className="mt-0.5 whitespace-pre-wrap text-small leading-5 text-ink">{record.reason}</p>
      </div>

      <div className="mt-2.5 rounded-control border border-line bg-panel px-3 py-2">
        <p className="flex items-center gap-1.5 text-meta font-medium text-ink-soft">
          <ShieldCheck size={13} weight="regular" aria-hidden="true" className="shrink-0" />
          Authority check
        </p>
        <p className="mt-0.5 text-meta leading-5 text-ink-soft">{record.authorityCheck}</p>
      </div>

      <div className="mt-2.5 border-t border-line pt-2.5">
        <p className="flex items-center gap-1.5 text-meta font-medium text-ink-soft">
          <Files size={13} weight="regular" aria-hidden="true" className="shrink-0" />
          Information held ({record.infoUsed.length})
        </p>
        {record.infoUsed.length > 0 ? (
          <ul className="mt-1 flex flex-col gap-0.5">
            {record.infoUsed.map((item) => (
              <li key={item} className="break-words text-meta leading-5 text-ink-soft">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-meta leading-5 text-ink-soft">None listed.</p>
        )}
      </div>
    </div>
  );

  if (reduceMotion) {
    return <div aria-live="polite">{body}</div>;
  }

  return (
    <motion.div
      key={record.id}
      aria-live="polite"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] }}
    >
      {body}
    </motion.div>
  );
}

/**
 * Human decision content, rendered inside the decision sheet.
 * A person chooses quote, decline, or refer and records a reason. Nothing is preselected.
 */
export function DecisionPanel({ submission }: { submission: Submission }) {
  const { roleId, recordDecision, decisionsFor } = useDemoStore();
  const { toast } = useToast();

  const history = decisionsFor(submission.id);
  const latestDecision = history.at(-1);
  const nextVersion = history.length + 1;
  const openItems = countOpenItems(submission);

  const evaluation = useMemo(() => evaluateDecision(submission, roleId), [submission, roleId]);
  const hasAnyOption =
    evaluation.options.quote.allowed || evaluation.options.decline.allowed || evaluation.options.refer.allowed;
  const roleUser = evaluation.user;

  const [showForm, setShowForm] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<DecisionFormValues | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<DecisionFormValues>({
    resolver: zodResolver(decisionSchema),
    defaultValues: { reason: '' },
    mode: 'onSubmit',
  });

  const reasonValue = useWatch({ control, name: 'reason' });
  const reasonLength = (reasonValue ?? '').length;
  const formVisible = showForm || !latestDecision;

  useEffect(() => {
    const current = getValues('decision');
    if (current && !evaluation.options[current].allowed) {
      setValue('decision', undefined as unknown as DecisionType, { shouldValidate: false });
    }
  }, [evaluation, getValues, setValue]);

  const noticeStyle = NOTICE_STYLE[evaluation.notice.tone];
  const NoticeIcon = noticeStyle.Icon;

  const onValid = (values: DecisionFormValues) => {
    const option = evaluation.options[values.decision];
    if (!option.allowed) {
      setSubmitError(option.reason ?? 'Your role cannot record this decision.');
      return;
    }
    setSubmitError(null);
    setPendingDecision(values);
    setConfirmOpen(true);
  };

  const confirmDecision = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (!pendingDecision || submitting) return;
    const option = evaluation.options[pendingDecision.decision];
    if (!option.allowed) {
      setConfirmOpen(false);
      setSubmitError(option.reason ?? 'Your role cannot record this decision.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const record = await recordDecision(submission, {
        decision: pendingDecision.decision,
        reason: pendingDecision.reason,
      });
      setConfirmOpen(false);
      setShowForm(false);
      reset({ reason: '' });
      const message =
        record.decision === 'refer' && record.routedToName
          ? `Referral recorded. Routed to ${record.routedToName}.`
          : record.decision === 'quote'
            ? `Quote recorded for ${submission.businessName}.`
            : `Decline recorded for ${submission.businessName}.`;
      toast(message, 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The decision could not be recorded.';
      setConfirmOpen(false);
      setSubmitError(message);
      toast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const startRevision = () => {
    setSubmitError(null);
    setShowForm(true);
  };

  const cancelRevision = () => {
    setSubmitError(null);
    setShowForm(false);
  };

  const revisionLabel =
    latestDecision?.decision === 'refer' && latestDecision.routedTo ? 'Record next decision' : 'Revise decision';

  let confirmTitle = 'Record decision?';
  let confirmBody = '';
  let confirmLabel = 'Record decision';
  let confirmVariant: 'primary' | 'danger' = 'primary';
  let ConfirmIcon: typeof CheckCircle = CheckCircle;
  let confirmIconColor = RESULT_STYLE.quote.iconColor;

  if (pendingDecision) {
    const style = RESULT_STYLE[pendingDecision.decision];
    ConfirmIcon = style.icon;
    confirmIconColor = style.iconColor;
    const openNote =
      openItems > 0 ? ` ${pluralize(openItems, 'open item')} will stay on the record.` : '';

    if (pendingDecision.decision === 'quote') {
      confirmTitle = `Record quote for ${submission.businessName}?`;
      confirmBody = `Marks the file decided and adds version ${nextVersion} to the audit trail.${openNote}`;
      confirmLabel = 'Record quote';
      confirmVariant = 'primary';
    } else if (pendingDecision.decision === 'decline') {
      confirmTitle = `Record decline for ${submission.businessName}?`;
      confirmBody = `Declines the submission and adds version ${nextVersion} to the audit trail.${openNote} A later version can replace it; every version stays on record.`;
      confirmLabel = 'Record decline';
      confirmVariant = 'danger';
    } else if (evaluation.referTargetName && evaluation.referTarget) {
      confirmTitle = `Refer this file to ${evaluation.referTargetName}?`;
      confirmBody = `The file stays open and moves to ${evaluation.referTargetName}, ${AUTHORITY_LABEL[evaluation.referTarget]}.${openNote} Adds version ${nextVersion} to the audit trail.`;
      confirmLabel = 'Record referral';
      confirmVariant = 'primary';
    } else {
      confirmTitle = `Record referral for ${submission.businessName}?`;
      confirmBody = `Adds version ${nextVersion} to the audit trail.${openNote}`;
      confirmLabel = 'Record referral';
      confirmVariant = 'primary';
    }
  }

  return (
    <div>
      {latestDecision ? <DecisionResult record={latestDecision} /> : null}

      {latestDecision && !formVisible ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            variant="secondary"
            onClick={startRevision}
            leadingIcon={<PencilSimple size={15} weight="regular" aria-hidden="true" />}
          >
            {revisionLabel}
          </Button>
          <p className="text-meta leading-5 text-ink-muted">Earlier versions stay in the audit trail.</p>
        </div>
      ) : null}

      {formVisible ? (
        <div className={cn(latestDecision && 'mt-4 border-t border-line pt-4')}>
          {latestDecision ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <p className="text-meta leading-5 text-ink-soft">
                Recording version {nextVersion}. Earlier versions are kept.
              </p>
              <Button variant="ghost" size="sm" onClick={cancelRevision} disabled={submitting}>
                Cancel change
              </Button>
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onValid)} noValidate>
            <div className="flex flex-col gap-2.5">
              <div className={cn('flex items-start gap-2.5 rounded-control border px-3.5 py-3', noticeStyle.box)}>
                <NoticeIcon
                  size={15}
                  weight={evaluation.notice.tone === 'positive' ? 'fill' : 'regular'}
                  aria-hidden="true"
                  className={cn('mt-0.5 shrink-0', noticeStyle.iconColor)}
                />
                <div className="min-w-0">
                  <p className="text-small font-semibold leading-5 text-ink">{evaluation.notice.title}</p>
                  <p className="mt-0.5 text-meta leading-5 text-ink-soft">{evaluation.notice.body}</p>
                </div>
              </div>

              {openItems > 0 ? (
                <div className="flex items-start gap-2.5 rounded-control border border-warn-line bg-warn-soft px-3.5 py-3">
                  <WarningCircle
                    size={15}
                    weight="fill"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-warn"
                  />
                  <div className="min-w-0">
                    <p className="text-small font-semibold leading-5 text-ink">Open items remain</p>
                    <p className="mt-0.5 text-meta leading-5 text-ink-soft">
                      {pluralize(openItems, 'open item')} still {openItems === 1 ? 'needs' : 'need'} broker
                      clarification. You can still decide; they are saved with the record.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            <fieldset disabled={submitting} className="mt-4 min-w-0 border-0 p-0">
              <legend className="p-0 text-small font-semibold leading-5 text-ink">Choose a decision</legend>
              <p id="decision-hint" className="mt-0.5 text-meta leading-5 text-ink-muted">
                Pick one option and a reason. Locked options reflect your role and authority.
              </p>

              <Controller
                control={control}
                name="decision"
                render={({ field }) => (
                  <RadioGroup.Root
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    aria-label="Decision"
                    aria-describedby="decision-hint"
                    aria-invalid={errors.decision ? true : undefined}
                    disabled={submitting}
                    className="mt-2.5 flex flex-col gap-2"
                  >
                    {DECISION_OPTIONS.map((option) => {
                      const optionEval = evaluation.options[option.value];
                      const allowed = optionEval.allowed;
                      const checked = field.value === option.value;
                      const noteId = `decision-${option.value}-note`;
                      return (
                        <div
                          key={option.value}
                          className={cn(
                            'rounded-control border transition-colors duration-150',
                            checked
                              ? 'border-accent bg-accent-soft/60'
                              : allowed
                                ? 'border-line-strong bg-panel'
                                : 'border-line bg-inset/70',
                          )}
                        >
                          <div className="flex items-start gap-2.5 px-3 py-2.5">
                            <RadioGroup.Item
                              id={`decision-${option.value}`}
                              value={option.value}
                              disabled={!allowed || submitting}
                              aria-describedby={noteId}
                              className={cn(
                                'mt-0.5 grid size-[16px] shrink-0 place-items-center rounded-full border bg-panel outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=checked]:border-accent',
                                allowed
                                  ? 'border-line-strong hover:border-accent'
                                  : 'cursor-not-allowed border-line-strong/70 opacity-70',
                              )}
                            >
                              <RadioGroup.Indicator className="block size-2 rounded-full bg-accent" />
                            </RadioGroup.Item>
                            <div className="min-w-0 flex-1">
                              <label
                                htmlFor={`decision-${option.value}`}
                                className={cn(
                                  'block text-small font-semibold leading-5',
                                  allowed ? 'cursor-pointer text-ink' : 'cursor-not-allowed text-ink-muted',
                                )}
                              >
                                {option.label}
                              </label>
                              <p id={noteId} className="mt-0.5 text-meta leading-5 text-ink-muted">
                                {allowed
                                  ? optionDescription(option.value, evaluation)
                                  : `Not available: ${optionEval.reason ?? 'your role cannot select this option.'}`}
                              </p>
                            </div>
                            {!allowed ? (
                              <LockSimple
                                size={14}
                                weight="regular"
                                aria-hidden="true"
                                className="mt-1 shrink-0 text-ink-muted"
                              />
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </RadioGroup.Root>
                )}
              />

              {errors.decision?.message ? (
                <p role="alert" className="mt-2 text-meta font-medium leading-5 text-danger">
                  {errors.decision.message}
                </p>
              ) : null}
            </fieldset>

            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="decision-reason" className="text-small font-semibold leading-5 text-ink">
                  Reason
                </label>
                <span className="font-mono text-meta leading-4 text-ink-muted tabular-nums">{reasonLength}/600</span>
              </div>
              <p id="decision-reason-hint" className="mt-0.5 text-meta leading-5 text-ink-muted">
                Saved with your name, role, and the information held.
              </p>
              <textarea
                id="decision-reason"
                rows={4}
                maxLength={600}
                disabled={!hasAnyOption || submitting}
                placeholder="What did you rely on, and why?"
                aria-invalid={errors.reason ? true : undefined}
                aria-describedby={errors.reason ? 'decision-reason-error' : 'decision-reason-hint'}
                className="field-input mt-2 min-h-[6.5rem] resize-y"
                {...register('reason')}
              />
              {errors.reason?.message ? (
                <p id="decision-reason-error" role="alert" className="mt-1.5 text-meta font-medium leading-5 text-danger">
                  {errors.reason.message}
                </p>
              ) : null}
            </div>

            {submitError ? (
              <p
                role="alert"
                className="mt-3 rounded-control border border-danger-line bg-danger-soft px-3 py-2.5 text-meta leading-5 text-danger"
              >
                {submitError}
              </p>
            ) : null}

            <div className="mt-4">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={!hasAnyOption || submitting}
                leadingIcon={<Gavel size={15} weight="regular" aria-hidden="true" />}
              >
                {hasAnyOption
                  ? latestDecision
                    ? `Record decision, version ${nextVersion}`
                    : 'Record decision'
                  : 'Decision unavailable'}
              </Button>
              <p className="mt-2 text-center text-meta leading-5 text-ink-muted">
                Recorded as {roleUser.name}, {roleUser.title}
              </p>
            </div>
          </form>
        </div>
      ) : null}

      <AlertDialog.Root
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!submitting) setConfirmOpen(open);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="overlay" style={{ zIndex: Z_INDEX.alertOverlay }} />
          <AlertDialog.Content className="dialog-content p-5" style={{ zIndex: Z_INDEX.alert }}>
            {pendingDecision ? (
              <>
                <div className="flex items-start gap-2.5">
                  <ConfirmIcon size={18} weight="bold" aria-hidden="true" className={cn('mt-0.5 shrink-0', confirmIconColor)} />
                  <div className="min-w-0">
                    <AlertDialog.Title className="text-lead text-ink">{confirmTitle}</AlertDialog.Title>
                    <AlertDialog.Description className="mt-1 text-small leading-5 text-ink-soft">
                      {confirmBody}
                    </AlertDialog.Description>
                  </div>
                </div>

                <div className="mt-4 rounded-control border border-line bg-inset px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-meta font-medium text-ink-muted">Reason</span>
                    <span className="font-mono text-meta text-ink-muted tabular-nums">Version {nextVersion}</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-small leading-5 text-ink">
                    {pendingDecision.reason}
                  </p>
                  {pendingDecision.decision === 'refer' && evaluation.referTargetName && evaluation.referTarget ? (
                    <p className="mt-2 flex items-start gap-1.5 text-meta leading-5 text-warn">
                      <ArrowUpRight size={13} weight="bold" aria-hidden="true" className="mt-0.5 shrink-0" />
                      <span>
                        Routes to {evaluation.referTargetName}, {AUTHORITY_LABEL[evaluation.referTarget]}.
                      </span>
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <AlertDialog.Cancel asChild>
                    <Button variant="secondary" disabled={submitting}>
                      Go back
                    </Button>
                  </AlertDialog.Cancel>
                  <AlertDialog.Action asChild>
                    <Button
                      variant={confirmVariant}
                      loading={submitting}
                      leadingIcon={<ConfirmIcon size={15} weight="bold" aria-hidden="true" />}
                      onClick={(event) => {
                        void confirmDecision(event);
                      }}
                    >
                      {submitting ? 'Recording decision' : confirmLabel}
                    </Button>
                  </AlertDialog.Action>
                </div>
              </>
            ) : null}
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}
