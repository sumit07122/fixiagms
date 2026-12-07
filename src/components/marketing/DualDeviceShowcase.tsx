import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Check, Plus, QrCode } from 'lucide-react';
import { InteractiveAnatomySvg } from '../muscles/InteractiveAnatomySvg';
import {
  MUSCLE_REGION_MAP,
  type AnatomyView,
  type MuscleRegionId,
} from '../../data/muscleExercises';

type OwnerTab = 'overview' | 'renewals' | 'payments';
type MemberTab = 'pass' | 'muscles' | 'store';

const WEEKLY_COLLECTION = [
  { day: 'Mon', pct: 52, amount: '₹41k' },
  { day: 'Tue', pct: 68, amount: '₹53k' },
  { day: 'Wed', pct: 61, amount: '₹47k' },
  { day: 'Thu', pct: 84, amount: '₹65k' },
  { day: 'Fri', pct: 96, amount: '₹74k' },
  { day: 'Sat', pct: 79, amount: '₹61k' },
  { day: 'Sun', pct: 66, amount: '₹51k' },
] as const;

const RENEWALS = [
  { name: 'Neha Kulkarni', plan: 'Quarterly Pro', due: '2d left', fee: '₹4,500' },
  { name: 'Rohan Deshmukh', plan: 'Monthly Flex', due: '4d left', fee: '₹1,800' },
  { name: 'Kabir Mehta', plan: 'Half-Yearly', due: '6d left', fee: '₹8,400' },
] as const;

const UPI_PAYMENTS = [
  {
    name: 'Aarav Verma',
    utr: '431987654321',
    plan: 'Quarterly Pro',
    feeLabel: '₹4,500',
    feeValue: 4500,
  },
  {
    name: 'Priya Nair',
    utr: '431987651109',
    plan: 'Monthly + PT',
    feeLabel: '₹3,200',
    feeValue: 3200,
  },
  {
    name: 'Devansh Joshi',
    utr: '431987648820',
    plan: 'Annual Club',
    feeLabel: '₹14,999',
    feeValue: 14999,
  },
] as const;

const STORE_ITEMS = [
  { id: 'whey', name: 'Whey Isolate 1kg', category: 'Protein', price: '₹2,799' },
  { id: 'creatine', name: 'Creapure 250g', category: 'Strength', price: '₹1,099' },
  { id: 'straps', name: 'Pro Lifting Straps', category: 'Gear', price: '₹549' },
] as const;

export function DualDeviceShowcase() {
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('overview');
  const [memberTab, setMemberTab] = useState<MemberTab>('pass');
  const [miniView, setMiniView] = useState<AnatomyView>('front');
  const [miniMuscle, setMiniMuscle] = useState<MuscleRegionId>('upper_chest');
  const [approvedUtrs, setApprovedUtrs] = useState<string[]>([]);
  const [remindedNames, setRemindedNames] = useState<string[]>([]);
  const [cartIds, setCartIds] = useState<string[]>(['whey']);

  const selectedMuscleInfo = MUSCLE_REGION_MAP[miniMuscle];

  const approvedTotalInr = UPI_PAYMENTS.filter((row) => approvedUtrs.includes(row.utr)).reduce(
    (sum, row) => sum + row.feeValue,
    0,
  );
  const liveMonthlyRevenueInr = 342000 + approvedTotalInr;

  const handleToggleMiniView = () => {
    const next: AnatomyView = miniView === 'front' ? 'back' : 'front';
    setMiniView(next);
    if (!selectedMuscleInfo.views.includes(next)) {
      setMiniMuscle(next === 'front' ? 'upper_chest' : 'lats');
    }
  };

  const toggleApprove = (utr: string) => {
    setApprovedUtrs((prev) => (prev.includes(utr) ? prev : [...prev, utr]));
  };

  const toggleRemind = (name: string) => {
    setRemindedNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
  };

  const toggleCart = (id: string) => {
    setCartIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative w-full mx-auto max-w-6xl">
        {/* Restrained Lime Studio Backlight */}
        <div
          aria-hidden="true"
          className="fixia-hero-glow pointer-events-none absolute -inset-x-4 -inset-y-6 rounded-3xl blur-2xl opacity-85"
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT 8 COLS — DESKTOP OWNER CONSOLE (SINGLE-ELEVATION ARCHITECTURAL GRID) */}
          <div className="lg:col-span-8 flex flex-col">
            <div className="flex-1 rounded-2xl border border-white/14 bg-[#0D110F]/92 backdrop-blur-xl overflow-hidden flex flex-col shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
              {/* Top Console Bar */}
              <div className="px-4 sm:px-5 py-3 sm:py-0 sm:h-12 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <span className="font-display font-bold text-[#F4F6F4] whitespace-nowrap">
                    IronForge Barbell Club
                  </span>
                  <span className="text-white/25" aria-hidden="true">
                    /
                  </span>
                  <span className="text-[#939D96] whitespace-nowrap">
                    Owner Desk
                  </span>
                </div>

                {/* Segmented Interactive Switcher */}
                <div
                  role="tablist"
                  aria-label="Owner dashboard preview views"
                  className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.08]"
                >
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'renewals', label: 'Renewal Radar' },
                      { id: 'payments', label: 'UPI Queue' },
                    ] as const
                  ).map((tab) => {
                    const active = ownerTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setOwnerTab(tab.id)}
                        className={[
                          'px-2.5 py-1 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 text-center',
                          active
                            ? 'bg-[#82CB15] text-[#080A09] font-semibold'
                            : 'text-[#939D96] hover:text-[#F4F6F4]',
                        ].join(' ')}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3-Column KPI Strip — Architectural Hairline Dividers (No Nested Cards) */}
              <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] text-left">
                <div className="px-3 sm:px-5 py-3.5">
                  <p className="text-[11px] text-[#939D96] truncate">Active Members</p>
                  <div className="mt-1 flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-2">
                    <span className="font-display text-lg sm:text-2xl font-bold text-[#F4F6F4] tabular-nums">
                      248
                    </span>
                    <span className="font-mono text-[11px] text-[#82CB15] tabular-nums">
                      +14.2%
                    </span>
                  </div>
                </div>

                <div className="px-3 sm:px-5 py-3.5">
                  <p className="text-[11px] text-[#939D96] truncate">30-Day Collections</p>
                  <div className="mt-1 flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-2">
                    <span className="font-display text-lg sm:text-2xl font-bold text-[#F4F6F4] tabular-nums">
                      ₹{liveMonthlyRevenueInr.toLocaleString('en-IN')}
                    </span>
                    <span className="font-mono text-[11px] text-[#20D477] whitespace-nowrap">
                      0% fee
                    </span>
                  </div>
                </div>

                <div className="px-3 sm:px-5 py-3.5">
                  <p className="text-[11px] text-[#939D96] truncate">Floor Check-Ins</p>
                  <div className="mt-1 flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-2">
                    <span className="font-display text-lg sm:text-2xl font-bold text-[#F4F6F4] tabular-nums">
                      94
                    </span>
                    <span className="font-mono text-[11px] text-[#939D96]">
                      Today
                    </span>
                  </div>
                </div>
              </div>

              {/* Main Interactive Stage */}
              <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between text-left min-h-[260px]">
                <AnimatePresence mode="wait" initial={false}>
                  {ownerTab === 'overview' && (
                    <motion.div
                      key="overview"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex-1 flex flex-col justify-between gap-5"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#F4F6F4]">
                            Daily UPI &amp; Desk Settlements
                          </p>
                          <p className="text-xs text-[#939D96]">
                            Settled straight to club bank account · Indiranagar Branch
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#82CB15] tabular-nums">
                          7-Day: ₹3,92,000
                        </span>
                      </div>

                      <div className="grid grid-cols-7 gap-3 items-end h-36 pt-2">
                        {WEEKLY_COLLECTION.map((bar, idx) => (
                          <div
                            key={bar.day}
                            className="flex flex-col items-center justify-end gap-1.5 h-full"
                          >
                            <span className="text-[10px] font-mono text-[#939D96] tabular-nums hidden sm:block">
                              {bar.amount}
                            </span>
                            <div className="w-full max-w-[38px] h-24 bg-white/[0.04] flex items-end overflow-hidden">
                              <motion.div
                                initial={{ height: 0 }}
                                animate={{ height: `${bar.pct}%` }}
                                transition={{
                                  duration: 0.35,
                                  delay: idx * 0.025,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className={[
                                  'w-full',
                                  idx === 4 ? 'bg-[#82CB15]' : 'bg-[#82CB15]/55',
                                ].join(' ')}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-[#939D96]">{bar.day}</span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-[#939D96]">
                        <span>96.4% on-time renewal rate · 3 expiring this week</span>
                        <span className="font-mono tabular-nums">Peak window: 18:00–20:30</span>
                      </div>
                    </motion.div>
                  )}

                  {ownerTab === 'renewals' && (
                    <motion.div
                      key="renewals"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex-1 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-baseline justify-between">
                        <div>
                          <p className="text-sm font-semibold text-[#F4F6F4]">
                            7-Day Renewal Radar
                          </p>
                          <p className="text-xs text-[#939D96]">
                            Send pre-filled WhatsApp renewal links with club UPI QR
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#82CB15] tabular-nums">
                          {RENEWALS.length - remindedNames.length} pending
                        </span>
                      </div>

                      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                        {RENEWALS.map((row) => {
                          const sent = remindedNames.includes(row.name);
                          return (
                            <div
                              key={row.name}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F4F6F4] truncate">
                                  {row.name}
                                </p>
                                <p className="text-[11px] text-[#939D96]">
                                  {row.plan} · {row.due}
                                </p>
                              </div>
                              <div className="flex items-center gap-4 shrink-0">
                                <span className="text-xs font-mono text-[#F4F6F4] tabular-nums">
                                  {row.fee}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleRemind(row.name)}
                                  className={[
                                    'px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                    sent
                                      ? 'text-[#20D477] font-mono'
                                      : 'bg-[#82CB15] text-[#080A09] hover:bg-[#93df22]',
                                  ].join(' ')}
                                >
                                  {sent ? 'WhatsApp Sent ✓' : 'Send Reminder'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-xs text-[#939D96]">
                        Click any row above to test 1-tap reminder dispatch.
                      </p>
                    </motion.div>
                  )}

                  {ownerTab === 'payments' && (
                    <motion.div
                      key="payments"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex-1 flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-baseline justify-between">
                        <div>
                          <p className="text-sm font-semibold text-[#F4F6F4]">
                            Direct Bank UPI Verification Queue
                          </p>
                          <p className="text-xs text-[#939D96]">
                            Approving a 12-digit UTR extends expiry &amp; issues a GST/non-GST
                            receipt
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#20D477] tabular-nums">
                          {approvedUtrs.length}/{UPI_PAYMENTS.length} verified
                        </span>
                      </div>

                      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                        {UPI_PAYMENTS.map((row) => {
                          const done = approvedUtrs.includes(row.utr);
                          return (
                            <div
                              key={row.utr}
                              className="py-3 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F4F6F4] truncate">
                                  {row.name} · {row.plan}
                                </p>
                                <p className="text-[11px] font-mono text-[#939D96] tabular-nums">
                                  UTR {row.utr}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleApprove(row.utr)}
                                className={[
                                  'px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums',
                                  done
                                    ? 'text-[#20D477] font-mono'
                                    : 'bg-[#82CB15] text-[#080A09] hover:bg-[#93df22]',
                                ].join(' ')}
                              >
                                {done ? `Approved ${row.feeLabel} ✓` : `Approve ${row.feeLabel}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-xs text-[#939D96]">
                        Approve a UTR above to watch 30-Day Collections update live.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* RIGHT 4 COLS — MOBILE MEMBER COMPANION APP */}
          <div className="lg:col-span-4 flex justify-center">
            <div className="w-full max-w-[340px] lg:max-w-none rounded-2xl border border-white/14 bg-[#0D110F]/92 backdrop-blur-xl overflow-hidden flex flex-col justify-between shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
              {/* Mobile Top Bar */}
              <div className="h-12 px-4 border-b border-white/[0.08] flex items-center justify-between text-xs">
                <span className="font-display font-bold text-[#F4F6F4]">Member App</span>
                <span className="font-mono text-[11px] text-[#82CB15] tabular-nums">
                  IRONFORGE · Aarav S.
                </span>
              </div>

              {/* Mobile Interactive Body */}
              <div className="flex-1 px-4 py-4 text-left flex flex-col justify-between min-h-[320px]">
                <AnimatePresence mode="wait" initial={false}>
                  {memberTab === 'pass' && (
                    <motion.div
                      key="pass"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex-1 flex flex-col justify-between gap-4"
                    >
                      <div className="border-b border-white/[0.08] pb-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] text-[#82CB15] font-mono">
                            Quarterly Pro · 42d remaining
                          </p>
                          <p className="text-base font-display font-bold text-[#F4F6F4] mt-0.5">
                            Digital Club Pass
                          </p>
                          <p className="text-xs text-[#939D96]">1-tap GPS &amp; desk check-in</p>
                        </div>
                        <span className="h-11 w-11 rounded-lg bg-[#82CB15] text-[#080A09] flex items-center justify-center shrink-0">
                          <QrCode className="h-5 w-5" aria-hidden="true" />
                        </span>
                      </div>

                      <div className="grid grid-cols-2 divide-x divide-white/[0.08] border-b border-white/[0.08] pb-4">
                        <div className="pr-3">
                          <p className="text-[11px] text-[#939D96]">Attendance Streak</p>
                          <p className="mt-1 font-display text-lg font-bold text-[#F4F6F4] tabular-nums">
                            12 days
                          </p>
                        </div>
                        <div className="pl-3">
                          <p className="text-[11px] text-[#939D96]">Daily Protein</p>
                          <p className="mt-1 font-display text-lg font-bold text-[#20D477] tabular-nums">
                            128 / 150g
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div>
                          <p className="text-xs font-semibold text-[#F4F6F4]">
                            Today: Upper Body Push
                          </p>
                          <p className="text-[11px] text-[#939D96]">5 exercises · 45 min</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMemberTab('muscles')}
                          className="text-xs font-semibold text-[#82CB15] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Open Muscles →
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {memberTab === 'muscles' && (
                    <motion.div
                      key="muscles"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#F4F6F4]">
                          {selectedMuscleInfo.name}
                        </p>
                        <button
                          type="button"
                          onClick={handleToggleMiniView}
                          className="text-[11px] font-mono font-semibold text-[#82CB15] hover:underline cursor-pointer"
                        >
                          {miniView === 'front' ? 'Flip to Back ↻' : 'Flip to Front ↻'}
                        </button>
                      </div>
                      <div className="py-1">
                        <InteractiveAnatomySvg
                          view={miniView}
                          selectedMuscle={miniMuscle}
                          onSelectMuscle={setMiniMuscle}
                          onToggleView={handleToggleMiniView}
                          compact
                        />
                      </div>
                    </motion.div>
                  )}

                  {memberTab === 'store' && (
                    <motion.div
                      key="store"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex-1 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-baseline justify-between">
                        <p className="text-xs font-bold text-[#F4F6F4]">In-Club Supplement Store</p>
                        <span className="font-mono text-[11px] text-[#82CB15] tabular-nums">
                          {cartIds.length} in bag
                        </span>
                      </div>

                      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                        {STORE_ITEMS.map((item) => {
                          const inCart = cartIds.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              className="py-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F4F6F4] truncate">
                                  {item.name}
                                </p>
                                <p className="text-[11px] font-mono text-[#939D96] tabular-nums">
                                  {item.category} · {item.price}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleCart(item.id)}
                                aria-label={inCart ? `Remove ${item.name}` : `Add ${item.name}`}
                                className={[
                                  'h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0',
                                  inCart
                                    ? 'bg-[#20D477]/20 text-[#20D477]'
                                    : 'bg-[#82CB15] text-[#080A09]',
                                ].join(' ')}
                              >
                                {inCart ? (
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-[#939D96]">
                        Pay via Direct UPI or collect at reception desk.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Mobile Bottom Switcher */}
              <div className="p-3 border-t border-white/[0.08] bg-white/[0.02]">
                <div
                  role="tablist"
                  aria-label="Member app preview tabs"
                  className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/[0.04]"
                >
                  {(
                    [
                      { id: 'pass', label: 'Pass' },
                      { id: 'muscles', label: 'Muscles' },
                      { id: 'store', label: 'Store' },
                    ] as const
                  ).map((dock) => {
                    const active = memberTab === dock.id;
                    return (
                      <button
                        key={dock.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setMemberTab(dock.id)}
                        className={[
                          'py-1.5 rounded-md text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap',
                          active
                            ? 'bg-[#82CB15] text-[#080A09]'
                            : 'text-[#939D96] hover:text-[#F4F6F4]',
                        ].join(' ')}
                      >
                        {dock.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
