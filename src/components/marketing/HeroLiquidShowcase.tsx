import { useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Droplets,
  QrCode,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import wheyStudioImg from '../../assets/images/store_whey_protein_1796489516545.webp';
import { WhatsAppIcon } from '../WhatsAppIcon';

type ShowcaseMode = 'pulse' | 'radar' | 'member';

const CHECKIN_SERIES = [12, 24, 34, 21, 15, 29, 44, 38];
const CHECKIN_LABELS = ['6a', '8a', '10a', '12p', '3p', '5p', '7p', '9p'];

const RENEWAL_MEMBERS = [
  { id: 'm1', name: 'Neha Kulkarni', plan: 'Quarterly Pro · 2 days left', amount: '₹4,500' },
  { id: 'm2', name: 'Siddharth Rao', plan: 'Monthly Fit · Expires today', amount: '₹1,800' },
  { id: 'm3', name: 'Kabir Mehta', plan: 'Inactive 12 days · Active pass', amount: '₹3,200' },
];

export function HeroLiquidShowcase() {
  const [mode, setMode] = useState<ShowcaseMode>('pulse');
  const [checkedInPreview, setCheckedInPreview] = useState(true);
  const [alertedIds, setAlertedIds] = useState<string[]>(['m1']);
  const [bagCount, setBagCount] = useState(1);

  const toggleAlert = (id: string) => {
    setAlertedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Build smooth SVG polyline coordinates for the hourly Gym Pulse sparkline
  const width = 320;
  const height = 84;
  const maxVal = Math.max(...CHECKIN_SERIES);
  const points = CHECKIN_SERIES.map((v, idx) => {
    const x = (idx / (CHECKIN_SERIES.length - 1)) * width;
    const y = height - 10 - (v / maxVal) * (height - 20);
    return { x, y };
  });
  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <div className="relative w-full">
      {/* Subtle lime ambient depth glow behind the Liquid Glass stage */}
      <div
        aria-hidden="true"
        className="absolute -inset-4 rounded-[32px] bg-[radial-gradient(circle_at_72%_25%,rgba(130,203,21,0.22),transparent_58%),radial-gradient(circle_at_22%_80%,rgba(32,212,119,0.16),transparent_55%)] blur-2xl pointer-events-none"
      />

      {/* Primary Liquid Glass Workspace Stage */}
      <div className="relative rounded-[26px] border border-white/[0.14] bg-[#0D1210]/88 backdrop-blur-2xl shadow-[0_32px_90px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden">
        {/* Specular top hairline */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />

        {/* Mode Switcher Bar — Interactive, Zero Traffic-Light Dots */}
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-7 w-7 rounded-lg bg-[#82CB15] text-[#080B0A] flex items-center justify-center shrink-0">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-bold text-[#F5F7F5] truncate">IronForge Athletic Club</p>
              <p className="text-[10px] text-[#9AA39C] truncate">Fixia GymOS · Interactive Preview</p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Live workspace preview modes"
            className="inline-flex items-center rounded-xl bg-white/[0.05] border border-white/[0.09] p-0.5"
          >
            {(
              [
                { id: 'pulse', label: 'Owner Pulse' },
                { id: 'radar', label: 'Renewal Radar' },
                { id: 'member', label: 'Member & Store' },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(tab.id)}
                  className={[
                    'px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer',
                    active
                      ? 'bg-[#82CB15] text-[#080B0A] shadow-sm'
                      : 'text-[#9AA39C] hover:text-[#F5F7F5]',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Interactive Body */}
        <div className="p-4 sm:p-5 min-h-[340px] flex flex-col justify-between gap-4">
          <AnimatePresence mode="wait">
            {mode === 'pulse' && (
              <motion.div
                key="pulse"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Clean KPI Row */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-white/[0.08] bg-[#151A18]/95 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA39C]">
                      Monthly UPI
                    </p>
                    <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-[#F5F7F5]">
                      ₹1,84,500
                    </p>
                    <p className="text-[10px] font-semibold text-[#82CB15] mt-0.5">0% fee kept</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#151A18]/95 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA39C]">
                      On Floor Now
                    </p>
                    <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-[#F5F7F5]">
                      {checkedInPreview ? '39' : '38'}
                    </p>
                    <p className="text-[10px] font-semibold text-[#20D477] mt-0.5">Peak 7–9 PM</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-[#151A18]/95 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA39C]">
                      Gym Store
                    </p>
                    <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-[#F5F7F5]">
                      ₹24,600
                    </p>
                    <p className="text-[10px] font-semibold text-[#9AA39C] mt-0.5">
                      14 orders · May
                    </p>
                  </div>
                </div>

                {/* Animated SVG Hourly Check-In Curve */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#111614]/95 p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-[#82CB15]" aria-hidden="true" />
                      <span className="text-xs font-semibold text-[#F5F7F5]">
                        Today&apos;s Gym Pulse Check-Ins
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#82CB15]">
                      +18% vs Tue
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="w-full h-20 overflow-visible"
                    role="img"
                    aria-label="Hourly gym check-in curve peaking at 7 PM"
                  >
                    <defs>
                      <linearGradient id="fixiaHeroArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#82CB15" stopOpacity="0.34" />
                        <stop offset="100%" stopColor="#82CB15" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#fixiaHeroArea)" />
                    <motion.path
                      d={linePath}
                      fill="none"
                      stroke="#82CB15"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0.25, opacity: 0.6 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                    />
                    {points.map((pt, i) => (
                      <circle
                        key={CHECKIN_LABELS[i]}
                        cx={pt.x}
                        cy={pt.y}
                        r={i === 6 ? 4 : 2.2}
                        fill={i === 6 ? '#82CB15' : '#F5F7F5'}
                        stroke="#080B0A"
                        strokeWidth="1.5"
                      />
                    ))}
                  </svg>
                  <div className="mt-1 grid grid-cols-8 text-[10px] font-mono text-[#9AA39C] text-center">
                    {CHECKIN_LABELS.map((lbl) => (
                      <span key={lbl}>{lbl}</span>
                    ))}
                  </div>
                </div>

                {/* Interactive Pending Action Strip */}
                <div className="rounded-xl border border-white/[0.09] bg-[#151A18] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F5F7F5] truncate">
                      Aarav Verma · Direct UPI UTR #431987654321
                    </p>
                    <p className="text-[11px] text-[#9AA39C] truncate">
                      Quarterly Pro · ₹4,500 + Whey Isolate pickup
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMode('radar')}
                    className="h-8 px-3 rounded-lg bg-[#82CB15] hover:bg-[#8ee017] text-[#080B0A] text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                  >
                    Review Queue
                  </button>
                </div>
              </motion.div>
            )}

            {mode === 'radar' && (
              <motion.div
                key="radar"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#F5F7F5]">
                      Renewal &amp; Silent Churn Radar
                    </p>
                    <p className="text-[11px] text-[#9AA39C]">
                      Tap a member to simulate instant WhatsApp retention alert
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#82CB15] tabular-nums">
                    ₹9,500 at risk
                  </span>
                </div>

                <div className="space-y-2">
                  {RENEWAL_MEMBERS.map((m) => {
                    const sent = alertedIds.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-white/[0.08] bg-[#151A18] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F5F7F5] truncate">{m.name}</p>
                          <p className="text-[11px] text-[#9AA39C] truncate">{m.plan}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline font-mono text-xs font-semibold text-[#F5F7F5] tabular-nums">
                            {m.amount}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleAlert(m.id)}
                            className={[
                              'h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors',
                              sent
                                ? 'bg-[#20D477]/15 text-[#20D477] border border-[#20D477]/35'
                                : 'bg-[#25D366] text-[#080B0A] hover:bg-[#22c55e]',
                            ].join(' ')}
                          >
                            {sent ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Alert Sent
                              </>
                            ) : (
                              <>
                                <WhatsAppIcon className="h-3.5 w-3.5" />
                                Nudge
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {mode === 'member' && (
              <motion.div
                key="member"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                {/* Daily Nutrition Snapshot */}
                <div className="rounded-2xl border border-white/[0.09] bg-[#151A18] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#F5F7F5]">Daily Nutrition Hub</span>
                    <span className="text-[10px] font-mono text-[#82CB15]">80% Protein</span>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-[#9AA39C]">Protein</span>
                        <span className="font-mono font-bold text-[#F5F7F5] tabular-nums">
                          112 / 140g
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full w-[80%] rounded-full bg-[#82CB15]" />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-[#9AA39C]">Calories</span>
                        <span className="font-mono font-bold text-[#F5F7F5] tabular-nums">
                          1,860 / 2,400
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full w-[77%] rounded-full bg-[#20D477]" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.07] text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#9AA39C]">
                      <Droplets className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      Hydration
                    </span>
                    <span className="font-mono font-bold text-[#F5F7F5] tabular-nums">
                      2.75 / 3.5 L
                    </span>
                  </div>
                </div>

                {/* Live Gym Store Item Card */}
                <div className="rounded-2xl border border-white/[0.09] bg-[#151A18] overflow-hidden flex flex-col">
                  <div className="aspect-[16/9] bg-[#080B0A] overflow-hidden relative">
                    <img
                      src={wheyStudioImg}
                      alt="Whey Protein Isolate in Fixia Gym Store"
                      className="w-full h-full object-cover"
                      loading="eager"
                      decoding="async"
                      width={480}
                      height={270}
                    />
                    <span className="absolute top-2 left-2 rounded-md bg-[#080B0A]/85 border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-[#82CB15]">
                      In-Club Store
                    </span>
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#F5F7F5] truncate">
                        Whey Protein Isolate · 2kg
                      </p>
                      <p className="text-[11px] font-mono text-[#9AA39C] tabular-nums">
                        ₹3,499 · Direct UPI or Desk
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBagCount((c) => (c >= 3 ? 1 : c + 1))}
                      className="h-8 w-full rounded-lg bg-[#82CB15] hover:bg-[#8ee017] text-[#080B0A] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                      {bagCount} in Bag · Add +1
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Anchored Mobile Companion Bar inside the stage — crisp, unified, zero floating sticker overlap */}
          <div className="rounded-2xl border border-white/[0.11] bg-gradient-to-r from-[#141A17] via-[#121815] to-[#162018] p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#080B0A] border border-[#82CB15]/35 text-[#82CB15] flex items-center justify-center shrink-0">
                <QrCode className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-[#F5F7F5] truncate">
                    Member Digital Pass · Rohan S.
                  </p>
                  <Sparkles className="h-3 w-3 text-[#82CB15] shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[11px] text-[#9AA39C] truncate">
                  {checkedInPreview
                    ? 'Checked in at 7:12 PM · 24 days left on Quarterly Pro'
                    : 'Ready for 1-tap front-desk check-in · Privacy-first'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCheckedInPreview((v) => !v)}
              className={[
                'h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all shrink-0',
                checkedInPreview
                  ? 'bg-[#20D477]/15 border border-[#20D477]/40 text-[#20D477]'
                  : 'bg-[#82CB15] text-[#080B0A] hover:bg-[#8ee017]',
              ].join(' ')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {checkedInPreview ? 'Checked In' : 'Tap Check-In'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
