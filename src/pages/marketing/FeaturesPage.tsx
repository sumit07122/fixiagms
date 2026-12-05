import { ArrowRight, Check } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const CAPABILITIES = [
  {
    index: '01',
    area: 'Billing',
    title: 'Direct bank UPI & receipts',
    summary:
      'Collect renewals straight to your gym UPI ID with 0% commission, duplicate UTR guards, and instant printable receipts.',
    points: ['GPay, PhonePe, Paytm & BHIM ready', '1-tap UTR approval extends expiry', 'Cash, card & UPI ledger'],
  },
  {
    index: '02',
    area: 'Access',
    title: 'Digital Pass & Gym Pulse',
    summary:
      'Fast reception phone lookup and 1-tap Digital Pass check-ins with live floor occupancy and peak-hour charts.',
    points: ['Zero biometric hardware required', 'Optional turnstile webhook bridge', 'Inactive member alerts'],
  },
  {
    index: '03',
    area: 'Retention',
    title: 'Renewal Radar & WhatsApp CRM',
    summary:
      'Track memberships expiring in 7 days and walk-in leads, then send pre-filled WhatsApp follow-ups in one tap.',
    points: ['7-day expiring & overdue queue', 'Walk-in inquiry to paid pipeline', 'Editable club message templates'],
  },
  {
    index: '04',
    area: 'Training',
    title: 'Muscle Explorer & Coach Plans',
    summary:
      'Trainers build structured programs and Indian diet charts while members explore 20 muscle regions and log personal workouts.',
    points: ['Front & Back interactive anatomy', 'Animated SVG movement cues', 'Isolated personal & coach plans'],
  },
  {
    index: '05',
    area: 'Retail',
    title: 'In-club Gym Store & Nutrition',
    summary:
      'Sell protein, creatine, and gear inside every member app via UPI or front-desk pickup alongside daily macro tracking.',
    points: ['Custom store categories & stock', 'Direct UPI or pay-at-desk checkout', 'Daily calories, protein & hydration'],
  },
  {
    index: '06',
    area: 'Operations',
    title: 'Classes, PT Splits & CSV Import',
    summary:
      'Move out of spreadsheets in minutes, run seat-capped group batches, and calculate 60/40 personal training payouts.',
    points: ['Instant Excel/CSV member import', 'Seat-capped HIIT, Yoga & Strength', 'Private trainer invite codes'],
  },
] as const;

export function FeaturesPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#EEF2EF] dark:bg-[#080B0A] text-[#0A0C10] dark:text-[#F5F7F5]">
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
              All-inclusive · ₹999/mo flat
            </p>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
              Every tool a modern gym needs.
            </h1>
            <p className="text-base sm:text-lg text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
              No paid add-ons or bloated enterprise menus. Everything turns on cleanly from day one.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.index}
                className="solid-surface rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#525E56] dark:text-[#9AA39C]">
                    <span className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15] tabular-nums">
                      {cap.index}
                    </span>
                    <span>{cap.area}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{cap.title}</h2>
                  <p className="text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
                    {cap.summary}
                  </p>
                </div>

                <ul className="space-y-2 pt-5 border-t border-black/[0.06] dark:border-white/[0.08] text-xs sm:text-sm">
                  {cap.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2">
                      <Check
                        className="h-4 w-4 text-[#4D7C0F] dark:text-[#82CB15] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-[#080B0A] border border-white/[0.08] text-[#F5F7F5] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight">
                Try it with your own gym roster.
              </h2>
              <p className="text-sm text-[#9AA39C]">
                14-day free trial. Import your CSV and start approving UPI renewals in minutes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="h-12 px-7 rounded-xl bg-[#82CB15] hover:bg-[#91df1d] text-[#080B0A] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
