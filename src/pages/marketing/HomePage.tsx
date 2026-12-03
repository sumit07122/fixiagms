import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import heroShowcaseImg from '../../assets/images/hero_fixia_gms_showcase.jpg';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const LAUNCH_STEPS = [
  {
    step: '01',
    title: 'Create your gym in 60 seconds',
    description:
      'Enter your gym name, city, and UPI ID. You immediately get your private Gym Code and 14-day free trial.',
  },
  {
    step: '02',
    title: 'Add or import your members',
    description:
      'Upload your existing Excel or CSV member list in one click and set up your monthly, quarterly, or annual plans.',
  },
  {
    step: '03',
    title: 'Automate check-ins & UPI renewals',
    description:
      'Members scan their phone QR at your desk, pay fees straight to your UPI ID, and get 1-tap WhatsApp reminders.',
  },
] as const;

export function HomePage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#f8fafc] dark:bg-[#0a0c10]">
      {/* Hero Section — Dark/Lime High-Contrast Multi-Device Showcase */}
      <section className="relative overflow-hidden bg-[#0a0c10] text-white border-b border-zinc-800/80">
        <div className="fixia-hero-glow fixia-grid-bg absolute inset-0 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Left Copy */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#82cb15]/30 bg-[#82cb15]/10 px-3.5 py-1.5 text-xs font-semibold text-[#82cb15]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Built for Indian Gyms &amp; Fitness Studios · 14-Day Free Trial</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight leading-[1.08] text-white">
                Stop running your gym on{' '}
                <span className="text-zinc-400 line-through decoration-[#82cb15]/70">
                  registers &amp; Excel.
                </span>{' '}
                <span className="text-[#82cb15]">Manage everything in one clean app.</span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Fixia GMS helps gym owners track active members, collect direct UPI renewals with
                digital invoices, send 1-tap WhatsApp reminders, schedule group classes, and equip
                trainers — all from any phone or desk browser.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full sm:w-auto h-12 px-7 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-base inline-flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#82cb15]/20 cursor-pointer"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <Link
                  to="/pricing"
                  className="w-full sm:w-auto h-12 px-6 rounded-xl border border-zinc-700 hover:border-zinc-500 bg-[#12151c] text-white font-medium text-base inline-flex items-center justify-center gap-2 transition-colors"
                >
                  See Flat Pricing — ₹999/mo
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                  No credit card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                  ₹4,999 setup + ₹999/mo · Zero GST
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                  No biometric hardware needed
                </span>
              </div>
            </div>

            {/* Hero Right Showcase */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-2xl border border-zinc-800 bg-[#12151c] p-2 sm:p-3 shadow-2xl">
                <img
                  src={heroShowcaseImg}
                  alt="Fixia GMS gym management dashboard and mobile member QR pass showcase"
                  className="w-full h-auto rounded-xl object-cover"
                />

                {/* Floating Stat Pill Top Left */}
                <div className="hidden sm:flex items-center gap-3 rounded-xl border border-zinc-700/80 bg-[#0a0c10]/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl absolute -top-4 -left-4">
                  <span className="h-9 w-9 rounded-lg bg-[#82cb15]/15 text-[#82cb15] flex items-center justify-center shrink-0">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[11px] text-zinc-400">Monthly Renewals</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-white">
                      ₹1,84,500 collected
                    </p>
                  </div>
                </div>

                {/* Floating Stat Pill Bottom Right */}
                <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-[#25d366]/40 bg-[#0a0c10]/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl absolute -bottom-4 -right-3">
                  <span className="h-8 w-8 rounded-lg bg-[#25d366]/15 text-[#25d366] flex items-center justify-center shrink-0">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[11px] text-zinc-400">WhatsApp Reminder</p>
                    <p className="text-xs font-semibold text-white">
                      12 expiring members alerted
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="border-b border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#12151c]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-display text-zinc-950 dark:text-white">
              ₹4,999
            </p>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              One-time setup (incl. Month 1)
            </p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-display text-[#65a30d] dark:text-[#82cb15]">
              ₹999<span className="text-sm font-normal text-zinc-500">/mo</span>
            </p>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Flat price · Zero GST ever
            </p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-display text-zinc-950 dark:text-white">
              Unlimited
            </p>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Members, Trainers &amp; Classes
            </p>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-bold font-display text-zinc-950 dark:text-white">
              0% Fee
            </p>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Direct member UPI to your bank
            </p>
          </div>
        </div>
      </section>

      {/* 3 Steps Section */}
      <section className="py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
              Go Live Today
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Launch your club&apos;s digital desk in under 10 minutes
            </h2>
            <p className="text-base text-zinc-600 dark:text-zinc-400">
              Designed for busy gym owners and front-desk staff — zero technical setup required.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {LAUNCH_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-7 space-y-4"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] font-mono text-sm font-bold">
                  {item.step}
                </span>
                <h3 className="text-xl font-bold text-zinc-950 dark:text-white">{item.title}</h3>
                <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Product Highlights (Mock UI Cards — Zero Stock Photos) */}
      <section className="py-16 sm:py-24 bg-white dark:bg-[#12151c] border-y border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
                Everything Included
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">
                Built around daily gym cashflow &amp; retention
              </h2>
            </div>
            <Link
              to="/features"
              className="text-sm font-semibold text-[#65a30d] dark:text-[#82cb15] inline-flex items-center gap-1.5 hover:underline"
            >
              Explore all capabilities
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Highlight 1: Direct UPI & Receipts */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#f8fafc] dark:bg-[#0a0c10] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="h-10 w-10 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
                  <CreditCard className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                  Direct Member UPI Renewals &amp; Branded Receipts
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Members pay fees straight to your gym&apos;s UPI ID using GPay, PhonePe, or Paytm
                  and enter their 12-digit reference. You approve in one click and issue an instant
                  printable receipt.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-zinc-500">Quarterly Pro · Aarav Nair</p>
                  <p className="text-sm font-semibold font-mono text-zinc-950 dark:text-white mt-0.5">
                    UTR #431987654321 · ₹4,500
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-bold">
                  Approve &amp; Extend +90d
                </span>
              </div>
            </div>

            {/* Highlight 2: 1-Tap WhatsApp Reminders */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#f8fafc] dark:bg-[#0a0c10] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="h-10 w-10 rounded-xl bg-[#25d366]/15 text-[#15803d] dark:text-[#25d366] flex items-center justify-center">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                  1-Tap WhatsApp Renewal &amp; Walk-in Follow-Ups
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  See members expiring in the next 7 days and walk-in leads needing a trial call.
                  Send personalized WhatsApp messages using your saved template with a single tap.
                </p>
              </div>
              <div className="rounded-xl border border-[#25d366]/30 bg-[#25d366]/10 p-4 text-xs sm:text-sm text-zinc-800 dark:text-zinc-200">
                &ldquo;Hi Priya, your 3-Month Transformation plan at Iron Forge expires in 2 days.
                Renew via UPI inside your member app to keep your streak going!&rdquo;
              </div>
            </div>

            {/* Highlight 3: QR Check-ins & Classes */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#f8fafc] dark:bg-[#0a0c10] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="h-10 w-10 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
                  <QrCode className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                  QR Gate Check-In &amp; Group Class Bookings
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Block expired memberships politely at check-in while active members tap into
                  HIIT, Yoga, or Strength batches with automatic seat limits.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CalendarCheck className="h-5 w-5 text-[#82cb15]" />
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      7:00 PM Kettlebell HIIT
                    </p>
                    <p className="text-xs text-zinc-500">Coach Vikram · 14 / 15 spots filled</p>
                  </div>
                </div>
                <span className="text-xs font-mono font-semibold text-[#65a30d] dark:text-[#82cb15]">
                  1 spot left
                </span>
              </div>
            </div>

            {/* Highlight 4: Trainers & Smart Workout Plans */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#f8fafc] dark:bg-[#0a0c10] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="h-10 w-10 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                  Personal Trainer Roster, PT Splits &amp; Custom Plans
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Trainers log PT sessions with automatic 60/40 commission tracking and build tailored
                  Indian diet &amp; training programs that appear straight on the member&apos;s phone.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Users className="h-5 w-5 text-[#82cb15]" />
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-white">
                      Personal Training Split Ledger
                    </p>
                    <p className="text-xs text-zinc-500">Session ₹1,000 · Coach ₹600 / Gym ₹400</p>
                  </div>
                </div>
                <ShieldCheck className="h-5 w-5 text-[#25d366]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Pricing CTA Banner */}
      <section className="py-16 sm:py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0a0c10] border border-zinc-800 text-white p-8 sm:p-14 text-center space-y-6 relative overflow-hidden">
            <div className="fixia-hero-glow absolute inset-0 pointer-events-none" />
            <div className="relative space-y-4">
              <span className="inline-block rounded-full bg-[#82cb15]/15 border border-[#82cb15]/30 px-4 py-1 text-xs font-semibold text-[#82cb15]">
                Transparent Single Plan · Zero GST
              </span>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
                Try Fixia GMS free for 14 days
              </h2>
              <p className="text-base sm:text-lg text-zinc-300 max-w-2xl mx-auto">
                Pay <strong className="text-white">₹4,999 one-time setup</strong> (includes Month 1)
                only after you see your gym running smoothly, then{' '}
                <strong className="text-[#82cb15]">₹999/month</strong> — no per-member tiers, no
                surprises.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full sm:w-auto h-12 px-8 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Create Free Gym Workspace
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  to="/contact"
                  className="w-full sm:w-auto h-12 px-7 rounded-xl border border-zinc-700 hover:border-zinc-500 text-white font-medium text-base inline-flex items-center justify-center"
                >
                  Request Assisted Demo
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
