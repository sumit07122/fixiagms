import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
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

export type DesktopPortalTheme = 'owner' | 'super_admin';

interface DesktopShellProps {
  brandTitle: string;
  sectionLabel: string;
  portalTheme?: DesktopPortalTheme;
  mobileNavMode?: 'bottom_bar' | 'drawer';
  navItems: DesktopNavItem[];
  secondaryNavItems?: DesktopNavItem[];
  secondarySectionLabel?: string;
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
  portalTheme = 'owner',
  mobileNavMode = 'bottom_bar',
  navItems,
  secondaryNavItems = [],
  secondarySectionLabel = 'More Tools',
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

  const isSuperAdmin = portalTheme === 'super_admin';
  const activeNavClass = isSuperAdmin
    ? 'bg-[#7C5CFF] text-white font-semibold shadow-sm shadow-[#7C5CFF]/30'
    : 'bg-[#C6FF3D] text-[#0B0F14] font-semibold shadow-sm shadow-[#C6FF3D]/25';
  const brandIconClass = isSuperAdmin
    ? 'bg-[#7C5CFF] text-white'
    : 'bg-[#0B0F14] dark:bg-[#C6FF3D] text-[#C6FF3D] dark:text-[#0B0F14]';
  const accentTextClass = isSuperAdmin
    ? 'text-[#7C5CFF]'
    : 'text-[#446E0B] dark:text-[#C6FF3D]';
  const accentPillBg = isSuperAdmin
    ? 'bg-[#7C5CFF] shadow-[#7C5CFF]/30'
    : 'bg-[#C6FF3D] shadow-[#C6FF3D]/30';
  const accentTileClass = isSuperAdmin
    ? 'bg-[#7C5CFF]/15 text-[#7C5CFF]'
    : 'bg-[#C6FF3D]/20 text-[#446E0B] dark:text-[#C6FF3D]';
  const fabBgClass = isSuperAdmin
    ? 'bg-[#7C5CFF] hover:bg-[#6A48F5] text-white shadow-[#7C5CFF]/35'
    : 'bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] shadow-[#C6FF3D]/35';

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

  const isSecondaryRouteActive = secondaryNavItems.some(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
  const [secondaryExpanded, setSecondaryExpanded] = useState(isSecondaryRouteActive);

  useEffect(() => {
    if (isSecondaryRouteActive) {
      setSecondaryExpanded(true);
    }
  }, [isSecondaryRouteActive]);

  const allNavItems = [...navItems, ...secondaryNavItems];
  const primaryDockItems = (mobilePrimaryItems ?? navItems).slice(0, 4);
  const overflowMobileItems = allNavItems.filter(
    (item) => !primaryDockItems.some((p) => p.to === item.to),
  );
  const showBottomBar = mobileNavMode === 'bottom_bar';

  const renderNavItem = (item: DesktopNavItem, isCollapsed: boolean, onNavigate?: () => void) => {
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
              ? activeNavClass
              : 'text-[#526071] dark:text-[#8B97A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]',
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
  };

  const renderNavLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label={sectionLabel} className="flex-1 px-2.5 py-3 space-y-1 overflow-y-auto">
      {!isCollapsed && (
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#526071] dark:text-[#8B97A6]">
          {sectionLabel}
        </p>
      )}
      {navItems.map((item) => renderNavItem(item, isCollapsed, onNavigate))}

      {secondaryNavItems.length > 0 && (
        <div className="pt-3 mt-2 border-t border-black/8 dark:border-white/8 space-y-1">
          {!isCollapsed ? (
            <button
              type="button"
              onClick={() => setSecondaryExpanded((prev) => !prev)}
              aria-expanded={secondaryExpanded}
              data-testid="sidebar-more-tools-toggle"
              className="w-full px-3 py-1.5 rounded-lg flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <span>{secondarySectionLabel}</span>
              <ChevronDown
                className={[
                  'h-3.5 w-3.5 transition-transform duration-150',
                  secondaryExpanded ? 'rotate-180' : '',
                ].join(' ')}
                aria-hidden="true"
              />
            </button>
          ) : null}

          {(isCollapsed || secondaryExpanded) && (
            <div className="space-y-1">
              {secondaryNavItems.map((item) => renderNavItem(item, isCollapsed, onNavigate))}
            </div>
          )}
        </div>
      )}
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
    <div
      data-portal={portalTheme}
      className="min-h-screen flex bg-[#F5F7FA] dark:bg-[#0B0F14] fixia-ambient-canvas text-[#0B0F14] dark:text-[#F5F7FA]"
    >
      {/* Desktop Collapsible Architectural Sidebar */}
      <aside
        className={[
          'hidden lg:flex flex-col shrink-0 sticky top-0 h-screen p-3 transition-all duration-200',
          collapsed ? 'w-[84px]' : 'w-[260px]',
        ].join(' ')}
      >
        <div className="flex-1 flex flex-col glass-chrome rounded-2xl overflow-hidden">
          <div className="h-15 flex items-center justify-between px-4 border-b border-black/8 dark:border-white/8">
            <div className="flex items-center gap-2.5 min-w-0">
              {!collapsed ? (
                <>
                  <div
                    className={`h-8 w-8 rounded-xl ${brandIconClass} flex items-center justify-center shrink-0`}
                  >
                    <Dumbbell className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-display font-bold text-sm tracking-tight block truncate">
                      {brandTitle}
                    </span>
                    <span className="font-mono text-[10px] text-[#526071] dark:text-[#8B97A6] block truncate">
                      {isSuperAdmin ? 'SaaS Command Centre' : 'Business Operations'}
                    </span>
                  </div>
                </>
              ) : (
                <span className={`font-display font-bold text-sm tracking-tight ${accentTextClass}`}>
                  FX
                </span>
              )}
            </div>
            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA] hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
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
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA] hover:bg-black/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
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
                  <p className="text-xs font-bold text-[#0B0F14] dark:text-[#F5F7FA] truncate">
                    {profile?.name || 'Account'}
                  </p>
                  <p className="text-[11px] text-[#526071] dark:text-[#8B97A6] truncate">
                    {profile?.email || ''}
                  </p>
                </div>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#526071] dark:text-[#8B97A6] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Slide-Over Liquid Glass Navigation Drawer */}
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
                  <div
                    className={`h-9 w-9 rounded-xl ${brandIconClass} flex items-center justify-center shrink-0`}
                  >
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
                  className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#526071] dark:text-[#8B97A6] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNavLinks(false, () => setDrawerOpen(false))}
              <div className="p-3.5 border-t border-black/8 dark:border-white/8 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{profile?.name || 'Account'}</p>
                  <p className="text-[11px] text-[#526071] dark:text-[#8B97A6] truncate">
                    {profile?.email || ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="h-9 w-9 rounded-xl inline-flex items-center justify-center text-[#526071] hover:text-rose-500 cursor-pointer shrink-0"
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
              {/* Menu drawer button — shown on mobile+tablet for drawer mode, tablet-only for bottom_bar mode */}
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className={[
                  showBottomBar ? 'hidden md:inline-flex lg:hidden' : 'inline-flex lg:hidden',
                  'h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 items-center justify-center text-[#0B0F14] dark:text-[#F5F7FA] cursor-pointer shrink-0',
                ].join(' ')}
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Mobile brand icon (for bottom_bar portals) */}
              {showBottomBar && (
                <div
                  className={`md:hidden h-8 w-8 rounded-xl ${brandIconClass} flex items-center justify-center shrink-0`}
                >
                  <Dumbbell className="h-4 w-4" aria-hidden="true" />
                </div>
              )}

              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                  {headerTitle}
                </h1>
                {headerBadge && (
                  <span className="hidden sm:inline-flex">
                    <StatusBadge
                      label={headerBadge}
                      tone={isSuperAdmin ? 'neutral' : 'lime'}
                    />
                  </span>
                )}
              </div>
            </div>

            {/* Global Command Palette Search Trigger + Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {commandEntries.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Open global search (Ctrl+K)"
                    className="hidden md:inline-flex items-center justify-between gap-4 h-10 w-56 xl:w-72 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 hover:border-[#C6FF3D]/55 text-xs text-[#526071] dark:text-[#8B97A6] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Search className={`h-3.5 w-3.5 ${accentTextClass} shrink-0`} />
                      <span className="truncate">Search workspace...</span>
                    </span>
                    <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/6 dark:bg-white/10 font-mono text-[10px] font-semibold text-[#0B0F14] dark:text-[#F5F7FA] shrink-0">
                      <Command className="h-2.5 w-2.5" />K
                    </kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Search workspace"
                    className="md:hidden h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 inline-flex items-center justify-center text-[#0B0F14] dark:text-[#F5F7FA] cursor-pointer shrink-0"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </>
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

        <main
          className={[
            'flex-1 px-3 sm:px-5 lg:px-6 pt-4 max-w-[1440px] w-full mx-auto',
            showBottomBar ? 'pb-28 md:pb-8' : 'pb-10',
          ].join(' ')}
        >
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
          className={[
            'md:hidden fixed right-4 z-40 h-12 w-12 rounded-2xl shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform',
            showBottomBar
              ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))]',
            fabBgClass,
          ].join(' ')}
        >
          <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
        </button>
      )}

      {/* Owner 5-Tab Mobile Bottom Bar (Home, Members, Attendance, Payments, More) */}
      {showBottomBar && (
        <nav
          aria-label="Mobile primary navigation"
          className="md:hidden fixed left-3 right-3 bottom-dock-offset z-40"
        >
          <div
            className={[
              'glass-chrome-strong rounded-2xl h-16 px-1 grid items-center',
              overflowMobileItems.length > 0 ? 'grid-cols-5' : 'grid-cols-4',
            ].join(' ')}
          >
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
                        ? isSuperAdmin
                          ? 'text-white font-bold'
                          : 'text-[#0B0F14] font-bold'
                        : 'text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]',
                    ].join(' ')
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="desktop-shell-mobile-dock-pill"
                          transition={{ duration: 0.18, ease: 'easeOut' }}
                          className={`absolute inset-x-0.5 inset-y-0.5 rounded-xl shadow-sm ${accentPillBg}`}
                        />
                      )}
                      <Icon className="h-4 w-4 relative z-10" aria-hidden="true" />
                      <span className="text-[10px] leading-none relative z-10 truncate max-w-[66px]">
                        {item.shortLabel || item.label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}

            {overflowMobileItems.length > 0 && (
              <button
                type="button"
                onClick={() => setMoreSheetOpen(true)}
                aria-label="More workspace modules"
                className="relative h-12 flex flex-col items-center justify-center gap-1 rounded-xl text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                <span className="text-[10px] leading-none">More</span>
              </button>
            )}
          </div>
        </nav>
      )}

      {/* Mobile Secondary Modules Sheet (Owner 'More' Tab) */}
      <BottomSheet
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        title="All Workspace Modules"
        subtitle={brandTitle}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {allNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    navigate(item.to);
                  }}
                  className="solid-surface rounded-2xl p-3.5 text-left flex items-center gap-3 hover:border-[#C6FF3D]/55 transition-colors cursor-pointer"
                >
                  <div
                    className={`h-9 w-9 rounded-xl ${accentTileClass} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-bold text-[#0B0F14] dark:text-[#F5F7FA] truncate">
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
                className="solid-surface rounded-2xl p-3.5 flex items-center gap-3 text-left hover:border-[#C6FF3D]/55 transition-colors cursor-pointer"
              >
                <div
                  className={`h-10 w-10 rounded-xl ${accentTileClass} flex items-center justify-center shrink-0`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B0F14] dark:text-[#F5F7FA] truncate">
                    {act.label}
                  </p>
                  {act.hint && (
                    <p className="text-xs text-[#526071] dark:text-[#8B97A6] truncate">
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
