import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Command, Search, X } from 'lucide-react';
import {
  searchCommandPalette,
  type CommandPaletteEntry,
} from '../../utils/dashboardAnalytics';
import { StatusBadge } from './LiquidGlass';

export function GlobalCommandPalette({
  open,
  onClose,
  entries,
  onRunAction,
  placeholder = 'Search members, payments, plans, leads, or jump to page...',
}: {
  open: boolean;
  onClose: () => void;
  entries: CommandPaletteEntry[];
  onRunAction?: (actionId: string) => void;
  placeholder?: string;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => searchCommandPalette(query, entries, 24),
    [query, entries],
  );

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeEntry = (entry: CommandPaletteEntry) => {
    onClose();
    if (entry.actionId && onRunAction) {
      onRunAction(entry.actionId);
      return;
    }
    if (entry.to) {
      navigate(entry.to);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
        );
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault();
        executeEntry(results[selectedIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, selectedIndex, onClose]);

  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ entry: CommandPaletteEntry; flatIndex: number }>>();
    results.forEach((entry, flatIndex) => {
      const list = map.get(entry.group) ?? [];
      list.push({ entry, flatIndex });
      map.set(entry.group, list);
    });
    return Array.from(map.entries());
  }, [results]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Global Command Palette"
          className="fixed inset-0 z-[60] flex items-start justify-center p-3 sm:p-6 sm:pt-[11vh]"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-xl glass-chrome-strong rounded-2xl overflow-hidden flex flex-col max-h-[78dvh]"
          >
            <div className="flex items-center gap-3 px-4 h-14 border-b border-black/8 dark:border-white/10">
              <Search className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                aria-label="Search workspace records and navigation"
                className="flex-1 bg-transparent text-sm text-[#0A0C10] dark:text-[#F5F7F5] placeholder:text-[#525E56] dark:placeholder:text-[#9AA39C] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {grouped.length === 0 ? (
                <div className="py-10 text-center space-y-1">
                  <p className="text-sm font-semibold text-[#0A0C10] dark:text-[#F5F7F5]">
                    No matches for &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    Try a member name, phone number, UTR code, plan, or page name.
                  </p>
                </div>
              ) : (
                grouped.map(([groupName, groupItems]) => (
                  <div key={groupName} className="space-y-1">
                    <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                      {groupName}
                    </p>
                    {groupItems.map(({ entry, flatIndex }) => {
                      const active = flatIndex === selectedIndex;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => executeEntry(entry)}
                          className={[
                            'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-[#82CB15]/18 text-[#0A0C10] dark:text-[#F5F7F5]'
                              : 'hover:bg-black/5 dark:hover:bg-white/6 text-[#0A0C10] dark:text-[#F5F7F5]',
                          ].join(' ')}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{entry.title}</p>
                            {entry.subtitle && (
                              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
                                {entry.subtitle}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {entry.badge && (
                              <StatusBadge
                                label={entry.badge}
                                tone={
                                  entry.badge === 'active' || entry.badge === 'paid'
                                    ? 'green'
                                    : entry.badge === 'expired' || entry.badge === 'rejected'
                                      ? 'rose'
                                      : 'amber'
                                }
                              />
                            )}
                            <ArrowRight className="h-3.5 w-3.5 text-[#525E56] dark:text-[#9AA39C]" aria-hidden="true" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-black/8 dark:border-white/10 text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Command className="h-3 w-3" />K to open
                </span>
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
              </div>
              <span>Esc to close</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
