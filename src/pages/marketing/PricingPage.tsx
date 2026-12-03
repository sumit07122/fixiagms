import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, Check, Minus } from 'lucide-react';
import type { MarketingOutletContext } from '../../components/marketing/MarketingLayout';

const COMPARISON_ROWS = [
  {
    feature: 'Active Member Capacity',
    starter: 'Up to 75 active members',
    pro: 'Unlimited active members',
  },
  {
    feature: 'AI Workout & Diet Coach (Gemini)',
    starter: '2 plans / month',
    pro: 'Unlimited plans / month',
  },
  {
    feature: 'Webcam QR Check-In & 2-Hr Guard',
    starter: true,
    pro: true,
  },
  {
    feature: 'Member Mobile PWA & QR Entry Pass',
    starter: true,
    pro: true,
  },
  {
    feature: 'Trainer Mobile Client & Session Portal',
    starter: true,
    pro: true,
  },
  {
    feature: 'Payments Ledger (UPI / Cash / Card)',
    starter: true,
    pro: true,
  },
  {
    feature: 'Branded GST / Tax Invoices & Print PDF',
    starter: false,
    pro: true,
  },
  {
    feature: 'Walk-In & Trial Leads CRM Pipeline',
    starter: false,
    pro: true,
  },
  {
    feature: 'Custom WhatsApp Renewal Templates',
    starter: false,
    pro: true,
  },
] as const;

export function PricingPage() {
  const { openAuthModal } = useOutletContext<MarketingOutletContext>();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 space-y-16">
      <div className="max-w-2xl mx-auto text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-lime-400">
          Transparent SaaS Pricing
        </p>
        <h1 className="font-display font-bold tracking-tight leading-[1.08] text-balance text-[clamp(2rem,3.6vw,3.25rem)]">
          Start lean on Starter, upgrade to Pro as your active roster grows.
        </h1>
        <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Per-gym monthly subscription with isolated Cloud Firestore storage, offline PWA access,
          and zero per-check-in fees.
        </p>
      </div>

      {/* Plan Cards */}
      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Starter
              </p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold tabular-nums">₹999</span>
                <span className="text-sm text-zinc-500 dark:text-zinc-400">/ month</span>
              </div>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                For neighborhood gyms &amp; personal training studios launching digital check-ins.
              </p>
            </div>

            <ul className="space-y-3 text-sm text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-5">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                <span>Up to 75 active members</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                <span>2 AI Coach workout &amp; diet plans / month</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                <span>Webcam QR Pass scanner &amp; attendance log</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400 mt-0.5 shrink-0" />
                <span>Membership plans &amp; UPI / Cash payment ledger</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => openAuthModal('signup', 'starter')}
            className="w-full h-11 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold transition-colors cursor-pointer"
          >
            Start with Starter
          </button>
        </div>

        <div className="rounded-2xl border-2 border-emerald-600 dark:border-lime-400 bg-zinc-950 text-zinc-50 p-8 flex flex-col justify-between gap-8 shadow-xl">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs uppercase tracking-wider text-lime-400">Pro</p>
                <span className="font-mono text-xs text-zinc-400">Full Operations Suite</span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-bold tabular-nums text-white">
                  ₹2,499
                </span>
                <span className="text-sm text-zinc-400">/ month</span>
              </div>
              <p className="mt-2 text-sm text-zinc-400">
                For growing commercial gyms needing unlimited capacity, GST invoicing, and AI
                coaching.
              </p>
            </div>

            <ul className="space-y-3 text-sm text-zinc-200 border-t border-zinc-800 pt-5">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                <span>Unlimited active members</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                <span>Unlimited Gemini AI Workout &amp; Diet plans</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                <span>Printable GST / tax invoices &amp; custom GSTIN</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-lime-400 mt-0.5 shrink-0" />
                <span>Walk-in Leads CRM &amp; 1-click WhatsApp renewals</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => openAuthModal('signup', 'pro')}
            className="w-full h-11 rounded-lg bg-lime-400 hover:bg-lime-300 text-zinc-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            Start with Pro
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Feature Matrix Table */}
      <section className="max-w-4xl mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-lg font-bold tracking-tight">Plan Comparison</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            All limits are enforced cleanly per gym tenant—existing members remain accessible if
            you exceed Starter caps.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <th className="py-3.5 px-6">Capability</th>
                <th className="py-3.5 px-5">Starter (₹999)</th>
                <th className="py-3.5 px-5 text-emerald-700 dark:text-lime-400">Pro (₹2,499)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                  <td className="py-3.5 px-6 font-medium text-zinc-900 dark:text-zinc-100">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-5 text-zinc-600 dark:text-zinc-300">
                    {typeof row.starter === 'boolean' ? (
                      row.starter ? (
                        <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-label="Included" />
                      ) : (
                        <Minus className="h-4 w-4 text-zinc-400" aria-label="Not included" />
                      )
                    ) : (
                      row.starter
                    )}
                  </td>
                  <td className="py-3.5 px-5 font-medium text-zinc-950 dark:text-zinc-50">
                    {typeof row.pro === 'boolean' ? (
                      row.pro ? (
                        <Check className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-label="Included" />
                      ) : (
                        <Minus className="h-4 w-4 text-zinc-400" aria-label="Not included" />
                      )
                    ) : (
                      row.pro
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Running multiple gym branches?{' '}
        <Link to="/contact" className="font-semibold text-emerald-700 dark:text-lime-400 hover:underline">
          Contact us for multi-branch onboarding
        </Link>
        .
      </div>
    </div>
  );
}
