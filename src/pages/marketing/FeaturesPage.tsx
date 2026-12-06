import { ArrowRight, Check } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const CAPABILITIES = [
  {
    index: '01.',
    area: 'Billing · Direct to Bank',
    title: 'Direct bank UPI & tax-ready receipts',
    summary:
      'Collect renewals straight to your gym UPI ID with 0% commission, duplicate UTR guards, and instant printable GST/non-GST receipts.',
    points: [
      'GPay, PhonePe, Paytm & BHIM deep links',
      '1-tap UTR approval extends membership expiry',
      'Unified Cash, Card & UPI ledger with GSTR-1 CSV export',
    ],
  },
  {
    index: '02.',
    area: 'Access · Floor Traffic',
    title: 'Digital Pass, GPS Geofence & Gym Pulse',
    summary:
      'Fast reception phone lookup and 1-tap Digital Pass check-ins with live floor occupancy and peak-hour charts.',
    points: [
      'Zero biometric hardware cost required',
      'Optional turnstile webhook bridge included',
      '10-day inactive member win-back alerts',
    ],
  },
  {
    index: '03.',
    area: 'Retention · CRM',
    title: 'Renewal Radar & WhatsApp Pipeline',
    summary:
      'Track memberships expiring in 7 days and walk-in leads, then dispatch pre-filled WhatsApp follow-ups in one click.',
    points: [
      'Expiring today, 3-day, 7-day & overdue watchlists',
      'Walk-in trial inquiry to paid member conversion',
      'Customizable club message templates',
    ],
  },
  {
    index: '04.',
    area: 'Training · Biomechanics',
    title: 'Muscle Explorer & Coach Programs',
    summary:
      'Trainers build structured programs and Indian diet charts while members explore 20 muscle regions and log personal workouts.',
    points: [
      'Front & Back interactive SVG anatomy model',
      'Animated movement diagrams & form cues',
      'Clean separation between coach & personal routines',
    ],
  },
  {
    index: '05.',
    area: 'Commerce · Club Retail',
    title: 'In-Club Gym Store & Nutrition Hub',
    summary:
      'Sell protein, creatine, and gear inside every member app via UPI or front-desk pickup alongside daily macro tracking.',
    points: [
      'Custom supplement categories & low-stock alerts',
      'Direct UPI or pay-at-desk order fulfillment',
      'Daily calories, protein, Indian meals & hydration log',
    ],
  },
  {
    index: '06.',
    area: 'Operations · Migration',
    title: 'Group Classes, PT Splits & CSV Import',
    summary:
      'Move out of spreadsheets in minutes, run seat-capped group batches, and calculate 60/40 personal training payouts.',
    points: [
      'Instant Excel/CSV member roster import',
      'Seat-capped HIIT, Yoga & Strength bookings',
      'Private trainer & staff invite codes',
    ],
  },
] as const;

export function FeaturesPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs font-semibold text-[#446E0B] dark:text-[#82CB15]">
              Platform Capabilities · All Included in ₹999/mo
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
              Every operational tool a modern gym runs on.
            </h1>
            <p className="text-base sm:text-lg text-[#525B55] dark:text-[#939D96] leading-relaxed">
              No feature gates, paid add-ons, or per-member tiers. Every module is unlocked from day
              one.
            </p>
          </div>

          {/* Architectural Hairline Ledger Grid */}
          <div className="border-t border-l border-black/[0.1] dark:border-white/[0.1] grid grid-cols-1 md:grid-cols-2">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.index}
                className="border-r border-b border-black/[0.1] dark:border-white/[0.1] p-7 sm:p-9 bg-white/60 dark:bg-[#0D110F]/60 flex flex-col justify-between gap-8"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#525B55] dark:text-[#939D96]">
                    <span className="font-mono font-bold text-[#446E0B] dark:text-[#82CB15] tabular-nums">
                      {cap.index}
                    </span>
                    <span>{cap.area}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">{cap.title}</h2>
                  <p className="text-sm sm:text-base text-[#525B55] dark:text-[#939D96] leading-relaxed">
                    {cap.summary}
                  </p>
                </div>

                <ul className="space-y-2 pt-5 border-t border-black/[0.08] dark:border-white/[0.08] text-xs sm:text-sm">
                  {cap.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check
                        className="h-4 w-4 text-[#446E0B] dark:text-[#82CB15] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#080A09] border border-white/12 text-[#F4F6F4] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight">
                Test it with your own gym roster.
              </h2>
              <p className="text-sm text-[#939D96]">
                14-day free trial. Import your CSV and start approving UPI renewals in minutes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal('signup', 'all_in_one')}
              className="h-12 px-7 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
