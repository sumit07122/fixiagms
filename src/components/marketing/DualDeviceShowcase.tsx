import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  Bell,
  Check,
  CreditCard,
  Dumbbell,
  Flame,
  LayoutDashboard,
  Plus,
  QrCode,
  ShoppingBag,
} from 'lucide-react';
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
];

const RENEWALS = [
  { name: 'Neha Kulkarni', plan: 'Quarterly Pro', due: '2d left', fee: '₹4,500' },
  { name: 'Rohan Deshmukh', plan: 'Monthly Flex', due: '4d left', fee: '₹1,800' },
  { name: 'Kabir Mehta', plan: 'Half-Yearly', due: '6d left', fee: '₹8,400' },
];

const UPI_PAYMENTS = [
  { name: 'Aarav Verma', utr: '431987654321', plan: 'Quarterly Pro', fee: '₹4,500' },
  { name: 'Priya Nair', utr: '431987651109', plan: 'Monthly + PT', fee: '₹3,200' },
  { name: 'Devansh Joshi', utr: '431987648820', plan: 'Annual Club', fee: '₹14,999' },
];

const STORE_ITEMS = [
  { id: 'whey', name: 'Whey Isolate 1kg', category: 'Protein', price: '₹2,799' },
  { id: 'creatine', name: 'Creapure 250g', category: 'Strength', price: '₹1,099' },
  { id: 'straps', name: 'Pro Lifting Straps', category: 'Gear', price: '₹549' },
];

export function DualDeviceShowcase() {
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('overview');
  const [memberTab, setMemberTab] = useState<MemberTab>('pass');
  const [miniView, setMiniView] = useState<AnatomyView>('front');
  const [miniMuscle, setMiniMuscle] = useState<MuscleRegionId>('upper_chest');
  const [approvedUtrs, setApprovedUtrs] = useState<string[]>([]);
  const [remindedNames, setRemindedNames] = useState<string[]>([]);
  const [cartIds, setCartIds] = useState<string[]>(['whey']);

  const selectedMuscleInfo = MUSCLE_REGION_MAP[miniMuscle];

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
    setCartIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative w-full mx-auto max-w-6xl">
        {/* Subtle Lime-Green Ambient Glow Behind Liquid Glass Device Frames */}
        <div
          aria-hidden="true"
          className="fixia-hero-glow pointer-events-none absolute -inset-x-6 -inset-y-8 rounded-[42px] blur-2xl opacity-95"
        />

        {/* Responsive 12-Column Liquid Glass Stage */}
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          {/* LEFT 8 COLS — LIQUID GLASS DESKTOP OWNER DASHBOARD */}
          <div className="lg:col-span-8 flex flex-col">
            <div className="relative flex-1 rounded-[26px] p-[1px] bg-gradient-to-b from-white/25 via-white/10 to-white/[0.04] shadow-[0_36px_90px_-28px_rgba(0,0,0,0.9)]">
              {/* Specular Top Glass Edge Highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
              <div className="h-full rounded-[25px] bg-[#0B100D]/88 backdrop-blur-2xl overflow-hidden flex flex-col">
                {/* Frosted Liquid Glass Top Chrome */}
                <div className="h-12 px-4 sm:px-5 border-b border-white/[0.08] bg-white/[0.03] backdrop-blur-xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-6 w-6 rounded-lg bg-[#82CB15] text-[#080B0A] flex items-center justify-center shrink-0 shadow-sm shadow-[#82CB15]/30">
                      <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold text-[#F5F7F5] whitespace-nowrap truncate">
                      IronForge Club
                    </span>
                    <span className="text-white/20 hidden sm:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="text-xs text-[#9AA39C] whitespace-nowrap hidden sm:inline">
                      Owner Dashboard
                    </span>
                  </div>

                  {/* Interactive Liquid Glass Segmented Switcher */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/[0.08] backdrop-blur-md">
                    {(
                      [
                        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                        { id: 'renewals', label: 'Renewals', icon: Bell },
                        { id: 'payments', label: 'UPI Queue', icon: CreditCard },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = ownerTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setOwnerTab(tab.id)}
                          className={[
                            'px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap',
                            active
                              ? 'bg-[#82CB15] text-[#080B0A]'
                              : 'text-[#9AA39C] hover:text-[#F5F7F5]',
                          ].join(' ')}
                        >
                          <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="hidden sm:inline">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Owner Workspace Body */}
                <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-5 text-left">
                  {/* Top KPI Row — Crisp Hairline Grid */}
                  <div className="grid grid-cols-3 gap-3 sm:gap-4">
                    <div className="rounded-2xl border border-white/[0.07] bg-[#131916] p-3.5 sm:p-4">
                      <p className="text-[11px] text-[#9AA39C]">Active Members</p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-1">
                        <span className="text-xl sm:text-2xl font-bold font-display text-[#F5F7F5] tabular-nums">
                          248
                        </span>
                        <span className="text-[11px] font-semibold text-[#82CB15] inline-flex items-center tabular-nums">
                          +14%
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.07] bg-[#131916] p-3.5 sm:p-4">
                      <p className="text-[11px] text-[#9AA39C]">Monthly Revenue</p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-1">
                        <span className="text-xl sm:text-2xl font-bold font-display text-[#F5F7F5] tabular-nums">
                          ₹3.42L
                        </span>
                        <span className="text-[11px] font-semibold text-[#20D477] whitespace-nowrap">
                          0% cut
                        </span>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/[0.07] bg-[#131916] p-3.5 sm:p-4">
                      <p className="text-[11px] text-[#9AA39C]">Checked In</p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-1">
                        <span className="text-xl sm:text-2xl font-bold font-display text-[#F5F7F5] tabular-nums">
                          94
                        </span>
                        <span className="text-[11px] text-[#9AA39C] hidden sm:inline">Today</span>
                      </div>
                    </div>
                  </div>

                  {/* Animated Tab Canvas */}
                  <div className="flex-1 rounded-2xl border border-white/[0.07] bg-[#131916] p-4 sm:p-5 flex flex-col justify-between min-h-[250px]">
                    <AnimatePresence mode="wait" initial={false}>
                      {ownerTab === 'overview' && (
                        <motion.div
                          key="overview"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18 }}
                          className="flex-1 flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#F5F7F5]">
                                7-Day Fee Collections
                              </p>
                              <p className="text-xs text-[#9AA39C]">
                                Direct bank UPI + front-desk settlements
                              </p>
                            </div>
                            <span className="text-sm font-mono font-bold text-[#82CB15] tabular-nums">
                              ₹3,92,000
                            </span>
                          </div>

                          <div className="grid grid-cols-7 gap-2.5 items-end h-36 pt-2">
                            {WEEKLY_COLLECTION.map((bar, idx) => (
                              <div
                                key={bar.day}
                                className="flex flex-col items-center justify-end gap-1.5 h-full"
                              >
                                <span className="text-[10px] font-mono text-[#9AA39C] tabular-nums hidden sm:block">
                                  {bar.amount}
                                </span>
                                <div className="w-full max-w-[40px] h-24 rounded-lg bg-white/[0.04] p-0.5 flex items-end overflow-hidden">
                                  <motion.div
                                    initial={{ height: 0 }}
                                    animate={{ height: `${bar.pct}%` }}
                                    transition={{
                                      duration: 0.45,
                                      delay: idx * 0.03,
                                      ease: [0.16, 1, 0.3, 1],
                                    }}
                                    className={[
                                      'w-full rounded-md',
                                      idx === 4
                                        ? 'bg-[#82CB15]'
                                        : 'bg-gradient-to-t from-[#82CB15]/55 to-[#20D477]/75',
                                    ].join(' ')}
                                  />
                                </div>
                                <span className="text-[10px] text-[#9AA39C]">{bar.day}</span>
                              </div>
                            ))}
                          </div>

                          <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9AA39C]">
                            <span className="inline-flex items-center gap-1.5 text-[#F5F7F5]">
                              <Activity className="h-3.5 w-3.5 text-[#82CB15]" aria-hidden="true" />
                              96.4% on-time renewal rate
                            </span>
                            <span>Peak hours: 6:00 – 8:30 PM</span>
                          </div>
                        </motion.div>
                      )}

                      {ownerTab === 'renewals' && (
                        <motion.div
                          key="renewals"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18 }}
                          className="space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-semibold text-[#F5F7F5]">Renewal Radar</p>
                              <p className="text-xs text-[#9AA39C]">
                                Expiring in the next 7 days — 1-tap WhatsApp alert
                              </p>
                            </div>
                            <span className="text-xs font-semibold text-[#82CB15] tabular-nums">
                              3 due
                            </span>
                          </div>

                          <div className="space-y-2">
                            {RENEWALS.map((row) => {
                              const sent = remindedNames.includes(row.name);
                              return (
                                <div
                                  key={row.name}
                                  className="rounded-xl border border-white/[0.06] bg-[#0B0F0D] px-3.5 py-2.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#F5F7F5] truncate">
                                      {row.name}
                                    </p>
                                    <p className="text-[11px] text-[#9AA39C]">
                                      {row.plan} · {row.due}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="text-xs font-mono text-[#F5F7F5] tabular-nums">
                                      {row.fee}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleRemind(row.name)}
                                      className={[
                                        'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                        sent
                                          ? 'bg-[#20D477]/15 text-[#20D477]'
                                          : 'bg-[#82CB15] text-[#080B0A] hover:bg-[#93df22]',
                                      ].join(' ')}
                                    >
                                      {sent ? 'Sent' : 'Remind'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}

                      {ownerTab === 'payments' && (
                        <motion.div
                          key="payments"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18 }}
                          className="space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm font-semibold text-[#F5F7F5]">
                                Direct Bank UPI Queue
                              </p>
                              <p className="text-xs text-[#9AA39C]">
                                Verify 12-digit UTR to extend membership instantly
                              </p>
                            </div>
                            <span className="text-xs font-mono text-[#20D477]">0% Fee</span>
                          </div>

                          <div className="space-y-2">
                            {UPI_PAYMENTS.map((row) => {
                              const done = approvedUtrs.includes(row.utr);
                              return (
                                <div
                                  key={row.utr}
                                  className="rounded-xl border border-white/[0.06] bg-[#0B0F0D] px-3.5 py-2.5 flex items-center justify-between gap-3"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#F5F7F5] truncate">
                                      {row.name} · {row.plan}
                                    </p>
                                    <p className="text-[11px] font-mono text-[#9AA39C] tabular-nums">
                                      UTR {row.utr}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => toggleApprove(row.utr)}
                                    className={[
                                      'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0',
                                      done
                                        ? 'bg-[#20D477]/15 text-[#20D477]'
                                        : 'bg-[#82CB15] text-[#080B0A] hover:bg-[#93df22]',
                                    ].join(' ')}
                                  >
                                    {done ? 'Approved' : `Approve ${row.fee}`}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 4 COLS — LIQUID GLASS MOBILE MEMBER APP */}
          <div className="lg:col-span-4 flex justify-center">
            <div className="relative w-full max-w-[330px] lg:max-w-none rounded-[32px] p-[1px] bg-gradient-to-b from-white/28 via-white/12 to-white/[0.04] shadow-[0_36px_90px_-24px_rgba(0,0,0,0.92)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
              />
              <div className="h-full rounded-[31px] bg-[#0B100D]/88 backdrop-blur-2xl overflow-hidden flex flex-col justify-between">
                {/* Mobile Top Status */}
                <div className="px-5 pt-3.5 pb-2.5 flex items-center justify-between text-[11px] text-[#9AA39C] bg-white/[0.03] border-b border-white/[0.07]">
                  <span className="font-semibold text-[#F5F7F5]">Member App</span>
                  <span className="h-3.5 w-14 rounded-full bg-black border border-white/10" />
                  <span className="font-mono text-[10px] text-[#82CB15]">Aarav S.</span>
                </div>

                {/* Mobile Interactive Canvas */}
                <div className="flex-1 px-4 py-4 text-left flex flex-col justify-between min-h-[340px]">
                  <AnimatePresence mode="wait" initial={false}>
                    {memberTab === 'pass' && (
                      <motion.div
                        key="pass"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-3.5"
                      >
                        <div className="rounded-2xl border border-[#82CB15]/30 bg-gradient-to-br from-[#172213] via-[#111714] to-[#0B0F0D] p-4 space-y-4">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#9AA39C]">Quarterly Pro</span>
                            <span className="font-semibold text-[#82CB15]">Active · 42d left</span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-[#F5F7F5]">Digital Pass</p>
                              <p className="text-[11px] text-[#9AA39C]">1-tap reception check-in</p>
                            </div>
                            <span className="h-11 w-11 rounded-xl bg-[#82CB15] text-[#080B0A] flex items-center justify-center shrink-0">
                              <QrCode className="h-5 w-5" aria-hidden="true" />
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-xl border border-white/[0.07] bg-[#131916] p-3">
                            <p className="text-[10px] text-[#9AA39C]">Streak</p>
                            <p className="mt-1 text-sm font-bold text-[#F5F7F5] inline-flex items-center gap-1 tabular-nums">
                              <Flame className="h-3.5 w-3.5 text-[#82CB15]" aria-hidden="true" />
                              12 days
                            </p>
                          </div>
                          <div className="rounded-xl border border-white/[0.07] bg-[#131916] p-3">
                            <p className="text-[10px] text-[#9AA39C]">Daily Protein</p>
                            <p className="mt-1 text-sm font-bold text-[#20D477] tabular-nums">
                              128 / 150g
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/[0.07] bg-[#131916] p-3.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[#F5F7F5]">Upper Body Push</p>
                            <p className="text-[11px] text-[#9AA39C]">5 exercises · 45 min</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMemberTab('muscles')}
                            className="text-xs font-semibold text-[#82CB15] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Muscles →
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {memberTab === 'muscles' && (
                      <motion.div
                        key="muscles"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-[#F5F7F5]">
                            {selectedMuscleInfo.name}
                          </p>
                          <button
                            type="button"
                            onClick={handleToggleMiniView}
                            className="text-[10px] font-semibold text-[#82CB15] hover:underline cursor-pointer"
                          >
                            {miniView === 'front' ? 'Turn to Back ↻' : 'Turn to Front ↻'}
                          </button>
                        </div>
                        <div className="rounded-2xl border border-white/[0.07] bg-[#111614] px-2 py-2">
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
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-[#F5F7F5]">Club Store</p>
                          <span className="text-[11px] font-semibold text-[#82CB15] tabular-nums">
                            {cartIds.length} in cart
                          </span>
                        </div>

                        <div className="space-y-2">
                          {STORE_ITEMS.map((item) => {
                            const inCart = cartIds.includes(item.id);
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-white/[0.07] bg-[#131916] px-3 py-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#F5F7F5] truncate">
                                    {item.name}
                                  </p>
                                  <p className="text-[10px] text-[#9AA39C]">
                                    {item.category} · {item.price}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleCart(item.id)}
                                  aria-label={inCart ? `Remove ${item.name}` : `Add ${item.name}`}
                                  className={[
                                    'h-7 w-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0',
                                    inCart
                                      ? 'bg-[#20D477]/20 text-[#20D477]'
                                      : 'bg-[#82CB15] text-[#080B0A]',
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
                        <p className="text-[11px] text-[#9AA39C] pt-1">
                          Direct UPI or pay at reception desk
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Mobile Glass Dock */}
                <div className="p-3 pt-0">
                  <div className="rounded-2xl border border-white/[0.1] bg-[#151B18]/90 backdrop-blur-md p-1 grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'pass', label: 'Pass', icon: QrCode },
                        { id: 'muscles', label: 'Muscles', icon: Dumbbell },
                        { id: 'store', label: 'Store', icon: ShoppingBag },
                      ] as const
                    ).map((dock) => {
                      const Icon = dock.icon;
                      const active = memberTab === dock.id;
                      return (
                        <button
                          key={dock.id}
                          type="button"
                          onClick={() => setMemberTab(dock.id)}
                          className={[
                            'py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors duration-150 cursor-pointer',
                            active
                              ? 'bg-[#82CB15] text-[#080B0A]'
                              : 'text-[#9AA39C] hover:text-[#F5F7F5]',
                          ].join(' ')}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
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
      </div>
    </MotionConfig>
  );
}
