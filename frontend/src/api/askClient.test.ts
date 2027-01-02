import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import { buildCheckSummary } from '../lib/checks';
import { getRouting } from '../lib/derive';
import {
  askFile,
  buildAskRequest,
  parseAskResponse,
  ASK_MAX_HISTORY_ANSWER_CHARS,
  ASK_TIMEOUT_MS,
} from './askClient';

function submission(id: string): Submission {
  const found = SUBMISSIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Missing demo submission ${id}`);
  return found;
}

const sable = submission('TAR-2026-0125');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('buildAskRequest', () => {
  it('sends the submission with computed checks and routing', () => {
    const body = buildAskRequest(sable, '  What   is missing?  ');
    expect(body.submission).toBe(sable);
    expect(body.checks).toEqual(buildCheckSummary(sable));
    expect(body.routing).toEqual(getRouting(sable));
    expect(body.question).toBe('What is missing?');
    expect(body.history).toEqual([]);
    expect('rawText' in body.submission).toBe(false);
  });

  it('bounds history to the last four exchanges and caps field lengths', () => {
    const history = Array.from({ length: 6 }, (_, index) => ({
      question: `  Question   ${index}  `,
      answer: index === 4 ? 'b'.repeat(ASK_MAX_HISTORY_ANSWER_CHARS + 100) : `Answer ${index}`,
    }));
    const body = buildAskRequest(sable, 'x'.repeat(600), history);
    expect(body.question).toHaveLength(500);
    expect(body.history).toHaveLength(4);
    expect(body.history.map((turn) => turn.question)).toEqual([
      'Question 2',
      'Question 3',
      'Question 4',
      'Question 5',
    ]);
    expect(body.history[2].answer).toHaveLength(ASK_MAX_HISTORY_ANSWER_CHARS);
  });

  it('drops blank history turns', () => {
    const body = buildAskRequest(sable, 'Why?', [
      { question: '  ', answer: 'No question' },
      { question: 'What?', answer: '   ' },
      { question: 'Which?', answer: 'That one.' },
    ]);
    expect(body.history).toEqual([{ question: 'Which?', answer: 'That one.' }]);
  });
});

describe('parseAskResponse', () => {
  it('accepts an answer with allowlisted citations and no visual', () => {
    expect(
      parseAskResponse({
        answer: 'The insured value is $5.9M.',
        citations: ['Overview'],
        visual: null,
      }),
    ).toEqual({
      answer: 'The insured value is $5.9M.',
      citations: ['Overview'],
      visual: null,
    });
  });

  it('normalizes citations and drops unknown or duplicate labels', () => {
    const parsed = parseAskResponse({
      answer: 'One location.',
      citations: ['review  checks', 'Weather', 'Appetite', 'Review checks', 'Report'],
      visual: null,
    });
    expect(parsed.citations).toEqual(['Review checks', 'Appetite', 'Report']);
  });

  it('accepts allowlisted visuals and drops malformed ones', () => {
    expect(
      parseAskResponse({
        answer: 'Authority path.',
        citations: ['Authority path'],
        visual: { type: 'authority_path' },
      }).visual,
    ).toEqual({ type: 'authority_path' });

    expect(
      parseAskResponse({
        answer: 'Exposure.',
        citations: ['Exposure'],
        visual: { type: 'exposure_bar', locationId: ' sable-loc-1 ' },
      }).visual,
    ).toEqual({ type: 'exposure_bar', locationId: 'sable-loc-1' });

    expect(
      parseAskResponse({
        answer: 'Odd visual.',
        citations: [],
        visual: { type: 'pie_chart' },
      }).visual,
    ).toBeNull();

    expect(
      parseAskResponse({
        answer: 'Missing id.',
        citations: [],
        visual: { type: 'exposure_bar' },
      }).visual,
    ).toBeNull();
  });

  it('rejects malformed response shapes with sanitized errors', () => {
    expect(() => parseAskResponse(null)).toThrow('unexpected answer');
    expect(() => parseAskResponse({ answer: '   ', citations: [] })).toThrow('empty answer');
    expect(() => parseAskResponse({ answer: 'Fine.', citations: 'Overview' })).toThrow(
      'unexpected answer',
    );
    expect(() => parseAskResponse({ answer: 'Fine.', citations: [1] })).toThrow(
      'unexpected answer',
    );
  });
});

describe('askFile', () => {
  it('posts the structured file context to the ask endpoint', async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(
      async () =>
        new Response(
          JSON.stringify({
            answer: 'The file has one location in Tampa, Florida.',
            citations: ['Overview'],
            visual: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await askFile(sable, 'How many locations?', [
      { question: 'Earlier question?', answer: 'Earlier answer.' },
    ]);
    expect(result).toEqual({
      answer: 'The file has one location in Tampa, Florida.',
      citations: ['Overview'],
      visual: null,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:8000/api/ask');
    expect(init?.method).toBe('POST');
    const sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect((sent.submission as { id: string }).id).toBe('TAR-2026-0125');
    expect(sent.checks).toEqual(buildCheckSummary(sable));
    expect(sent.routing).toEqual(getRouting(sable));
    expect(sent.question).toBe('How many locations?');
    expect(sent.history).toEqual([{ question: 'Earlier question?', answer: 'Earlier answer.' }]);
  });

  it('throws the sanitized backend error message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: {
                code: 'fallback_failed',
                message: 'Primary call failed.   OpenCode Go call failed.',
              },
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    await expect(askFile(sable, 'Why?')).rejects.toThrow(
      'Primary call failed. OpenCode Go call failed.',
    );
  });

  it('reports an unreachable backend without raw network errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    await expect(askFile(sable, 'Why?')).rejects.toThrow('Could not reach the backend');
  });

  it('times out after 60 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }),
      ),
    );
    const pending = askFile(sable, 'Why?');
    const assertion = expect(pending).rejects.toThrow('timed out after 60 seconds');
    await vi.advanceTimersByTimeAsync(ASK_TIMEOUT_MS);
    await assertion;
  });
});
