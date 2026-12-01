import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Calendar,
  Clock,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';

export function TrainerSessionsPage() {
  const { profile, tenant } = useAuth();

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
          {tenant?.name || 'Personal Training'}
        </p>
        <h2 className="text-xl font-bold tracking-tight mt-0.5">
          Welcome, {profile?.name?.split(' ')[0] || 'Coach'}
        </h2>
      </div>

      {/* Requested Mobile Summary Card: Today's PT Sessions + Quick Action to launch AI Coach */}
      <section className="rounded-2xl bg-zinc-950 dark:bg-zinc-900 border border-zinc-800 text-zinc-50 p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-zinc-400">Today&apos;s PT Sessions</p>
            <p className="mt-1.5 text-3xl font-bold font-mono tabular-nums text-lime-400">0</p>
            <p className="text-xs text-zinc-400 mt-1">
              No personal training slots booked for today yet.
            </p>
          </div>
          <div className="h-10 w-10 rounded-xl bg-lime-400/15 text-lime-400 flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        <Link
          to="/trainer/ai-coach"
          className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Bot className="h-4 w-4" aria-hidden="true" />
          <span>Launch AI Coach</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      <EmptyStateCard
        icon={Calendar}
        title="Schedule Your First PT Session"
        description="Assign training slots to gym members and track session completions from your phone."
        actionLabel="Schedule Session"
        nextStepHint="Session scheduling is ready to be connected to your tenant calendar."
      />
    </div>
  );
}

export function TrainerProfilePage() {
  const { profile, tenant, logout } = useAuth();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Trainer Profile</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Account details and linked gym workspace.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Name</span>
          <span className="font-semibold truncate">{profile?.name || 'Trainer'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym</span>
          <span className="font-semibold truncate">{tenant?.name || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym Code</span>
          <span className="font-mono text-xs">{tenant?.slug || '—'}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
