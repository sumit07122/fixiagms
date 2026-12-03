import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CreditCard,
  MessageSquare,
  QrCode,
  Sparkles,
} from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';
import heroGymFloorImg from '../../assets/images/hero_gym_floor_1796146269965.jpg';
import featureQrCheckinImg from '../../assets/images/feature_qr_checkin_1796146271864.jpg';
import featureAiCoachImg from '../../assets/images/feature_ai_coach_1796146271855.jpg';

export function HomePage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              Multi-Tenant Gym Operating System
            </p>
            <h1 className="font-display font-bold tracking-tight leading-[1.06] text-balance text-[clamp(2.25rem,4vw,3.5rem)] text-zinc-950 dark:text-zinc-50">
              Every member, check-in, GST invoice, and training plan in one workspace.
            </h1>
            <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-lg">
              Built for independent gyms and multi-branch strength studios. Run front-desk QR
              scanning, 1-click WhatsApp renewals, walk-in leads, and AI coaching across isolated
              tenant consoles.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'starter')}
                className="h-12 px-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                Start Free Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <Link
                to="/features"
                className="h-12 px-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center transition-colors whitespace-nowrap"
              >
                Explore Features
              </Link>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-3 gap-3 sm:gap-4">
              <div>
                <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-zinc-950 dark:text-zinc-50">
                  4 Portals
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Owner · Trainer · Member
                </p>
              </div>
              <div>
                <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-zinc-950 dark:text-zinc-50">
                  QR Guard
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  2-hr duplicate block
                </p>
              </div>
              <div>
                <p className="font-mono text-base sm:text-lg font-bold tabular-nums whitespace-nowrap text-emerald-700 dark:text-lime-400">
                  ₹999/mo
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Starter · No lock-in
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-900 overflow-hidden shadow-xl">
              <div className="aspect-video w-full overflow-hidden bg-zinc-900">
                <img
                  src={heroGymFloorImg}
                  alt="Modern strength and conditioning studio floor managed with FIXIA GymOS"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-5 py-3.5 bg-zinc-950 text-zinc-300 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-100">
                  FIXIA GymOS · Live Floor Operations
                </span>
                <span className="font-mono text-zinc-400">
                  Front Desk QR · GST Receipts · Offline PWA Ready
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Feature Overview */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
                Core Modules
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                Purpose-built tooling from front-desk scan to renewal receipt.
              </h2>
            </div>
            <Link
              to="/features"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-lime-400 hover:underline whitespace-nowrap"
            >
              See all 6 modules
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <article className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden flex flex-col justify-between">
              <div className="p-6 sm:p-8 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span>01 · FRONT DESK ACCESS</span>
                  <QrCode className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Webcam QR Check-In &amp; Auto-Expiry
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                  Members display their scannable pass in the mobile PWA. Reception scans via any
                  laptop or tablet webcam—verifying active status and preventing duplicate entries
                  within 2 hours.
                </p>
              </div>
              <div className="aspect-[16/10] w-full overflow-hidden border-t border-zinc-200 dark:border-zinc-800 bg-zinc-900">
                <img
                  src={featureQrCheckinImg}
                  alt="Member scanning digital QR membership pass at a gym reception desk"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </article>

            <article className="lg:col-span-5 rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-50 p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                  <span>02 · BILLING &amp; GST</span>
                  <CreditCard className="h-4 w-4 text-lime-400" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Payments Ledger &amp; Printable Tax Invoices
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Log UPI, Cash, or Card payments in one click. Automatically calculate GST/tax
                  breakdowns from your gym settings and print clean thermal or A4 receipts.
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 font-mono text-xs space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                  <span className="font-semibold text-zinc-100">TAX INVOICE · INV-2026-0108</span>
                  <span className="text-lime-400">PAID · UPI</span>
                </div>
                <div className="space-y-1.5 text-zinc-400">
                  <div className="flex justify-between">
                    <span>Quarterly Strength Pass (90d)</span>
                    <span className="tabular-nums text-zinc-200">₹5,508</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GST (18%) · GSTIN Verified</span>
                    <span className="tabular-nums text-zinc-200">₹991</span>
                  </div>
                </div>
                <div className="flex justify-between border-t border-zinc-800 pt-3 text-sm font-bold text-white">
                  <span>Grand Total</span>
                  <span className="tabular-nums text-lime-400">₹6,499</span>
                </div>
              </div>
            </article>

            <article className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-6 sm:p-8 flex flex-col justify-between gap-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span>03 · RETENTION &amp; LEADS</span>
                  <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                  1-Click WhatsApp Reminders &amp; Walk-In CRM
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Spot memberships expiring in the next 7 days and open a pre-filled WhatsApp
                  renewal message. Convert walk-in trial leads straight into paid members.
                </p>
              </div>

              <div className="space-y-2.5 border-t border-zinc-200 dark:border-zinc-800 pt-5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    New Inquiry · Instagram / Walk-In
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">Stage 01</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    Trial Scheduled · Follow-Up Date
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">Stage 02</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-emerald-700 dark:text-lime-400">
                    Converted &rarr; Auto-Created Member &amp; QR Pass
                  </span>
                  <span className="font-mono text-xs text-emerald-700 dark:text-lime-400">Done</span>
                </div>
              </div>
            </article>

            <article className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden flex flex-col justify-between">
              <div className="p-6 sm:p-8 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span>04 · TRAINER &amp; MEMBER PORTAL</span>
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                  AI Workout &amp; Diet Coach for Trainers
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                  Trainers generate structured multi-day splits and Indian or global meal plans
                  tailored around injuries and calorie targets, then assign them directly to the
                  member&apos;s interactive workout checklist.
                </p>
              </div>
              <div className="aspect-[16/10] w-full overflow-hidden border-t border-zinc-200 dark:border-zinc-800 bg-zinc-900">
                <img
                  src={featureAiCoachImg}
                  alt="Strength coach reviewing an AI-generated workout split on a tablet with a gym member"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Role Portals Snapshot */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              Multi-Role Architecture
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Dedicated interfaces for every role on your floor.
            </h2>
          </div>
          <Link
            to="/portals"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-lime-400 hover:underline whitespace-nowrap"
          >
            Explore portals &amp; auto-linking
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              tag: 'DESKTOP CONSOLE',
              title: 'Gym Owner',
              copy: 'Live revenue KPIs, membership plans, member CRUD, GST receipts, WhatsApp reminders, and Leads CRM.',
            },
            {
              tag: 'MOBILE PWA',
              title: 'Floor Trainer',
              copy: 'Client roster, live floor check-ins, and AI Workout & Diet Coach plan builder with WhatsApp sharing.',
            },
            {
              tag: 'MOBILE PWA',
              title: 'Gym Member',
              copy: 'Auto-linked scannable QR entry pass, interactive exercise & meal checklist, and attendance history.',
            },
            {
              tag: 'PLATFORM ADMIN',
              title: 'SaaS Control',
              copy: 'Multi-tenant gym directory, Starter vs Pro quotas, and instant active/suspended lifecycle controls.',
            },
          ].map((portal) => (
            <div
              key={portal.title}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3"
            >
              <p className="font-mono text-xs text-emerald-700 dark:text-lime-400">{portal.tag}</p>
              <h3 className="text-lg font-bold">{portal.title}</h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {portal.copy}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl mx-auto text-center space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
              Simple SaaS Pricing
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Start lean, upgrade when your floor fills up.
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              <Link to="/pricing" className="text-emerald-700 dark:text-lime-400 font-semibold hover:underline">
                View full Starter vs Pro comparison
              </Link>
            </p>
          </div>

          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-8 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Starter
                  </p>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold tabular-nums">₹999</span>
                    <span className="text-sm text-zinc-500 dark:text-zinc-400">/ month</span>
                  </div>
                </div>
                <ul className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-5">
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                    <span>Up to 75 active members</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                    <span>2 AI Coach workout &amp; diet plans / month</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                    <span>Webcam QR scanner &amp; payment ledger</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'starter')}
                className="w-full h-11 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors cursor-pointer"
              >
                Start with Starter
              </button>
            </div>

            <div className="rounded-2xl border-2 border-emerald-600 dark:border-lime-400 bg-zinc-950 text-zinc-50 p-8 flex flex-col justify-between gap-8 shadow-xl">
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs uppercase tracking-wider text-lime-400">Pro</p>
                    <span className="font-mono text-xs text-zinc-400">Full Operations Suite</span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold tabular-nums text-white">
                      ₹2,499
                    </span>
                    <span className="text-sm text-zinc-400">/ month</span>
                  </div>
                </div>
                <ul className="space-y-3 text-sm text-zinc-200 border-t border-zinc-800 pt-5">
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                    <span>Unlimited active members</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                    <span>Unlimited Gemini AI Workout &amp; Diet plans</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                    <span>GST invoices, Leads CRM &amp; WhatsApp templates</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'pro')}
                className="w-full h-11 rounded-lg bg-lime-400 hover:bg-lime-300 text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                Start with Pro
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
