import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { Link, useOutletContext } from 'react-router-dom';
import heroShowcaseImg from '../../assets/images/fixia_marketing_glass_hero_1796480926318.jpg';
import heroDarkStudioBg from '../../assets/images/hero_dark_studio_bg.webp';
import { WhatsAppIcon } from '../../components/WhatsAppIcon';
import { FeeLeakageCalculator } from '../../components/marketing/FeeLeakageCalculator';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const LAUNCH_STEPS = [
  {
    step: '01',
    title: 'Create your club in 60 seconds',
    description:
      'Enter your gym name, city, and UPI ID. You immediately receive your shareable Gym Code and 14-day free trial.',
  },
  {
    step: '02',
    title: 'Import members & set fees',
    description:
      'Upload your Excel / CSV roster in one tap, publish Monthly or Quarterly packs, and generate private invite codes for your coaches.',
  },
  {
    step: '03',
    title: 'Automate check-ins & UPI renewals',
    description:
      'Members tap their Digital Pass or check in at the front desk, pay fees straight to your UPI bank account, and stay active with Renewal Radar.',
  },
] as const;

type ShowcaseTab = 'billing' | 'access' | 'whatsapp' | 'coaching';

const SHOWCASE_TABS: Array<{
  id: ShowcaseTab;
  label: string;
  title: string;
  subtitle: string;
  points: string[];
}> = [
  {
    id: 'billing',
    label: 'Direct UPI & Invoices',
    title: 'Collect renewals directly to your bank UPI — zero commission cuts',
    subtitle:
      'Members tap Pay via UPI inside their phone app, scan your gym QR, and submit their 12-digit UTR. Approve in one click to issue an invoice and extend their expiry date automatically.',
    points: [
      'Works with GPay, PhonePe, Paytm, and BHIM',
      'Duplicate UTR guard prevents fake payment slips',
      'Clean printable GST or non-GST receipts in one click',
    ],
  },
  {
    id: 'access',
    label: 'Digital Pass & Classes',
    title: 'Privacy-first front-desk & Digital Pass check-ins with seat-capped classes',
    subtitle:
      'Skip expensive proprietary hardware. Members check in with 1-tap Digital Pass or instant front-desk phone lookup while Gym Pulse tracks peak floor hours and class capacities.',
    points: [
      'Instant 1-tap member pass & front-desk phone lookup',
      'Optional biometric turnstile webhook bridge included',
      'Live capacity caps on Yoga, HIIT & Strength batches',
    ],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Retention',
    title: 'Recover expiring memberships before members drift away',
    subtitle:
      'Spot every member expiring in the next 7 days and every walk-in enquiry waiting for a trial follow-up. Send personalized WhatsApp messages in one click.',
    points: [
      '7-day expiring & overdue member watchlist',
      'Editable message template with member & plan details',
      'Walk-in inquiry pipeline from New Lead to Paid Member',
    ],
  },
  {
    id: 'coaching',
    label: 'Trainer & Member App',
    title: 'Equip coaches with PT commission tracking & smart meal plans',
    subtitle:
      'Personal trainers log 1-on-1 sessions with automatic 60/40 commission splits and publish Indian Vegetarian, Eggetarian, or Non-Veg workout plans straight to the member app.',
    points: [
      'Trainer join protected by private single-use invite codes',
      'Members check off daily sets & exercises live in-app',
      'Clear monthly payout summary per personal trainer',
    ],
  },
];

const CLUB_TYPES = [
  'Neighborhood Gyms',
  'CrossFit & HIIT Boxes',
  'Personal Training Studios',
  'Yoga & Pilates Clubs',
  'MMA & Combat Academies',
  'Multi-Branch Fitness Brands',
] as const;

export function HomePage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('billing');
  const currentTab = SHOWCASE_TABS.find((t) => t.id === activeTab) ?? SHOWCASE_TABS[0];

  return (
    <div className="bg-[#EEF2EF] dark:bg-[#080B0A]">
      {/* Hero Section */}
      <MotionConfig reducedMotion="user">
        <section className="relative overflow-hidden bg-[#080B0A] text-[#F5F7F5] border-b border-white/[0.08]">
          <img
            src={heroDarkStudioBg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70 pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#080B0A]/95 via-[#080B0A]/75 to-[#080B0A]/40 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#080B0A] via-transparent to-[#080B0A]/65 pointer-events-none"
          />
          <div aria-hidden="true" className="fixia-grid-bg absolute inset-0 pointer-events-none opacity-50" />
          <div aria-hidden="true" className="fixia-hero-glow absolute inset-0 pointer-events-none" />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-12 sm:pt-16 sm:pb-16 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Hero Left Copy */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-6 space-y-6 text-center lg:text-left"
              >
                <div className="inline-flex items-center gap-2.5 rounded-full border border-[#82CB15]/35 bg-[#151A18]/80 backdrop-blur-md px-4 py-1.5 text-xs font-semibold text-[#9EF01A] shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-[#82CB15] animate-pulse" aria-hidden="true" />
                  <span>Gym Operating System for India · 14-Day Free Trial</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-[3.45rem] font-extrabold tracking-tight leading-[1.06] text-[#F5F7F5]">
                  Stop fee leakage.{' '}
                  <span className="bg-gradient-to-r from-[#9EF01A] via-[#82CB15] to-[#20D477] bg-clip-text text-transparent">
                    Run your entire gym in one sleek OS.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-[#9AA39C] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                  Ditch paper registers and messy spreadsheets. Run privacy-first Digital Pass &amp;
                  front-desk check-ins, monitor Gym Pulse &amp; Renewal Radar, collect direct bank
                  UPI renewals at 0% cut, and track group classes &amp; trainer PT splits.
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup', 'all_in_one')}
                    className="w-full sm:w-auto h-12 px-7 rounded-xl bg-[#82cb15] hover:bg-[#8ee017] text-[#0a0c10] font-bold text-base inline-flex items-center justify-center gap-2 transition-all shadow-[0_12px_32px_-6px_rgba(130,203,21,0.55)] hover:-translate-y-0.5 cursor-pointer"
                  >
                    Start 14-Day Free Trial
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href="https://wa.me/917017936338?text=Hi%20Fixia%20GMS%20team%2C%20I%20want%20to%20book%20a%20live%20demo%20for%20my%20gym."
                    target="_blank"
                    rel="noreferrer"
                    className="w-full sm:w-auto h-12 px-6 rounded-xl border border-[#25d366]/45 bg-white/[0.06] backdrop-blur-md hover:bg-[#25d366]/15 hover:border-[#25d366] text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-all"
                  >
                    <WhatsAppIcon className="h-4 w-4 text-[#25d366]" />
                    Book Live Demo
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-1 text-xs text-zinc-300">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                    Setup in 60 seconds
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                    ₹4,999 one-time setup + ₹999/mo
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[#82cb15]" />
                    Zero GST ever
                  </span>
                </div>
              </motion.div>

              {/* Hero Right Showcase */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
                className="lg:col-span-6 relative"
              >
                <div
                  aria-hidden="true"
                  className="absolute -inset-2 rounded-[28px] bg-gradient-to-tr from-[#82cb15]/25 via-transparent to-[#25d366]/20 blur-2xl opacity-75 pointer-events-none"
                />
                <div className="relative rounded-2xl border border-white/15 bg-[#0c0f15]/90 backdrop-blur-xl shadow-[0_28px_80px_-15px_rgba(0,0,0,0.85)]">
                  {/* Slim App Stage Bar */}
                  <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 text-[11px]">
                    <div className="flex items-center gap-2 text-zinc-400">
                      <span className="flex items-center gap-1" aria-hidden="true">
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                        <span className="h-2 w-2 rounded-full bg-zinc-600" />
                      </span>
                      <span className="font-medium text-zinc-300">Fixia GMS · Live Club Workspace</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#82cb15]/15 border border-[#82cb15]/30 px-2.5 py-0.5 font-semibold text-[#9ef01a]">
                      <Zap className="h-3 w-3" aria-hidden="true" />
                      0% UPI Fee
                    </span>
                  </div>

                  <div className="p-2 sm:p-3">
                    <img
                      src={heroShowcaseImg}
                      alt="Fixia GymOS Liquid Glass owner dashboard, Renewal Radar, and mobile digital pass showcase"
                      fetchPriority="high"
                      decoding="async"
                      className="w-full h-auto rounded-xl object-cover"
                    />
                  </div>

                  {/* Floating Stat Pill Top Left */}
                  <div className="hidden sm:flex items-center gap-3 rounded-xl border border-white/15 bg-[#080B0A]/90 backdrop-blur-md px-3.5 py-2.5 shadow-2xl absolute -top-11 left-3">
                    <span className="h-9 w-9 rounded-lg bg-[#82CB15]/15 text-[#82CB15] flex items-center justify-center shrink-0">
                      <TrendingUp className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-[#9AA39C]">Monthly Fee Collection</p>
                      <p className="text-sm font-bold font-mono tabular-nums text-[#F5F7F5]">
                        ₹1,84,500 collected
                      </p>
                    </div>
                  </div>

                  {/* Floating Stat Pill Bottom Left */}
                  <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-[#20D477]/40 bg-[#080B0A]/90 backdrop-blur-md px-3.5 py-2.5 shadow-2xl absolute -bottom-4 -left-3">
                    <span className="h-8 w-8 rounded-lg bg-[#20D477]/15 text-[#20D477] flex items-center justify-center shrink-0">
                      <WhatsAppIcon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[11px] text-[#9AA39C]">Renewal Radar</p>
                      <p className="text-xs font-semibold text-[#F5F7F5]">
                        12 expiring members alerted
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Bottom Hero Quick-Highlight Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl border border-white/10 bg-[#151A18]/70 backdrop-blur-md px-4 py-3 flex items-center gap-3">
                <span className="h-9 w-9 rounded-lg bg-[#82CB15]/15 text-[#82CB15] flex items-center justify-center shrink-0">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#F5F7F5]">Gym Pulse &amp; Digital Pass</p>
                  <p className="text-[11px] text-[#9AA39C]">Privacy-first check-ins &amp; peak analytics</p>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-md px-4 py-3 flex items-center gap-3">
                <span className="h-9 w-9 rounded-lg bg-[#82cb15]/15 text-[#82cb15] flex items-center justify-center shrink-0">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold text-white">Direct Bank UPI</p>
                  <p className="text-[11px] text-zinc-400">Keep 100% of every member renewal</p>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-md px-4 py-3 flex items-center gap-3">
                <span className="h-9 w-9 rounded-lg bg-[#25d366]/15 text-[#25d366] flex items-center justify-center shrink-0">
                  <WhatsAppIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-bold text-white">1-Tap WhatsApp Alerts</p>
                  <p className="text-[11px] text-zinc-400">Recover expiring passes before churn</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </MotionConfig>

      {/* Built For Every Club Strip */}
      <section className="border-b border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#12151c]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {CLUB_TYPES.map((club) => (
              <span
                key={club}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                <Building2 className="h-3.5 w-3.5 text-[#82cb15]" />
                {club}
              </span>
            ))}
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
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
                Flat rate · Zero GST ever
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
                Direct UPI straight to your bank
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Product Module Switcher */}
      <section className="py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
              Interactive Walkthrough
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">
              See how Fixia GMS handles every daily gym workflow
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {SHOWCASE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
                  activeTab === tab.id
                    ? 'bg-[#82cb15] text-[#0a0c10] shadow-sm'
                    : 'bg-white dark:bg-[#12151c] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-[#82cb15]',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-[#0a0c10] text-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <span className="inline-block rounded-full bg-[#82cb15]/15 border border-[#82cb15]/30 px-3 py-1 text-xs font-semibold text-[#82cb15]">
                {currentTab.label}
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold leading-tight">{currentTab.title}</h3>
              <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                {currentTab.subtitle}
              </p>
              <ul className="space-y-2.5 text-sm text-zinc-200">
                {currentTab.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-zinc-800 bg-[#12151c] p-5 space-y-4">
                {activeTab === 'billing' && (
                  <>
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <CreditCard className="h-4 w-4 text-[#82cb15]" />
                        Pending Member UPI Queue
                      </span>
                      <span className="font-mono text-[#82cb15]">Direct to Club Bank</span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">Aarav Verma · Quarterly Pro</p>
                        <p className="text-xs font-mono text-zinc-400 mt-1">
                          UTR #431987654321 · ₹4,500
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-bold">
                        Approve +90d
                      </span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-4 flex items-center justify-between text-xs text-zinc-300">
                      <span className="inline-flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-[#82cb15]" />
                        Invoice #INV-20261204-8F2K generated
                      </span>
                      <span className="font-mono text-[#82cb15]">PAID</span>
                    </div>
                  </>
                )}

                {activeTab === 'access' && (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#9AA39C]">
                      <span className="inline-flex items-center gap-1.5">
                        <Activity className="h-4 w-4 text-[#82CB15]" />
                        Front-Desk &amp; Digital Pass Check-In
                      </span>
                      <span className="font-mono text-[#82CB15]">Gym Pulse</span>
                    </div>
                    <div className="rounded-xl border border-[#82cb15]/40 bg-[#82cb15]/10 p-4 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-sm text-white">Rohan Sharma Checked In</p>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          Quarterly Plan · 24 days remaining
                        </p>
                      </div>
                      <CheckCircle2 className="h-6 w-6 text-[#82cb15]" />
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <CalendarCheck className="h-5 w-5 text-[#82cb15]" />
                        <div>
                          <p className="text-sm font-semibold">7:00 PM Kettlebell HIIT</p>
                          <p className="text-xs text-zinc-400">Coach Vikram · 14 / 15 spots booked</p>
                        </div>
                      </div>
                      <span className="text-xs font-mono text-[#82cb15]">1 Spot Left</span>
                    </div>
                  </>
                )}

                {activeTab === 'whatsapp' && (
                  <>
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <WhatsAppIcon className="h-4 w-4 text-[#25d366]" />
                        1-Tap Renewal Reminder
                      </span>
                      <span className="font-mono text-[#25d366]">WhatsApp Ready</span>
                    </div>
                    <div className="rounded-xl border border-[#25d366]/30 bg-[#25d366]/10 p-4 text-xs sm:text-sm text-zinc-100 leading-relaxed">
                      &ldquo;Hi Neha, your Monthly Membership at IronForge Athletic Club expires in 3
                      days (10 Dec). Open your member pass and pay via UPI anytime to extend!&rdquo;
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-3.5 flex items-center justify-between text-xs">
                      <span className="text-zinc-400">3 Walk-in Inquiries due for call today</span>
                      <span className="text-[#25d366] font-semibold">Send Follow-Up →</span>
                    </div>
                  </>
                )}

                {activeTab === 'coaching' && (
                  <>
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Dumbbell className="h-4 w-4 text-[#82cb15]" />
                        Personal Training &amp; Programs
                      </span>
                      <span className="font-mono text-[#82cb15]">60/40 Split Ledger</span>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">60-Min Upper Body Hypertrophy</p>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Fee ₹1,000 · Coach ₹600 / Gym ₹400
                        </p>
                      </div>
                      <ShieldCheck className="h-5 w-5 text-[#82cb15]" />
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-[#0a0c10] p-4 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-zinc-200">
                        <Users className="h-4 w-4 text-[#82cb15]" />
                        2,450 kcal · Indian High-Protein Meal Plan synced
                      </span>
                      <span className="font-mono text-[#82cb15]">Assigned</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Steps Launch */}
      <section className="py-16 sm:py-24 bg-white dark:bg-[#12151c] border-y border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
              Go Live Today
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Launch your gym&apos;s digital desk in under 10 minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {LAUNCH_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#f8fafc] dark:bg-[#0a0c10] p-7 space-y-4"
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

      {/* ROI Calculator & Legacy Comparison */}
      <FeeLeakageCalculator onStartTrial={() => openAuthModal('signup', 'all_in_one')} />

      {/* Bottom Pricing CTA Banner */}
      <section className="py-16 sm:py-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0a0c10] border border-zinc-800 text-white p-8 sm:p-14 text-center space-y-6 relative overflow-hidden">
            <div className="fixia-hero-glow absolute inset-0 pointer-events-none" />
            <div className="relative space-y-4">
              <span className="inline-block rounded-full bg-[#82cb15]/15 border border-[#82cb15]/30 px-4 py-1 text-xs font-semibold text-[#82cb15]">
                Single Flat Plan · Zero GST
              </span>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight">
                Try Fixia GMS free for 14 days
              </h2>
              <p className="text-base sm:text-lg text-zinc-300 max-w-2xl mx-auto">
                Pay <strong className="text-white">₹4,999 one-time setup</strong> (includes Month 1)
                only after your club is running smoothly, then{' '}
                <strong className="text-[#82cb15]">₹999/month</strong> — no member caps, no GST, no
                hidden charges.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full sm:w-auto h-12 px-8 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  to="/pricing"
                  className="w-full sm:w-auto h-12 px-7 rounded-xl border border-zinc-700 hover:border-zinc-500 text-white font-medium text-base inline-flex items-center justify-center"
                >
                  Compare Full Pricing
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
