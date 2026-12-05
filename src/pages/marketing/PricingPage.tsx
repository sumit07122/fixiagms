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
  { label: 'Annual software cost', legacy: '₹18,000–₹35,000 + 18% GST', fixia: '₹999/mo · Zero GST' },
  { label: 'Onboarding & setup', legacy: 'Self-setup or extra fee', fixia: '₹4,999 one-time (incl. Month 1)' },
  { label: 'Check-in hardware', legacy: '₹12,000+ fingerprint PC', fixia: 'None required (Digital Pass)' },
  { label: 'Member UPI commission', legacy: '2%–3% payment gateway cut', fixia: '0% direct to club bank' },
  { label: 'Free trial before paying', legacy: 'Sales demo only', fixia: 'Full 14-day free trial' },
] as const;

export function PricingPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="bg-[#EEF2EF] dark:bg-[#080B0A] text-[#0A0C10] dark:text-[#F5F7F5]">
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
              One flat plan · Zero GST
            </p>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.06] [text-wrap:balance]">
              Simple pricing for every gym size.
            </h1>
            <p className="text-base sm:text-lg text-[#525E56] dark:text-[#9AA39C] leading-relaxed">
              Start free for 14 days. Pay only when your club is live — no per-member tiers or
              hidden charges.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Primary Flat Plan */}
            <div className="lg:col-span-7 rounded-3xl bg-[#080B0A] text-[#F5F7F5] border border-white/[0.09] p-7 sm:p-10 flex flex-col justify-between gap-8 shadow-xl">
              <div className="space-y-7">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-7 border-b border-white/[0.08]">
                  <div>
                    <p className="text-xs text-[#9AA39C]">One-time onboarding</p>
                    <p className="mt-1.5 text-3xl sm:text-4xl font-extrabold font-display tabular-nums">
                      ₹4,999
                    </p>
                    <p className="text-xs text-[#9AA39C] mt-1">
                      Assisted CSV migration &amp; Month 1 included
                    </p>
                  </div>
                  <div className="sm:border-l sm:border-white/[0.08] sm:pl-6">
                    <p className="text-xs font-semibold text-[#82CB15]">Month 2 onwards</p>
                    <p className="mt-1.5 text-3xl sm:text-4xl font-extrabold font-display text-[#82CB15] tabular-nums">
                      ₹999
                      <span className="text-sm font-medium text-[#9AA39C]">/mo</span>
                    </p>
                    <p className="text-xs text-[#9AA39C] mt-1">
                      Flat rate · Zero GST · Cancel anytime
                    </p>
                  </div>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#E2E8E4]">
                  {INCLUDED.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check
                        className="h-4 w-4 text-[#82CB15] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 pt-4 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', 'all_in_one')}
                  className="w-full h-12 rounded-xl bg-[#82CB15] hover:bg-[#91df1d] text-[#080B0A] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="text-center text-xs text-[#9AA39C]">
                  Pay via Direct UPI (<span className="font-mono text-[#F5F7F5]">fixiagms@nyes</span>)
                  or Cards / Netbanking
                </p>
              </div>
            </div>

            {/* Clean Architectural Comparison */}
            <div className="lg:col-span-5 solid-surface rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <h2 className="text-xl font-bold tracking-tight">Fixia vs. Legacy Software</h2>
                <div className="divide-y divide-black/[0.07] dark:divide-white/[0.08]">
                  {COMPARISON.map((row) => (
                    <div key={row.label} className="py-3.5 space-y-1">
                      <p className="text-xs font-semibold text-[#525E56] dark:text-[#9AA39C]">
                        {row.label}
                      </p>
                      <p className="text-sm font-semibold text-[#4D7C0F] dark:text-[#82CB15]">
                        {row.fixia}
                      </p>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C] inline-flex items-center gap-1.5">
                        <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                        Legacy: {row.legacy}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 text-xs">
                <span className="text-[#525E56] dark:text-[#9AA39C]">Multi-branch club?</span>
                <Link
                  to="/contact"
                  className="font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline inline-flex items-center gap-1"
                >
                  Book a walkthrough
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
