import { Dumbbell, LogOut, Mail, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeToggle } from './ThemeToggle';
import { RolePreviewSwitcher } from './RolePreviewSwitcher';

export function SuspendedScreen() {
  const { tenant, profile, realRole, logout } = useAuth();

  return (
    <div
      data-testid="suspended-lockout-screen"
      className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50"
    >
      <header className="h-16 px-4 sm:px-8 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
            <Dumbbell className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm tracking-tight truncate">
              FIXIA GymOS
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {tenant?.name || 'Workspace Access Paused'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <RolePreviewSwitcher compact />
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <section className="w-full max-w-lg rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="h-12 w-12 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
              Account Status · Suspended
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              Subscription Paused – Contact FIXIA Support
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Access to{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {tenant?.name || 'this gym workspace'}
              </span>{' '}
              is temporarily paused and write operations are disabled.
              {realRole === 'owner'
                ? ' Renew your platform subscription or contact FIXIA Support to restore full access immediately.'
                : ' Please reach out to your gym owner or FIXIA Support for assistance.'}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Gym Workspace</span>
              <span className="font-semibold truncate">{tenant?.name || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Gym Code</span>
              <span className="font-mono">{tenant?.slug || tenant?.id || '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Signed in as</span>
              <span className="font-mono truncate">{profile?.email || '—'}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <a
              href="mailto:support@fixia.app?subject=Reactivate%20FIXIA%20GymOS%20Subscription"
              className="flex-1 h-11 px-4 rounded-lg bg-zinc-950 dark:bg-lime-400 text-white dark:text-zinc-950 hover:opacity-90 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Contact FIXIA Support
            </a>
            <button
              type="button"
              onClick={() => void logout()}
              className="h-11 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
