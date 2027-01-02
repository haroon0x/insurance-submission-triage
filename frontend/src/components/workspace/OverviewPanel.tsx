import { Info } from '@phosphor-icons/react';
import type { ClaimRecord, ClaimsSummary, LocationRecord, Submission } from '../../data/types';
import { missingBuildingFields } from '../../lib/checks';
import { cn } from '../../lib/cn';
import {
  formatCurrency,
  formatDate,
  formatMonthYear,
  formatNumber,
  pluralize,
} from '../../lib/format';
import { ExposureBar } from './ExposureBar';

interface BuildingFact {
  label: string;
  value: string | null;
}

function buildingFacts(location: LocationRecord): BuildingFact[] {
  const { building } = location;
  return [
    { label: 'Construction', value: building.construction },
    {
      label: 'Stories',
      value: building.stories === null ? null : pluralize(building.stories, 'story', 'stories'),
    },
    { label: 'Year built', value: building.yearBuilt === null ? null : String(building.yearBuilt) },
    {
      label: 'Sprinklers',
      value: building.sprinklered === null ? null : building.sprinklered ? 'Yes' : 'No',
    },
    {
      label: 'Building area',
      value: building.areaSqFt === null ? null : `${formatNumber(building.areaSqFt)} sq ft`,
    },
    {
      label: 'Roof age',
      value: building.roofAgeYears === null ? null : pluralize(building.roofAgeYears, 'year'),
    },
  ];
}

const STATUS_TONE = {
  current: { dot: 'bg-success', text: 'text-success' },
  stale: { dot: 'bg-warn', text: 'text-warn' },
  missing: { dot: 'bg-danger', text: 'text-danger' },
} as const;

function ClaimsStatus({ claims }: { claims: ClaimsSummary }) {
  const tone = STATUS_TONE[claims.status];
  const label =
    claims.status === 'current'
      ? 'Current'
      : claims.status === 'stale'
        ? 'Stale'
        : 'Missing';
  const age = claims.status !== 'missing' && claims.ageDays !== null ? `, ${pluralize(claims.ageDays, 'day')} old` : '';
  return (
    <span className={cn('inline-flex shrink-0 items-baseline gap-1.5 text-meta font-semibold', tone.text)}>
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 translate-y-[-1px] rounded-full', tone.dot)} />
      {label}
      {age}
    </span>
  );
}

function ClaimStatus({ claim }: { claim: ClaimRecord }) {
  const open = claim.status === 'open';
  return (
    <span className={cn('text-meta font-medium', open ? 'text-warn' : 'text-ink-muted')}>
      {open ? 'Open' : 'Closed'}
    </span>
  );
}

function LocationSection({ location, first }: { location: LocationRecord; first: boolean }) {
  const missing = missingBuildingFields(location);
  const facts = buildingFacts(location);

  return (
    <section className={cn(!first && 'border-t border-line pt-4')}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="text-meta font-semibold text-ink-muted">{location.label}</p>
          <h4 className="mt-0.5 text-lead text-ink">{location.address}</h4>
          <p className="text-meta text-ink-muted">
            {location.city}, {location.state} {location.zip}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-meta text-ink-muted">Location total</p>
          <p className="mt-0.5 font-mono text-small font-medium text-ink tabular-nums">
            {formatCurrency(location.values.total)}
          </p>
        </div>
      </div>

      <p className="mt-2 text-small leading-5 text-ink-soft">
        <span className="font-medium text-ink">Occupancy:</span> {location.occupancy}
      </p>

      <div className="mt-2.5 border-t border-line pt-2.5">
        <ExposureBar values={location.values} />
      </div>

      <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line pt-2.5 sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="text-meta text-ink-muted">{fact.label}</dt>
            {fact.value ? (
              <dd className="mt-0.5 text-small font-medium text-ink">{fact.value}</dd>
            ) : (
              <dd className="mt-0.5 text-small font-medium text-warn">Not provided</dd>
            )}
          </div>
        ))}
      </dl>

      {missing.length > 0 ? (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-control border border-warn-line bg-warn-soft px-3 py-2 text-meta leading-5 text-warn">
          <span>Missing here: {missing.join(', ')}.</span>
        </p>
      ) : null}
    </section>
  );
}

function ClaimsSection({ claims }: { claims: ClaimsSummary }) {
  const hasItems = claims.status !== 'missing' && claims.items.length > 0;

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-line pb-2.5">
        <div className="min-w-0">
          <h3 className="text-lead text-ink">Claims history</h3>
          <p className="mt-1 max-w-[60ch] text-meta leading-5 text-ink-muted">{claims.note}</p>
        </div>
        <ClaimsStatus claims={claims} />
      </div>

      {claims.status === 'missing' ? (
        <div className="mt-3 rounded-control border border-warn-line bg-warn-soft px-3.5 py-2.5 text-meta leading-5 text-ink-soft">
          No loss record provided. The claims check stays open until five-year loss runs arrive.
        </div>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-4">
            <div>
              <dt className="text-meta text-ink-muted">Issued</dt>
              <dd className="mt-0.5 text-small font-medium text-ink">
                {claims.issueDate ? formatDate(claims.issueDate) : 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="text-meta text-ink-muted">Report period</dt>
              <dd className="mt-0.5 text-small font-medium text-ink">
                {claims.periodStart && claims.periodEnd
                  ? `${formatMonthYear(claims.periodStart)} to ${formatMonthYear(claims.periodEnd)}`
                  : 'Not provided'}
              </dd>
            </div>
            <div>
              <dt className="text-meta text-ink-muted">Claims</dt>
              <dd className="mt-0.5 text-small font-medium text-ink">
                {pluralize(claims.claimCount ?? 0, 'claim')}, {claims.openClaims ?? 0} open
              </dd>
            </div>
            <div>
              <dt className="text-meta text-ink-muted">Total incurred</dt>
              <dd className="mt-0.5 font-mono text-small font-medium text-ink tabular-nums">
                {claims.totalIncurred !== null ? formatCurrency(claims.totalIncurred) : 'Not available'}
              </dd>
            </div>
          </dl>

          {hasItems ? (
            <>
              <table className="mt-3 hidden w-full border-collapse text-left sm:table">
                <caption className="sr-only">Claims listed in the claims history</caption>
                <thead>
                  <tr className="border-b border-line text-meta text-ink-muted">
                    <th scope="col" className="py-1.5 pr-2 font-medium">
                      Date of loss
                    </th>
                    <th scope="col" className="px-2 py-1.5 font-medium">
                      Cause
                    </th>
                    <th scope="col" className="px-2 py-1.5 font-medium">
                      Status
                    </th>
                    <th scope="col" className="py-1.5 pl-2 text-right font-medium">
                      Incurred
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {claims.items.map((claim) => (
                    <tr key={claim.id} className="border-b border-line align-top last:border-b-0">
                      <td className="whitespace-nowrap py-2 pr-2 font-mono text-meta text-ink-muted tabular-nums">
                        {formatDate(claim.dateOfLoss)}
                      </td>
                      <td className="px-2 py-2 text-small text-ink-soft">{claim.cause}</td>
                      <td className="px-2 py-2">
                        <ClaimStatus claim={claim} />
                      </td>
                      <td className="whitespace-nowrap py-2 pl-2 text-right font-mono text-meta font-medium text-ink tabular-nums">
                        {formatCurrency(claim.totalIncurred)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <ul className="mt-3 divide-y divide-line border-y border-line sm:hidden">
                {claims.items.map((claim) => (
                  <li key={claim.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-meta text-ink-muted">{formatDate(claim.dateOfLoss)}</p>
                      <ClaimStatus claim={claim} />
                    </div>
                    <p className="mt-1 text-small text-ink-soft">{claim.cause}</p>
                    <p className="mt-1 font-mono text-meta font-medium text-ink tabular-nums">
                      {formatCurrency(claim.totalIncurred)}
                    </p>
                  </li>
                ))}
              </ul>

              {claims.status === 'stale' ? (
                <p className="mt-2 flex items-start gap-1.5 text-meta leading-5 text-warn">
                  <Info size={13} weight="regular" aria-hidden="true" className="mt-0.5 shrink-0" />
                  <span>
                    Older than 90 days. Shown for context only; treated as missing until refreshed.
                  </span>
                </p>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

/**
 * Extracted facts, shown as received. Blank fields stay visible and disputes are not resolved silently.
 */
export function OverviewPanel({ submission }: { submission: Submission }) {
  const { overview } = submission;
  const hasConflict = submission.conflicts.length > 0;
  const businessFacts: Array<{ label: string; value: string; wide?: boolean; mono?: boolean }> = [
    { label: 'Legal name', value: overview.legalName, wide: true },
    { label: 'Industry', value: overview.industry },
    { label: 'Entity type', value: overview.entityType },
    { label: 'Year founded', value: String(overview.yearFounded) },
    { label: 'Annual revenue', value: formatCurrency(overview.annualRevenue), mono: true },
    { label: 'Employees', value: formatNumber(overview.employees), mono: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="max-w-[68ch] text-small leading-5 text-ink-soft">{overview.operations}</p>

        <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-line pt-4 sm:grid-cols-3">
          {businessFacts.map((fact) => (
            <div key={fact.label} className={cn('min-w-0', fact.wide && 'col-span-2 sm:col-span-1')}>
              <dt className="text-meta text-ink-muted">{fact.label}</dt>
              <dd
                className={cn(
                  'mt-0.5 break-words text-small font-medium text-ink',
                  fact.mono && 'font-mono tabular-nums',
                )}
              >
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <section>
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <h3 className="text-lead text-ink">Locations and building details</h3>
          <p className="text-meta text-ink-muted">{pluralize(overview.locations.length, 'location')}</p>
        </div>

        <p
          className={cn(
            'mt-3 flex items-start gap-2 text-meta leading-5 text-ink-soft',
            hasConflict && 'text-ink-soft',
          )}
        >
          <Info
            size={14}
            weight="regular"
            aria-hidden="true"
            className={cn('mt-0.5 shrink-0', hasConflict ? 'text-warn' : 'text-ink-muted')}
          />
          <span>
            <span className="font-medium text-ink">Values: </span>
            {overview.valueSource}
          </span>
        </p>

        <div className="mt-3 flex flex-col gap-4">
          {overview.locations.map((location, index) => (
            <LocationSection key={location.id} location={location} first={index === 0} />
          ))}
        </div>
      </section>

      <ClaimsSection claims={overview.claims} />
    </div>
  );
}
