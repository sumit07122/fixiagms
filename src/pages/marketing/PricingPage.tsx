import { ArrowRight, Check, Minus } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const INCLUDED = [
  'Unlimited active & archived members',
  'Unlimited trainer accounts via invite codes',
  'Direct bank UPI checkout at 0% fee',
  'Gym Pulse attendance & Digital Pass',
  'Renewal Radar & 1-tap WhatsApp reminders',
  'Interactive Muscle Explorer & Personal Workouts',
  'In-club Gym Store & daily Nutrition Hub',
  'Group classes & 60/40 trainer PT splits',
  'CSV member import & printable receipts',
] as const;

const COMPARISON = [
  {
    label: 'Annual software license',
    legacy: '₹18,000–₹35,000 + 18% GST',
    fixia: '₹999/mo · Zero GST',
  },
  {
    label: 'Onboarding & migration',
    legacy: 'Self-setup or extra fee',
    fixia: '₹4,999 one-time (incl. Month 1)',
  },
  {
    label: 'Check-in hardware',
    legacy: '₹12,000+ biometric terminal',
    fixia: '₹0 (Digital Pass & GPS geofence)',
  },
  {
    label: 'Member UPI fee cut',
    legacy: '2%–3% payment gateway commission',
    fixia: '0% direct to club bank account',
  },
  {
    label: 'Evaluation period',
    legacy: 'Sales demo call only',
    fixia: 'Full 14-day live free trial',
  },
] as const;

export function PricingPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#F4F5F2] dark:bg-[#080A09] text-[#0B0D0C] dark:text-[#F4F6F4]">
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs font-semibold text-[#446E0B] dark:text-[#82CB15]">
              Transparent Club Licensing · Zero GST
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
              One flat plan for every club size.
            </h1>
            <p className="text-base sm:text-lg text-[#525B55] dark:text-[#939D96] leading-relaxed">
              Start free for 14 days. Pay only when your club is live — zero per-member tiers and
              zero gateway deductions.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Primary Flat Plan Ledger */}
            <div className="lg:col-span-7 rounded-2xl bg-[#080A09] text-[#F4F6F4] border border-white/12 p-7 sm:p-10 flex flex-col justify-between gap-8">
              <div className="space-y-7">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-7 border-b border-white/[0.09]">
                  <div>
                    <p className="font-mono text-xs text-[#939D96]">01. One-time onboarding</p>
                    <p className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tabular-nums">
                      ₹4,999
                    </p>
                    <p className="text-xs text-[#939D96] mt-1">
                      Assisted CSV migration &amp; Month 1 included
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-white/[0.09] sm:pl-6">
                    <p className="font-mono text-xs font-semibold text-[#82CB15]">
                      02. Month 2 onwards
                    </p>
                    <p className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-[#82CB15] tabular-nums">
                      ₹999
                      <span className="text-sm font-normal text-[#939D96]">/month</span>
                    </p>
                    <p className="text-xs text-[#939D96] mt-1">
                      Flat rate · Zero GST · Cancel anytime
                    </p>
                  </div>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#E2E8E4]">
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
              </div>

              <div className="space-y-3 pt-5 border-t border-white/[0.09]">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full h-12 rounded-lg bg-[#82CB15] hover:bg-[#75b812] text-[#080A09] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="text-center font-mono text-xs text-[#939D96]">
                  Activate via Direct UPI (<span className="text-[#F4F6F4]">fixiagms@nyes</span>) or
                  Cards / Netbanking
                </p>
              </div>
            </div>

            {/* Architectural Comparison Table */}
            <div className="lg:col-span-5 rounded-2xl border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#0D110F] p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <h2 className="font-display text-xl font-bold tracking-tight">
                  Fixia vs. Legacy Gym Software
                </h2>
                <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08] border-y border-black/[0.08] dark:border-white/[0.08]">
                  {COMPARISON.map((row) => (
                    <div key={row.label} className="py-3.5 space-y-1">
                      <p className="text-xs font-medium text-[#525B55] dark:text-[#939D96]">
                        {row.label}
                      </p>
                      <p className="text-sm font-semibold text-[#446E0B] dark:text-[#82CB15] tabular-nums">
                        {row.fixia}
                      </p>
                      <p className="text-xs text-[#525B55] dark:text-[#939D96] inline-flex items-center gap-1.5 tabular-nums">
                        <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Legacy: {row.legacy}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#525B55] dark:text-[#939D96]">Multi-branch chain?</span>
                <Link
                  to="/contact"
                  className="font-semibold text-[#446E0B] dark:text-[#82CB15] hover:underline inline-flex items-center gap-1"
                >
                  Schedule walkthrough
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
