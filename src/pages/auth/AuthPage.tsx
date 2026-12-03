import { Link } from 'react-router-dom';
import { ArrowLeft, Dumbbell } from 'lucide-react';
import { AuthCard } from '../../components/auth/AuthCard';
import { ThemeToggle } from '../../components/ThemeToggle';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup';
}

export function AuthPage({ initialMode = 'signin' }: AuthPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <header className="h-16 px-4 sm:px-8 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <span className="h-9 w-9 rounded-lg bg-zinc-950 dark:bg-lime-400 text-lime-400 dark:text-zinc-950 flex items-center justify-center shrink-0">
            <Dumbbell className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            FIXIA GymOS
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-lg">
          <AuthCard key={initialMode} initialMode={initialMode} headingId="auth-page-title" />
        </div>
      </main>
    </div>
  );
}
