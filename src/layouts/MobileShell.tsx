import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Command, Dumbbell, LogOut, Plus, Search, type LucideIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RolePreviewSwitcher } from '../components/RolePreviewSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { GlobalCommandPalette } from '../components/ui/CommandPalette';
import { NotificationCenter } from '../components/ui/NotificationCenter';
import { BottomSheet } from '../components/ui/LiquidGlass';
import type {
  AppNotificationItem,
  CommandPaletteEntry,
} from '../utils/dashboardAnalytics';
import type { ShellQuickAction } from './DesktopShell';

export interface MobileTabItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
}

interface MobileShellProps {
  title: string;
  subtitle: string;
  tabs: MobileTabItem[];
  commandEntries?: CommandPaletteEntry[];
  notifications?: AppNotificationItem[];
  quickActions?: ShellQuickAction[];
  fabLabel?: string;
  children: ReactNode;
}

export function MobileShell({
  title,
  subtitle,
  tabs,
  commandEntries = [],
  notifications = [],
  quickActions = [],
  fabLabel = 'Quick Actions',
  children,
}: MobileShellProps) {
  const { profile, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  useEffect(() => {
    if (commandEntries.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandEntries.length]);

  const handleQuickAction = (act: ShellQuickAction) => {
    setQuickSheetOpen(false);
    if (act.onClick) act.onClick();
    else if (act.to) navigate(act.to);
  };

  return (
    <div className="min-h-screen flex bg-[#EEF2EF] dark:bg-[#080B0A] fixia-ambient-canvas text-[#0A0C10] dark:text-[#F5F7F5]">
      {/* Tablet & Desktop Adaptive Glass Navigation Rail */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 sticky top-0 h-screen p-3">
        <div className="flex-1 flex flex-col glass-chrome rounded-2xl overflow-hidden">
          <div className="h-16 px-4 border-b border-black/8 dark:border-white/8 flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0 shadow-sm shadow-[#82CB15]/25">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold truncate">{title}</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <nav aria-label="Workspace navigation" className="flex-1 p-2.5 space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    [
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 whitespace-nowrap',
                      isActive
                        ? 'bg-[#82CB15] text-[#0A0C10] font-semibold shadow-sm shadow-[#82CB15]/25'
                        : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/8 hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                    ].join(' ')
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate flex-1">{tab.label}</span>
                  {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#0A0C10]/15 dark:bg-white/15">
                      {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="p-2.5 border-t border-black/8 dark:border-white/8">
            <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{profile?.name || 'Account'}</p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                  {profile?.email || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#525E56] hover:text-rose-500 cursor-pointer shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Responsive Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Compact Liquid Glass Header */}
        <header className="sticky top-0 z-30 pt-safe px-3 sm:px-5 pt-2.5 pb-1">
          <div className="glass-chrome rounded-2xl h-14 px-3 sm:px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="md:hidden h-8 w-8 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 leading-tight">
                <h1 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                  {title}
                </h1>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {commandEntries.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Search workspace"
                    className="hidden sm:inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 text-xs text-[#525E56] dark:text-[#9AA39C] cursor-pointer"
                  >
                    <Search className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                    <span>Search</span>
                    <kbd className="inline-flex items-center gap-0.5 px-1 rounded bg-black/6 dark:bg-white/10 font-mono text-[10px]">
                      <Command className="h-2.5 w-2.5" />K
                    </kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Search workspace"
                    className="sm:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </>
              )}

              {notifications.length > 0 && <NotificationCenter items={notifications} />}
              <PWAInstallButton compact />
              <RolePreviewSwitcher compact />
            </div>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-5 pt-4 pb-28 md:pb-8 max-w-5xl w-full mx-auto">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      {/* Contextual Floating Action Button (Mobile) */}
      {quickActions.length > 0 && (
        <button
          type="button"
          onClick={() => setQuickSheetOpen(true)}
          aria-label={fabLabel}
          className="md:hidden fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-40 h-12 w-12 rounded-2xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] shadow-lg shadow-[#82CB15]/35 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* Floating Frosted-Glass Bottom Navigation (Mobile — Supports 4 or 5 Primary Destinations) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed left-3 right-3 bottom-dock-offset z-40"
      >
        <div
          className={[
            'glass-chrome-strong rounded-2xl h-16 px-1 grid items-center',
            tabs.length >= 5 ? 'grid-cols-5' : 'grid-cols-4',
          ].join(' ')}
        >
          {tabs.slice(0, 5).map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  [
                    'relative h-12 flex flex-col items-center justify-center gap-1 rounded-xl transition-all duration-150 whitespace-nowrap',
                    isActive
                      ? 'text-[#0A0C10] font-bold'
                      : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                  ].join(' ')
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="mobile-shell-dock-pill"
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className="absolute inset-x-0.5 inset-y-0.5 rounded-xl bg-[#82CB15] shadow-sm shadow-[#82CB15]/30"
                      />
                    )}
                    <span className="relative z-10 inline-flex">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                        <span
                          className={[
                            'absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center',
                            isActive
                              ? 'bg-[#0A0C10] text-[#82CB15]'
                              : 'bg-[#82CB15] text-[#0A0C10]',
                          ].join(' ')}
                        >
                          {tab.badgeCount > 9 ? '9+' : tab.badgeCount}
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] leading-none relative z-10 truncate max-w-[68px]">
                      {tab.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <BottomSheet
        open={quickSheetOpen}
        onClose={() => setQuickSheetOpen(false)}
        title={fabLabel}
        subtitle={title}
      >
        <div className="grid grid-cols-1 gap-2">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => handleQuickAction(act)}
                className="solid-surface rounded-2xl p-3.5 flex items-center gap-3 text-left hover:border-[#82CB15]/45 transition-colors cursor-pointer"
              >
                <div className="h-10 w-10 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                    {act.label}
                  </p>
                  {act.hint && (
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
                      {act.hint}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      <GlobalCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        entries={commandEntries}
      />
    </div>
  );
}
