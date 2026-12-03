import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Dumbbell,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

export function PortalsPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 space-y-16">
      <div className="max-w-3xl space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
          4-Role Portals &amp; Auto-Linking
        </p>
        <h1 className="font-display font-bold tracking-tight leading-[1.08] text-balance text-[clamp(2rem,3.6vw,3.25rem)]">
          One database, four purpose-built portals—desktop for owners, mobile PWA for the floor.
        </h1>
        <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Every account resolves automatically to the exact workspace layout required for its role,
          while Firestore security rules strictly lock reads and writes to the user&apos;s active{' '}
          <span className="font-mono text-sm">tenantId</span>.
        </p>
      </div>

      {/* 4 Portals Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 space-y-4">
          <div className="flex items-center justify-between text-xs font-mono text-emerald-700 dark:text-lime-400">
            <span>DESKTOP CONSOLE · /owner/*</span>
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold">Gym Owner &amp; Front-Desk Console</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Collapsible sidebar console built for reception desktops and laptops. Manage live KPIs,
            membership plans, member rosters, webcam QR check-ins, GST invoices, walk-in leads,
            and WhatsApp billing settings.
          </p>
        </section>

        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 space-y-4">
          <div className="flex items-center justify-between text-xs font-mono text-emerald-700 dark:text-lime-400">
            <span>MOBILE PWA · /trainer/*</span>
            <Dumbbell className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold">Floor Trainer Mobile Portal</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Thumb-friendly 4-tab bottom navigation designed for coaches walking the gym floor.
            Inspect client rosters, check today&apos;s floor check-ins, and generate Gemini AI
            workout &amp; diet plans directly to client devices.
          </p>
        </section>

        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 space-y-4">
          <div className="flex items-center justify-between text-xs font-mono text-emerald-700 dark:text-lime-400">
            <span>MOBILE PWA · /member/*</span>
            <QrCode className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold">Member Pass &amp; Workouts App</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Installable mobile PWA showing the member&apos;s scannable QR entry pass, active plan
            expiry countdown, interactive daily exercise &amp; meal checklist, and full check-in &amp;
            payment history—even offline.
          </p>
        </section>

        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 space-y-4">
          <div className="flex items-center justify-between text-xs font-mono text-emerald-700 dark:text-lime-400">
            <span>PLATFORM ADMIN · /super-admin/*</span>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold">Super Admin SaaS Directory</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Dedicated platform dashboard tracking total registered gyms, active subscriptions, and
            live MRR across Starter and Pro tiers, with instant plan switching and tenant
            suspension lockout controls.
          </p>
        </section>
      </div>

      {/* Onboarding & Auto-Link Flow */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-10 space-y-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
            Zero-Friction Onboarding
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            How member auto-linking connects front-desk signups to the mobile app
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            <div className="h-10 w-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-emerald-600 dark:text-lime-400">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold">1. Owner adds member at desk</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Reception creates the member with their email or phone number, assigns a plan, and
              generates their unique QR pass token automatically.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="h-10 w-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-emerald-600 dark:text-lime-400">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold">2. Member installs &amp; joins with Gym Code</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              The member installs the PWA on Android or iOS, signs in, and enters your Gym Code
              under Join Existing Gym.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="h-10 w-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-emerald-600 dark:text-lime-400">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold">3. Instant QR Pass &amp; Workouts sync</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Verified email or normalized phone lookup binds their account directly to their
              existing member record—or creates a clean pending profile if they walked in cold.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Want to test registering a gym or joining with a Gym Code right now?
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/faq"
              className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-semibold inline-flex items-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Read Setup FAQ
            </Link>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'starter')}
              className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              Get Started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
