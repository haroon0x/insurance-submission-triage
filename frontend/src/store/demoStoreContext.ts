import { createContext } from 'react';
import type { DecisionRecord, Submission } from '../data/types';
import type { DecisionType, RoleId } from '../lib/authority';

export interface RecordDecisionInput {
  decision: DecisionType;
  reason: string;
}

export interface DemoStoreValue {
  roleId: RoleId;
  setRoleId: (role: RoleId) => void;
  decisions: Record<string, DecisionRecord[]>;
  decisionsFor: (submissionId: string) => DecisionRecord[];
  latestDecisionFor: (submissionId: string) => DecisionRecord | undefined;
  recordDecision: (submission: Submission, input: RecordDecisionInput) => Promise<DecisionRecord>;
  resetDemo: () => void;
}

export const DemoStoreContext = createContext<DemoStoreValue | null>(null);
