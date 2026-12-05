import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Dumbbell,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AuthCard } from '../../components/auth/AuthCard';

interface AuthPageProps {
  initialMode?: 'signin' | 'signup';
}

export function AuthPage({ initialMode = 'signin' }: AuthPageProps) {
  const [searchParams] = useSearchParams();
  const claimParam = searchParams.get('claim');
  const querySuffix = claimParam ? `?claim=${encodeURIComponent(claimParam)}` : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF2EF] dark:bg-[#080B0A] fixia-ambient-canvas text-[#0A0C10] dark:text-[#F5F7F5]">
      <header className="sticky top-0 z-30 pt-safe px-3 sm:px-6 pt-2.5 pb-1">
        <div className="max-w-6xl mx-auto glass-chrome rounded-2xl h-14 px-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="h-9 w-9 rounded-xl bg-[#0A0C10] dark:bg-[#82CB15] text-[#82CB15] dark:text-[#0A0C10] flex items-center justify-center shrink-0">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
              Fixia GymOS
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to={`${initialMode === 'signin' ? '/signup' : '/login'}${querySuffix}`}
              className="hidden sm:inline-flex items-center h-9 px-3.5 rounded-xl bg-black/5 dark:bg-white/8 text-xs font-semibold text-[#0A0C10] dark:text-[#F5F7F5] hover:border-[#82CB15]/40 whitespace-nowrap"
            >
              {initialMode === 'signin' ? 'Create Account' : 'Sign In'}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#4D7C0F] dark:text-[#82CB15]">
                Multi-Tenant Gym Operating System
              </p>
              <h1 className="font-display font-bold tracking-tight text-2xl sm:text-3xl lg:text-4xl leading-tight">
                {initialMode === 'signin'
                  ? 'Welcome back to your gym command center.'
                  : 'Launch your gym workspace or link your member pass.'}
              </h1>
              <p className="text-sm sm:text-base text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                One unified login routes Gym Owners, Staff, Certified Trainers, and Club Members
                directly to their role-scoped Liquid Glass workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              <div className="glass-card rounded-2xl p-4 flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">Gym Owner ERP &amp; Renewal Radar</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    Member 360 profiles, Gym Pulse analytics, immutable GST invoices, and 1-tap
                    WhatsApp dues recovery.
                  </p>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">Trainer AI Coach &amp; PT Studio</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    Invite-protected trainer workspace with body metrics, 1RM logs, PT packs, and
                    tailored workout &amp; nutrition plans.
                  </p>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-4 flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] flex items-center justify-center shrink-0">
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-bold">Privacy-First Digital Pass &amp; Workouts</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    Auto-links pre-registered email or phone numbers to digital pass check-ins,
                    class bookings, Direct UPI renewals, and daily workout checklists.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#525E56] dark:text-[#9AA39C]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4D7C0F] dark:text-[#82CB15]" />
                Installable PWA (iOS &amp; Android)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#15803D] dark:text-[#20D477]" />
                Strict Multi-Tenant Isolation
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full max-w-md mx-auto solid-surface rounded-3xl p-6 sm:p-8 shadow-xl">
              <AuthCard
                key={initialMode}
                initialMode={initialMode}
                headingId="auth-page-title"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
