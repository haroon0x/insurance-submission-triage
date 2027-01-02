import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import { fetchLiveTrials } from './trialClient';

/**
 * Mock replacements for the three connectors described in the assumptions:
 * Microsoft 365 shared inbox, policy system API, and shared folder documents.
 * No network calls are made and no real mailbox or policy system is contacted.
 */
export const MOCK_CONNECTORS = [
  { id: 'inbox', name: 'Shared inbox', system: 'Microsoft 365', detail: '8 grouped broker emails' },
  { id: 'policy', name: 'Policy system', system: 'API stand-in', detail: 'Create and read records' },
  { id: 'folders', name: 'Shared folders', system: 'Underwriting documents', detail: 'Demo guide and notes' },
] as const;

export type MockScenario = 'loaded' | 'empty' | 'error';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function delayFor(scenario: MockScenario): number {
  return scenario === 'error' ? 700 : 520;
}

export async function fetchSubmissions(scenario: MockScenario = 'loaded'): Promise<Submission[]> {
  await wait(delayFor(scenario));
  if (scenario === 'error') {
    throw new Error('The mock inbox connector did not respond. No submissions were loaded.');
  }
  if (scenario === 'empty') {
    return [];
  }
  const liveTrials = await fetchLiveTrials();
  return SUBMISSIONS.map((submission) => liveTrials.get(submission.id)?.submission ?? submission);
}

export async function fetchSubmission(id: string, scenario: MockScenario = 'loaded'): Promise<Submission | null> {
  await wait(delayFor(scenario));
  if (scenario === 'error') {
    throw new Error('The mock inbox connector did not respond. This submission could not be loaded.');
  }
  if (scenario === 'empty') {
    return null;
  }
  const liveTrials = await fetchLiveTrials();
  const live = liveTrials.get(id);
  if (live && live.submission.id === id) {
    return live.submission;
  }
  return SUBMISSIONS.find((submission) => submission.id === id) ?? null;
}

export function parseScenario(value: string | null): MockScenario {
  return value === 'empty' || value === 'error' ? value : 'loaded';
}
