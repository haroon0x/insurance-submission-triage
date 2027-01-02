import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DecisionRecord, Submission } from '../data/types';
import {
  USERS,
  routingForSubmission,
  validateDecisionAuthority,
  type RoleId,
} from '../lib/authority';
import { buildInfoUsed, countOpenItems } from '../lib/checks';
import { advanceDemoClockTo, nextDemoTimestamp, resetDemoClock } from '../lib/format';
import {
  DemoStoreContext,
  type DemoStoreValue,
  type RecordDecisionInput,
} from './demoStoreContext';

const STORAGE_KEY = 'tarnfield-triage-demo-v1';

interface DemoState {
  roleId: RoleId;
  decisions: Record<string, DecisionRecord[]>;
}

const DEFAULT_STATE: DemoState = { roleId: 'underwriter', decisions: {} };

function isRoleId(value: unknown): value is RoleId {
  return typeof value === 'string' && value in USERS;
}

function loadState(): DemoState {
  resetDemoClock();
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as { roleId?: unknown; decisions?: unknown };
    const roleId = isRoleId(parsed.roleId) ? parsed.roleId : DEFAULT_STATE.roleId;
    const rawDecisions =
      parsed.decisions && typeof parsed.decisions === 'object'
        ? (parsed.decisions as Record<string, DecisionRecord[]>)
        : {};
    const decisions: Record<string, DecisionRecord[]> = {};
    let latest = '';
    for (const [submissionId, records] of Object.entries(rawDecisions)) {
      if (!Array.isArray(records) || records.length === 0) continue;
      decisions[submissionId] = records;
      for (const record of records) {
        if (typeof record.at === 'string' && record.at > latest) latest = record.at;
      }
    }
    if (latest) advanceDemoClockTo(latest);
    return { roleId, decisions };
  } catch {
    return DEFAULT_STATE;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState>(() => loadState());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be unavailable in private browsing. The in-memory session still works.
    }
  }, [state]);

  const setRoleId = useCallback((roleId: RoleId) => {
    setState((current) => ({ ...current, roleId }));
  }, []);

  const recordDecision = useCallback(
    async (submission: Submission, input: RecordDecisionInput): Promise<DecisionRecord> => {
      const roleId = state.roleId;
      const check = validateDecisionAuthority(submission, roleId, input.decision);
      if (!check.ok) {
        throw new Error(check.message);
      }
      await wait(420);
      const routing = routingForSubmission(submission);
      const evaluation = validateDecisionAuthority(submission, roleId, input.decision);
      if (!evaluation.ok) {
        throw new Error(evaluation.message);
      }
      const actor = USERS[roleId];
      const existing = state.decisions[submission.id] ?? [];
      const version = existing.length + 1;
      const at = nextDemoTimestamp();

      const routedTo: DecisionRecord['routedTo'] = input.decision === 'refer' ? evaluation.referTarget : null;
      const routedToName: string | null = input.decision === 'refer' ? evaluation.referTargetName : null;

      const record: DecisionRecord = {
        id: `${submission.id}-D${version}-${at}`,
        submissionId: submission.id,
        version,
        decision: input.decision,
        reason: input.reason.trim(),
        at,
        actorId: roleId,
        actorName: actor.name,
        actorTitle: actor.title,
        valueAuthority: routing.valueAuthority,
        requiredAuthority: routing.requiredAuthority,
        authorityCheck: evaluation.message,
        routedTo,
        routedToName,
        readinessAtDecision: submission.readiness,
        openItemsAtDecision: countOpenItems(submission),
        infoUsed: buildInfoUsed(submission),
      };

      setState((current) => ({
        ...current,
        decisions: {
          ...current.decisions,
          [submission.id]: [...(current.decisions[submission.id] ?? []), record],
        },
      }));

      return record;
    },
    [state.roleId, state.decisions],
  );

  const resetDemo = useCallback(() => {
    resetDemoClock();
    setState(DEFAULT_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const value = useMemo<DemoStoreValue>(
    () => ({
      roleId: state.roleId,
      setRoleId,
      decisions: state.decisions,
      decisionsFor: (submissionId: string) => state.decisions[submissionId] ?? [],
      latestDecisionFor: (submissionId: string) => {
        const records = state.decisions[submissionId];
        return records && records.length > 0 ? records[records.length - 1] : undefined;
      },
      recordDecision,
      resetDemo,
    }),
    [state, setRoleId, recordDecision, resetDemo],
  );

  return <DemoStoreContext.Provider value={value}>{children}</DemoStoreContext.Provider>;
}
