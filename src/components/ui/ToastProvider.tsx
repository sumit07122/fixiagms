import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, CloudOff, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info' | 'pending_sync';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  detail?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  toast: (title: string, tone?: ToastTone, description?: string) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  pendingSync: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const toast = useCallback(
    (title: string, tone: ToastTone = 'info', description?: string) => {
      pushToast({ title, tone, description });
    },
    [pushToast],
  );

  const success = useCallback(
    (title: string, description?: string) => {
      pushToast({ title, tone: 'success', description });
    },
    [pushToast],
  );

  const error = useCallback(
    (title: string, description?: string) => {
      pushToast({ title, tone: 'error', description });
    },
    [pushToast],
  );

  const info = useCallback(
    (title: string, description?: string) => {
      pushToast({ title, tone: 'info', description });
    },
    [pushToast],
  );

  const pendingSync = useCallback(
    (title: string, description?: string) => {
      pushToast({ title, tone: 'pending_sync', description });
    },
    [pushToast],
  );

  const value = useMemo(
    () => ({ pushToast, dismissToast, toast, success, error, info, pendingSync }),
    [pushToast, dismissToast, toast, success, error, info, pendingSync],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[70] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none pt-safe"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon =
              t.tone === 'success'
                ? CheckCircle2
                : t.tone === 'error'
                  ? AlertTriangle
                  : t.tone === 'pending_sync'
                    ? CloudOff
                    : Info;
            const iconColor =
              t.tone === 'success'
                ? 'text-[#20D477]'
                : t.tone === 'error'
                  ? 'text-rose-500'
                  : t.tone === 'pending_sync'
                    ? 'text-amber-500'
                    : 'text-[#82CB15]';
            const bodyText = t.description ?? t.detail;

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-auto glass-chrome-strong rounded-2xl p-3.5 flex items-start gap-3"
              >
                <Icon className={['h-4 w-4 mt-0.5 shrink-0', iconColor].join(' ')} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                    {t.title}
                  </p>
                  {bodyText && (
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5 leading-snug">
                      {bodyText}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="h-6 w-6 rounded-lg inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
