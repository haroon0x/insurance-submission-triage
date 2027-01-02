import { describe, expect, it } from 'vitest';
import { SUBMISSIONS } from '../data/submissions';
import type { Submission } from '../data/types';
import { reportBlockSummary } from '../lib/report';
import {
  EXTRACTION_SYSTEM_PROMPT,
  REPORT_SYSTEM_PROMPT,
  RESEARCH_SYSTEM_PROMPT,
  TRACE_NOTICE,
  buildAgentTrace,
  type AgentTraceStep,
  type AgentTraceStepId,
} from './agentTrace';

function byId(id: string): Submission {
  const submission = SUBMISSIONS.find((item) => item.id === id);
  if (!submission) throw new Error(`Missing demo submission ${id}`);
  return submission;
}

function stepFor(submission: Submission, id: AgentTraceStepId): AgentTraceStep {
  const step = buildAgentTrace(submission).steps.find((item) => item.id === id);
  if (!step) throw new Error(`Missing ${id} step`);
  return step;
}

function parseJson(text: string | undefined): Record<string, unknown> {
  if (!text) throw new Error('Expected JSON output');
  return JSON.parse(text) as Record<string, unknown>;
}

describe('agent trace structure', () => {
  it('has five ordered steps with code and LLM steps separated', () => {
    for (const submission of SUBMISSIONS) {
      const trace = buildAgentTrace(submission);
      expect(trace.submissionId, submission.id).toBe(submission.id);
      expect(trace.savedAt, submission.id).toBe(submission.report.preparedAt);
      expect(trace.notice, submission.id).toBe(TRACE_NOTICE);
      expect(trace.notice, submission.id).toContain('not a live model run');
      expect(trace.providerLabel.length, submission.id).toBeGreaterThan(0);
      expect(trace.modelLabel.length, submission.id).toBeGreaterThan(0);
      expect(trace.steps.map((step) => step.id), submission.id).toEqual([
        'intake',
        'extraction',
        'research',
        'report',
        'checks',
      ]);
      expect(trace.steps.map((step) => step.kind), submission.id).toEqual(['code', 'llm', 'llm', 'llm', 'code']);

      for (const step of trace.steps) {
        expect(step.title.length, `${submission.id}: ${step.id}`).toBeGreaterThan(2);
        expect(step.summary.length, `${submission.id}: ${step.id}`).toBeGreaterThan(20);
        expect(step.result.length, `${submission.id}: ${step.id}`).toBeGreaterThan(20);
        if (step.kind === 'llm') {
          expect(step.messages?.map((message) => message.role), `${submission.id}: ${step.id}`).toEqual([
            'system',
            'user',
          ]);
          expect(step.messages?.[0]?.content.length, `${submission.id}: ${step.id}`).toBeGreaterThan(120);
          expect(step.messages?.[1]?.content.length, `${submission.id}: ${step.id}`).toBeGreaterThan(80);
          expect(step.rawOutput?.length, `${submission.id}: ${step.id}`).toBeGreaterThan(40);
          expect(step.input, `${submission.id}: ${step.id}`).toBeUndefined();
        } else {
          expect(step.input?.length, `${submission.id}: ${step.id}`).toBeGreaterThan(20);
          expect(step.messages, `${submission.id}: ${step.id}`).toBeUndefined();
          expect(step.rawOutput, `${submission.id}: ${step.id}`).toBeUndefined();
          expect(step.toolCalls, `${submission.id}: ${step.id}`).toBeUndefined();
        }
      }

      const times = trace.steps.map((step) => new Date(step.at).getTime());
      expect(times, submission.id).toEqual([...times].sort((a, b) => a - b));
      expect(times[0], submission.id).toBe(new Date(submission.receivedAt).getTime());
      expect(times[times.length - 1], submission.id).toBeLessThanOrEqual(
        new Date(submission.report.preparedAt).getTime(),
      );
    }
  });

  it('keeps the no-decision rule in every system prompt', () => {
    for (const prompt of [EXTRACTION_SYSTEM_PROMPT, RESEARCH_SYSTEM_PROMPT, REPORT_SYSTEM_PROMPT]) {
      expect(prompt).toContain('Never recommend, suggest, approve, decline, quote, or refer.');
    }
    expect(RESEARCH_SYSTEM_PROMPT).toContain('matches both the business name and at least one location anchor');
    expect(REPORT_SYSTEM_PROMPT).toContain('It never grades the file');
  });
});

describe('extraction step', () => {
  it('sends document excerpts and returns structured facts matching the overview', () => {
    const halstead = byId('TAR-2026-0124');
    const step = stepFor(halstead, 'extraction');
    const user = step.messages?.[1]?.content ?? '';
    expect(user).toContain('TAR-2026-0124-AF.pdf');
    expect(user).toContain('TAR-2026-0124-Schedule.xlsx');
    expect(user).toContain('Total insured value stated on this form: $6,800,000');
    expect(user).toContain('Total insured value: $6,800,000');

    const raw = parseJson(step.rawOutput);
    expect((raw.business as Record<string, unknown>).legal_name).toBe('Halstead Precision Metalworks, Inc.');
    expect(raw.locations).toHaveLength(1);
    expect(raw.conflicts).toEqual([]);
    expect(raw.missing_fields).toEqual([]);
    expect((raw.claims as Record<string, unknown>).received).toBe(true);
    expect((raw.claims as Record<string, unknown>).total_incurred).toBe(31_500);
    expect(step.result).toContain('Building details complete for 1 location.');
    expect(step.result).toContain('Claims history issued Dec 12, 2026 mapped.');
  });

  it('keeps both figures visible when the form and schedule disagree', () => {
    const wren = byId('TAR-2026-0122');
    const step = stepFor(wren, 'extraction');
    const user = step.messages?.[1]?.content ?? '';
    expect(user).toContain('Total insured value stated on this form: $4,200,000');
    expect(user).toContain('Total insured value: $4,900,000');

    const raw = parseJson(step.rawOutput);
    expect(raw.conflicts).toEqual([
      {
        field: 'Total insured value',
        application_form: '$4,200,000',
        schedule: '$4,900,000',
      },
    ]);
    expect(step.result).toContain('1 form-versus-schedule conflict recorded.');
  });

  it('reports missing building details and missing claims without filling gaps', () => {
    const sycamore = parseJson(stepFor(byId('TAR-2026-0123'), 'extraction').rawOutput);
    expect(sycamore.missing_fields).toEqual([
      'Location 2 building details: construction class, number of stories, year built, sprinkler status, building area, roof age',
    ]);
    const sycamoreLocations = sycamore.locations as Array<Record<string, unknown>>;
    expect((sycamoreLocations[1]?.building as Record<string, unknown>).construction).toBeNull();

    const oakhaven = byId('TAR-2026-0121');
    const step = stepFor(oakhaven, 'extraction');
    const raw = parseJson(step.rawOutput);
    expect((raw.claims as Record<string, unknown>).received).toBe(false);
    expect(raw.missing_fields).toEqual(['Claims history: not received']);
    expect(step.messages?.[1]?.content).toContain('Not included in the packet:');
    expect(step.result).toContain('No claims history received.');
    expect(step.summary).toContain('3 of 4 expected documents');
  });
});

describe('research step', () => {
  it('records each search query as a tool call and returns no verified findings', () => {
    for (const submission of SUBMISSIONS) {
      const step = stepFor(submission, 'research');
      const { research } = submission;
      expect(step.toolCalls, submission.id).toHaveLength(research.queries.length);
      step.toolCalls?.forEach((call, index) => {
        expect(call.name, submission.id).toBe('search_web');
        expect(JSON.parse(call.arguments).query, submission.id).toBe(research.queries[index]?.query);
      });

      const raw = parseJson(step.rawOutput);
      expect(raw.status, submission.id).toBe('no_verified_match');
      expect(raw.findings, submission.id).toEqual([]);
      expect(raw.rejected, submission.id).toHaveLength(research.rejected.length);
      for (const rejected of research.rejected) {
        expect(step.rawOutput, `${submission.id}: ${rejected.title}`).toContain(rejected.url);
        expect(step.rawOutput, `${submission.id}: ${rejected.title}`).toContain(rejected.reason);
        expect(
          step.toolCalls?.some((call) => call.result.includes(rejected.url)),
          `${submission.id}: ${rejected.title}`,
        ).toBe(true);
      }
      expect(step.result, submission.id).toContain('No verified public information found');
      expect(step.result, submission.id).toContain('submission facts, checks, and routing are unchanged');
    }
  });

  it('shows an empty result when a query produced no candidate to reject', () => {
    const step = stepFor(byId('TAR-2026-0124'), 'research');
    expect(step.toolCalls?.[1]?.result).toBe('No results returned.');
    const sycamore = stepFor(byId('TAR-2026-0123'), 'research');
    expect(sycamore.toolCalls?.[1]?.result).toContain('W Sycamore Dr LLC');
  });
});

describe('report composition step', () => {
  it('returns the same blocks stored on the preparation report', () => {
    for (const submission of SUBMISSIONS) {
      const step = stepFor(submission, 'report');
      const raw = parseJson(step.rawOutput);
      expect(raw.blocks, submission.id).toEqual(submission.report.blocks);
      expect(step.result, submission.id).toContain(reportBlockSummary(submission.report.blocks));
      expect(step.messages?.[1]?.content, submission.id).toContain('"allowed_block_types"');
      expect(step.messages?.[1]?.content, submission.id).toContain('"extracted_facts"');
      expect(step.summary, submission.id).toContain('It made no decision.');
    }
  });

  it('feeds checks and research into the report prompt', () => {
    const sable = stepFor(byId('TAR-2026-0125'), 'report');
    const user = sable.messages?.[1]?.content ?? '';
    expect(user).toContain('"appetite_exception": true');
    expect(user).toContain('"required_authority": "Chief Underwriting Officer"');
    expect(user).toContain('"status": "no_verified_match"');
    const wren = stepFor(byId('TAR-2026-0122'), 'report');
    const wrenUser = wren.messages?.[1]?.content ?? '';
    expect(wrenUser).toContain('"difference": "$700,000"');
  });
});

describe('checks and routing step', () => {
  it('prints five fixed checks plus authority and readiness for every file', () => {
    for (const submission of SUBMISSIONS) {
      const step = stepFor(submission, 'checks');
      const checkLines = step.result.split('\n').filter((line) => /^\[(pass|action|referral)\]/.test(line));
      expect(checkLines, submission.id).toHaveLength(5);
      expect(step.result, submission.id).toContain('Authority and readiness');
      expect(step.summary, submission.id).toMatch(/no model call\./i);
    }
  });

  it('reflects each file routing outcome', () => {
    expect(stepFor(byId('TAR-2026-0124'), 'checks').result).toContain('Required authority: Underwriter');
    expect(stepFor(byId('TAR-2026-0125'), 'checks').result).toContain(
      'Required authority: Chief Underwriting Officer (appetite exception, always referred)',
    );
    expect(stepFor(byId('TAR-2026-0120'), 'checks').result).toContain('Required authority: Senior Underwriter');
    expect(stepFor(byId('TAR-2026-0119'), 'checks').result).toContain('Required authority: Chief Underwriting Officer');
    expect(stepFor(byId('TAR-2026-0123'), 'checks').result).toContain('[action] Building details complete');
    expect(stepFor(byId('TAR-2026-0121'), 'checks').result).toContain('[action] Claims history current');
    expect(stepFor(byId('TAR-2026-0122'), 'checks').result).toContain('[action] Form agrees with schedule');
    expect(stepFor(byId('TAR-2026-0125'), 'checks').result).toContain('[referral] Appetite exception found');
  });
});
