import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Dumbbell, Search, Zap, type LucideIcon } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { GlobalCommandPalette } from '../components/ui/CommandPalette';
import { NotificationCenter } from '../components/ui/NotificationCenter';
import { BottomSheet } from '../components/ui/LiquidGlass';
import type { AppNotificationItem, CommandPaletteEntry } from '../utils/dashboardAnalytics';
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
  portalTheme?: string;
  topBanner?: ReactNode;
  commandEntries?: CommandPaletteEntry[];
  notifications?: AppNotificationItem[];
  quickActions?: ShellQuickAction[];
  fabLabel?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function MobileShell({
  title,
  subtitle,
  tabs,
  topBanner,
  commandEntries = [],
  notifications = [],
  quickActions = [],
  fabLabel = 'Quick Actions',
  headerAction,
  children,
}: MobileShellProps) {
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  const visibleTabs = tabs.slice(0, 5);
  const mobileGridClass =
    visibleTabs.length >= 5
      ? 'grid-cols-5'
      : visibleTabs.length === 4
        ? 'grid-cols-4'
        : visibleTabs.length === 3
          ? 'grid-cols-3'
          : 'grid-cols-2';

  const handleQuickAction = (act: ShellQuickAction) => {
    setQuickSheetOpen(false);
    if (act.onClick) {
      act.onClick();
      return;
    }
    if (act.to) {
      navigate(act.to);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0a0c10] text-zinc-950 dark:text-zinc-50 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar (lg+) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] z-40">
        <div className="h-16 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-3 shrink-0">
          <div className="h-9 w-9 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center shrink-0">
            <Dumbbell className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="text-sm font-bold tracking-tight truncate">{title}</h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{subtitle}</p>
          </div>
        </div>

        <nav aria-label="Portal navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  [
                    'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-950 dark:hover:text-zinc-50',
                  ].join(' ')
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                <span className="truncate flex-1">{tab.label}</span>
                {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#82cb15] text-[#0a0c10] text-[10px] font-mono font-bold">
                    {tab.badgeCount > 9 ? '9+' : tab.badgeCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
          Fixia GMS · All-Screen Adaptive
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 px-4 sm:px-6 lg:px-8 bg-white/95 dark:bg-[#12151c]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 lg:hidden">
            <div className="h-8 w-8 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center shrink-0">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm font-bold tracking-tight truncate">{title}</h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <nav
            aria-label="Tablet navigation"
            className="hidden md:flex lg:hidden items-center gap-1 overflow-x-auto"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    [
                      'px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0',
                      isActive
                        ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60',
                    ].join(' ')
                  }
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {subtitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {commandEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Quick Search"
                className="h-9 w-9 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            )}
            {quickActions.length > 0 && (
              <button
                type="button"
                onClick={() => setQuickSheetOpen(true)}
                aria-label={fabLabel}
                className="h-9 px-2.5 rounded-xl bg-[#82cb15] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{fabLabel}</span>
              </button>
            )}
            {notifications.length > 0 && <NotificationCenter items={notifications} />}
            {headerAction}
            <PWAInstallButton compact />
            <ThemeToggle className="h-9 w-9" />
          </div>
        </header>

        {topBanner}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className={[
          'md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid items-center px-1.5 shrink-0',
          mobileGridClass,
        ].join(' ')}
      >
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                [
                  'min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors whitespace-nowrap relative',
                  isActive
                    ? 'text-[#65a30d] dark:text-[#82cb15] font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100',
                ].join(' ')
              }
            >
              <span className="relative inline-flex">
                <Icon className="h-5 w-5" aria-hidden="true" />
                {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-[#82cb15] text-[#0a0c10] text-[9px] font-bold flex items-center justify-center">
                    {tab.badgeCount > 9 ? '9+' : tab.badgeCount}
                  </span>
                )}
              </span>
              <span className="text-[10px] leading-none truncate max-w-[66px]">{tab.label}</span>
            </NavLink>
          );
        })}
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
                className="bg-zinc-50 dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 hover:border-[#82cb15]/60 rounded-2xl p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="h-10 w-10 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                    {act.label}
                  </p>
                  {act.hint && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{act.hint}</p>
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
