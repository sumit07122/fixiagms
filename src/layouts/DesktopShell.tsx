import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Command,
  Dumbbell,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { RolePreviewSwitcher } from '../components/RolePreviewSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { GlobalCommandPalette } from '../components/ui/CommandPalette';
import { NotificationCenter } from '../components/ui/NotificationCenter';
import { BottomSheet, StatusBadge } from '../components/ui/LiquidGlass';
import type {
  AppNotificationItem,
  CommandPaletteEntry,
} from '../utils/dashboardAnalytics';

export interface DesktopNavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  badge?: number;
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
  mobilePrimaryItems?: DesktopNavItem[];
  headerTitle: string;
  headerBadge?: string;
  topBanner?: ReactNode;
  commandEntries?: CommandPaletteEntry[];
  onRunCommandAction?: (actionId: string) => void;
  notifications?: AppNotificationItem[];
  quickActions?: ShellQuickAction[];
  fabLabel?: string;
  children: ReactNode;
}

export function DesktopShell({
  brandTitle,
  sectionLabel,
  navItems,
  mobilePrimaryItems,
  headerTitle,
  headerBadge,
  topBanner,
  commandEntries = [],
  onRunCommandAction,
  notifications = [],
  quickActions = [],
  fabLabel = 'Quick Actions',
  children,
}: DesktopShellProps) {
  const { profile, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const primaryDockItems = (mobilePrimaryItems ?? navItems).slice(0, 4);
  const overflowMobileItems = navItems.filter(
    (item) => !primaryDockItems.some((p) => p.to === item.to),
  );

  const renderNavLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label={sectionLabel} className="flex-1 px-2.5 py-3 space-y-1 overflow-y-auto">
      {!isCollapsed && (
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#525E56] dark:text-[#9AA39C]">
          {sectionLabel}
        </p>
      )}
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              [
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap',
                isCollapsed ? 'justify-center px-0' : '',
                isActive
                  ? 'bg-[#82CB15] text-[#0A0C10] font-semibold shadow-sm shadow-[#82CB15]/25'
                  : 'text-[#525E56] dark:text-[#9AA39C] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
              ].join(' ')
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCollapsed && <span className="truncate flex-1">{item.label}</span>}
            {!isCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums bg-black/10 dark:bg-white/15">
                {item.badge}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const handleQuickAction = (act: ShellQuickAction) => {
    setQuickSheetOpen(false);
    if (act.onClick) {
      act.onClick();
    } else if (act.to) {
      navigate(act.to);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#EEF2EF] dark:bg-[#080B0A] fixia-ambient-canvas text-[#0A0C10] dark:text-[#F5F7F5]">
      {/* Desktop Liquid Glass Collapsible Sidebar */}
      <aside
        className={[
          'hidden lg:flex flex-col shrink-0 sticky top-0 h-screen p-3 transition-all duration-200',
          collapsed ? 'w-[88px]' : 'w-[268px]',
        ].join(' ')}
      >
        <div className="flex-1 flex flex-col glass-chrome rounded-2xl overflow-hidden">
          <div className="h-16 flex items-center justify-between px-3.5 border-b border-black/8 dark:border-white/8">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0 shadow-sm shadow-[#82CB15]/25">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <span className="font-display font-bold text-sm tracking-tight block truncate">
                    {brandTitle}
                  </span>
                  <span className="text-[10px] font-medium text-[#525E56] dark:text-[#9AA39C] block truncate">
                    FIXIA GymOS
                  </span>
                </div>
              )}
            </div>
            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="flex justify-center pt-2.5">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {renderNavLinks(collapsed)}

          <div className="p-2.5 border-t border-black/8 dark:border-white/8">
            <div
              className={[
                'flex items-center gap-2.5 rounded-xl p-2 bg-black/[0.03] dark:bg-white/[0.04]',
                collapsed ? 'justify-center' : 'justify-between',
              ].join(' ')}
            >
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                    {profile?.name || 'Account'}
                  </p>
                  <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
                    {profile?.email || ''}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Tablet Slide-Over Glass Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative z-10 w-72 max-w-[85vw] flex flex-col glass-chrome-strong border-r border-black/10 dark:border-white/10 pt-safe pb-safe"
            >
              <div className="h-16 flex items-center justify-between px-4 border-b border-black/8 dark:border-white/8">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
                    <Dumbbell className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="font-display font-bold text-sm tracking-tight truncate">
                    {brandTitle}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] dark:text-[#9AA39C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNavLinks(false, () => setDrawerOpen(false))}
              <div className="p-3.5 border-t border-black/8 dark:border-white/8 flex items-center justify-between gap-2">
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
                  className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#525E56] hover:text-rose-500 cursor-pointer shrink-0"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Translucent Liquid Glass Topbar */}
        <header className="sticky top-0 z-30 pt-safe px-3 sm:px-5 lg:px-6 pt-2.5 pb-1">
          <div className="glass-chrome rounded-2xl h-14 sm:h-15 px-3 sm:px-4 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Tablet menu button */}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="hidden md:inline-flex lg:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 items-center justify-center text-[#0A0C10] dark:text-[#F5F7F5] cursor-pointer shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Mobile brand icon */}
              <div className="md:hidden h-8 w-8 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                  {headerTitle}
                </h1>
                {headerBadge && (
                  <span className="hidden sm:inline-flex">
                    <StatusBadge label={headerBadge} tone="lime" />
                  </span>
                )}
              </div>
            </div>

            {/* Global Command Palette Search Trigger + Actions (NO manual ThemeToggle) */}
            <div className="flex items-center gap-2 shrink-0">
              {commandEntries.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Open global search (Ctrl+K)"
                    className="hidden md:inline-flex items-center justify-between gap-4 h-10 w-56 xl:w-72 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 hover:border-[#82CB15]/45 text-xs text-[#525E56] dark:text-[#9AA39C] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Search className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15] shrink-0" />
                      <span className="truncate">Search workspace...</span>
                    </span>
                    <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/6 dark:bg-white/10 font-mono text-[10px] font-semibold text-[#0A0C10] dark:text-[#F5F7F5] shrink-0">
                      <Command className="h-2.5 w-2.5" />K
                    </kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Search workspace"
                    className="md:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 inline-flex items-center justify-center text-[#0A0C10] dark:text-[#F5F7F5] cursor-pointer shrink-0"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </>
              )}

              {overflowMobileItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(true)}
                  aria-label="Open all modules"
                  className="md:hidden h-9 px-2.5 rounded-xl bg-black/5 dark:bg-white/8 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A0C10] dark:text-[#F5F7F5] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                  <span>Modules</span>
                </button>
              )}

              <NotificationCenter items={notifications} />

              <div className="hidden sm:flex items-center gap-2">
                <PWAInstallButton compact />
                <RolePreviewSwitcher compact />
              </div>
            </div>
          </div>
        </header>

        {topBanner && <div className="px-3 sm:px-5 lg:px-6 pt-2">{topBanner}</div>}

        <main className="flex-1 px-3 sm:px-5 lg:px-6 pt-4 pb-28 md:pb-8 max-w-[1440px] w-full mx-auto">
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

      {/* Mobile Floating Frosted-Glass Bottom Navigation (4 Primary Destinations) */}
      <nav
        aria-label="Mobile primary navigation"
        className="md:hidden fixed left-3 right-3 bottom-dock-offset z-40"
      >
        <div className="glass-chrome-strong rounded-2xl h-16 px-1.5 grid grid-cols-4 items-center">
          {primaryDockItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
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
                        layoutId="desktop-shell-mobile-dock-pill"
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className="absolute inset-x-1 inset-y-0.5 rounded-xl bg-[#82CB15] shadow-sm shadow-[#82CB15]/30"
                      />
                    )}
                    <Icon className="h-4 w-4 relative z-10" aria-hidden="true" />
                    <span className="text-[10px] leading-none relative z-10 truncate max-w-[74px]">
                      {item.shortLabel || item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Mobile Secondary Modules Sheet (for Owner portal with >4 pages) */}
      <BottomSheet
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        title="All Workspace Modules"
        subtitle={brandTitle}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    navigate(item.to);
                  }}
                  className="solid-surface rounded-2xl p-3.5 text-left flex items-center gap-3 hover:border-[#82CB15]/45 transition-colors cursor-pointer"
                >
                  <div className="h-9 w-9 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/8 dark:border-white/10">
            <div className="flex items-center gap-2">
              <PWAInstallButton compact />
              <RolePreviewSwitcher compact />
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="h-9 px-3 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Mobile Smart Quick Actions Sheet */}
      <BottomSheet
        open={quickSheetOpen}
        onClose={() => setQuickSheetOpen(false)}
        title={fabLabel}
        subtitle="Fast operational actions"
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
        onRunAction={onRunCommandAction}
      />
    </div>
  );
}
