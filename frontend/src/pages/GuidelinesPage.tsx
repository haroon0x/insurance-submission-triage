import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight } from '@phosphor-icons/react';
import {
  AUTHORITY_TIERS,
  DEMO_GUIDE,
  DEMO_GUIDE_META,
  DEMO_GUIDE_RULES,
} from '../data/appetiteGuide';
import { USERS } from '../lib/authority';
import { cn } from '../lib/cn';
import { buttonClassName } from '../components/ui/buttonStyles';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const SECTIONS = [
  { id: 'authority', label: 'Decision authority' },
  { id: 'checklist', label: 'Readiness checklist' },
  { id: 'rules', label: 'Review rules' },
  { id: 'appetite', label: 'Appetite guide' },
  { id: 'demo-notes', label: 'Demo notes' },
] as const;

const DEMO_BEHAVIOR = [
  {
    title: 'Mock connectors only',
    detail:
      'Eight sample submissions dated December 28 to 30, 2026. No real inbox, policy system, or broker email is connected.',
  },
  {
    title: 'Saved in this browser',
    detail: 'Role and decisions are saved in this browser. Reset demo under Demo data clears them.',
  },
  {
    title: 'Audit trail and demo clock',
    detail:
      'Each decision adds an audit entry: reason, authority check, and information held. Demo clock: December 30, 2026, plus one minute per event.',
  },
  {
    title: 'A person decides',
    detail:
      'The agent prepares the report. It never suggests or records a decision, sends email, or moves a file.',
  },
];

function SectionHeading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={`${id}-heading`} className="text-section text-ink">
      {children}
    </h2>
  );
}

function ListColumn({
  title,
  items,
  tone,
  columns = 1,
}: {
  title: string;
  items: readonly string[];
  tone: 'within' | 'referred';
  columns?: 1 | 2;
}) {
  const within = tone === 'within';
  return (
    <div>
      <p className={cn('text-meta font-semibold', within ? 'text-success' : 'text-danger')}>{title}</p>
      <ul className={cn('mt-1.5 grid gap-x-4 gap-y-1', columns === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
        {items.map((item) => (
          <li key={item} className="flex items-start gap-1.5 text-meta leading-5 text-ink-soft">
            <span
              aria-hidden="true"
              className={cn('mt-[7px] size-1 shrink-0 rounded-full', within ? 'bg-success' : 'bg-danger')}
            />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GuideColumn({
  title,
  refText,
  within,
  referred,
  withinColumns = 1,
}: {
  title: string;
  refText: string;
  within: readonly string[];
  referred: readonly string[];
  withinColumns?: 1 | 2;
}) {
  return (
    <div className="border-t border-line pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 className="text-small font-semibold text-ink">{title}</h3>
        <p className="text-meta text-ink-muted">{refText}</p>
      </div>
      <div className="mt-2.5">
        <ListColumn title="Within the demo guide" items={within} tone="within" columns={withinColumns} />
      </div>
      <div className="mt-3">
        <ListColumn title="Referred to the Chief Underwriting Officer" items={referred} tone="referred" />
      </div>
    </div>
  );
}

function ScenarioLink({
  title,
  description,
  scenario,
  to,
  actionLabel,
}: {
  title: string;
  description: string;
  scenario: string;
  to: string;
  actionLabel: string;
}) {
  return (
    <div className="border-t border-line pt-4">
      <h3 className="text-small font-semibold text-ink">{title}</h3>
      <p className="mt-1 text-meta leading-5 text-ink-muted">{description}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <code className="rounded-control bg-inset px-1.5 py-0.5 font-mono text-meta leading-4 text-ink-soft">
          {scenario}
        </code>
        <Link to={to} className={buttonClassName({ variant: 'secondary', size: 'sm' })}>
          {actionLabel}
        </Link>
      </div>
    </div>
  );
}

export function GuidelinesPage() {
  useDocumentTitle('Guidelines');

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 sm:px-6 lg:px-8">
      <header className="max-w-[68ch]">
        <Link
          to="/queue"
          className="press -ml-2.5 inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-small font-medium text-ink-soft outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft size={14} weight="bold" aria-hidden="true" />
          Queue
        </Link>
        <h1 className="mt-3 text-title font-bold text-ink">Underwriting guidelines</h1>
        <p className="mt-2 text-body leading-6 text-ink-muted">
          Demo rules for checks, authority, and reports. All lists and thresholds are sample data.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Guidelines sections" className="hidden lg:block">
          <ul className="sticky top-24 flex flex-col gap-1">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="press block rounded-full px-3.5 py-2 text-small font-medium text-ink-muted outline-none hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="panel flex min-w-0 max-w-[820px] flex-col gap-12 px-6 py-8 sm:px-10 sm:py-10">
          <section id="authority" className="scroll-mt-20" aria-labelledby="authority-heading">
            <SectionHeading id="authority">Decision authority</SectionHeading>
            <p className="mt-1.5 max-w-[68ch] text-small leading-5 text-ink-muted">
              Authority follows insured value, except appetite exceptions, which always go to the Chief Underwriting
              Officer.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-3">
              {AUTHORITY_TIERS.map((tier) => {
                const holder = USERS[tier.level];
                return (
                  <div key={tier.level} className="border-t border-line pt-3.5">
                    <h3 className="text-small font-semibold text-ink">{tier.title}</h3>
                    <p className="mt-0.5 font-mono text-meta font-medium text-ink-soft tabular-nums">{tier.range}</p>
                    <p className="mt-1.5 text-meta leading-5 text-ink-soft">{tier.detail}</p>
                    <p className="mt-1.5 text-meta leading-5 text-ink-muted">
                      Demo holder: <span className="font-medium text-ink-soft">{holder.name}</span>
                    </p>
                  </div>
                );
              })}
            </div>

            <dl className="mt-5 divide-y divide-line border-y border-line">
              <div className="py-3">
                <dt className="text-small font-semibold text-ink">Referral rule</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-soft">{DEMO_GUIDE_RULES.referralRule}</dd>
                <dd className="mt-1 text-meta text-ink-muted">{DEMO_GUIDE_RULES.referralRuleRef}</dd>
              </div>
              <div className="py-3">
                <dt className="text-small font-semibold text-ink">Role limits in this demo</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-soft">
                  {USERS.assistant.name} prepares files and drafts but cannot decide. Underwriters below the required
                  authority can only refer. The Chief Underwriting Officer cannot refer upward.
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-meta leading-5 text-ink-muted">
              Every decision is checked against the acting role.
            </p>
          </section>

          <section id="checklist" className="scroll-mt-20" aria-labelledby="checklist-heading">
            <SectionHeading id="checklist">Decision-ready checklist</SectionHeading>
            <p className="mt-1.5 max-w-[68ch] text-small leading-5 text-ink-muted">
              Checks before a file is marked decision-ready. A ready file can still be declined or referred.
            </p>

            <ol className="mt-4 divide-y divide-line border-y border-line">
              {DEMO_GUIDE_RULES.readiness.map((item, index) => (
                <li key={item} className="flex items-start gap-3 py-2.5">
                  <span className="mt-0.5 shrink-0 font-mono text-meta text-ink-muted tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <p className="text-small leading-5 text-ink-soft">{item}</p>
                </li>
              ))}
            </ol>

            <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="border-t border-line pt-2.5">
                <dt className="text-small font-semibold text-ink">Agent boundary</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-muted">
                  Prepares the report, flags gaps, and drafts broker requests. Never suggests or records a decision,
                  and never sends email.
                </dd>
              </div>
              <div className="border-t border-line pt-2.5">
                <dt className="text-small font-semibold text-ink">Human decision</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-muted">
                  A person with the required authority records quote, decline, or refer with a reason. Every version
                  stays in the audit.
                </dd>
              </div>
            </dl>
          </section>

          <section id="rules" className="scroll-mt-20" aria-labelledby="rules-heading">
            <SectionHeading id="rules">Review rules</SectionHeading>
            <p className="mt-1.5 max-w-[68ch] text-small leading-5 text-ink-muted">
              Checks applied to every packet.
            </p>

            <dl className="mt-4 divide-y divide-line border-y border-line">
              <div className="py-3">
                <dt className="text-small font-semibold text-ink">Claims history</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-soft">{DEMO_GUIDE_RULES.claimsRule}</dd>
                <dd className="mt-1 text-meta text-ink-muted">{DEMO_GUIDE_RULES.claimsRuleRef}</dd>
              </div>
              <div className="py-3">
                <dt className="text-small font-semibold text-ink">Common gaps</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-soft">{DEMO_GUIDE_RULES.commonGaps}</dd>
                <dd className="mt-1 text-meta text-ink-muted">Observed in the demo submissions</dd>
              </div>
              <div className="py-3">
                <dt className="text-small font-semibold text-ink">Loss signal</dt>
                <dd className="mt-1 text-meta leading-5 text-ink-soft">{DEMO_GUIDE_RULES.lossSignal}</dd>
                <dd className="mt-1 text-meta text-ink-muted">{DEMO_GUIDE_RULES.lossSignalRef}</dd>
              </div>
            </dl>

            <p className="mt-3 text-meta leading-5 text-ink-muted">
              Readiness is a guide, not a hard block. A person can still decide while items are open; they are saved
              with the decision.
            </p>
          </section>

          <section id="appetite" className="scroll-mt-20" aria-labelledby="appetite-heading">
            <SectionHeading id="appetite">Demo appetite guide</SectionHeading>
            <p className="mt-1.5 max-w-[68ch] text-small leading-5 text-ink-muted">
              Accepted lines and referral triggers. Demo assumptions, not confirmed Tarnfield appetite.
            </p>

            <div className="mt-4 rounded-[12px] border border-line bg-inset px-4 py-4">
              <p className="text-small font-semibold text-ink">
                {DEMO_GUIDE_META.title}
                <span className="font-normal text-ink-muted">, {DEMO_GUIDE_META.edition}</span>
              </p>
              <p className="mt-1 text-meta leading-5 text-ink-soft">{DEMO_GUIDE_META.note}</p>
              <p className="mt-1.5 break-words font-mono text-meta leading-4 text-ink-muted">
                Updated {DEMO_GUIDE_META.updated} &middot; {DEMO_GUIDE_META.sourceFolder}/
                {DEMO_GUIDE_META.sourceFile}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
              <GuideColumn
                title="Industries"
                refText={DEMO_GUIDE.industries.ref}
                within={DEMO_GUIDE.industries.accepted}
                referred={DEMO_GUIDE.industries.referred}
              />
              <GuideColumn
                title="Building types"
                refText={DEMO_GUIDE.buildings.ref}
                within={DEMO_GUIDE.buildings.accepted}
                referred={DEMO_GUIDE.buildings.referred}
              />
              <GuideColumn
                title="States"
                refText={DEMO_GUIDE.states.ref}
                within={DEMO_GUIDE.states.accepted}
                referred={DEMO_GUIDE.states.referred}
                withinColumns={2}
              />
            </div>

            <p className="mt-4 text-meta leading-5 text-ink-muted">
              Missing details leave the check open and add a broker request.
            </p>
          </section>

          <section id="demo-notes" className="scroll-mt-20" aria-labelledby="demo-notes-heading">
            <SectionHeading id="demo-notes">Demo notes</SectionHeading>
            <p className="mt-1.5 max-w-[68ch] text-small leading-5 text-ink-muted">
              What is mocked, what is saved, and mock connector states.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <ScenarioLink
                title="Empty inbox"
                description="The mock inbox returns no submissions. Opening a file shows its not found state."
                scenario="?mock=empty"
                to="/queue?mock=empty"
                actionLabel="Open empty queue"
              />
              <ScenarioLink
                title="Connector error"
                description="The mock connector fails after a short delay. The queue or file shows an error with a retry action."
                scenario="?mock=error"
                to="/queue?mock=error"
                actionLabel="Open error queue"
              />
            </div>

            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta leading-5 text-ink-muted">
              <span>
                Normal queue: <span className="font-medium text-ink-soft">eight demo submissions</span>, dated
                December 28 to 30, 2026.
              </span>
              <Link
                to="/queue"
                className="press inline-flex items-center gap-1 rounded-full px-1.5 font-medium text-accent outline-none hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Open demo queue
                <ArrowUpRight size={12} weight="bold" aria-hidden="true" />
              </Link>
            </p>

            <dl className="mt-5 divide-y divide-line border-y border-line">
              {DEMO_BEHAVIOR.map((item) => (
                <div key={item.title} className="py-3">
                  <dt className="text-small font-semibold text-ink">{item.title}</dt>
                  <dd className="mt-1 text-meta leading-5 text-ink-soft">{item.detail}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 text-meta leading-5 text-ink-muted">
              All submissions, people, documents, and guide references are sample data.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
