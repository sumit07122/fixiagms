import { ArrowRight, CheckCircle2, QrCode, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const INCLUDED_FEATURES = [
  'Unlimited active & archived gym members',
  'Unlimited trainer accounts via private invite codes',
  'QR gate check-in & front-desk quick check-in',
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
            3 Transparent Packages · ₹999 / ₹1,499 / ₹2,500
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Simple, honest pricing for every gym size
          </h1>
          <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400">
            Start with a 14-day free trial. Upgrade seamlessly as your club grows — zero per-member fees and 0% commission on UPI collections.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {[
            {
              key: 'starter' as const,
              name: 'Starter',
              price: '₹999',
              badge: 'Independent Studios',
              highlighted: false,
              desc: 'Everything a studio needs from day one.',
              features: [
                'Up to 75 active members',
                'QR + optional GPS attendance',
                'Direct 0% UPI billing & GST receipts',
                'WhatsApp renewal reminders',
                'Member Pass & Muscle Explorer',
              ],
            },
            {
              key: 'growth' as const,
              name: 'Growth',
              price: '₹1,499',
              badge: 'Most Popular',
              highlighted: true,
              desc: 'Full club ERP, POS Store & Role Permissions.',
              features: [
                'Unlimited active & archived members',
                'Manager, Receptionist & Trainer portals',
                'Automated Due Reminder Queue',
                'In-Club Store POS & Member Wallet',
                'Expense P&L & GSTR-1 CA CSV',
              ],
            },
            {
              key: 'pro' as const,
              name: 'Pro Chain',
              price: '₹2,500',
              badge: 'Multi-Branch Chains',
              highlighted: false,
              desc: 'Unlimited AI coaching, branches & hardware bridges.',
              features: [
                'Everything in Growth included',
                'Multi-Branch chain management',
                'Unlimited AI Workout & Indian Diet Builder',
                'Biometric / Turnstile webhook bridge',
                'Custom EN/Hinglish WhatsApp & 80mm POS',
              ],
            },
          ].map((pkg) => (
            <div
              key={pkg.key}
              className={[
                'rounded-3xl p-7 flex flex-col justify-between space-y-6 border',
                pkg.highlighted
                  ? 'border-2 border-[#82cb15] bg-[#0a0c10] text-white shadow-2xl'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] text-zinc-950 dark:text-white',
              ].join(' ')}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-2xl font-bold">{pkg.name}</h2>
                  <span
                    className={[
                      'px-3 py-1 rounded-full text-xs font-bold',
                      pkg.highlighted
                        ? 'bg-[#82cb15] text-[#0a0c10]'
                        : 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]',
                    ].join(' ')}
                  >
                    {pkg.badge}
                  </span>
                </div>
                <div>
                  <p className="text-4xl font-bold font-mono tabular-nums">
                    {pkg.price}
                    <span className="text-sm font-normal opacity-70">/month</span>
                  </p>
                  <p className="text-xs opacity-75 mt-1">{pkg.desc}</p>
                </div>
                <ul className="space-y-2.5 text-sm pt-2">
                  {pkg.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('signup', pkg.key)}
                className={[
                  'w-full h-11 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors',
                  pkg.highlighted
                    ? 'bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10]'
                    : 'bg-zinc-950 dark:bg-white/10 text-white hover:opacity-90',
                ].join(' ')}
              >
                Start 14-Day Free Trial
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ))}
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
                      <span>Zero hardware — phone QR passes work from day 1</span>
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
