import { describe, expect, it } from 'vitest';
import {
  AUTHORITY_LABEL,
  USERS,
  authorityForValue,
  evaluateDecision,
  routingForSubmission,
  validateDecisionAuthority,
  type AuthoritySubject,
} from './authority';

function clean(insuredValue: number): AuthoritySubject {
  return { insuredValue, appetite: [{ status: 'within' }] };
}

function withException(insuredValue: number): AuthoritySubject {
  return { insuredValue, appetite: [{ status: 'within' }, { status: 'exception' }] };
}

describe('authorityForValue', () => {
  it('routes up to $10M to an underwriter, including the boundary', () => {
    expect(authorityForValue(5_900_000)).toBe('underwriter');
    expect(authorityForValue(9_999_999)).toBe('underwriter');
    expect(authorityForValue(10_000_000)).toBe('underwriter');
  });

  it('routes above $10M and up to $50M to a senior underwriter', () => {
    expect(authorityForValue(10_000_001)).toBe('senior');
    expect(authorityForValue(24_600_000)).toBe('senior');
    expect(authorityForValue(50_000_000)).toBe('senior');
  });

  it('routes above $50M to the Chief Underwriting Officer', () => {
    expect(authorityForValue(50_000_001)).toBe('cuo');
    expect(authorityForValue(62_400_000)).toBe('cuo');
  });
});

describe('routingForSubmission', () => {
  it('uses the value tier when appetite is within guide or only unclear', () => {
    expect(routingForSubmission(clean(4_900_000))).toEqual({
      valueAuthority: 'underwriter',
      requiredAuthority: 'underwriter',
      hasAppetiteException: false,
    });
    expect(routingForSubmission(clean(50_000_000))).toEqual({
      valueAuthority: 'senior',
      requiredAuthority: 'senior',
      hasAppetiteException: false,
    });
    expect(routingForSubmission({ insuredValue: 24_600_000, appetite: [{ status: 'unclear' }] })).toEqual({
      valueAuthority: 'senior',
      requiredAuthority: 'senior',
      hasAppetiteException: false,
    });
  });

  it('always raises an appetite exception to the Chief Underwriting Officer', () => {
    expect(routingForSubmission(withException(5_900_000))).toEqual({
      valueAuthority: 'underwriter',
      requiredAuthority: 'cuo',
      hasAppetiteException: true,
    });
    expect(routingForSubmission(withException(24_600_000)).requiredAuthority).toBe('cuo');
    expect(routingForSubmission(withException(62_400_000)).requiredAuthority).toBe('cuo');
  });
});

describe('evaluateDecision options', () => {
  it('gives the assistant no decision options at all', () => {
    const evaluation = evaluateDecision(clean(6_800_000), 'assistant');
    expect(evaluation.options.quote.allowed).toBe(false);
    expect(evaluation.options.decline.allowed).toBe(false);
    expect(evaluation.options.refer.allowed).toBe(false);
    expect(evaluation.canQuoteOrDecline).toBe(false);
    expect(evaluation.notice.tone).toBe('warning');
    expect(evaluation.notice.title).toBe('Preparation role only');
    expect(evaluation.referTarget).toBeNull();
  });

  it('lets an underwriter decide a clean file up to $10M and refer upward', () => {
    const evaluation = evaluateDecision(clean(6_800_000), 'underwriter');
    expect(evaluation.options.quote.allowed).toBe(true);
    expect(evaluation.options.decline.allowed).toBe(true);
    expect(evaluation.options.refer.allowed).toBe(true);
    expect(evaluation.notice.title).toBe('Within your authority');
    expect(evaluation.notice.body).toContain('$6.8M');
    expect(evaluation.notice.body).toContain('up to $10M');
    expect(evaluation.referTarget).toBe('senior');
    expect(evaluation.referTargetName).toBe(USERS.senior.name);
  });

  it('allows only referral for an underwriter on a clean senior-tier file', () => {
    const evaluation = evaluateDecision(clean(24_600_000), 'underwriter');
    expect(evaluation.options.quote.allowed).toBe(false);
    expect(evaluation.options.decline.allowed).toBe(false);
    expect(evaluation.options.refer.allowed).toBe(true);
    expect(evaluation.options.quote.reason).toContain('Requires Senior Underwriter authority');
    expect(evaluation.options.quote.reason).toContain('$50M');
    expect(evaluation.notice.title).toBe('Referral required');
    expect(evaluation.notice.body).toContain('$24.6M');
    expect(evaluation.notice.body).toContain(USERS.senior.name);
    expect(evaluation.referTarget).toBe('senior');
  });

  it('lets a senior underwriter decide a clean senior-tier file and refer to the CUO', () => {
    const evaluation = evaluateDecision(clean(24_600_000), 'senior');
    expect(evaluation.options.quote.allowed).toBe(true);
    expect(evaluation.options.decline.allowed).toBe(true);
    expect(evaluation.options.refer.allowed).toBe(true);
    expect(evaluation.notice.title).toBe('Within your authority');
    expect(evaluation.notice.body).toContain('$24.6M');
    expect(evaluation.notice.body).toContain('above $10M up to $50M');
    expect(evaluation.referTarget).toBe('cuo');
    expect(evaluation.referTargetName).toBe(USERS.cuo.name);
  });

  it('allows only referral for a senior underwriter on a clean CUO-tier file', () => {
    const evaluation = evaluateDecision(clean(62_400_000), 'senior');
    expect(evaluation.options.quote.allowed).toBe(false);
    expect(evaluation.options.decline.allowed).toBe(false);
    expect(evaluation.options.refer.allowed).toBe(true);
    expect(evaluation.options.decline.reason).toContain('Requires Chief Underwriting Officer authority');
    expect(evaluation.notice.title).toBe('Referral required');
    expect(evaluation.notice.body).toContain(USERS.cuo.name);
    expect(evaluation.referTarget).toBe('cuo');
  });

  it('lets the CUO quote or decline above $50M but never refer upward', () => {
    const evaluation = evaluateDecision(clean(62_400_000), 'cuo');
    expect(evaluation.options.quote.allowed).toBe(true);
    expect(evaluation.options.decline.allowed).toBe(true);
    expect(evaluation.options.refer.allowed).toBe(false);
    expect(evaluation.options.refer.reason).toContain('final approval level');
    expect(evaluation.notice.title).toBe('Within your authority');
    expect(evaluation.referTarget).toBeNull();
  });

  it('requires underwriters and seniors to refer an appetite exception to the CUO', () => {
    for (const role of ['underwriter', 'senior'] as const) {
      const evaluation = evaluateDecision(withException(5_900_000), role);
      expect(evaluation.options.quote.allowed).toBe(false);
      expect(evaluation.options.decline.allowed).toBe(false);
      expect(evaluation.options.refer.allowed).toBe(true);
      expect(evaluation.options.quote.reason).toContain('Appetite exceptions are always referred');
      expect(evaluation.notice.title).toBe('Appetite exception: referral required');
      expect(evaluation.notice.body).toContain('always referred to the Chief Underwriting Officer');
      expect(evaluation.notice.body).toContain(USERS.cuo.name);
      expect(evaluation.referTarget).toBe('cuo');
      expect(evaluation.referTargetName).toBe(USERS.cuo.name);
      expect(evaluation.valueAuthority).toBe('underwriter');
      expect(evaluation.requiredAuthority).toBe('cuo');
    }
  });

  it('gives the CUO final approval on a referred exception, even below $10M', () => {
    const evaluation = evaluateDecision(withException(5_900_000), 'cuo');
    expect(evaluation.options.quote.allowed).toBe(true);
    expect(evaluation.options.decline.allowed).toBe(true);
    expect(evaluation.options.refer.allowed).toBe(false);
    expect(evaluation.notice.title).toBe('Final authority for a referred exception');
    expect(evaluation.notice.body).toContain('You may quote or decline');
    expect(evaluation.referTarget).toBeNull();
  });
});

describe('validateDecisionAuthority', () => {
  it('rejects every decision for an assistant', () => {
    for (const decision of ['quote', 'decline', 'refer'] as const) {
      const check = validateDecisionAuthority(clean(6_800_000), 'assistant', decision);
      expect(check.ok).toBe(false);
      expect(check.message).toContain('Assistants prepare files');
    }
  });

  it('allows an in-authority referral and records the next authority as the target', () => {
    const check = validateDecisionAuthority(clean(6_800_000), 'underwriter', 'refer');
    expect(check.ok).toBe(true);
    expect(check.referTarget).toBe('senior');
    expect(check.referTargetName).toBe(USERS.senior.name);
    expect(check.message).toBe(
      'Permitted: Underwriter holds $6.8M within authority (up to $10M) and chose to refer to Senior Underwriter.',
    );
  });

  it('rejects quote and decline above the actor limit and explains the referral target', () => {
    const quote = validateDecisionAuthority(clean(24_600_000), 'underwriter', 'quote');
    expect(quote.ok).toBe(false);
    expect(quote.message).toContain('Requires Senior Underwriter authority');
    expect(quote.message).toContain('Your limit is up to $10M');

    const refer = validateDecisionAuthority(clean(24_600_000), 'underwriter', 'refer');
    expect(refer.ok).toBe(true);
    expect(refer.referTarget).toBe('senior');
    expect(refer.referTargetName).toBe(USERS.senior.name);
    expect(refer.message).toBe(
      'Referral required: Underwriter could not quote or decline at $24.6M insured value. Routed to Senior Underwriter.',
    );
  });

  it('routes a senior referral on a $62.4M file to the CUO', () => {
    const refer = validateDecisionAuthority(clean(62_400_000), 'senior', 'refer');
    expect(refer.ok).toBe(true);
    expect(refer.referTarget).toBe('cuo');
    expect(refer.referTargetName).toBe(USERS.cuo.name);
    expect(refer.message).toBe(
      'Referral required: Senior Underwriter could not quote or decline at $62.4M insured value. Routed to Chief Underwriting Officer.',
    );
  });

  it('records the appetite exception as the reason a referral is required', () => {
    const refer = validateDecisionAuthority(withException(5_900_000), 'underwriter', 'refer');
    expect(refer.ok).toBe(true);
    expect(refer.referTarget).toBe('cuo');
    expect(refer.referTargetName).toBe(USERS.cuo.name);
    expect(refer.message).toBe(
      'Referral required: Underwriter could not quote or decline because an appetite exception is always referred. Routed to Chief Underwriting Officer.',
    );

    const seniorRefer = validateDecisionAuthority(withException(5_900_000), 'senior', 'refer');
    expect(seniorRefer.ok).toBe(true);
    expect(seniorRefer.referTarget).toBe('cuo');
    expect(seniorRefer.message).toContain('Senior Underwriter could not quote or decline');
    expect(seniorRefer.message).toContain('Routed to Chief Underwriting Officer');
  });

  it('records a CUO decision on a referred exception as permitted at final approval', () => {
    const quote = validateDecisionAuthority(withException(5_900_000), 'cuo', 'quote');
    expect(quote.ok).toBe(true);
    expect(quote.message).toBe(
      'Permitted at final approval: Chief Underwriting Officer decided a referred appetite exception at $5.9M insured value.',
    );
    expect(quote.referTarget).toBeNull();

    const decline = validateDecisionAuthority(withException(5_900_000), 'cuo', 'decline');
    expect(decline.ok).toBe(true);
    expect(decline.message).toContain('Permitted at final approval');

    const refer = validateDecisionAuthority(withException(5_900_000), 'cuo', 'refer');
    expect(refer.ok).toBe(false);
    expect(refer.message).toContain('final approval level');
  });

  it('records an in-authority CUO decision above $50M', () => {
    const quote = validateDecisionAuthority(clean(62_400_000), 'cuo', 'quote');
    expect(quote.ok).toBe(true);
    expect(quote.message).toBe(
      'Passed: Chief Underwriting Officer holds authority for $62.4M insured value (above $50M).',
    );
  });

  it('exposes readable authority labels for every level', () => {
    expect(AUTHORITY_LABEL).toEqual({
      underwriter: 'Underwriter',
      senior: 'Senior Underwriter',
      cuo: 'Chief Underwriting Officer',
    });
  });
});
