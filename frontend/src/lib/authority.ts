export type AuthorityLevel = 'underwriter' | 'senior' | 'cuo';
export type RoleId = 'assistant' | AuthorityLevel;
export type DecisionType = 'quote' | 'decline' | 'refer';
export type Readiness = 'ready' | 'needs_clarification';
export type SubmissionStatus = 'new' | 'in_review' | 'awaiting_broker' | 'awaiting_authority' | 'decided';

export interface User {
  id: RoleId;
  name: string;
  title: string;
  roleId: RoleId;
  initials: string;
  authorityLabel: string;
  authoritySummary: string;
}

export const USERS: Record<RoleId, User> = {
  assistant: {
    id: 'assistant',
    name: 'Priya Natarajan',
    title: 'Underwriting Assistant',
    roleId: 'assistant',
    initials: 'PN',
    authorityLabel: 'No decision authority',
    authoritySummary: 'Prepares files, checks the packet, and drafts broker clarifications.',
  },
  underwriter: {
    id: 'underwriter',
    name: 'Marcus Delgado',
    title: 'Underwriter',
    roleId: 'underwriter',
    initials: 'MD',
    authorityLabel: 'Up to $10M',
    authoritySummary: 'Quotes or declines up to $10M insured value. Refers larger files to a Senior Underwriter.',
  },
  senior: {
    id: 'senior',
    name: 'Elaine Okafor',
    title: 'Senior Underwriter',
    roleId: 'senior',
    initials: 'EO',
    authorityLabel: 'Above $10M up to $50M',
    authoritySummary: 'Handles files above $10M up to $50M. Refers larger files and exceptions to the Chief Underwriting Officer.',
  },
  cuo: {
    id: 'cuo',
    name: 'Thomas Rhee',
    title: 'Chief Underwriting Officer',
    roleId: 'cuo',
    initials: 'TR',
    authorityLabel: 'Above $50M and referred exceptions',
    authoritySummary: 'Final approval level for files above $50M and for referred appetite exceptions.',
  },
};

export const ROLE_ORDER: RoleId[] = ['assistant', 'underwriter', 'senior', 'cuo'];

export const AUTHORITY_RANK: Record<AuthorityLevel, number> = {
  underwriter: 1,
  senior: 2,
  cuo: 3,
};

export const AUTHORITY_LABEL: Record<AuthorityLevel, string> = {
  underwriter: 'Underwriter',
  senior: 'Senior Underwriter',
  cuo: 'Chief Underwriting Officer',
};

export const AUTHORITY_LIMIT: Record<AuthorityLevel, string> = {
  underwriter: 'up to $10M',
  senior: 'above $10M up to $50M',
  cuo: 'above $50M',
};

export const DECISION_LABEL: Record<DecisionType, string> = {
  quote: 'Quote',
  decline: 'Decline',
  refer: 'Refer',
};

export const DECISION_PAST_TENSE: Record<DecisionType, string> = {
  quote: 'Quoted',
  decline: 'Declined',
  refer: 'Referred',
};

export const DECISION_DESCRIPTION: Record<DecisionType, string> = {
  quote: 'Proceed to quote this submission.',
  decline: 'Decline the submission on its merits.',
  refer: 'Escalate to the next authority level.',
};

export const VALUE_LIMITS = {
  underwriterMax: 10_000_000,
  seniorMax: 50_000_000,
} as const;

export function authorityForValue(insuredValue: number): AuthorityLevel {
  if (insuredValue > VALUE_LIMITS.seniorMax) return 'cuo';
  if (insuredValue > VALUE_LIMITS.underwriterMax) return 'senior';
  return 'underwriter';
}

export function nextAuthority(level: AuthorityLevel): AuthorityLevel | null {
  if (level === 'underwriter') return 'senior';
  if (level === 'senior') return 'cuo';
  return null;
}

export function authorityLevelOfRole(role: RoleId): AuthorityLevel | null {
  return role === 'assistant' ? null : role;
}

export function userForAuthority(level: AuthorityLevel): User {
  return USERS[level];
}

export interface AuthoritySubject {
  insuredValue: number;
  appetite: ReadonlyArray<{ status: 'within' | 'exception' | 'unclear' }>;
}

export interface AuthorityRouting {
  valueAuthority: AuthorityLevel;
  requiredAuthority: AuthorityLevel;
  hasAppetiteException: boolean;
}

export function routingForSubmission(subject: AuthoritySubject): AuthorityRouting {
  const valueAuthority = authorityForValue(subject.insuredValue);
  const hasAppetiteException = subject.appetite.some((finding) => finding.status === 'exception');
  const requiredAuthority: AuthorityLevel = hasAppetiteException ? 'cuo' : valueAuthority;
  return { valueAuthority, requiredAuthority, hasAppetiteException };
}

export interface OptionEvaluation {
  allowed: boolean;
  reason?: string;
}

export interface DecisionEvaluation {
  role: RoleId;
  user: User;
  valueAuthority: AuthorityLevel;
  requiredAuthority: AuthorityLevel;
  hasAppetiteException: boolean;
  canQuoteOrDecline: boolean;
  options: Record<DecisionType, OptionEvaluation>;
  notice: {
    tone: 'info' | 'warning' | 'positive';
    title: string;
    body: string;
  };
  referTarget: AuthorityLevel | null;
  referTargetName: string | null;
}

function formatMillions(value: number): string {
  const millions = value / 1_000_000;
  return `$${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1)}M`;
}

export function evaluateDecision(subject: AuthoritySubject, role: RoleId): DecisionEvaluation {
  const user = USERS[role];
  const { valueAuthority, requiredAuthority, hasAppetiteException } = routingForSubmission(subject);
  const requiredLabel = AUTHORITY_LABEL[requiredAuthority];
  const requiredUser = userForAuthority(requiredAuthority);
  const actorLevel = authorityLevelOfRole(role);

  if (actorLevel === null) {
    const reason = 'Assistants prepare files and request clarifications. Only underwriters record quote, decline, or refer decisions.';
    return {
      role,
      user,
      valueAuthority,
      requiredAuthority,
      hasAppetiteException,
      canQuoteOrDecline: false,
      options: {
        quote: { allowed: false, reason },
        decline: { allowed: false, reason },
        refer: { allowed: false, reason },
      },
      notice: {
        tone: 'warning',
        title: 'Preparation role only',
        body: 'You can review the file and copy the broker clarification draft. Switch to an underwriter role to record a decision.',
      },
      referTarget: null,
      referTargetName: null,
    };
  }

  const actorRank = AUTHORITY_RANK[actorLevel];
  const qualifies = actorRank >= AUTHORITY_RANK[requiredAuthority];

  if (qualifies) {
    const isCuo = actorLevel === 'cuo';
    const referReason = isCuo
      ? 'The Chief Underwriting Officer is the final approval level. Record a quote or decline.'
      : undefined;

    let title = 'Within your authority';
    let body: string;

    if (hasAppetiteException && actorLevel === 'cuo') {
      title = 'Final authority for a referred exception';
      body = `This file carries an appetite exception and was routed to you as Chief Underwriting Officer. You may quote or decline.`;
    } else if (hasAppetiteException && actorRank > AUTHORITY_RANK[requiredAuthority]) {
      title = 'Acting above the required authority';
      body = `This file requires ${requiredLabel} authority. Your decision is permitted and recorded at your level.`;
    } else if (AUTHORITY_RANK[actorLevel] > AUTHORITY_RANK[requiredAuthority]) {
      title = 'Acting above the required authority';
      body = `This file requires ${requiredLabel} authority (${formatMillions(subject.insuredValue)} insured value). You may quote, decline, or refer.`;
    } else {
      body = hasAppetiteException
        ? 'This file carries an appetite exception. You hold the final approval level for referred exceptions. You may quote or decline.'
        : `The ${formatMillions(subject.insuredValue)} insured value is within ${AUTHORITY_LABEL[actorLevel]} authority (${AUTHORITY_LIMIT[actorLevel]}).`;
    }

    return {
      role,
      user,
      valueAuthority,
      requiredAuthority,
      hasAppetiteException,
      canQuoteOrDecline: true,
      options: {
        quote: { allowed: true },
        decline: { allowed: true },
        refer: { allowed: !isCuo, reason: referReason },
      },
      notice: { tone: 'positive', title, body },
      referTarget: isCuo ? null : nextAuthority(actorLevel),
      referTargetName: isCuo
        ? null
        : userForAuthority(nextAuthority(actorLevel) as AuthorityLevel).name,
    };
  }

  // The actor does not hold the required authority. Only a referral is allowed.
  const referTarget = AUTHORITY_RANK[requiredAuthority] > actorRank ? requiredAuthority : nextAuthority(actorLevel);
  const referTargetUser = referTarget ? userForAuthority(referTarget) : null;

  if (hasAppetiteException) {
    const reason = 'Appetite exceptions are always referred to the Chief Underwriting Officer, whatever the insured value.';
    return {
      role,
      user,
      valueAuthority,
      requiredAuthority,
      hasAppetiteException,
      canQuoteOrDecline: false,
      options: {
        quote: { allowed: false, reason },
        decline: { allowed: false, reason },
        refer: { allowed: true },
      },
      notice: {
        tone: 'warning',
        title: 'Appetite exception: referral required',
        body: `${reason} Refer this file to ${requiredUser.name}, Chief Underwriting Officer.`,
      },
      referTarget,
      referTargetName: referTargetUser?.name ?? null,
    };
  }

  const limitReason = `Requires ${requiredLabel} authority (${AUTHORITY_LIMIT[requiredAuthority]}). Your limit is ${AUTHORITY_LIMIT[actorLevel]}.`;
  return {
    role,
    user,
    valueAuthority,
    requiredAuthority,
    hasAppetiteException,
    canQuoteOrDecline: false,
    options: {
      quote: { allowed: false, reason: limitReason },
      decline: { allowed: false, reason: limitReason },
      refer: { allowed: true },
    },
    notice: {
      tone: 'warning',
      title: 'Referral required',
      body: `The ${formatMillions(subject.insuredValue)} insured value is above your ${AUTHORITY_LIMIT[actorLevel]} limit. Refer this file to ${requiredUser.name}, ${requiredLabel}.`,
    },
    referTarget,
    referTargetName: referTargetUser?.name ?? null,
  };
}

export function describeAuthorityCheck(subject: AuthoritySubject, role: RoleId, decision: DecisionType): string {
  const evaluation = evaluateDecision(subject, role);
  if (evaluation.role === 'assistant') {
    return 'Not permitted: assistant role has no decision authority.';
  }
  const value = formatMillions(subject.insuredValue);
  const actor = evaluation.user.title;
  if (decision === 'refer') {
    const target = evaluation.referTarget ? AUTHORITY_LABEL[evaluation.referTarget] : 'the next authority level';
    if (!evaluation.canQuoteOrDecline) {
      return `Referral required: ${actor} could not ${evaluation.hasAppetiteException ? 'quote or decline because an appetite exception is always referred' : `quote or decline at ${value} insured value`}. Routed to ${target}.`;
    }
    return `Permitted: ${actor} holds ${value} within authority (${AUTHORITY_LIMIT[evaluation.role as AuthorityLevel]}) and chose to refer to ${target}.`;
  }
  if (evaluation.hasAppetiteException) {
    return `Permitted at final approval: ${actor} decided a referred appetite exception at ${value} insured value.`;
  }
  return `Passed: ${actor} holds authority for ${value} insured value (${AUTHORITY_LIMIT[evaluation.role as AuthorityLevel]}).`;
}

export interface DecisionAuthorityCheck {
  ok: boolean;
  message: string;
  referTarget: AuthorityLevel | null;
  referTargetName: string | null;
}

export function validateDecisionAuthority(
  subject: AuthoritySubject,
  role: RoleId,
  decision: DecisionType,
): DecisionAuthorityCheck {
  const evaluation = evaluateDecision(subject, role);
  const option = evaluation.options[decision];
  const target = {
    referTarget: evaluation.referTarget,
    referTargetName: evaluation.referTargetName,
  };
  if (!option.allowed) {
    return { ok: false, message: option.reason ?? 'This decision is not permitted for your role.', ...target };
  }
  return { ok: true, message: describeAuthorityCheck(subject, role, decision), ...target };
}
