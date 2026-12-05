import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { WhatsAppIcon } from '../../components/WhatsAppIcon';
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

const STEPS = [
  {
    num: '01',
    title: 'Create your club in 60 seconds',
    body: 'Add your gym name, city, and UPI ID to receive your shareable Gym Code immediately.',
  },
  {
    num: '02',
    title: 'Import your roster & plans',
    body: 'Upload your Excel/CSV members, publish membership packs, and invite trainers with private codes.',
  },
  {
    num: '03',
    title: 'Run daily ops on autopilot',
    body: 'Approve direct bank UPI renewals, track floor attendance, and hand every member their own app.',
  },
] as const;

const INCLUDED = [
  'Unlimited members, trainers & group classes',
  'Direct bank UPI billing at 0% commission',
  'Owner, Trainer & Member apps included',
  'Interactive Muscle Explorer & Personal Workouts',
  'In-club Gym Store & daily Nutrition Hub',
  'Renewal Radar with 1-tap WhatsApp reminders',
] as const;

const FAQS = [
  {
    q: 'Do you take any commission on membership fees?',
    a: 'No. Members pay straight to your gym UPI ID or reception desk — you keep 100% of every rupee.',
  },
  {
    q: 'How does pricing work after the 14-day free trial?',
    a: 'Pay ₹4,999 one-time onboarding (includes CSV migration and Month 1), then ₹999/month flat with zero GST.',
  },
  {
    q: 'Can we import our existing Excel or software member sheet?',
    a: 'Yes. Upload your CSV inside the Owner Desk to bring in active members, plans, and expiry dates in minutes.',
  },
  {
    q: 'Do members need to install anything from an app store?',
    a: 'No. Fixia opens instantly on any phone browser and installs directly to the home screen like a native app.',
  },
  {
    q: 'Will the Muscle Explorer overwrite trainer-assigned programs?',
    a: 'Never. Trainer plans stay locked in their own tab while members build personal routines separately.',
  },
] as const;

export function HomePage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();
  const [anatomyView, setAnatomyView] = useState<AnatomyView>('front');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleRegionId>('upper_chest');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const muscleMeta = MUSCLE_REGION_MAP[selectedMuscle];
  const exercises = getExercisesForMuscle(selectedMuscle);
  const featured = exercises[0];

  const switchView = (next: AnatomyView) => {
    setAnatomyView(next);
    if (!muscleMeta.views.includes(next)) {
      setSelectedMuscle(next === 'front' ? 'upper_chest' : 'lats');
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-[#EEF2EF] dark:bg-[#080B0A] text-[#0A0C10] dark:text-[#F5F7F5]">
        {/* 1. HERO GRID + LIQUID GLASS PRODUCT SHOWCASE */}
        <section className="relative overflow-hidden bg-[#080B0A] text-[#F5F7F5] border-b border-white/[0.08]">
          {/* Layered Ambient Studio Lighting */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full bg-[#82CB15]/14 blur-[140px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 h-[320px] w-[88%] max-w-5xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(130,203,21,0.16)_0%,rgba(32,212,119,0.09)_42%,transparent_75%)] blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_20%,black_30%,transparent_100%)]"
          />

          {/* Centered Grid Container */}
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 lg:pt-24 pb-20 sm:pb-28 grid grid-cols-1 justify-items-center gap-12 sm:gap-14 lg:gap-16">
            {/* Centered Hero Text Block */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-3xl grid grid-cols-1 justify-items-center text-center gap-4"
            >
              <h1 className="text-4xl sm:text-6xl lg:text-[4.35rem] font-extrabold tracking-[-0.035em] leading-[1.03] text-[#F5F7F5] [text-wrap:balance]">
                Your gym. One powerful system.
              </h1>

              <p className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold tracking-tight bg-gradient-to-r from-[#A3F127] via-[#82CB15] to-[#20D477] bg-clip-text text-transparent">
                Less paperwork. More progress.
              </p>

              <p className="text-base sm:text-lg text-[#9AA39C] max-w-xl leading-relaxed">
                Manage members, memberships, payments, trainers and workouts — all in one place.
              </p>

              <div className="w-full sm:w-auto grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="h-12 px-7 rounded-xl bg-[#82CB15] hover:bg-[#91df1d] text-[#080B0A] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors duration-150 shadow-[0_16px_38px_-10px_rgba(130,203,21,0.55)] cursor-pointer whitespace-nowrap"
                >
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="#capabilities"
                  className="h-12 px-7 rounded-xl border border-white/15 bg-white/[0.04] backdrop-blur-md hover:bg-white/[0.08] text-[#F5F7F5] font-semibold text-sm sm:text-base inline-flex items-center justify-center transition-colors duration-150 whitespace-nowrap"
                >
                  Explore Features
                </a>
              </div>
            </motion.div>

            {/* Interactive Liquid Glass Dashboard & Mobile Preview Directly Below */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              <DualDeviceShowcase />
            </motion.div>
          </div>
        </section>

        {/* 2. ASYMMETRIC CAPABILITIES — STRAIGHTFORWARD & CONCRETE */}
        <section id="capabilities" className="py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-xl space-y-2.5">
                <p className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
                  Built for daily club operations
                </p>
                <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
                  Everything your floor runs on. Nothing extra.
                </h2>
              </div>
              <Link
                to="/features"
                className="text-sm font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1.5 hover:underline whitespace-nowrap shrink-0"
              >
                See all features
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Tile 1 — Direct UPI (7 cols) */}
              <div className="lg:col-span-7 glass-card rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-8">
                <div className="space-y-2.5 max-w-lg">
                  <p className="text-xs font-medium text-[#525E56] dark:text-[#9AA39C]">
                    Billing · Direct to Bank
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Keep 100% of every renewal
                  </h3>
                  <p className="text-sm sm:text-base text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    Members scan your gym UPI QR, submit a 12-digit UTR, and you approve in one tap.
                    Duplicate UTR guards and clean receipts are automatic.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-5 border-t border-black/[0.07] dark:border-white/[0.08]">
                  <div>
                    <p className="text-2xl font-bold font-display text-[#4D7C0F] dark:text-[#82CB15] tabular-nums">
                      0%
                    </p>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      Gateway cut
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-display tabular-nums">1 tap</p>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      UTR approval
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-display tabular-nums">Auto</p>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      Expiry &amp; receipt
                    </p>
                  </div>
                </div>
              </div>

              {/* Tile 2 — Renewal Radar (5 cols) */}
              <div className="lg:col-span-5 solid-surface rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#525E56] dark:text-[#9AA39C]">
                    Retention · Renewal Radar
                  </p>
                  <h3 className="text-2xl font-bold tracking-tight">
                    Catch expiring passes early
                  </h3>
                  <p className="text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    Spot every member due in the next 7 days and send pre-filled WhatsApp reminders
                    before they drift away.
                  </p>
                </div>
                <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#525E56] dark:text-[#9AA39C]">
                  <span>7-day watchlist + walk-in leads CRM</span>
                  <span className="font-semibold text-[#15803d] dark:text-[#20D477]">WhatsApp</span>
                </div>
              </div>

              {/* Tile 3 — Three Connected Portals (5 cols) */}
              <div className="lg:col-span-5 solid-surface rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#525E56] dark:text-[#9AA39C]">
                    Owner · Trainer · Member
                  </p>
                  <h3 className="text-2xl font-bold tracking-tight">
                    One system for every role
                  </h3>
                  <p className="text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    Reception manages check-ins and store stock. Trainers log 60/40 PT sessions.
                    Members track macros, classes, and orders on mobile.
                  </p>
                </div>
                <Link
                  to="/for-gyms"
                  className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 hover:underline w-fit"
                >
                  Compare all three portals
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {/* Tile 4 — Attendance & Store (7 cols) */}
              <div className="lg:col-span-7 solid-surface rounded-3xl p-7 sm:p-9 flex flex-col justify-between gap-6">
                <div className="space-y-2.5 max-w-lg">
                  <p className="text-xs font-medium text-[#525E56] dark:text-[#9AA39C]">
                    Floor · Attendance &amp; In-Club Store
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Fast check-ins and built-in retail
                  </h3>
                  <p className="text-sm sm:text-base text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    Skip biometric hardware. Check members in via Digital Pass or phone search, and
                    sell whey, creatine, and gear right inside their Member Store tab.
                  </p>
                </div>
                <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#525E56] dark:text-[#9AA39C]">
                  <span>Digital Pass QR</span>
                  <span aria-hidden="true">·</span>
                  <span>Peak-hour Gym Pulse</span>
                  <span aria-hidden="true">·</span>
                  <span>UPI &amp; Pay-at-Desk Store</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. LIVE INTERACTIVE MUSCLE EXPLORER STAGE */}
        <section className="py-20 sm:py-24 bg-[#080B0A] text-[#F5F7F5] border-y border-white/[0.08]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
              <div className="max-w-xl space-y-2.5">
                <p className="text-xs font-semibold text-[#82CB15]">
                  Inside the Member App · Muscle Explorer
                </p>
                <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
                  Tap a muscle. Train smarter.
                </h2>
                <p className="text-sm sm:text-base text-[#9AA39C]">
                  20 selectable muscle regions across Front and Back views with animated movement
                  diagrams and personal workout logs.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-white/10 bg-[#121714] p-1 w-fit shrink-0">
                {(['front', 'back'] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => switchView(view)}
                    className={[
                      'px-4 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap',
                      anatomyView === view
                        ? 'bg-[#82CB15] text-[#080B0A]'
                        : 'text-[#9AA39C] hover:text-[#F5F7F5]',
                    ].join(' ')}
                  >
                    {view} View
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Interactive Framer Motion SVG Anatomy */}
              <div className="lg:col-span-5 rounded-3xl border border-white/[0.08] bg-[#101513] p-6 flex flex-col items-center justify-between gap-4">
                <div className="w-full flex items-center justify-between text-xs text-[#9AA39C]">
                  <span className="font-semibold text-[#F5F7F5]">{muscleMeta.name}</span>
                  <span>{muscleMeta.category}</span>
                </div>

                <InteractiveAnatomySvg
                  view={anatomyView}
                  selectedMuscle={selectedMuscle}
                  secondaryMuscles={featured?.secondaryMuscles}
                  onSelectMuscle={setSelectedMuscle}
                  onToggleView={() => switchView(anatomyView === 'front' ? 'back' : 'front')}
                />

                <p className="text-xs text-center text-[#9AA39C] max-w-xs">
                  {muscleMeta.shortDescription}
                </p>
              </div>

              {/* Matching Exercises & Animated Motion Diagram */}
              <div className="lg:col-span-7 rounded-3xl border border-white/[0.08] bg-[#101513] p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-5">
                  <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-white/[0.07]">
                    <div>
                      <p className="text-xs text-[#82CB15] font-medium">Selected Region</p>
                      <h3 className="text-2xl font-bold text-[#F5F7F5] mt-0.5">
                        {muscleMeta.name}
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-[#9AA39C] tabular-nums">
                      {exercises.length} exercises
                    </span>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {featured && (
                      <motion.div
                        key={featured.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="rounded-2xl border border-white/[0.08] bg-[#0B0F0D] p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
                      >
                        <div className="sm:col-span-5">
                          <ExerciseMotionSvg
                            pattern={featured.movementPattern}
                            targetMuscle={featured.targetMuscle}
                            secondaryMuscles={featured.secondaryMuscles}
                            compact
                          />
                        </div>
                        <div className="sm:col-span-7 space-y-2">
                          <p className="text-xs text-[#9AA39C]">
                            <span className="text-[#82CB15] font-semibold">
                              {featured.equipment}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{featured.difficulty}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{featured.setsReps}</span>
                          </p>
                          <p className="text-lg font-bold text-[#F5F7F5]">{featured.name}</p>
                          <p className="text-xs text-[#9AA39C] leading-relaxed">
                            {featured.startingPosition}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {exercises.slice(1, 3).map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-2xl border border-white/[0.07] bg-[#141A17] p-4 space-y-1"
                      >
                        <p className="text-sm font-semibold text-[#F5F7F5]">{ex.name}</p>
                        <p className="text-xs text-[#9AA39C]">
                          {ex.equipment} · {ex.difficulty} · {ex.exerciseType}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#9AA39C]">
                    Filter by equipment, review form cues, and log sets separately from coach plans.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAuthModal('signup', 'all_in_one')}
                    className="text-xs font-semibold text-[#82CB15] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    Unlock in Member App
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. HOW IT WORKS + SIMPLE FLAT PRICING (TIGHT SPLIT) */}
        <section className="py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left 6 Cols — 3 Straightforward Steps */}
            <div className="lg:col-span-6 space-y-8">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
                  Fast onboarding
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] leading-[1.08]">
                  Live in under 10 minutes.
                </h2>
              </div>

              <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
                {STEPS.map((step) => (
                  <div key={step.num} className="py-6 flex items-start gap-5">
                    <span className="font-mono text-xs font-bold text-[#4D7C0F] dark:text-[#82CB15] pt-1 shrink-0 tabular-nums">
                      {step.num}
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-lg font-bold tracking-tight">{step.title}</h3>
                      <p className="text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                        {step.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 6 Cols — Clean Flat Pricing Card */}
            <div className="lg:col-span-6 rounded-3xl bg-[#080B0A] text-[#F5F7F5] border border-white/[0.09] p-7 sm:p-10 space-y-7 shadow-xl">
              <div className="flex flex-wrap items-baseline justify-between gap-3 pb-6 border-b border-white/[0.08]">
                <div>
                  <p className="text-xs font-semibold text-[#82CB15]">All-Inclusive · Zero GST</p>
                  <p className="mt-2 text-4xl sm:text-5xl font-extrabold font-display tracking-tight tabular-nums">
                    ₹999
                    <span className="text-base font-medium text-[#9AA39C]">/mo</span>
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#9AA39C]">One-time setup</p>
                  <p className="text-lg font-bold font-mono text-[#F5F7F5] tabular-nums">₹4,999</p>
                  <p className="text-[11px] text-[#9AA39C]">Includes Month 1</p>
                </div>
              </div>

              <ul className="space-y-2.5 text-sm text-[#E2E8E4]">
                {INCLUDED.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="h-4 w-4 text-[#82CB15] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full h-12 rounded-xl bg-[#82CB15] hover:bg-[#91df1d] text-[#080B0A] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="text-center text-xs text-[#9AA39C]">
                  No credit card required · Cancel anytime
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 5. COMPACT FAQ */}
        <section className="py-20 sm:py-24 border-t border-black/[0.06] dark:border-white/[0.07] bg-white/70 dark:bg-[#0C100E]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.03em]">
                Questions, answered.
              </h2>
              <Link
                to="/faq"
                className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline whitespace-nowrap"
              >
                Full FAQ →
              </Link>
            </div>

            <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-base font-semibold">{item.q}</span>
                      <ChevronDown
                        className={[
                          'h-4 w-4 text-[#525E56] dark:text-[#9AA39C] shrink-0 transition-transform duration-200',
                          isOpen ? 'rotate-180 text-[#4D7C0F] dark:text-[#82CB15]' : '',
                        ].join(' ')}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden pt-2.5 text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed pr-8"
                        >
                          {item.a}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. MINIMAL FINAL CTA */}
        <section className="py-20 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#080B0A] border border-white/[0.08] text-[#F5F7F5] px-7 py-12 sm:px-12 sm:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-2.5 max-w-xl">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] [text-wrap:balance]">
                  Run a calmer, sharper gym.
                </h2>
                <p className="text-sm sm:text-base text-[#9AA39C]">
                  Start your 14-day free trial today or book a 10-minute walkthrough with our team.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full sm:w-auto h-12 px-7 rounded-xl bg-[#82CB15] hover:bg-[#91df1d] text-[#080B0A] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href="https://wa.me/917017936338?text=Hi%20Fixia%20GymOS%20team%2C%20I%20would%20like%20a%20live%20demo%20for%20my%20gym."
                  target="_blank"
                  rel="noreferrer"
                  className="w-full sm:w-auto h-12 px-6 rounded-xl border border-white/14 bg-white/[0.03] hover:bg-white/[0.07] text-[#F5F7F5] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <WhatsAppIcon className="h-4 w-4 text-[#25d366]" />
                  WhatsApp Demo
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
