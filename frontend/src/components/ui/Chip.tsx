import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type ChipTone = 'neutral' | 'positive' | 'attention' | 'critical' | 'outline' | 'solid';

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: 'bg-inset text-ink-soft border-transparent',
  positive: 'bg-success-soft text-success border-success-line',
  attention: 'bg-warn-soft text-warn border-warn-line',
  critical: 'bg-danger-soft text-danger border-danger-line',
  outline: 'bg-panel text-ink-soft border-line-strong',
  solid: 'bg-ink text-white border-ink',
};

const SIZE_CLASSES = {
  sm: 'h-6 gap-1 px-2 text-meta',
  md: 'h-7 gap-1.5 px-2.5 text-meta',
} as const;

const WRAP_SIZE_CLASSES = {
  sm: 'min-h-6 gap-1 px-2 py-1 text-meta leading-[1.25]',
  md: 'min-h-7 gap-1.5 px-2.5 py-1.5 text-meta leading-[1.25]',
} as const;

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
  size?: keyof typeof SIZE_CLASSES;
  icon?: ReactNode;
  wrap?: boolean;
}

export function Chip({
  tone = 'neutral',
  size = 'sm',
  icon,
  wrap = false,
  className,
  children,
  ...props
}: ChipProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-control border font-medium',
        wrap ? 'whitespace-normal' : 'whitespace-nowrap',
        TONE_CLASSES[tone],
        wrap ? WRAP_SIZE_CLASSES[size] : SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {icon ? <span className="grid shrink-0 place-items-center">{icon}</span> : null}
      <span className={wrap ? 'min-w-0' : 'truncate'}>{children}</span>
    </span>
  );
}
