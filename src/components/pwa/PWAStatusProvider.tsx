import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CloudOff, RefreshCw, WifiOff, X } from 'lucide-react';

interface SyncOperation {
  id: string;
  label: string;
  status: 'pending_sync' | 'failed';
}

interface PWAStatusContextValue {
  isOnline: boolean;
  pendingOperations: SyncOperation[];
  updateAvailable: boolean;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  trackWrite: <T>(label: string, promise: Promise<T>) => Promise<T>;
}

const PWAStatusContext = createContext<PWAStatusContextValue | null>(null);

export function PWAStatusProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const [pendingOperations, setPendingOperations] = useState<SyncOperation[]>([]);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const onOnline = () => {
      setIsOnline((prev) => {
        if (!prev) {
          setJustReconnected(true);
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => setJustReconnected(false), 3500);
        }
        return true;
      });
    };
    const onOffline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      setJustReconnected(false);
      setIsOnline(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Listen for service worker controller updates without forcing unexpected reloads
    let swRegistration: ServiceWorkerRegistration | null = null;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          swRegistration = reg;
          if (reg.waiting) {
            setUpdateAvailable(true);
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {
          // Ignore service worker registration inspection errors in sandboxed iframes
        });
    }

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      void swRegistration;
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        })
        .finally(() => {
          window.location.reload();
        });
      return;
    }
    window.location.reload();
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  // Honest write tracker: never reports an offline action as synced until the server/Firestore promise resolves
  const trackWrite = useCallback(async <T,>(label: string, promise: Promise<T>): Promise<T> => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPendingOperations((prev) => [...prev, { id, label, status: 'pending_sync' }]);
    }
    try {
      const result = await promise;
      setPendingOperations((prev) => prev.filter((op) => op.id !== id));
      return result;
    } catch (error) {
      setPendingOperations((prev) =>
        prev.map((op) => (op.id === id ? { ...op, status: 'failed' } : op)),
      );
      throw error;
    }
  }, []);

  const value = useMemo(
    () => ({
      isOnline,
      pendingOperations,
      updateAvailable,
      applyUpdate,
      dismissUpdate,
      trackWrite,
    }),
    [isOnline, pendingOperations, updateAvailable, applyUpdate, dismissUpdate, trackWrite],
  );

  return (
    <PWAStatusContext.Provider value={value}>
      {children}

      {/* Honest Offline & Pending Sync Banner */}
      <AnimatePresence>
        {(!isOnline || pendingOperations.length > 0) && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.18 }}
            role="status"
            data-testid="offline-status-banner"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[65] max-w-[calc(100vw-2rem)] pt-safe"
          >
            <div className="glass-chrome-strong rounded-2xl px-3.5 py-2 flex items-center gap-2.5 border-amber-500/40">
              {!isOnline ? (
                <WifiOff className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              ) : (
                <CloudOff className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
              )}
              <p className="text-xs font-medium text-[#0A0C10] dark:text-[#F5F7F5] whitespace-nowrap truncate">
                {!isOnline
                  ? pendingOperations.length > 0
                    ? `Offline — ${pendingOperations.length} change${pendingOperations.length === 1 ? '' : 's'} pending server confirmation`
                    : 'Offline Mode — Showing cached data. Edits wait for connection.'
                  : `${pendingOperations.length} action${pendingOperations.length === 1 ? '' : 's'} awaiting server confirmation`}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Brief Online Restored Indicator */}
      <AnimatePresence>
        {isOnline && justReconnected && pendingOperations.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.18 }}
            role="status"
            data-testid="online-restored-banner"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[65] max-w-[calc(100vw-2rem)] pt-safe"
          >
            <div className="glass-chrome-strong rounded-2xl px-3.5 py-2 flex items-center gap-2 border-emerald-500/40">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <p className="text-xs font-medium text-[#0A0C10] dark:text-[#F5F7F5] whitespace-nowrap">
                Back online — live sync resumed
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Service Worker Update Ready Toast */}
      <AnimatePresence>
        {updateAvailable && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.2 }}
            role="status"
            className="fixed bottom-24 sm:bottom-5 right-4 z-[65] glass-chrome-strong rounded-2xl p-3.5 flex items-center gap-3 border-[#82CB15]/40 max-w-xs"
          >
            <RefreshCw className="h-4 w-4 text-[#82CB15] shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                Update ready
              </p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                Reload to get the latest Fixia GymOS release.
              </p>
            </div>
            <button
              type="button"
              onClick={applyUpdate}
              className="h-8 px-2.5 rounded-xl bg-[#82CB15] text-[#0A0C10] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={dismissUpdate}
              aria-label="Dismiss update notification"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </PWAStatusContext.Provider>
  );
}

export function usePWAStatus() {
  const ctx = useContext(PWAStatusContext);
  if (!ctx) {
    throw new Error('usePWAStatus must be used inside PWAStatusProvider');
  }
  return ctx;
}
