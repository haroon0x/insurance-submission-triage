import type { Submission } from '../data/types';
import type {
  AgentTrace,
  AgentTraceMessage,
  AgentTraceStep,
  AgentTraceStepId,
  AgentTraceStepKind,
  AgentTraceToolCall,
} from '../dev/agentTrace';

const DEFAULT_API_BASE_URL = 'http://localhost:8000';
const LIVE_TRIALS_TIMEOUT_MS = 1500;
const DEMO_PACKETS_TIMEOUT_MS = 1500;
const DEMO_INTAKE_TIMEOUT_MS = 120_000;
const STEP_IDS: readonly AgentTraceStepId[] = ['intake', 'extraction', 'research', 'report', 'checks'];
const STEP_KINDS: readonly AgentTraceStepKind[] = ['code', 'llm'];

export const liveTrialsQueryKey = ['live-trials'] as const;
export const demoPacketsQueryKey = ['demo-packets'] as const;

export interface LiveTrial {
  submission: Submission;
  trace: AgentTrace | null;
}

export type LiveTrialMap = Map<string, LiveTrial>;

export interface DemoPacket {
  id: string;
  businessName: string;
}

export interface DemoIntakeResult {
  submission: Submission;
  trace: AgentTrace | null;
  error: string | null;
}

let cachedLiveTrials: LiveTrialMap | null = null;
let liveTrialsRequest: Promise<LiveTrialMap> | null = null;
let liveTrialsGeneration = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMessage(value: unknown): value is AgentTraceMessage {
  return (
    isRecord(value) &&
    (value.role === 'system' || value.role === 'user') &&
    typeof value.content === 'string'
  );
}

function isToolCall(value: unknown): value is AgentTraceToolCall {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.arguments === 'string' &&
    typeof value.result === 'string'
  );
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isOptionalArrayOf<T>(value: unknown, check: (item: unknown) => item is T): boolean {
  return value === undefined || value === null || (Array.isArray(value) && value.every(check));
}

function isTraceStep(value: unknown): value is AgentTraceStep {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    (STEP_IDS as readonly string[]).includes(value.id) &&
    typeof value.kind === 'string' &&
    (STEP_KINDS as readonly string[]).includes(value.kind) &&
    typeof value.title === 'string' &&
    typeof value.summary === 'string' &&
    typeof value.at === 'string' &&
    typeof value.result === 'string' &&
    isOptionalArrayOf(value.messages, isMessage) &&
    isOptionalArrayOf(value.toolCalls, isToolCall) &&
    isOptionalString(value.input) &&
    isOptionalString(value.rawOutput)
  );
}

function parseTrace(value: unknown): AgentTrace | null {
  if (!isRecord(value)) return null;
  const steps = value.steps;
  if (!Array.isArray(steps) || steps.length !== 5 || !steps.every(isTraceStep)) return null;
  const stepIds = new Set(steps.map((step) => step.id));
  if (stepIds.size !== STEP_IDS.length) return null;
  if (
    typeof value.submissionId !== 'string' ||
    typeof value.savedAt !== 'string' ||
    typeof value.notice !== 'string' ||
    typeof value.noticeDetail !== 'string' ||
    typeof value.providerLabel !== 'string' ||
    typeof value.modelLabel !== 'string'
  ) {
    return null;
  }
  return value as unknown as AgentTrace;
}

export function apiBaseUrl(): string {
  const configured: unknown = import.meta.env.VITE_API_BASE_URL;
  const base =
    typeof configured === 'string' && configured.trim() ? configured.trim() : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, '');
}

async function loadLiveTrials(): Promise<LiveTrialMap | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), LIVE_TRIALS_TIMEOUT_MS);
  try {
    const response = await fetch(`${apiBaseUrl()}/api/trials/latest-by-submission`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.trials)) return null;
    const trials: LiveTrialMap = new Map();
    for (const item of payload.trials) {
      if (!isRecord(item)) continue;
      const submission = item.submission;
      if (!isRecord(submission) || typeof submission.id !== 'string' || !submission.id.trim()) {
        continue;
      }
      const id = submission.id;
      const trace = parseTrace(item.trace);
      trials.set(id, {
        submission: submission as unknown as Submission,
        trace: trace && trace.submissionId === id ? trace : null,
      });
    }
    return trials;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function fetchLiveTrials(): Promise<LiveTrialMap> {
  if (cachedLiveTrials) return Promise.resolve(cachedLiveTrials);
  if (!liveTrialsRequest) {
    const generation = liveTrialsGeneration;
    const request = loadLiveTrials()
      .then((trials) => {
        if (trials && generation === liveTrialsGeneration) {
          cachedLiveTrials = trials;
        }
        return trials ?? new Map<string, LiveTrial>();
      })
      .finally(() => {
        if (generation === liveTrialsGeneration) {
          liveTrialsRequest = null;
        }
      });
    liveTrialsRequest = request;
  }
  return liveTrialsRequest;
}

export function clearTrialCache(): void {
  cachedLiveTrials = null;
  liveTrialsRequest = null;
  liveTrialsGeneration += 1;
}

export async function fetchDemoPackets(): Promise<DemoPacket[]> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), DEMO_PACKETS_TIMEOUT_MS);
  try {
    const response = await fetch(`${apiBaseUrl()}/api/demo/packets`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.packets)) return [];
    const packets: DemoPacket[] = [];
    for (const item of payload.packets) {
      if (!isRecord(item)) continue;
      if (typeof item.id !== 'string' || !item.id.trim()) continue;
      const name =
        typeof item.business_name === 'string'
          ? item.business_name
          : typeof item.businessName === 'string'
            ? item.businessName
            : '';
      if (!name.trim()) continue;
      packets.push({ id: item.id.trim(), businessName: name.trim() });
    }
    return packets;
  } catch {
    return [];
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function sanitizeMessage(raw: string): string {
  let withoutControls = '';
  for (const char of raw) {
    const code = char.charCodeAt(0);
    withoutControls += code < 32 || code === 127 ? ' ' : char;
  }
  const cleaned = withoutControls.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 600) return cleaned;
  return `${cleaned.slice(0, 597)}...`;
}

async function readErrorMessage(response: Response): Promise<string | null> {
  try {
    const payload: unknown = await response.json();
    if (!isRecord(payload)) return null;
    const error = payload.error;
    if (typeof error === 'string' && error.trim()) return sanitizeMessage(error);
    if (isRecord(error) && typeof error.message === 'string' && error.message.trim()) {
      return sanitizeMessage(error.message);
    }
  } catch {
    return null;
  }
  return null;
}

export async function runDemoIntake(packetId: string): Promise<DemoIntakeResult> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), DEMO_INTAKE_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl()}/api/demo/intake`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ packet_id: packetId }),
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new Error(
          'Live intake timed out after 120 seconds. Check the backend and try again.',
        );
      }
      throw new Error(
        'The live intake request could not reach the backend. Check that it is running and try again.',
      );
    }

    if (!response.ok) {
      const message = await readErrorMessage(response);
      throw new Error(message ?? `Live intake failed with HTTP ${response.status}.`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('The backend returned an unreadable intake response. Try again.');
    }
    const submission = isRecord(payload) ? payload.submission : null;
    if (!isRecord(submission) || typeof submission.id !== 'string' || !submission.id.trim()) {
      throw new Error('The backend returned an unexpected intake response. Try again.');
    }
    const trace = parseTrace(isRecord(payload) ? payload.trace : null);
    return {
      submission: submission as unknown as Submission,
      trace: trace && trace.submissionId === submission.id ? trace : null,
      error: null,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}
