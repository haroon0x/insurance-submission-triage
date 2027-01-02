import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'danger-quiet';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-on-accent border border-accent hover:bg-accent-hover hover:border-accent-hover disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  accent:
    'bg-accent text-on-accent border border-accent hover:bg-accent-hover hover:border-accent-hover disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  secondary:
    'bg-panel text-ink border border-line-strong hover:bg-hover disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  ghost:
    'bg-transparent text-ink-soft border border-transparent hover:bg-hover hover:text-ink disabled:text-ink-disabled',
  danger:
    'bg-danger text-white border border-danger hover:bg-danger/90 disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  'danger-quiet':
    'bg-transparent text-danger border border-transparent hover:bg-danger-soft disabled:text-ink-disabled',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-meta gap-1.5',
  md: 'h-9 px-3.5 text-small gap-1.5',
  lg: 'h-10 px-4 text-small gap-2',
  icon: 'size-8 p-0',
};

export function buttonClassName({
  variant = 'secondary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    'press inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-control font-medium tracking-[-0.005em] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}
