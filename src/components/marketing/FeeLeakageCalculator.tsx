import { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';

interface FeeLeakageCalculatorProps {
  onStartTrial: () => void;
}

const COMPARISON_ROWS = [
  {
    feature: 'Attendance Hardware',
    fixia: '₹0 — Digital Pass & Front Desk',
    oldWay: '₹15,000+ fingerprint machine + AMC',
  },
  {
    feature: 'Member Fee Settlements',
    fixia: '0% Cut — Direct UPI to Your Bank',
    oldWay: '2%–3% payment gateway deduction',
  },
  {
    feature: 'Renewal Follow-ups',
    fixia: '7-day Watchlist + 1-Tap WhatsApp',
    oldWay: 'Manual diary check (or forgotten renewals)',
  },
  {
    feature: 'Monthly Cost',
    fixia: '₹4,999 one-time + ₹999/mo (Zero GST)',
    oldWay: '₹2,500–₹4,500/mo + 18% GST + member caps',
  },
] as const;

export function FeeLeakageCalculator({ onStartTrial }: FeeLeakageCalculatorProps) {
  const [members, setMembers] = useState(180);
  const [avgFee, setAvgFee] = useState(1500);
  const [leakPct, setLeakPct] = useState(8);

  const monthlyRevenue = members * avgFee;
  const leakedPerMonth = Math.round((monthlyRevenue * leakPct) / 100);
  const fixiaMonthlyCost = 999;
  const netRecovered = Math.max(0, leakedPerMonth - fixiaMonthlyCost);
  const roiMultiple = Math.max(1, Math.round((leakedPerMonth / fixiaMonthlyCost) * 10) / 10);

  return (
    <section className="py-16 sm:py-24 bg-[#f8fafc] dark:bg-[#0a0c10] border-t border-zinc-200 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Interactive Fee Leakage Calculator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#65a30d] dark:text-[#82cb15]">
                ROI &amp; Revenue Recovery
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
                How much fee leakage is costing your club every month?
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Slide your numbers below to see what expired entries, uncollected dues, and delayed
                WhatsApp reminders cost compared to ₹999/month.
              </p>
            </div>

            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <label htmlFor="calc-members" className="font-medium text-zinc-700 dark:text-zinc-200">
                    Active Gym Members
                  </label>
                  <span className="font-mono font-bold text-zinc-950 dark:text-white tabular-nums">
                    {members} members
                  </span>
                </div>
                <input
                  id="calc-members"
                  type="range"
                  min={40}
                  max={1000}
                  step={10}
                  value={members}
                  onChange={(e) => setMembers(Number(e.target.value))}
                  className="w-full accent-[#82cb15] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <label htmlFor="calc-fee" className="font-medium text-zinc-700 dark:text-zinc-200">
                    Average Monthly Membership Fee
                  </label>
                  <span className="font-mono font-bold text-zinc-950 dark:text-white tabular-nums">
                    ₹{avgFee.toLocaleString('en-IN')} / mo
                  </span>
                </div>
                <input
                  id="calc-fee"
                  type="range"
                  min={500}
                  max={5000}
                  step={100}
                  value={avgFee}
                  onChange={(e) => setAvgFee(Number(e.target.value))}
                  className="w-full accent-[#82cb15] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <label htmlFor="calc-leak" className="font-medium text-zinc-700 dark:text-zinc-200">
                    Estimated Late / Missed Renewals
                  </label>
                  <span className="font-mono font-bold text-zinc-950 dark:text-white tabular-nums">
                    {leakPct}% monthly
                  </span>
                </div>
                <input
                  id="calc-leak"
                  type="range"
                  min={3}
                  max={20}
                  step={1}
                  value={leakPct}
                  onChange={(e) => setLeakPct(Number(e.target.value))}
                  className="w-full accent-[#82cb15] cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-[#82cb15]/40 bg-[#0a0c10] text-white p-6 sm:p-8 flex flex-col justify-between space-y-6 relative overflow-hidden">
            <div className="fixia-hero-glow absolute inset-0 pointer-events-none" />
            <div className="relative space-y-5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Estimated Uncollected Fees
                </span>
                <span className="rounded-full bg-[#82cb15]/15 border border-[#82cb15]/30 px-2.5 py-0.5 font-mono font-semibold text-[#9ef01a]">
                  {roiMultiple}x ROI
                </span>
              </div>

              <div>
                <p className="text-4xl sm:text-5xl font-extrabold font-mono tabular-nums text-[#82cb15]">
                  ₹{leakedPerMonth.toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-zinc-400 mt-1">
                  recovered / month with Renewal Radar &amp; 1-tap WhatsApp follow-ups
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
                  <p className="text-zinc-400">Fixia GMS Monthly Fee</p>
                  <p className="text-base font-bold font-mono text-white mt-0.5">₹999 / mo</p>
                </div>
                <div className="rounded-xl bg-[#82cb15]/10 border border-[#82cb15]/30 p-3">
                  <p className="text-[#9ef01a]">Net Monthly Gain</p>
                  <p className="text-base font-bold font-mono text-white mt-0.5">
                    +₹{netRecovered.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartTrial}
              className="relative w-full h-12 rounded-xl bg-[#82cb15] hover:bg-[#8ee017] text-[#0a0c10] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Stop Leakage — Start 14-Day Free Trial
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Comparison Grid: Fixia GMS vs Legacy Tools */}
        <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
          <div className="p-6 sm:p-8 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xl font-bold text-zinc-950 dark:text-white">
                Fixia GMS vs Paper Registers &amp; Biometric Software
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                Designed specifically to eliminate hardware costs, gateway cuts, and GST surprises.
              </p>
            </div>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.feature}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 px-6 sm:px-8 py-4 text-sm items-center"
              >
                <p className="font-semibold text-zinc-950 dark:text-white">{row.feature}</p>
                <p className="inline-flex items-center gap-2 font-medium text-[#4d7c0f] dark:text-[#82cb15]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{row.fixia}</span>
                </p>
                <p className="text-zinc-500 dark:text-zinc-400">{row.oldWay}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
