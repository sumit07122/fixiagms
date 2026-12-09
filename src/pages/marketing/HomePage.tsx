import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  Dumbbell,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { DualDeviceShowcase } from '../../components/marketing/DualDeviceShowcase';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';
import { ExerciseMotionSvg } from '../../components/muscles/ExerciseMotionSvg';
import { InteractiveAnatomySvg } from '../../components/muscles/InteractiveAnatomySvg';
import {
  getExercisesForMuscle,
  MUSCLE_REGION_MAP,
  type AnatomyView,
  type MuscleRegionId,
} from '../../data/muscleExercises';

const FOUR_BENEFITS = [
  {
    icon: CreditCard,
    title: '0% commission UPI billing',
    metric: '100% direct to bank',
    body: 'Members pay your gym UPI ID directly. Approve 12-digit UTRs in one tap with duplicate protection and GST-ready invoices.',
  },
  {
    icon: MapPin,
    title: 'Flexible floor attendance',
    metric: 'Front-desk + optional GPS',
    body: 'Check members in manually at reception or turn on optional GPS geofencing — zero ₹15,000 fingerprint hardware required.',
  },
  {
    icon: Users,
    title: '7-day renewal radar',
    metric: '1-tap WhatsApp alerts',
    body: 'Spot expiring and overdue passes automatically and dispatch pre-filled WhatsApp renewal messages before members lapse.',
  },
  {
    icon: Activity,
    title: 'Apple-grade member app',
    metric: 'Pass, muscles & nutrition',
    body: 'Members get daily activity rings, an interactive Muscle Explorer, workout logs, Indian macro tracking, and your in-club store.',
  },
] as const;

const PORTAL_SHOWCASE = [
  {
    id: 'owner',
    label: 'Owner Operations',
    accent: '#C6FF3D',
    headline: 'Fintech-grade clarity over cashflow, renewals, and floor operations.',
    points: [
      'Direct UPI verification queue with atomic UTR locks and printable GST receipts',
      '6-stage Walk-In Kanban pipeline with 1-click lead-to-member conversion',
      'Member 360 profile with attendance heatmaps, installments, wallet & freeze holds',
      'In-club supplement store with live stock ledger and pickup desk',
    ],
  },
  {
    id: 'trainer',
    label: 'Trainer Workspace',
    accent: '#FF8A3D',
    headline: 'Mobile-first coaching built for the gym floor, not spreadsheets.',
    points: [
      'Client roster with body composition, 1RM strength trends, and adherence alerts',
      'AI-assisted workout splits and Indian nutrition charts (roti, paneer, dal, whey)',
      '1-on-1 Personal Training schedule with automatic trainer commission splits',
      'Group class rosters with 1-tap attendance check-in',
    ],
  },
  {
    id: 'member',
    label: 'Member Fitness App',
    accent: '#3DD6FF',
    headline: 'A personal fitness companion members actually open every day.',
    points: [
      'Apple Fitness-inspired concentric rings for streak, weekly visits, and protein',
      '220px 7-state Digital Pass with live session timer and optional GPS verification',
      'Interactive 20-region Front/Back Muscle Explorer with animated form cues',
      '1-tap personal workout builder that never overwrites trainer programs',
    ],
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create your club in 60 seconds',
    body: 'Add your gym name, city, and bank UPI ID to generate your live Gym Code and public club page.',
  },
  {
    step: '02',
    title: 'Import members & invite coaches',
    body: 'Upload your existing Excel/CSV sheet, configure membership plans, and share private trainer invite codes.',
  },
  {
    step: '03',
    title: 'Run the floor & grow renewals',
    body: 'Verify UPI renewals in one click, track daily occupancy, and hand every member their digital pass.',
  },
] as const;

const PLAN_TIERS = [
  {
    name: 'Starter',
    tag: 'Independent Studios',
    price: '₹999',
    period: '/month',
    setup: '14-day free trial · Zero GST',
    cta: 'Start ₹999 Trial',
    planKey: 'starter' as const,
    highlighted: false,
    features: [
      'Up to 75 active members (full core CRM)',
      'Front-desk QR + optional GPS attendance',
      'Direct UPI billing & GST receipts (0% cut)',
      'Renewal Radar + WhatsApp reminders',
      'Member Digital Pass & Muscle Explorer',
      '2 AI workout & diet plans / month',
    ],
  },
  {
    name: 'Growth',
    tag: 'Most Popular · Single Clubs',
    price: '₹1,499',
    period: '/month',
    setup: '₹4,999 one-time setup (incl. Month 1 + CSV)',
    cta: 'Launch Growth Trial',
    planKey: 'growth' as const,
    highlighted: true,
    features: [
      'Unlimited active & archived members',
      'Owner, Manager, Receptionist & Trainer roles',
      'Automated Due Reminder & Broadcast Queue',
      'In-Club Supplement Store POS & Club Wallet',
      'Expense & P&L Finance + GSTR-1 exports',
      '6-stage Leads Kanban & Member 360',
    ],
  },
  {
    name: 'Pro Chain',
    tag: 'Multi-Branch & High-Volume',
    price: '₹2,500',
    period: '/month',
    setup: 'Priority migration · Dedicated setup',
    cta: 'Start Pro Chain',
    planKey: 'pro' as const,
    highlighted: false,
    features: [
      'Everything in Growth included',
      'Multi-Branch chain switching & consolidated KPIs',
      'Unlimited AI Workout & Indian Diet Builder',
      'Biometric / Turnstile webhook bridge',
      'Custom English & Hinglish WhatsApp packs',
      '80mm Thermal POS & priority support',
    ],
  },
] as const;

const FAQS = [
  {
    q: 'Do you take any cut or commission on member payments?',
    a: 'Zero. Members pay directly to your gym UPI ID or reception desk — 100% of every renewal settles straight into your bank account.',
  },
  {
    q: 'Is GPS attendance mandatory for every gym?',
    a: 'No. Front-desk manual check-in is always available by default. Each club can optionally enable GPS geofencing with a configurable radius whenever they want.',
  },
  {
    q: 'Can we migrate our existing Excel sheet or older software?',
    a: 'Yes. Upload a standard CSV file inside the Owner Desk to import active members, phone numbers, plans, and expiry dates in minutes.',
  },
  {
    q: 'Do members need to download a native app?',
    a: 'No store download needed. Members open your club link in any mobile browser and install Fixia to their home screen in one tap as a fast PWA.',
  },
] as const;

export function HomePage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [activePortalId, setActivePortalId] = useState<'owner' | 'trainer' | 'member'>('owner');
  const [anatomyView, setAnatomyView] = useState<AnatomyView>('front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleRegionId>('upper_chest');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const activePortal =
    PORTAL_SHOWCASE.find((p) => p.id === activePortalId) ?? PORTAL_SHOWCASE[0];
  const muscleMeta = MUSCLE_REGION_MAP[selectedMuscle];
  const featuredExercise = getExercisesForMuscle(selectedMuscle)[0];

  const handleSwitchAnatomyView = (next: AnatomyView) => {
    setAnatomyView(next);
    if (!muscleMeta.views.includes(next)) {
      setSelectedMuscle(next === 'front' ? 'upper_chest' : 'lats');
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-transparent text-[#0B0F14] dark:text-[#F5F7FA]">
        {/* 1–5. 5-SECOND HERO + REALISTIC DESKTOP & MOBILE PRODUCT PREVIEW */}
        <section className="relative overflow-hidden bg-[#121316]/95 backdrop-blur-2xl text-[#F5F7FA] border-b border-white/[0.08]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 left-1/4 h-[380px] w-[380px] rounded-full bg-[#D3F36B]/18 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-16 right-1/4 h-[340px] w-[340px] rounded-full bg-[#BDB5F7]/18 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_70%_55%_at_50%_18%,black_20%,transparent_100%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 lg:pt-24 pb-18 sm:pb-24 space-y-12 sm:space-y-14">
            <div className="max-w-3xl mx-auto text-center space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white/90">
                <span className="h-2 w-2 rounded-full bg-[#D3F36B]" />
                <span>FIXIA GymOS · Run your gym, not the paperwork</span>
              </div>
              <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-[-0.035em] leading-[1.03] text-[#F5F7FA]">
                Your gym. Your members.{' '}
                <span className="text-[#D3F36B]">Everything under control.</span>
              </h1>

              <p className="text-base sm:text-xl text-[#A9B4C2] max-w-2xl mx-auto leading-relaxed">
                One system to manage memberships, attendance, payments, trainers and fitness journeys.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full sm:w-auto h-12 px-7 rounded-full bg-[#D3F36B] hover:bg-[#c5ea52] text-[#121316] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-[#D3F36B]/20"
                >
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#features"
                  className="w-full sm:w-auto h-12 px-7 rounded-full border border-white/15 bg-white/[0.06] backdrop-blur-md hover:bg-white/[0.12] text-[#F5F7FA] font-semibold text-sm sm:text-base inline-flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Explore Features
                </a>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#8B97A6]">
                <span>14-day free trial</span>
                <span aria-hidden="true">·</span>
                <span>0% UPI commission</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="text-[#F5F7FA] underline underline-offset-4 hover:text-[#C6FF3D] cursor-pointer"
                >
                  Sign in to existing club
                </button>
              </div>
            </div>

            {/* Large Realistic Desktop + Mobile Product Preview */}
            <div className="w-full">
              <DualDeviceShowcase />
            </div>
          </div>
        </section>

        {/* 6. FOUR KEY BENEFITS */}
        <section id="benefits" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
          <div className="max-w-2xl space-y-2 mb-10">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#446E0B] dark:text-[#C6FF3D]">
              Built for Indian Fitness Clubs
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
              Four things every gym needs done right.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FOUR_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4 hover:border-[#D3F36B]/55 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="h-10 w-10 rounded-xl bg-[#121316] dark:bg-[#D3F36B]/18 text-[#D3F36B] flex items-center justify-center">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-lg font-bold tracking-tight">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#526071] dark:text-[#8B97A6] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                  <p className="pt-3 border-t border-black/8 dark:border-white/8 font-mono text-xs font-semibold text-[#446E0B] dark:text-[#C6FF3D]">
                    {item.metric}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 7. FEATURE SHOWCASE: 3 PORTALS + INTERACTIVE MUSCLE EXPLORER */}
        <section
          id="features"
          className="border-y border-black/8 dark:border-white/8 bg-white/70 dark:bg-[#11171F]/70 py-16 sm:py-22"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#446E0B] dark:text-[#C6FF3D]">
                  Role-Tailored Experiences
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
                  One brand. Distinct portals for every role.
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Portal showcase"
                className="inline-flex rounded-xl p-1 bg-black/[0.06] dark:bg-white/[0.06] self-start"
              >
                {PORTAL_SHOWCASE.map((portal) => {
                  const active = portal.id === activePortalId;
                  return (
                    <button
                      key={portal.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActivePortalId(portal.id)}
                      className={[
                        'h-9 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap',
                        active
                          ? 'bg-[#0B0F14] dark:bg-[#C6FF3D] text-white dark:text-[#0B0F14] shadow-xs'
                          : 'text-[#526071] dark:text-[#8B97A6] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]',
                      ].join(' ')}
                    >
                      {portal.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Portal Capability Card */}
              <div className="lg:col-span-6 solid-surface rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-mono font-bold">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: activePortal.accent }}
                    />
                    <span>{activePortal.label}</span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                    {activePortal.headline}
                  </h3>
                  <ul className="space-y-3 pt-2">
                    {activePortal.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm leading-relaxed">
                        <span className="h-5 w-5 rounded-md bg-[#C6FF3D]/20 text-[#446E0B] dark:text-[#C6FF3D] inline-flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span className="text-[#26313E] dark:text-[#D3DCE6]">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-black/8 dark:border-white/8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup', 'all_in_one')}
                    className="h-10 px-5 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Try {activePortal.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <Link
                    to="/for-gyms"
                    className="h-10 px-4 rounded-xl border border-black/12 dark:border-white/15 text-xs font-semibold inline-flex items-center hover:border-[#C6FF3D]/55"
                  >
                    Compare All Portals
                  </Link>
                </div>
              </div>

              {/* Right Interactive Muscle Explorer Live Preview */}
              <div className="lg:col-span-6 glass-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#0284C7] dark:text-[#3DD6FF] font-bold">
                      Interactive Member Feature
                    </p>
                    <h3 className="font-display text-lg font-bold tracking-tight">
                      Live 20-Region Muscle Explorer
                    </h3>
                  </div>
                  <div className="inline-flex rounded-xl bg-black/[0.06] dark:bg-white/[0.06] p-1">
                    {(['front', 'back'] as const).map((view) => (
                      <button
                        key={view}
                        type="button"
                        onClick={() => handleSwitchAnatomyView(view)}
                        className={[
                          'h-7 px-3 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors',
                          anatomyView === view
                            ? 'bg-[#3DD6FF] text-[#0B0F14]'
                            : 'text-[#526071] dark:text-[#8B97A6]',
                        ].join(' ')}
                      >
                        {view}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-6 flex justify-center">
                    <div className="w-44">
                      <InteractiveAnatomySvg
                        view={anatomyView}
                        selectedMuscle={selectedMuscle}
                        onSelectMuscle={setSelectedMuscle}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-6 space-y-3">
                    <div className="solid-surface rounded-2xl p-3.5 space-y-2">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-[#446E0B] dark:text-[#C6FF3D] font-bold">
                        {muscleMeta.name}
                      </p>
                      {featuredExercise && (
                        <>
                          <p className="text-sm font-bold leading-snug">
                            {featuredExercise.name}
                          </p>
                          <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-2">
                            <ExerciseMotionSvg
                              pattern={featuredExercise.movementPattern}
                              targetMuscle={featuredExercise.targetMuscle}
                              secondaryMuscles={featuredExercise.secondaryMuscles}
                              compact
                            />
                          </div>
                          <p className="text-[11px] font-mono text-[#526071] dark:text-[#8B97A6]">
                            {featuredExercise.defaultSets} sets × {featuredExercise.defaultReps} ·{' '}
                            {featuredExercise.equipment} · {featuredExercise.difficulty}
                          </p>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-[#526071] dark:text-[#8B97A6]">
                      Tap any muscle on the model to preview exercises and biomechanics.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. HOW IT WORKS (3 STEPS) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
          <div className="max-w-xl space-y-2 mb-10">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#446E0B] dark:text-[#C6FF3D]">
              Fast Launch
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
              Live on your gym floor in one afternoon.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="solid-surface rounded-2xl p-6 space-y-3">
                <span className="font-mono text-xs font-bold text-[#446E0B] dark:text-[#C6FF3D]">
                  STEP {item.step}
                </span>
                <h3 className="font-display text-xl font-bold tracking-tight">{item.title}</h3>
                <p className="text-sm text-[#526071] dark:text-[#8B97A6] leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 9. PRICING */}
        <section
          id="pricing"
          className="relative overflow-hidden border-y border-black/8 dark:border-white/8 bg-[#121316]/95 backdrop-blur-2xl text-[#F5F7FA] py-16 sm:py-22"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-1/4 h-[320px] w-[320px] rounded-full bg-[#D3F36B]/14 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/4 h-[320px] w-[320px] rounded-full bg-[#BDB5F7]/14 blur-[120px]"
          />
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#D3F36B]">
                Simple, Transparent Pricing
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
                Flat monthly pricing. Zero commission on your collections.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {PLAN_TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className={[
                    'bento-dark-card rounded-[28px] p-6 sm:p-8 flex flex-col justify-between gap-6 border',
                    tier.highlighted
                      ? 'border-[#D3F36B]/60 shadow-xl shadow-[#D3F36B]/10'
                      : 'border-white/10',
                  ].join(' ')}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-xl font-bold">{tier.name}</h3>
                        <p className="text-xs text-[#8B97A6]">{tier.tag}</p>
                      </div>
                      {tier.highlighted && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D3F36B] text-[#121316] text-[11px] font-bold">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Most Popular
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span className="font-display text-4xl sm:text-5xl font-extrabold">
                        {tier.price}
                      </span>
                      <span className="text-sm text-[#8B97A6]">{tier.period}</span>
                    </div>
                    <p className="text-xs font-mono text-[#A9B4C2]">{tier.setup}</p>

                    <ul className="space-y-2.5 pt-2">
                      {tier.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-sm text-[#D3DCE6]">
                          <Check className="h-4 w-4 text-[#D3F36B] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => openAuthModal('signup', tier.planKey)}
                    className={[
                      'w-full h-11 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer',
                      tier.highlighted
                        ? 'bg-[#D3F36B] hover:bg-[#c5ea52] text-[#121316]'
                        : 'bg-white/10 hover:bg-white/16 text-white border border-white/10',
                    ].join(' ')}
                  >
                    {tier.cta}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10. FAQ + FINAL CTA */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22 space-y-12">
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#446E0B] dark:text-[#C6FF3D]">
                Questions Answered
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight">
                Frequently asked questions
              </h2>
            </div>

            <div className="space-y-2.5">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={faq.q}
                    className="solid-surface rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base cursor-pointer"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#526071] transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <p className="px-5 pb-4 text-sm text-[#526071] dark:text-[#8B97A6] leading-relaxed">
                            {faq.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="glass-chrome rounded-3xl p-7 sm:p-10 text-center space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#446E0B] dark:text-[#C6FF3D]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Ready in 60 seconds · No credit card required</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Run your gym like a modern athletic brand.
            </h2>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'all_in_one')}
                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
                Start 14-Day Free Trial
              </button>
              <Link
                to="/contact"
                className="w-full sm:w-auto h-11 px-6 rounded-xl border border-black/12 dark:border-white/15 font-semibold text-sm inline-flex items-center justify-center hover:border-[#C6FF3D]/55"
              >
                Book Guided Demo
              </Link>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
