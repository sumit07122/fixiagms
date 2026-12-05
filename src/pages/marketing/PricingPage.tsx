import { ArrowRight, CheckCircle2, QrCode, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const INCLUDED_FEATURES = [
  'Unlimited active & archived gym members',
  'Unlimited trainer accounts via private invite codes',
  'Gym Pulse attendance, digital pass & front-desk quick check-in',
  'Direct Member UPI fee collection + UTR approval queue',
  '1-tap WhatsApp renewal alerts & walk-in enquiry CRM',
  'Group class scheduling & automatic capacity bookings',
  'Smart personalized workout & Indian diet chart builder',
  'Personal training sessions & 60/40 commission ledger',
  'One-click Excel / CSV member import & printable receipts',
] as const;

export function PricingPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <section className="py-16 sm:py-24 bg-[#f8fafc] dark:bg-[#0a0c10]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#82cb15]/40 bg-[#82cb15]/10 px-3.5 py-1 text-xs font-semibold text-[#4d7c0f] dark:text-[#82cb15]">
            <Sparkles className="h-3.5 w-3.5" />
            Single All-Inclusive Plan · No GST
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Simple, honest pricing for every gym size
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400">
            Start with a 14-day free trial. Only pay when your gym is live and happy — no per-member
            upsells, no add-on packs, and zero GST.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Primary Plan Card */}
          <div className="lg:col-span-7 rounded-3xl border-2 border-[#82cb15] bg-[#0a0c10] text-white p-8 sm:p-10 flex flex-col justify-between space-y-8 shadow-2xl">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#82cb15]">
                    Fixia GMS All-Inclusive
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold mt-1">
                    Complete Club Operating System
                  </h2>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-[#82cb15] text-[#0a0c10] text-xs font-bold">
                  14 Days Free Trial
                </span>
              </div>

              {/* Price Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-zinc-800 bg-[#12151c] p-5">
                <div>
                  <p className="text-xs text-zinc-400 uppercase tracking-wide">One-Time Onboarding</p>
                  <p className="text-3xl font-bold font-mono tabular-nums text-white mt-1">
                    ₹4,999
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Assisted setup, data import &amp; first 30 days active
                  </p>
                </div>
                <div className="sm:border-l sm:border-zinc-800 sm:pl-5">
                  <p className="text-xs text-[#82cb15] uppercase tracking-wide font-semibold">
                    From Month 2 Onwards
                  </p>
                  <p className="text-3xl font-bold font-mono tabular-nums text-[#82cb15] mt-1">
                    ₹999<span className="text-sm font-normal text-zinc-400">/month</span>
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Zero GST · Flat rate forever · Cancel anytime
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Everything included from day one:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-zinc-200">
                  {INCLUDED_FEATURES.map((feat) => (
                    <div key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => openAuthModal('signup', 'all_in_one')}
                className="w-full h-12 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] font-semibold text-base inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#82cb15]/20"
              >
                Start Your 14-Day Free Trial
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <QrCode className="h-3.5 w-3.5 text-[#82cb15]" />
                  Direct UPI (<span className="font-mono text-zinc-200">fixiagms@nyes</span>)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#82cb15]" />
                  Cards &amp; Netbanking via Cashfree
                </span>
              </div>
            </div>
          </div>

          {/* Comparison Column */}
          <div className="lg:col-span-5 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                How Fixia GMS compares to legacy gym software
              </h3>

              <div className="space-y-4 text-sm">
                <div className="rounded-xl bg-zinc-50 dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                  <p className="font-semibold text-zinc-500">Typical Legacy Gym Software</p>
                  <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-400 text-xs sm:text-sm">
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                      <span>₹18,000–₹35,000 annual lock-in + 18% GST extra</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                      <span>Requires ₹12,000+ fingerprint hardware &amp; Windows PC</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                      <span>Extra per-SMS or per-branch fees</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl bg-[#82cb15]/10 border border-[#82cb15]/30 p-4 space-y-2">
                  <p className="font-semibold text-[#4d7c0f] dark:text-[#82cb15]">Fixia GMS</p>
                  <ul className="space-y-1.5 text-zinc-800 dark:text-zinc-200 text-xs sm:text-sm">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>14-day free trial before paying ₹4,999 setup + ₹999/mo</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>Zero hardware — digital pass &amp; front desk work from day 1</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>No GST added · 0% fee on member UPI payments</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
              <p>Running multiple gym branches? We can activate all branches in one call.</p>
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 font-semibold text-[#65a30d] dark:text-[#82cb15] hover:underline"
              >
                Book a live walkthrough
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
