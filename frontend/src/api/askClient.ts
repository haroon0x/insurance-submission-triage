import type { Submission } from '../data/types';
import {
  ASK_MAX_HISTORY_TURNS,
  ASK_MAX_QUESTION_CHARS,
  canonicalCitation,
  collapseWhitespace,
  type AskHistoryTurn,
  type AskVisual,
} from '../lib/ask';
import { buildCheckSummary } from '../lib/checks';
import { getRouting } from '../lib/derive';
import { apiBaseUrl } from './trialClient';

export const ASK_MAX_HISTORY_ANSWER_CHARS = 4000;
export const ASK_TIMEOUT_MS = 60_000;

export interface AskResult {
  answer: string;
  citations: string[];
  visual: AskVisual | null;
}

export interface AskRequestContext {
  submission: Submission;
  checks: ReturnType<typeof buildCheckSummary>;
  routing: ReturnType<typeof getRouting>;
  question: string;
  history: AskHistoryTurn[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundHistory(history: readonly AskHistoryTurn[]): AskHistoryTurn[] {
  const bounded: AskHistoryTurn[] = [];
  for (const turn of history.slice(-ASK_MAX_HISTORY_TURNS)) {
    const question = collapseWhitespace(turn.question).slice(0, ASK_MAX_QUESTION_CHARS);
    const answer = collapseWhitespace(turn.answer).slice(0, ASK_MAX_HISTORY_ANSWER_CHARS);
    if (!question || !answer) continue;
    bounded.push({ question, answer });
  }
  return bounded;
}

/** Sends the current file's structured context, never document text or HTML. */
export function buildAskRequest(
  submission: Submission,
  question: string,
  history: readonly AskHistoryTurn[] = [],
): AskRequestContext {
  return {
    submission,
    checks: buildCheckSummary(submission),
    routing: getRouting(submission),
    question: collapseWhitespace(question).slice(0, ASK_MAX_QUESTION_CHARS),
    history: boundHistory(history),
  };
}

export function parseAskVisual(value: unknown): AskVisual | null {
  if (!isRecord(value)) return null;
  if (value.type === 'authority_path') return { type: 'authority_path' };
  if (
    value.type === 'exposure_bar' &&
    typeof value.locationId === 'string' &&
    value.locationId.trim()
  ) {
    return { type: 'exposure_bar', locationId: value.locationId.trim() };
  }
  return null;
}

export function parseAskResponse(value: unknown): AskResult {
  if (!isRecord(value)) {
    throw new Error('The backend returned an unexpected answer. Try again.');
  }
  const answer = typeof value.answer === 'string' ? value.answer.trim() : '';
  if (!answer) {
    throw new Error('The backend returned an empty answer. Try again.');
  }
  if (
    !Array.isArray(value.citations) ||
    !value.citations.every((item) => typeof item === 'string')
  ) {
    throw new Error('The backend returned an unexpected answer. Try again.');
  }
  const citations: string[] = [];
  for (const raw of value.citations) {
    const canonical = canonicalCitation(raw);
    if (canonical && !citations.includes(canonical)) citations.push(canonical);
  }
  return { answer, citations, visual: parseAskVisual(value.visual) };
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

export async function askFile(
  submission: Submission,
  question: string,
  history: readonly AskHistoryTurn[] = [],
): Promise<AskResult> {
  const body = buildAskRequest(submission, question, history);
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), ASK_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl()}/api/ask`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new Error('Reading this file timed out after 60 seconds. Try again.');
      }
      throw new Error(
        'Could not reach the backend. Check that it is running and try again.',
      );
    }

    if (!response.ok) {
      const message = await readErrorMessage(response);
      throw new Error(message ?? `The question could not be answered (HTTP ${response.status}).`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('The backend returned an unreadable answer. Try again.');
    }
    return parseAskResponse(payload);
  } finally {
    globalThis.clearTimeout(timer);
  }
}
