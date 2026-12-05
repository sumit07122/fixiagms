import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Dumbbell,
  Smartphone,
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const WORKSPACES = [
  {
    icon: Building2,
    audience: 'For Gym Owners & Front Desk',
    headline: 'Complete command over cashflow, renewals & footfall',
    description:
      'Designed for desktop or tablet at reception plus your personal mobile browser when you are away from the club.',
    highlights: [
      'Real-time monthly fee collection & overdue alert list',
      'Gym Pulse live attendance, Renewal Radar & Member 360 profiles',
      'Direct UPI payment verification queue & PDF receipts',
      'One-click Excel/CSV member import & leads pipeline',
      'Private trainer invite codes & group class scheduling',
    ],
  },
  {
    icon: Dumbbell,
    audience: 'For Personal Trainers & Coaches',
    headline: 'Spend more time coaching, zero time typing PDFs',
    description:
      'Every coach signs in with a secure invite code from your gym and manages their personal clients from a focused mobile app.',
    highlights: [
      'Smart workout & Indian diet chart generator in seconds',
      'PT session logger with automatic 60/40 commission splits',
      'Client list showing plan validity & injury notes',
      'Live group class schedule assigned by the club',
    ],
  },
  {
    icon: Smartphone,
    audience: 'For Your Gym Members',
    headline: 'A sleek branded experience in every member’s pocket',
    description:
      'Members join in 15 seconds with your Gym Code and immediately get everything they need without downloading a heavy app.',
    highlights: [
      'Privacy-first digital member pass, check-in history & club directions map',
      'Pay or renew memberships directly via gym UPI QR',
      'Book & manage evening Strength, HIIT, or Yoga classes',
      'Track daily workout sets, reps, and meal plan checklists',
    ],
  },
] as const;

export function PortalsPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <section className="py-16 sm:py-24 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
            Built For Every Role In Your Club
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
            One connected system for Owners, Trainers &amp; Members
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400">
            Instead of juggling separate spreadsheets, WhatsApp groups, and paper cards, everyone in
            your gym gets a clean, focused experience.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
          {WORKSPACES.map((space) => {
            const Icon = space.icon;
            return (
              <div
                key={space.audience}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-8 flex flex-col justify-between gap-7"
              >
                <div className="space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-[#0a0c10] dark:bg-[#82cb15] text-[#82cb15] dark:text-[#0a0c10] flex items-center justify-center">
                    <Icon className="h-6 w-6" />
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
                    {space.audience}
                  </p>
                  <h2 className="text-2xl font-bold text-zinc-950 dark:text-white">
                    {space.headline}
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {space.description}
                  </p>
                </div>

                <ul className="space-y-2.5 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 text-sm text-zinc-700 dark:text-zinc-300">
                  {space.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={() => openAuthModal('signup', 'all_in_one')}
            className="h-12 px-8 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-base inline-flex items-center gap-2 cursor-pointer shadow-md"
          >
            Launch Your Gym Workspace Free
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
