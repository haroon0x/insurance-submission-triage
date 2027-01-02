import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react';
import { Z_INDEX } from '../lib/layers';
import { cn } from '../lib/cn';
import { ToastContext, type ToastTone } from './toastContext';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const TONE_ICON: Record<ToastTone, typeof CheckCircle> = {
  success: CheckCircle,
  info: Info,
  error: WarningCircle,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<number[]>([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      idRef.current += 1;
      const id = idRef.current;
      setToasts((current) => [...current.slice(-2), { id, message, tone }]);
      const timer = window.setTimeout(() => dismiss(id), 4800);
      timers.current.push(timer);
    },
    [dismiss],
  );

  useEffect(
    () => () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    },
    [],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastViewport({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-col items-end gap-2 p-4 sm:p-6"
      style={{ zIndex: Z_INDEX.toast }}
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const Icon = TONE_ICON[item.tone];
          return (
            <motion.div
              key={item.id}
              layout={!reduceMotion}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={reduceMotion ? { duration: 0.15 } : { type: 'spring', bounce: 0, duration: 0.38 }}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-panel border border-white/10 bg-ink px-4 py-3 text-white shadow-pop"
              role="status"
            >
              <Icon
                size={18}
                weight="regular"
                className={cn(
                  'mt-0.5 shrink-0',
                  item.tone === 'error'
                    ? 'text-danger-line'
                    : item.tone === 'info'
                      ? 'text-accent-line'
                      : 'text-success-line',
                )}
                aria-hidden="true"
              />
              <p className="min-w-0 flex-1 text-small leading-5 text-white">{item.message}</p>
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                className="-mr-1 -mt-0.5 grid size-7 shrink-0 place-items-center rounded-control text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                aria-label="Dismiss notification"
              >
                <X size={14} weight="regular" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
