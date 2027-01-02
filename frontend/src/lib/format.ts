/** The demo is dated around December 30, 2026. All formatting uses the underwriting desk timezone. */
export const DEMO_NOW_ISO = '2026-12-30T16:40:00-06:00';
export const DEMO_NOW = new Date(DEMO_NOW_ISO);
export const DEMO_DATE_LABEL = 'December 30, 2026';
export const DESK_TIME_ZONE = 'America/Chicago';

const currencyFull = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const numberFull = new Intl.NumberFormat('en-US');

const dateShort = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: DESK_TIME_ZONE,
});

const dateTimeShort = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: DESK_TIME_ZONE,
});

const dateTimeWithZone = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: DESK_TIME_ZONE,
  timeZoneName: 'short',
});

const timeOnly = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: DESK_TIME_ZONE,
  timeZoneName: 'short',
});

export function formatCurrency(value: number): string {
  return currencyFull.format(value);
}

export function formatMillions(value: number, maxDigits = 2): string {
  if (value >= 1_000_000) {
    const millions = Number((value / 1_000_000).toFixed(maxDigits));
    return `$${millions}M`;
  }
  return currencyFull.format(value);
}

const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: DESK_TIME_ZONE,
});

const clock = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: DESK_TIME_ZONE,
});

export function formatMonthDay(iso: string): string {
  return monthDay.format(new Date(iso));
}

export function formatClock(iso: string): string {
  return clock.format(new Date(iso));
}

export function formatNumber(value: number): string {
  return numberFull.format(value);
}

const monthYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: DESK_TIME_ZONE,
});

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar dates without a time use noon UTC so the desk timezone keeps the same day. */
function toDeskDate(value: string): Date {
  return DATE_ONLY.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
}

export function formatDate(iso: string): string {
  return dateShort.format(toDeskDate(iso));
}

export function formatMonthYear(iso: string): string {
  return monthYear.format(toDeskDate(iso));
}

export function formatDateTime(iso: string): string {
  return dateTimeShort.format(new Date(iso));
}

export function formatDateTimeWithZone(iso: string): string {
  return dateTimeWithZone.format(new Date(iso));
}

export function formatTime(iso: string): string {
  return timeOnly.format(new Date(iso));
}

/** Whole days from an ISO date (or date-time) to the demo date. */
export function daysBetween(fromIso: string, to: Date = DEMO_NOW): number {
  const from = new Date(fromIso);
  const fromUtc = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const toUtc = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function possessive(name: string): string {
  return name.endsWith('s') ? `${name}'` : `${name}'s`;
}

/** Mock clock for new events in the demo so all timestamps stay inside the December 30, 2026 scenario. */
let demoClock = new Date(DEMO_NOW_ISO);

export function resetDemoClock(): void {
  demoClock = new Date(DEMO_NOW_ISO);
}

export function advanceDemoClockTo(iso: string): void {
  const next = new Date(iso);
  if (next.getTime() > demoClock.getTime()) {
    demoClock = next;
  }
}

export function nextDemoTimestamp(): string {
  demoClock = new Date(Math.max(demoClock.getTime(), DEMO_NOW.getTime()) + 60_000);
  return demoClock.toISOString();
}
