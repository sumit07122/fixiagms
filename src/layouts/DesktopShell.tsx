import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Dumbbell,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { GlobalCommandPalette } from '../components/ui/CommandPalette';
import { NotificationCenter } from '../components/ui/NotificationCenter';
import { BottomSheet } from '../components/ui/LiquidGlass';
import type { AppNotificationItem, CommandPaletteEntry } from '../utils/dashboardAnalytics';

export interface DesktopNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  badgeCount?: number;
}

export interface ShellQuickAction {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
}

interface DesktopShellProps {
  brandTitle: string;
  sectionLabel: string;
  navItems: DesktopNavItem[];
  secondaryNavItems?: DesktopNavItem[];
  secondarySectionLabel?: string;
  mobilePrimaryItems?: DesktopNavItem[];
  mobileNavMode?: 'drawer' | 'bottom_bar';
  portalTheme?: string;
  headerTitle: string;
  headerBadge?: string;
  topBanner?: ReactNode;
  commandEntries?: CommandPaletteEntry[];
  notifications?: AppNotificationItem[];
  quickActions?: ShellQuickAction[];
  fabLabel?: string;
  children: ReactNode;
}

export function DesktopShell({
  brandTitle,
  sectionLabel,
  navItems,
  secondaryNavItems = [],
  secondarySectionLabel = 'More',
  mobilePrimaryItems,
  mobileNavMode = 'drawer',
  headerTitle,
  headerBadge,
  topBanner,
  commandEntries = [],
  notifications = [],
  quickActions = [],
  fabLabel = 'Quick Actions',
  children,
}: DesktopShellProps) {
  const { profile, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  const normalizedBrand = brandTitle.replace(/Fixia GymOS/g, 'Fixia GMS');
  const primaryMobileTabs = (mobilePrimaryItems ?? navItems).slice(0, 4);

  useEffect(() => {
    if (commandEntries.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandEntries.length]);

  const handleQuickAction = (action: ShellQuickAction) => {
    setQuickSheetOpen(false);
    if (action.onClick) {
      action.onClick();
      return;
    }
    if (action.to) {
      navigate(action.to);
    }
  };

  const renderItemList = (items: DesktopNavItem[], isCollapsed: boolean, onNavigate?: () => void) =>
    items.map((item) => {
      const Icon = item.icon;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          title={isCollapsed ? item.label : undefined}
          className={({ isActive }) =>
            [
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
              isCollapsed ? 'justify-center px-0' : '',
              isActive
                ? 'bg-[#82cb15] text-[#0a0c10] font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-950 dark:hover:text-zinc-50',
            ].join(' ')
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span className="truncate flex-1">{item.label}</span>}
          {!isCollapsed && typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/15 text-[10px] font-mono font-bold tabular-nums">
              {item.badgeCount > 99 ? '99+' : item.badgeCount}
            </span>
          )}
        </NavLink>
      );
    });

  const renderNavLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label={sectionLabel} className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {!isCollapsed && (
        <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          {sectionLabel}
        </p>
      )}
      {renderItemList(navItems, isCollapsed, onNavigate)}

      {secondaryNavItems.length > 0 && (
        <div className="pt-4 mt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
          {!isCollapsed && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {secondarySectionLabel}
            </p>
          )}
          {renderItemList(secondaryNavItems, isCollapsed, onNavigate)}
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      {/* Desktop collapsible sidebar */}
      <aside
        className={[
          'hidden lg:flex flex-col shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition-all duration-200 sticky top-0 h-screen',
          collapsed ? 'w-[76px]' : 'w-64',
        ].join(' ')}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </div>
            {!collapsed && (
              <span className="font-display font-bold text-base tracking-tight truncate">
                {normalizedBrand}
              </span>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderNavLinks(collapsed)}

        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
          <div
            className={[
              'flex items-center gap-3 rounded-lg p-2',
              collapsed ? 'justify-center' : 'justify-between',
            ].join(' ')}
          >
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {profile?.name || 'Account'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {profile?.email || ''}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 shadow-2xl">
            <div className="h-16 flex items-center justify-between px-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
                  <Dumbbell className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="font-display font-bold text-base tracking-tight">
                  {normalizedBrand}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="h-10 w-10 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(false, () => setDrawerOpen(false))}
            <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{profile?.name || 'Account'}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {profile?.email || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                className="h-10 w-10 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-3 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-10 w-10 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                {headerTitle}
              </h1>
              {headerBadge && (
                <span className="hidden sm:inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold uppercase tracking-wide bg-emerald-600/10 text-emerald-700 dark:bg-lime-400/15 dark:text-lime-300 border border-emerald-600/20 dark:border-lime-400/25 whitespace-nowrap shrink-0">
                  {headerBadge}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {commandEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Open quick search"
                title="Quick Search (Ctrl+K)"
                className="hidden md:inline-flex h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] hover:border-[#82cb15]/60 text-xs font-medium text-zinc-500 dark:text-zinc-400 items-center gap-2 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search</span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                  Ctrl+K
                </kbd>
              </button>
            )}
            {quickActions.length > 0 && (
              <button
                type="button"
                onClick={() => setQuickSheetOpen(true)}
                aria-label={fabLabel}
                title={fabLabel}
                className="hidden sm:inline-flex h-10 px-3 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold items-center gap-1.5 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{fabLabel}</span>
              </button>
            )}
            {notifications.length > 0 && <NotificationCenter items={notifications} />}
            <PWAInstallButton compact />
            <ThemeToggle />
          </div>
        </header>

        {topBanner}

        <main
          className={[
            'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto',
            mobileNavMode === 'bottom_bar' ? 'pb-24 lg:pb-8' : '',
          ].join(' ')}
        >
          {children}
        </main>
      </div>

      {mobileNavMode === 'bottom_bar' && primaryMobileTabs.length > 0 && (
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center px-1.5"
        >
          {primaryMobileTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  [
                    'min-h-[46px] flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-colors',
                    isActive
                      ? 'text-[#65a30d] dark:text-[#82cb15] font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400',
                  ].join(' ')
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="truncate max-w-[64px]">{item.shortLabel || item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-h-[46px] flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium text-zinc-500 dark:text-zinc-400 cursor-pointer"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </nav>
      )}

      <BottomSheet
        open={quickSheetOpen}
        onClose={() => setQuickSheetOpen(false)}
        title={fabLabel}
        subtitle={headerTitle}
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
