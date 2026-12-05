import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  MessageCircle,
  MapPin,
  Receipt,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const FEATURE_GROUPS = [
  {
    icon: MapPin,
    category: 'Gym Pulse & Access',
    title: 'Front-Desk, Digital Pass & Biometric Check-Ins',
    description:
      'Record member entries in one tap at reception, via the member digital pass, class rosters, or optional biometric bridge — with real-time Gym Pulse peak-hour analytics and zero background GPS tracking.',
    bullets: [
      'Instant reception search check-in & check-out tracking',
      'Live Gym Pulse peak-hour charts & floor occupancy',
      'Optional biometric reader webhook bridge ready',
    ],
  },
  {
    icon: CreditCard,
    category: 'Fee Collections',
    title: 'Direct UPI Checkout & Cash/Card Ledger',
    description:
      'Collect renewal fees directly into your gym UPI bank account without payment gateway cuts. Members submit their 12-digit UTR and you approve with a single click.',
    bullets: [
      'Duplicate UTR protection built in',
      'Printable GST or non-GST fee receipts',
      'Cash, Card & UPI revenue breakdown',
    ],
  },
  {
    icon: MessageCircle,
    category: 'Retention',
    title: '1-Tap WhatsApp Renewals & Leads CRM',
    description:
      'Never lose renewals silently. Filter members expiring this week and message them on WhatsApp with pre-filled plan & expiry details — plus convert walk-in inquiries fast.',
    bullets: [
      'Customizable WhatsApp reminder templates',
      'Pipeline stages: Inquiry -> Trial -> Converted',
      'One-click lead-to-member conversion',
    ],
  },
  {
    icon: CalendarClock,
    category: 'Class Scheduling',
    title: 'Group Classes & Spot Reservations',
    description:
      'Publish weekly HIIT, Strength, Yoga, or CrossFit slots with trainer assignments and live seat limits. Members reserve or cancel right from their phone.',
    bullets: [
      'Strict seat-capacity enforcement',
      'Instant class cancellation & waitlist safety',
      'Coach & schedule overview per week',
    ],
  },
  {
    icon: Sparkles,
    category: 'Coaching Value',
    title: 'Smart Diet & Workout Plan Builder',
    description:
      "Trainers generate structured weekly routines and Indian Vegetarian / Eggetarian / Non-Veg nutrition charts in seconds — synced live to each member's phone with set checkboxes.",
    bullets: [
      'Safe injury-aware exercise substitutions',
      'Calorie & protein/carb/fat macro targets',
      'Real-time workout completion tracking',
    ],
  },
  {
    icon: FileSpreadsheet,
    category: 'Zero-Friction Migration',
    title: 'Excel Member Import & Team Invites',
    description:
      'Move out of spreadsheets in minutes. Import your current member list via CSV, generate branded receipts, and invite trainers with private single-use invite codes.',
    bullets: [
      'Instant CSV upload with preview validation',
      'Trainer PT session logs with 60/40 splits',
      'Works smoothly on mobile & desktop',
    ],
  },
] as const;

export function FeaturesPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <section className="py-16 sm:py-24 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#82cb15]/40 bg-[#82cb15]/10 px-3.5 py-1 text-xs font-semibold text-[#4d7c0f] dark:text-[#82cb15]">
            <Dumbbell className="h-3.5 w-3.5" />
            All Features Included at ₹999/mo
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Every tool your fitness club needs — nothing you don&apos;t
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400">
            No confusing enterprise menus or expensive add-on modules. Turn on Fixia GMS and run
            every part of your gym cleanly from day one.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURE_GROUPS.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="h-11 w-11 rounded-xl bg-[#0a0c10] dark:bg-[#82cb15]/15 text-[#82cb15] flex items-center justify-center">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {feat.category}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-zinc-950 dark:text-white">{feat.title}</h2>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {feat.description}
                  </p>
                </div>

                <ul className="space-y-2 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                  {feat.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[#0a0c10] text-white p-8 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-[#82cb15]/15 text-[#82cb15] flex items-center justify-center shrink-0">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold">Ready to see it with your own gym data?</h2>
              <p className="text-sm text-zinc-400 mt-1">
                Start your 14-day free trial in 60 seconds — pin your club location, import members,
                and collect UPI renewals risk-free.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Receipt className="h-4 w-4 text-[#82cb15]" />
              0% GST
            </span>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="h-11 px-6 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Start Free Trial
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
