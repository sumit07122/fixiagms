import { ArrowRight, Check } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const PORTALS = [
  {
    num: '01.',
    role: 'Owner & Front Desk',
    title: 'Command over cashflow, renewals & floor traffic.',
    summary:
      'Built for desktop reception and mobile oversight — zero spreadsheets, instant clarity.',
    items: [
      'Direct UPI verification queue & instant receipts',
      'Gym Pulse live attendance & Member 360 history',
      'Renewal Radar & walk-in leads pipeline',
      'Club Store categories, stock & order management',
      'Excel/CSV import & private trainer invite codes',
    ],
  },
  {
    num: '02.',
    role: 'Trainers & Coaches',
    title: 'More coaching on the floor, zero manual PDFs.',
    summary:
      'Coaches join via your private club invite code and manage their clients from mobile.',
    items: [
      'Fast workout & Indian nutrition plan builder',
      '1-on-1 PT session logging with 60/40 split ledger',
      'Client adherence radar & injury notes',
      'Assigned group class rosters & attendance',
    ],
  },
  {
    num: '03.',
    role: 'Gym Members',
    title: 'An instant club pass, workout log & nutrition tracker.',
    summary:
      'Members join in 15 seconds with your Gym Code — works in any browser or as an installed app.',
    items: [
      '1-tap Digital Pass & check-in streak tracker',
      'Interactive Muscle Explorer & Personal Workouts',
      'Daily meals, protein/calorie targets & hydration',
      'In-club Gym Store with Direct UPI or desk pickup',
      'Group class bookings & instant UPI plan renewals',
    ],
  },
] as const;

export function PortalsPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs font-semibold text-[#446E0B] dark:text-[#82CB15]">
              Role-Separated Architecture
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
              One system for Owners, Trainers &amp; Members.
            </h1>
            <p className="text-base sm:text-lg text-[#525B55] dark:text-[#939D96] leading-relaxed">
              Everyone in your club sees only what they need — synced in real time across desktop
              and mobile.
            </p>
          </div>

          <div className="divide-y divide-black/[0.1] dark:divide-white/[0.1] border-y border-black/[0.1] dark:border-white/[0.1]">
            {PORTALS.map((portal) => (
              <div
                key={portal.num}
                className="py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
              >
                <div className="lg:col-span-5 space-y-2.5">
                  <p className="text-xs font-semibold text-[#446E0B] dark:text-[#82CB15] font-mono">
                    {portal.num} {portal.role}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                    {portal.title}
                  </h2>
                  <p className="text-sm text-[#525B55] dark:text-[#939D96] leading-relaxed">
                    {portal.summary}
                  </p>
                </div>

                <ul className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                  {portal.items.map((item) => (
                    <li
                      key={item}
                      className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white/70 dark:bg-[#0D110F] p-4 flex items-start gap-2.5"
                    >
                      <Check
                        className="h-4 w-4 text-[#446E0B] dark:text-[#82CB15] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-[#525B55] dark:text-[#939D96]">
              All three portals are included in one flat ₹999/mo subscription.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="h-12 px-7 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Free Trial
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
