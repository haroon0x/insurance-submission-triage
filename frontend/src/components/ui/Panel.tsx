import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

export function Panel({ className, children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn('panel', className)} {...props}>
      {children}
    </section>
  );
}
