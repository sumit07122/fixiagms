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
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col items-center sm:py-6 sm:px-4">
      {/* Centered mobile shell on desktop, full-bleed on phones */}
      <div className="w-full sm:max-w-[430px] min-h-screen sm:min-h-[640px] sm:h-[calc(100vh-3rem)] sm:max-h-[860px] bg-[#f8fafc] dark:bg-[#0a0c10] sm:bg-white sm:dark:bg-[#12151c] sm:rounded-[28px] sm:border sm:border-zinc-200 sm:dark:border-zinc-800 sm:shadow-xl flex flex-col relative overflow-hidden">
        {/* Compact sticky top header (~56px) */}
        <header className="sticky top-0 z-30 h-14 px-4 bg-white/95 dark:bg-[#12151c]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <RolePreviewSwitcher compact />
            <ThemeToggle className="h-9 w-9" />
          </div>
        </header>

        {/* Scrollable mobile body */}
        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24 sm:pb-20">
          {children}
        </main>

        {/* Fixed bottom navigation bar (~64px, keeping sticky height <= 15% of viewport) */}
        <nav
          aria-label="Mobile navigation"
          className="fixed sm:sticky bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-4 items-center px-2 shrink-0"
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
    </div>
  );
}
