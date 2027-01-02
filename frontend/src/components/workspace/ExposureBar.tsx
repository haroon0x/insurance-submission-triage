import type { LocationValues } from '../../data/types';
import { formatCurrency } from '../../lib/format';
import { exposureSegments } from '../../lib/visuals';

const SEGMENT_BAR = ['bg-accent', 'bg-accent/60', 'bg-accent/25'] as const;
const SEGMENT_SWATCH = ['bg-accent', 'bg-accent/60', 'bg-accent/25'] as const;

/**
 * Facility exposure split for one location. Values and percentages are printed
 * beside the bar so the same information is available without reading the graphic.
 * Set stacked in narrow containers such as the ask drawer, where viewport
 * breakpoints do not reflect the available width.
 */
export function ExposureBar({
  values,
  stacked = false,
}: {
  values: LocationValues;
  stacked?: boolean;
}) {
  if (values.total <= 0) return null;
  const segments = exposureSegments(values);
  const label = segments.map((segment) => `${segment.label} ${segment.percent} percent`).join(', ');

  return (
    <div>
      <div
        role="img"
        aria-label={`Exposure split for the location total: ${label}`}
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-control"
      >
        {segments.map((segment, index) => (
          <span
            key={segment.id}
            aria-hidden="true"
            className={SEGMENT_BAR[index]}
            style={{ width: `${segment.share}%` }}
          />
        ))}
      </div>

      <div
        className={
          stacked
            ? 'mt-2 grid grid-cols-1 gap-x-4 gap-y-1'
            : 'mt-2 grid grid-cols-1 gap-x-4 gap-y-1 min-[420px]:grid-cols-3'
        }
      >
        {segments.map((segment, index) => (
          <div key={segment.id} className="flex min-w-0 items-baseline gap-1.5">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 translate-y-[-1px] rounded-[2px] ${SEGMENT_SWATCH[index]}`}
            />
            <span className="text-meta text-ink-muted">{segment.label}</span>
            <span className="ml-auto font-mono text-meta font-medium text-ink tabular-nums">
              {formatCurrency(segment.value)}
            </span>
            <span className="w-8 text-right font-mono text-meta text-ink-muted tabular-nums">
              {segment.percent}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
