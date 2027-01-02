import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'danger-quiet';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-ink text-white border border-ink hover:bg-ink-soft hover:border-ink-soft disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  accent:
    'bg-ink text-white border border-ink hover:bg-ink-soft hover:border-ink-soft disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  secondary:
    'bg-panel text-ink border border-line hover:bg-hover disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  ghost:
    'bg-transparent text-ink-soft border border-transparent hover:bg-hover hover:text-ink disabled:text-ink-disabled',
  danger:
    'bg-danger text-white border border-danger hover:bg-danger/90 disabled:bg-inset disabled:border-line disabled:text-ink-disabled',
  'danger-quiet':
    'bg-transparent text-danger border border-transparent hover:bg-danger-soft disabled:text-ink-disabled',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-meta gap-1.5',
  md: 'h-10 px-4 text-small gap-2',
  lg: 'h-11 px-5 text-body gap-2',
  icon: 'size-9 p-0',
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
    'press inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full font-medium tracking-[-0.005em] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none',
    SIZE_CLASSES[size],
    VARIANT_CLASSES[variant],
    className,
  );
}
