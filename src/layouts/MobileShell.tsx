import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Dumbbell, type LucideIcon } from 'lucide-react';
import { RolePreviewSwitcher } from '../components/RolePreviewSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import { PWAInstallButton } from '../components/PWAInstallButton';

export interface MobileTabItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

interface MobileShellProps {
  title: string;
  subtitle: string;
  tabs: MobileTabItem[];
  children: ReactNode;
}

export function MobileShell({ title, subtitle, tabs, children }: MobileShellProps) {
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
                <span className="truncate">{tab.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
          Fixia GMS · Responsive Portal
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Header (Mobile, Tablet & Desktop Utility Bar) */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 px-4 sm:px-6 lg:px-8 bg-white/95 dark:bg-[#12151c]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          {/* Brand on Mobile & Tablet (hidden on lg+ where sidebar shows it) */}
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

          {/* Tablet Horizontal Nav Pills (md to lg) */}
          <nav
            aria-label="Tablet navigation"
            className="hidden md:flex lg:hidden items-center gap-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    [
                      'px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap',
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

          {/* Desktop Workspace Breadcrumb Label */}
          <div className="hidden lg:flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {subtitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton compact />
            <RolePreviewSwitcher compact />
            <ThemeToggle className="h-9 w-9" />
          </div>
        </header>

        {/* Scrollable Adaptive Body */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-4 items-center px-2 shrink-0"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                [
                  'min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors whitespace-nowrap',
                  isActive
                    ? 'text-[#65a30d] dark:text-[#82cb15] font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100',
                ].join(' ')
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] leading-none">{tab.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
