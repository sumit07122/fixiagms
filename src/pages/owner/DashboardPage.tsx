import { useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  IndianRupee,
  Layers,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Member, Payment } from '../../types/schema';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FilterBar,
  GlassCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  QuickActionGrid,
  SolidPanel,
  StatusBadge,
  type QuickActionItem,
} from '../../components/ui/LiquidGlass';
import {
  AnimatedAreaChart,
  AnimatedBarChart,
  AnimatedDonutChart,
  ChartPanel,
  MiniSparkline,
} from '../../components/ui/AnimatedCharts';
import { useToast } from '../../components/ui/ToastProvider';
import { Member360Drawer } from '../../components/owner/Member360Drawer';
import { RenewMembershipModal } from '../../components/owner/RenewMembershipModal';
import { EditMemberModal } from '../../components/owner/EditMemberModal';
import { PrintableInvoiceModal } from '../../components/owner/PrintableInvoiceModal';
import {
  buildGymPulse,
  buildMemberStatusMix,
  buildPaymentMethodMix,
  buildRenewalRadar,
  buildRevenueTrendSeries,
} from '../../utils/dashboardAnalytics';
import { computeChurnRiskMembers, formatGpsVerificationBadge } from '../../utils/gstReports';
import {
  computeMemberValidity,
  extractTimestampDate,
  getAttendanceDate,
} from '../../utils/gymOperations';
import {
  DEFAULT_WHATSAPP_TEMPLATES_EN,
  DEFAULT_WHATSAPP_TEMPLATES_HINGLISH,
  formatCurrency,
} from '../../utils/tenant';
import { buildWhatsAppUrl, renderWhatsAppMessage } from '../../utils/billing';
import {
  buildChurnRiskWinBackList,
  buildWinBackOfferMessage,
  type WinBackOfferType,
} from '../../utils/storeNutrition';
import {
  computeTodayDayBook,
  filterQuickDeskMembers,
} from '../../utils/ownerDeskHelpers';

type WidgetKey =
  | 'gym_pulse'
  | 'renewal_radar'
  | 'revenue_trend'
  | 'payment_mix'
  | 'quick_actions'
  | 'plans_snapshot';

const DEFAULT_WIDGETS: Record<WidgetKey, boolean> = {
  quick_actions: true,
  gym_pulse: true,
  renewal_radar: true,
  revenue_trend: true,
  payment_mix: true,
  plans_snapshot: true,
};

const WIDGET_LABELS: Array<{ key: WidgetKey; label: string; desc: string }> = [
  { key: 'quick_actions', label: 'Smart Quick Actions', desc: 'One-tap enrollment, check-in & payment collection' },
  { key: 'gym_pulse', label: 'Gym Pulse', desc: 'Today’s check-ins, live occupancy & peak-hour chart' },
  { key: 'renewal_radar', label: 'Renewal Radar', desc: 'Expiring Today, ≤3d, ≤7d & Overdue follow-ups' },
  { key: 'revenue_trend', label: 'Revenue Analytics', desc: '7D / 30D / 90D live collections trend' },
  { key: 'payment_mix', label: 'Payment & Member Mix', desc: 'UPI/Cash/Card share and membership health' },
  { key: 'plans_snapshot', label: 'Active Plans & Pipeline', desc: 'Top plans and lead conversion snapshot' },
];

type RadarTab = 'today' | 'within_3_days' | 'within_7_days' | 'overdue';

export function DashboardPage() {
  const { firebaseUser, tenant, role, realRole } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const {
    plans,
    members,
    payments,
    attendance,
    leads,
    storeItems,
    storeOrders,
    loading,
    updateMember,
    freezeMember,
    renewMember,
    recordCheckIn,
    markReminderSent,
    seedOwnerDemoData,
  } = useOutletContext<OwnerOutletContext>();

  const currency = tenant?.currency ?? 'INR';
  const isReceptionist = (role ?? realRole) === 'receptionist';
  const storageKey = `fixia_owner_widgets_${firebaseUser?.uid || 'preview'}`;

  const [widgets, setWidgets] = useState<Record<WidgetKey, boolean>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        return { ...DEFAULT_WIDGETS, ...(JSON.parse(raw) as Partial<Record<WidgetKey, boolean>>) };
      }
    } catch {
      // ignore storage failure
    }
    return DEFAULT_WIDGETS;
  });

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [revenueRange, setRevenueRange] = useState<7 | 30 | 90>(30);
  const [radarTab, setRadarTab] = useState<RadarTab>('within_7_days');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<Member | null>(null);
  const [editTarget, setEditTarget] = useState<Member | null>(null);
  const [freezeTarget, setFreezeTarget] = useState<Member | null>(null);
  const [freezeDays, setFreezeDays] = useState(7);
  const [freezeReason, setFreezeReason] = useState('Vacation / travel hold');
  const [freezing, setFreezing] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [batchWhatsAppOpen, setBatchWhatsAppOpen] = useState(false);
  const [batchQueueIdx, setBatchQueueIdx] = useState(0);
  const [batchTemplateMode, setBatchTemplateMode] = useState<'reminder_7d' | 'due_today' | 'overdue'>(
    'reminder_7d',
  );
  const [deskQuery, setDeskQuery] = useState('');
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const toggleWidget = (key: WidgetKey) => {
    setWidgets((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const selectedMember = useMemo(
    () => (selectedMemberId ? members.find((m) => m.id === selectedMemberId) ?? null : null),
    [members, selectedMemberId],
  );

  const [winBackOffer, setWinBackOffer] = useState<WinBackOfferType>('free_freeze');
  const [reminderKind, setReminderKind] = useState<'renewal7d' | 'renewal3d' | 'expired' | 'inactiveNudge'>('renewal7d');

  const gymPulse = useMemo(() => buildGymPulse(attendance), [attendance]);
  const renewalRadar = useMemo(() => buildRenewalRadar(members), [members]);
  const churnRisks = useMemo(() => computeChurnRiskMembers(members, attendance), [members, attendance]);
  const churnWinBackList = useMemo(
    () => buildChurnRiskWinBackList(members, attendance, new Date()),
    [members, attendance],
  );
  const revenueTrend = useMemo(
    () => buildRevenueTrendSeries(payments, revenueRange),
    [payments, revenueRange],
  );
  const paymentMix = useMemo(() => buildPaymentMethodMix(payments), [payments]);
  const memberMix = useMemo(() => buildMemberStatusMix(members), [members]);
  const todayDayBook = useMemo(
    () => computeTodayDayBook(payments, attendance),
    [payments, attendance],
  );
  const quickDeskMatches = useMemo(
    () => filterQuickDeskMembers(members, deskQuery, new Date(), 4),
    [members, deskQuery],
  );
  const checkedInMemberIdsToday = useMemo(() => {
    const set = new Set<string>();
    for (const a of attendance) {
      const dt = getAttendanceDate(a);
      const entryIso =
        a.dateIso ||
        (dt
          ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
          : null);
      if (entryIso === todayDayBook.dateIso && a.status !== 'checked_out') {
        set.add(a.memberId);
      }
    }
    return set;
  }, [attendance, todayDayBook.dateIso]);

  const kpis = useMemo(() => {
    const now = new Date();
    let activeCount = 0;
    let expiringCount = 0;
    for (const m of members) {
      const v = computeMemberValidity(m.expiryDate, m.status, now);
      if (v.category === 'active' || v.category === 'expiring') activeCount += 1;
      if (v.category === 'expiring') expiringCount += 1;
    }

    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const monthlyRevenue = payments
      .filter((p) => {
        if (p.status !== 'paid') return false;
        const dt = extractTimestampDate(p.paidAt ?? p.createdAt);
        return dt ? dt.getTime() >= thisMonthStart : false;
      })
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const monthlyStoreRevenue = storeOrders
      .filter((o) => {
        if (o.paymentStatus !== 'paid') return false;
        const dt = extractTimestampDate(o.verifiedAt ?? o.createdAt);
        return dt ? dt.getTime() >= thisMonthStart : false;
      })
      .reduce((sum, o) => sum + (Number(o.subtotalInr) || 0), 0);

    const pendingUpiCount = payments.filter((p) => p.status === 'pending_verification').length;
    const pendingStoreOrders = storeOrders.filter(
      (o) => o.fulfillmentStatus === 'placed' || o.fulfillmentStatus === 'ready_for_pickup',
    ).length;
    const lowStockStoreItems = storeItems.filter(
      (it) => it.isActive && it.stockQty <= (it.lowStockThreshold ?? 4),
    ).length;
    const totalPaidVolume = payments
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      activeCount,
      expiringCount,
      monthlyRevenue,
      monthlyStoreRevenue,
      pendingUpiCount,
      pendingStoreOrders,
      lowStockStoreItems,
      totalPaidVolume,
    };
  }, [members, payments, storeOrders, storeItems]);

  const reminderQueue = useMemo(() => {
    const basePack =
      tenant?.whatsappLanguage === 'hinglish'
        ? DEFAULT_WHATSAPP_TEMPLATES_HINGLISH
        : DEFAULT_WHATSAPP_TEMPLATES_EN;
    const mergedTemplates = { ...basePack, ...(tenant?.whatsappTemplates ?? {}) };
    const templateText =
      mergedTemplates[reminderKind] ||
      tenant?.whatsappTemplate ||
      DEFAULT_WHATSAPP_TEMPLATES_EN.renewal7d;

    const candidates: Member[] =
      reminderKind === 'expired'
        ? renewalRadar.overdue.map((x) => x.member)
        : reminderKind === 'inactiveNudge'
          ? churnRisks.map((c) => c.member)
          : reminderKind === 'renewal3d'
            ? [...renewalRadar.expiringToday, ...renewalRadar.within3Days].map((x) => x.member)
            : [
                ...renewalRadar.expiringToday,
                ...renewalRadar.within3Days,
                ...renewalRadar.within7Days,
              ].map((x) => x.member);

    return candidates
      .filter((m) => Boolean(m.phone && m.phone.trim()))
      .map((m) => {
        const message = renderWhatsAppMessage(templateText, {
          name: m.name,
          plan: m.planName || 'Membership',
          gym: tenant?.name || 'our gym',
          expiry: m.expiryDate || 'soon',
        });
        return {
          member: m,
          message,
          waUrl: buildWhatsAppUrl(m.phone, message),
          sentToday: Boolean(m.lastReminderSentAt?.startsWith(todayDayBook.dateIso)),
        };
      })
      .filter((item) => Boolean(item.waUrl));
  }, [tenant, reminderKind, renewalRadar, churnRisks, todayDayBook.dateIso]);

  const nextUnsentReminder = reminderQueue.find((r) => !r.sentToday) ?? reminderQueue[0] ?? null;

  const pendingInboxItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      count: number;
      detail: string;
      tone: 'amber' | 'rose' | 'lime';
      to: string;
    }> = [];
    if (!isReceptionist && kpis.pendingUpiCount > 0) {
      items.push({
        id: 'pending-upi',
        label: 'Membership UTRs',
        count: kpis.pendingUpiCount,
        detail: 'Verify 12-digit UPI proofs',
        tone: 'amber',
        to: '/owner/payments',
      });
    }
    if (kpis.pendingStoreOrders > 0) {
      items.push({
        id: 'store-orders',
        label: 'Store Pickup Orders',
        count: kpis.pendingStoreOrders,
        detail: 'Approve UPI or hand over at desk',
        tone: 'lime',
        to: '/owner/store?tab=orders',
      });
    }
    if (renewalRadar.expiringToday.length > 0) {
      items.push({
        id: 'expiring-today',
        label: 'Expiring Today',
        count: renewalRadar.expiringToday.length,
        detail: 'Send WhatsApp renewal nudge',
        tone: 'rose',
        to: '/owner/members?filter=expiring',
      });
    }
    if (kpis.lowStockStoreItems > 0) {
      items.push({
        id: 'low-stock',
        label: 'Low Store Stock',
        count: kpis.lowStockStoreItems,
        detail: 'Supplements or gear running low',
        tone: 'amber',
        to: '/owner/store',
      });
    }
    const openLeads = leads.filter((l) => l.status !== 'Converted').length;
    if (openLeads > 0) {
      items.push({
        id: 'open-leads',
        label: 'Open Walk-In Leads',
        count: openLeads,
        detail: 'Schedule trials & convert',
        tone: 'lime',
        to: '/owner/leads',
      });
    }
    return items;
  }, [isReceptionist, kpis, renewalRadar.expiringToday.length, leads]);

  const quickActions = useMemo<QuickActionItem[]>(() => {
    const list: QuickActionItem[] = [
      {
        id: 'add-member',
        label: 'Add Member',
        hint: 'Enroll & log fee',
        icon: UserPlus,
        accent: true,
        onClick: () => navigate('/owner/members?action=add'),
      },
      {
        id: 'front-desk-checkin',
        label: 'Front-Desk Check-In',
        hint: `${gymPulse.todayCheckIns} visits today`,
        icon: CalendarCheck2,
        onClick: () => navigate('/owner/attendance'),
      },
      {
        id: 'gym-store',
        label: 'Gym Store & Orders',
        hint:
          kpis.pendingStoreOrders > 0
            ? `${kpis.pendingStoreOrders} pickup orders open`
            : `${storeItems.length} store items`,
        icon: ShoppingBag,
        onClick: () => navigate('/owner/store'),
      },
    ];
    if (!isReceptionist) {
      list.push({
        id: 'collect-payment',
        label: 'Collect Payment',
        hint: kpis.pendingUpiCount > 0 ? `${kpis.pendingUpiCount} UPI pending` : 'Cash, UPI or Card',
        icon: CreditCard,
        onClick: () => navigate('/owner/payments?action=add'),
      });
    }
    list.push(
      {
        id: 'create-plan',
        label: 'Membership Plans',
        hint: `${plans.filter((p) => p.isActive).length} active tiers`,
        icon: Layers,
        onClick: () => navigate('/owner/plans?action=add'),
      },
      {
        id: 'leads-crm',
        label: 'Add Walk-In Lead',
        hint: `${leads.filter((l) => l.status !== 'Converted').length} open leads`,
        icon: Users,
        onClick: () => navigate('/owner/leads?action=add'),
      },
    );
    return list;
  }, [
    navigate,
    gymPulse.todayCheckIns,
    isReceptionist,
    kpis.pendingUpiCount,
    kpis.pendingStoreOrders,
    storeItems.length,
    plans,
    leads,
  ]);

  const radarItems = useMemo(() => {
    if (radarTab === 'today') return renewalRadar.expiringToday;
    if (radarTab === 'within_3_days') return renewalRadar.within3Days;
    if (radarTab === 'within_7_days') return renewalRadar.within7Days;
    return renewalRadar.overdue;
  }, [radarTab, renewalRadar]);

  const handleFreezeConfirm = async () => {
    if (!freezeTarget) return;
    setFreezing(true);
    try {
      await freezeMember(freezeTarget.id, freezeDays, freezeReason);
      toast.success(`Paused ${freezeTarget.name} for ${freezeDays} days.`);
      setFreezeTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to freeze membership.');
    } finally {
      setFreezing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Command Center" subtitle="Loading live gym operations..." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  const checkInSpark = gymPulse.sevenDayCheckIns.map((d) => d.value);
  const revSpark = buildRevenueTrendSeries(payments, 7).map((d) => d.value);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Today's Front Desk"
        title={tenant?.name || 'Gym Operations Dashboard'}
        subtitle="Fast member check-in, today's Cash/UPI/Card day-book, and expiring renewal follow-ups."
        actions={
          <>
            <ActionButton
              variant="glass"
              size="sm"
              icon={SlidersHorizontal}
              onClick={() => setCustomizeOpen(true)}
            >
              Customize Widgets
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              icon={UserPlus}
              onClick={() => navigate('/owner/members?action=add')}
            >
              Add Member
            </ActionButton>
          </>
        }
      />

      {/* Quick Data Entry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => navigate('/owner/members?action=add')}
          className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:border-[#82CB15]/50 cursor-pointer"
        >
          <span className="h-8 w-8 rounded-xl bg-[#82CB15] text-[#0A0C10] inline-flex items-center justify-center shrink-0">
            <UserPlus className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Enroll Member</p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">New walk-in signup</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => navigate('/owner/attendance')}
          className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:border-[#82CB15]/50 cursor-pointer"
        >
          <span className="h-8 w-8 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center justify-center shrink-0">
            <CalendarCheck2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">QR / Desk Check-In</p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">Scan pass or mark floor</p>
          </div>
        </button>
        {!isReceptionist && (
          <button
            type="button"
            onClick={() => navigate('/owner/payments?action=add')}
            className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:border-[#82CB15]/50 cursor-pointer"
          >
            <span className="h-8 w-8 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center justify-center shrink-0">
              <CreditCard className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">Collect Fee / UPI</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">Log cash, card or UTR</p>
            </div>
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate(isReceptionist ? '/owner/leads?action=add' : '/owner/finance')}
          className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:border-[#82CB15]/50 cursor-pointer"
        >
          <span className="h-8 w-8 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">
              {isReceptionist ? 'Add Walk-In Lead' : 'Log Expense / P&L'}
            </p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate">
              {isReceptionist ? 'Capture trial inquiry' : 'Track rent & club bills'}
            </p>
          </div>
        </button>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Active Members"
          value={kpis.activeCount}
          hint={`${members.length} total registered`}
          delta={churnRisks.length > 0 ? `${churnRisks.length} at-risk` : 'Healthy'}
          deltaTone={churnRisks.length > 0 ? 'amber' : 'green'}
          icon={Users}
          accent
          onClick={() => navigate('/owner/members')}
        />
        {!isReceptionist ? (
          <MetricCard
            label="Revenue This Month"
            value={formatCurrency(kpis.monthlyRevenue + kpis.monthlyStoreRevenue, currency)}
            hint={
              kpis.monthlyStoreRevenue > 0
                ? `Includes ${formatCurrency(kpis.monthlyStoreRevenue, currency)} store sales`
                : kpis.pendingUpiCount > 0
                  ? `${kpis.pendingUpiCount} UPI awaiting verification`
                  : 'Paid collections'
            }
            delta={kpis.pendingUpiCount > 0 ? 'Review UPI' : 'Live'}
            deltaTone={kpis.pendingUpiCount > 0 ? 'amber' : 'lime'}
            icon={IndianRupee}
            sparkline={<MiniSparkline values={revSpark} color="#82CB15" />}
            onClick={() => navigate('/owner/payments')}
          />
        ) : (
          <MetricCard
            label="Open Store Pickups"
            value={kpis.pendingStoreOrders}
            hint={`${storeItems.length} products in club catalog`}
            icon={ShoppingBag}
            onClick={() => navigate('/owner/store?tab=orders')}
          />
        )}
        <MetricCard
          label="Today’s Check-Ins"
          value={gymPulse.todayCheckIns}
          hint={
            gymPulse.hasReliableOccupancy
              ? `${gymPulse.reliableOccupancyCount} active on floor`
              : gymPulse.peakHourLabel
                ? `Peak hour ${gymPulse.peakHourLabel}`
                : 'Front-desk & digital pass'
          }
          icon={CalendarCheck2}
          sparkline={<MiniSparkline values={checkInSpark} color="#20D477" />}
          onClick={() => navigate('/owner/attendance')}
        />
        <MetricCard
          label="Renewal Radar"
          value={renewalRadar.totalUrgent}
          hint={`${renewalRadar.expiringToday.length} today · ${renewalRadar.overdue.length} overdue`}
          delta={renewalRadar.overdue.length > 0 ? `${renewalRadar.overdue.length} overdue` : 'On track'}
          deltaTone={renewalRadar.overdue.length > 0 ? 'rose' : 'green'}
          icon={AlertTriangle}
          onClick={() => navigate('/owner/members?filter=expiring')}
        />
      </div>

      {/* Front-Desk Quick Check-In & Today's Day-Book */}
      <section
        aria-label="Front-Desk Quick Check-In and Today's Day-Book"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4"
      >
        <SolidPanel className="xl:col-span-7 p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                Front-Desk Quick Check-In
              </h2>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Search any member by name or phone to mark attendance or renew in one tap
              </p>
            </div>
            <Link
              to="/owner/attendance"
              className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 hover:underline"
            >
              Full Attendance <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="relative">
            <Search
              className="h-4 w-4 text-[#525E56] dark:text-[#9AA39C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={deskQuery}
              onChange={(e) => setDeskQuery(e.target.value)}
              data-testid="quick-desk-search"
              placeholder="Search member name or phone to Check In / Renew..."
              className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-[#0A0C10] dark:text-[#F5F7F5] placeholder:text-[#525E56]/80 dark:placeholder:text-[#9AA39C]/80 focus:outline-none focus:border-[#82CB15]"
            />
          </div>

          {members.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/15 dark:border-white/15 p-5 text-center space-y-2.5">
              <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                No members enrolled yet
              </p>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Enroll your first walk-in member or load a 10-record starter demo pack to explore the desk.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <ActionButton
                  variant="primary"
                  size="sm"
                  icon={UserPlus}
                  onClick={() => navigate('/owner/members?action=add')}
                >
                  Add First Member
                </ActionButton>
              </div>
            </div>
          ) : quickDeskMatches.length === 0 ? (
            <div className="rounded-xl border border-black/8 dark:border-white/8 p-4 text-center text-xs text-[#525E56] dark:text-[#9AA39C]">
              No member matched &ldquo;{deskQuery}&rdquo;.{' '}
              <button
                type="button"
                onClick={() => navigate('/owner/members?action=add')}
                className="font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline cursor-pointer"
              >
                Enroll new member?
              </button>
            </div>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/6 rounded-xl border border-black/8 dark:border-white/8 overflow-hidden">
              {quickDeskMatches.map(({ member, validity }) => {
                const isOnFloor = checkedInMemberIdsToday.has(member.id);
                const needsRenewal =
                  validity.category === 'expired' || validity.category === 'expiring';
                const badgeTone =
                  validity.category === 'expired'
                    ? 'rose'
                    : validity.category === 'expiring'
                      ? 'amber'
                      : validity.category === 'paused'
                        ? 'neutral'
                        : 'green';
                const badgeLabel =
                  validity.category === 'expired'
                    ? 'Expired'
                    : validity.category === 'expiring'
                      ? `${validity.daysRemaining}d left`
                      : validity.category === 'paused'
                        ? 'Paused'
                        : 'Active';
                const waUrl = member.phone
                  ? buildWhatsAppUrl(
                      member.phone,
                      renderWhatsAppMessage(
                        tenant?.whatsappTemplate ||
                          'Hi {name}, your {plan} at {gym} expires on {expiry}. Renew now to stay active.',
                        {
                          name: member.name,
                          plan: member.planName || 'Membership',
                          gym: tenant?.name || 'our gym',
                          expiry: member.expiryDate,
                        },
                      ),
                    )
                  : null;

                return (
                  <div
                    key={member.id}
                    className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 bg-black/[0.015] dark:bg-white/[0.015] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(member.id)}
                      className="min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                          {member.name}
                        </span>
                        <StatusBadge label={badgeLabel} tone={badgeTone} />
                      </div>
                      <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5">
                        {member.phone || member.email || 'No contact'} · {member.planName || 'Plan'}
                      </p>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void markReminderSent(member.id)}
                          aria-label={`Message ${member.name} on WhatsApp`}
                          className="h-8 w-8 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 inline-flex items-center justify-center"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {needsRenewal && (
                        <ActionButton
                          variant="glass"
                          size="sm"
                          icon={RefreshCw}
                          onClick={() => setRenewTarget(member)}
                        >
                          Renew
                        </ActionButton>
                      )}
                      {isOnFloor ? (
                        <span className="h-8 px-2.5 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#C6FF3D] text-xs font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          On Floor
                        </span>
                      ) : (
                        <ActionButton
                          variant="primary"
                          size="sm"
                          icon={CalendarCheck2}
                          disabled={checkingInId === member.id}
                          data-testid={`quick-checkin-${member.id}`}
                          onClick={async () => {
                            setCheckingInId(member.id);
                            try {
                              await recordCheckIn(member, 'Manual');
                              toast.success(`Checked in ${member.name} at front desk.`);
                            } catch (err) {
                              toast.error(
                                err instanceof Error ? err.message : 'Unable to record check-in.',
                              );
                            } finally {
                              setCheckingInId(null);
                            }
                          }}
                        >
                          {checkingInId === member.id ? 'Checking In...' : 'Check In'}
                        </ActionButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SolidPanel>

        <GlassCard className="xl:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#C6FF3D]/20 text-[#4D7C0F] dark:text-[#C6FF3D] flex items-center justify-center shrink-0">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                  Today&apos;s Day-Book
                </h2>
                <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                  {todayDayBook.dateIso} · Live counter closing
                </p>
              </div>
            </div>
            {!isReceptionist && (
              <ActionButton
                variant="primary"
                size="sm"
                icon={CreditCard}
                onClick={() => navigate('/owner/payments?action=add')}
              >
                Collect Fee
              </ActionButton>
            )}
          </div>

          {!isReceptionist ? (
            <>
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 p-3.5 flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[#525E56] dark:text-[#9AA39C]">
                    Collected Today
                  </p>
                  <p
                    data-testid="daybook-total"
                    className="font-mono text-2xl font-bold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5] mt-0.5"
                  >
                    {formatCurrency(todayDayBook.totalCollected, currency)}
                  </p>
                </div>
                <span className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
                  {todayDayBook.paidCount} receipt{todayDayBook.paidCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="solid-surface rounded-xl p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    UPI
                  </p>
                  <p className="font-mono text-sm font-bold tabular-nums mt-0.5 text-[#4D7C0F] dark:text-[#C6FF3D]">
                    {formatCurrency(todayDayBook.upiTotal, currency)}
                  </p>
                </div>
                <div className="solid-surface rounded-xl p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    Cash
                  </p>
                  <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                    {formatCurrency(todayDayBook.cashTotal, currency)}
                  </p>
                </div>
                <div className="solid-surface rounded-xl p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                    Card
                  </p>
                  <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                    {formatCurrency(todayDayBook.cardTotal, currency)}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="solid-surface rounded-xl p-3">
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Visits Today</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5">
                  {todayDayBook.todayCheckIns}
                </p>
              </div>
              <div className="solid-surface rounded-xl p-3">
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">On Floor Now</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5 text-[#4D7C0F] dark:text-[#C6FF3D]">
                  {todayDayBook.onFloorNow}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs pt-2 border-t border-black/8 dark:border-white/8 text-[#525E56] dark:text-[#9AA39C]">
            <span>
              <strong className="text-[#0A0C10] dark:text-[#F5F7F5] tabular-nums">
                {todayDayBook.todayCheckIns}
              </strong>{' '}
              check-ins ·{' '}
              <strong className="text-[#4D7C0F] dark:text-[#C6FF3D] tabular-nums">
                {todayDayBook.onFloorNow}
              </strong>{' '}
              on floor
            </span>
            {!isReceptionist && todayDayBook.pendingUpiCount > 0 ? (
              <Link
                to="/owner/payments"
                className="font-bold text-amber-600 dark:text-amber-400 hover:underline"
              >
                {todayDayBook.pendingUpiCount} UPI pending →
              </Link>
            ) : (
              <Link
                to="/owner/payments"
                className="font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline"
              >
                Ledger →
              </Link>
            )}
          </div>
        </GlassCard>
      </section>

      {/* Smart Automated Due Reminder Dispatcher */}
      {tenant?.autoReminderEnabled !== false && (
        <SolidPanel className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="h-9 w-9 rounded-xl bg-[#25d366]/15 text-[#15803D] dark:text-[#25d366] inline-flex items-center justify-center shrink-0">
                <MessageCircle className="h-4 w-4" />
              </span>
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold">
                  Automated Due Reminder &amp; WhatsApp Queue
                </h2>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                  {reminderQueue.length} member(s) in queue ·{' '}
                  {reminderQueue.filter((r) => r.sentToday).length} dispatched today (
                  {tenant?.whatsappLanguage === 'hinglish' ? 'Hinglish' : 'English'} templates)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Reminder message template type"
                value={reminderKind}
                onChange={(e) =>
                  setReminderKind(
                    e.target.value as 'renewal7d' | 'renewal3d' | 'expired' | 'inactiveNudge',
                  )
                }
                className="h-9 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 px-3 text-xs font-semibold"
              >
                <option value="renewal7d">Renewal Due (≤ 7d)</option>
                <option value="renewal3d">Urgent Expiry (≤ 3d)</option>
                <option value="expired">Overdue / Expired</option>
                <option value="inactiveNudge">Inactive 10+ Days</option>
              </select>

              {nextUnsentReminder?.waUrl && (
                <a
                  href={nextUnsentReminder.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void markReminderSent(nextUnsentReminder.member.id)}
                  className="h-9 px-3.5 rounded-xl bg-[#25d366] hover:bg-[#1ebe5d] text-[#0A0C10] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send Next ({nextUnsentReminder.member.name.split(' ')[0]})
                </a>
              )}

              {reminderQueue.length > 0 && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={Copy}
                  onClick={() => {
                    const summary = reminderQueue
                      .map((r) => `${r.member.name} (${r.member.phone}): ${r.message}`)
                      .join('\n');
                    void navigator.clipboard?.writeText(summary);
                    toast.success(`Copied ${reminderQueue.length} due reminder message(s).`);
                  }}
                >
                  Copy Queue
                </ActionButton>
              )}
            </div>
          </div>
        </SolidPanel>
      )}

      {/* Unified Pending Actions Inbox */}
      {pendingInboxItems.length > 0 && (
        <section aria-label="Pending Actions Inbox" className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#525E56] dark:text-[#9AA39C]">
              Pending Actions Inbox
            </h2>
            <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              Tap any queue to resolve
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {pendingInboxItems.slice(0, 4).map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#82CB15]/50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5">
                    {item.detail}
                  </p>
                </div>
                <StatusBadge label={String(item.count)} tone={item.tone} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Smart Quick Actions */}
      {widgets.quick_actions && (
        <section aria-label="Smart Quick Actions">
          <QuickActionGrid items={quickActions} />
        </section>
      )}

      {/* Flagship Row: Gym Pulse + Renewal Radar */}
      {(widgets.gym_pulse || widgets.renewal_radar) && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
          {widgets.gym_pulse && (
            <div className={widgets.renewal_radar ? 'xl:col-span-6' : 'xl:col-span-12'}>
              <ChartPanel
                title="Gym Pulse"
                subtitle="Live check-in volume, floor activity & hourly traffic"
                toolbar={
                  <Link
                    to="/owner/attendance"
                    className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 hover:underline"
                  >
                    Open Desk <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="solid-surface rounded-xl p-3">
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Today</p>
                      <p className="font-display text-xl font-bold tabular-nums mt-0.5">
                        {gymPulse.todayCheckIns}
                      </p>
                    </div>
                    <div className="solid-surface rounded-xl p-3">
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">On Floor</p>
                      <p className="font-display text-xl font-bold tabular-nums mt-0.5 text-[#4D7C0F] dark:text-[#82CB15]">
                        {gymPulse.hasReliableOccupancy ? gymPulse.reliableOccupancyCount : '—'}
                      </p>
                      {!gymPulse.hasReliableOccupancy && (
                        <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C] truncate">
                          Log check-ins/outs
                        </p>
                      )}
                    </div>
                    <div className="solid-surface rounded-xl p-3">
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">Peak Hour</p>
                      <p className="font-display text-base sm:text-lg font-bold tabular-nums mt-1 truncate">
                        {gymPulse.peakHourLabel ?? '—'}
                      </p>
                    </div>
                  </div>

                  <AnimatedBarChart
                    data={gymPulse.hourlyDistribution}
                    emptyMessage="No hourly check-ins recorded yet. Log front-desk or digital pass visits to reveal peak club hours."
                  />

                  {/* Recent Check-In Stream */}
                  {gymPulse.recentActivity.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-black/8 dark:border-white/8">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
                        Recent Arrivals
                      </p>
                      <div className="divide-y divide-black/5 dark:divide-white/5">
                        {gymPulse.recentActivity.slice(0, 4).map((entry) => {
                          const dt = getAttendanceDate(entry);
                          return (
                            <div
                              key={entry.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Activity className="h-3.5 w-3.5 text-[#82CB15] shrink-0" />
                                <span className="font-semibold truncate">{entry.memberName}</span>
                                <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C] hidden sm:inline">
                                  · {formatGpsVerificationBadge(entry)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                                  {dt
                                    ? dt.toLocaleTimeString('en-IN', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                    : ''}
                                </span>
                                <StatusBadge
                                  label={entry.status === 'checked_out' ? 'Out' : 'In'}
                                  tone={entry.status === 'checked_out' ? 'neutral' : 'lime'}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </ChartPanel>
            </div>
          )}

          {widgets.renewal_radar && (
            <div className={widgets.gym_pulse ? 'xl:col-span-6' : 'xl:col-span-12'}>
              <GlassCard className="p-4 sm:p-5 flex flex-col gap-4 h-full">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                      Renewal Radar
                    </h3>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      Actionable follow-ups with 1-tap WhatsApp reminders &amp; instant renewal
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBatchQueueIdx(0);
                        setBatchWhatsAppOpen(true);
                      }}
                      data-testid="open-batch-whatsapp-btn"
                      className="h-8 px-2.5 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Batch Queue ({renewalRadar.totalUrgent})
                    </button>
                    <Link
                      to="/owner/members?filter=expiring"
                      className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 hover:underline"
                    >
                      Full Directory <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <FilterBar<RadarTab>
                  ariaLabel="Renewal Radar buckets"
                  value={radarTab}
                  onChange={setRadarTab}
                  options={[
                    { id: 'today', label: 'Today', count: renewalRadar.expiringToday.length },
                    { id: 'within_3_days', label: '≤ 3 Days', count: renewalRadar.within3Days.length },
                    { id: 'within_7_days', label: '≤ 7 Days', count: renewalRadar.within7Days.length },
                    { id: 'overdue', label: 'Overdue', count: renewalRadar.overdue.length },
                  ]}
                />

                <SolidPanel className="divide-y divide-black/6 dark:divide-white/6 overflow-hidden flex-1">
                  {radarItems.length === 0 ? (
                    <div className="p-8 text-center space-y-1">
                      <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                        All clear in this window
                      </p>
                      <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                        No memberships require immediate renewal follow-up in this bucket.
                      </p>
                    </div>
                  ) : (
                    radarItems.slice(0, 6).map((item) => {
                      const wa = item.member.phone
                        ? buildWhatsAppUrl(
                            item.member.phone,
                            renderWhatsAppMessage(
                              tenant?.whatsappTemplate ||
                                'Hi {name}, your {plan} at {gym} expires on {expiry}. Renew now to avoid interruption.',
                              {
                                name: item.member.name,
                                plan: item.member.planName || 'Membership',
                                gym: tenant?.name || 'our gym',
                                expiry: item.expiryDate,
                              },
                            ),
                          )
                        : null;
                      return (
                        <div
                          key={item.member.id}
                          className="p-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedMemberId(item.member.id)}
                            className="min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-xs sm:text-sm font-bold truncate hover:text-[#4D7C0F] dark:hover:text-[#82CB15]">
                                {item.member.name}
                              </span>
                              <StatusBadge
                                label={
                                  item.bucket === 'overdue'
                                    ? `${Math.abs(item.daysRemaining)}d overdue`
                                    : item.bucket === 'today'
                                      ? 'Today'
                                      : `${item.daysRemaining}d left`
                                }
                                tone={item.bucket === 'overdue' ? 'rose' : 'amber'}
                              />
                            </div>
                            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5 font-mono">
                              {item.member.planName || 'Plan'} · exp {item.expiryDate}
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {wa && (
                              <a
                                href={wa}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => void markReminderSent(item.member.id)}
                                aria-label={`Send WhatsApp reminder to ${item.member.name}`}
                                className="h-8 w-8 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 inline-flex items-center justify-center"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <ActionButton
                              variant="primary"
                              size="sm"
                              icon={RefreshCw}
                              onClick={() => setRenewTarget(item.member)}
                            >
                              Renew
                            </ActionButton>
                          </div>
                        </div>
                      );
                    })
                  )}
                </SolidPanel>
              </GlassCard>
            </div>
          )}
        </div>
      )}

      {/* Analytics Row: Revenue Trend + Payment/Member Mix */}
      {!isReceptionist && (widgets.revenue_trend || widgets.payment_mix) && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5">
          {widgets.revenue_trend && (
            <div className={widgets.payment_mix ? 'xl:col-span-7' : 'xl:col-span-12'}>
              <ChartPanel
                title="Revenue Collections"
                subtitle="Live paid membership & counter fee velocity"
                toolbar={
                  <div className="inline-flex items-center rounded-xl bg-black/5 dark:bg-white/6 p-0.5">
                    {([7, 30, 90] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setRevenueRange(days)}
                        className={[
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer',
                          revenueRange === days
                            ? 'bg-[#82CB15] text-[#0A0C10]'
                            : 'text-[#525E56] dark:text-[#9AA39C] hover:text-[#0A0C10] dark:hover:text-[#F5F7F5]',
                        ].join(' ')}
                      >
                        {days}D
                      </button>
                    ))}
                  </div>
                }
              >
                <AnimatedAreaChart
                  data={revenueTrend}
                  formatValue={(v) => formatCurrency(v, currency)}
                  emptyMessage="No paid collections recorded in this time window yet."
                />
              </ChartPanel>
            </div>
          )}

          {widgets.payment_mix && (
            <div className={widgets.revenue_trend ? 'xl:col-span-5' : 'xl:col-span-12'}>
              <div className="bento-dark-card rounded-[24px] p-5 sm:p-6 text-white h-full flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
                      Payment Mode Split
                    </h3>
                    <p className="text-xs text-white/60 mt-0.5">
                      Distribution across UPI, Cash &amp; Card collections
                    </p>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#D3F36B] text-[#121316] px-2.5 py-1 text-[11px] font-bold tabular-nums shrink-0">
                    {formatCurrency(kpis.totalPaidVolume, currency)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-8 w-1.5 rounded-full bg-[#D3F36B] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-display text-xl font-bold tabular-nums text-white leading-none truncate">
                        {formatCurrency(paymentMix.find((s) => s.id === 'upi')?.value ?? 0, currency)}
                      </p>
                      <p className="text-[11px] text-white/60 mt-1">UPI Direct</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 h-8 w-1.5 rounded-full bg-[#BDB5F7] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-display text-xl font-bold tabular-nums text-white leading-none truncate">
                        {formatCurrency(paymentMix.find((s) => s.id === 'cash')?.value ?? 0, currency)}
                      </p>
                      <p className="text-[11px] text-white/60 mt-1">Cash Desk</p>
                    </div>
                  </div>
                </div>

                {paymentMix.length === 0 ? (
                  <p className="text-xs text-white/55">
                    Record your first member payment to see mode breakdown.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {paymentMix.map((slice, idx) => {
                      const total = Math.max(kpis.totalPaidVolume, 1);
                      const pct = Math.round((slice.value / total) * 100);
                      const fillColor =
                        slice.id === 'upi'
                          ? '#D3F36B'
                          : slice.id === 'cash'
                            ? '#BDB5F7'
                            : idx % 2 === 0
                              ? '#38BDF8'
                              : '#F59E0B';
                      return (
                        <div key={slice.id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-white/85 font-medium">{slice.label}</span>
                            <span className="font-mono text-white/70 tabular-nums">
                              {formatCurrency(slice.value, currency)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-3 w-full rounded-full flux-striped-bar overflow-hidden p-0.5">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.max(pct, slice.value > 0 ? 8 : 0)}%`,
                                backgroundColor: fillColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Operational Row: Member Health & Plans Snapshot */}
      {widgets.plans_snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <div className="lg:col-span-5">
            <ChartPanel
              title="Member Lifecycle Health"
              subtitle="Live active, expiring, overdue & frozen mix"
            >
              <AnimatedDonutChart
                slices={memberMix}
                centerLabel="Members"
                centerValue={String(members.length)}
                emptyMessage="Add members to track active vs. expiring health."
              />
            </ChartPanel>
          </div>

          <div className="lg:col-span-7">
            <SolidPanel className="p-4 sm:p-5 space-y-4 h-full flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold">
                    Active Membership Tiers
                  </h3>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    Plans currently available for enrollment & self-service renewals
                  </p>
                </div>
                <Link
                  to="/owner/plans"
                  className="text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] inline-flex items-center gap-1 hover:underline"
                >
                  Manage Plans <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {plans.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No membership plans yet"
                  description="Create your monthly, quarterly, or annual plans to start enrolling members."
                  action={
                    <ActionButton
                      variant="primary"
                      size="sm"
                      onClick={() => navigate('/owner/plans?action=add')}
                    >
                      Create First Plan
                    </ActionButton>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                  {plans.slice(0, 4).map((plan) => {
                    const enrolledCount = members.filter((m) => m.planId === plan.id).length;
                    return (
                      <div
                        key={plan.id}
                        className="rounded-xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.02] p-3.5 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{plan.name}</p>
                            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] flex items-center gap-1 mt-0.5">
                              <Clock className="h-3 w-3" /> {plan.durationDays} days
                            </p>
                          </div>
                          <StatusBadge
                            label={plan.isActive ? 'Active' : 'Hidden'}
                            tone={plan.isActive ? 'green' : 'neutral'}
                          />
                        </div>
                        <div className="flex items-baseline justify-between pt-2 border-t border-black/6 dark:border-white/6">
                          <span className="font-mono text-base font-bold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                            {formatCurrency(plan.price, plan.currency || currency)}
                          </span>
                          <span className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                            {enrolledCount} member{enrolledCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SolidPanel>
          </div>
        </div>
      )}

      {/* Churn Risk Score + 1-Tap Win-Back Radar */}
      {churnWinBackList.length > 0 && (
        <SolidPanel className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <UserX className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Churn Risk Score &amp; 1-Tap Win-Back Radar
                </h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                  Scored from attendance drop-off, 30-day frequency &amp; expiry proximity — send a tailored save offer in one tap
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'free_freeze', label: '7-Day Free Freeze' },
                  { id: 'comeback_discount', label: '15% Comeback Offer' },
                  { id: 'coach_checkin', label: 'Free Coach Reset' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWinBackOffer(opt.id)}
                  className={[
                    'h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border',
                    winBackOffer === opt.id
                      ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                      : 'border-black/10 dark:border-white/10 text-[#525E56] dark:text-[#9AA39C] hover:border-[#82CB15]/45',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {churnWinBackList.slice(0, 6).map((risk) => {
              const wa = risk.member.phone
                ? buildWhatsAppUrl(
                    risk.member.phone,
                    buildWinBackOfferMessage({
                      memberName: risk.member.name,
                      gymName: tenant?.name || 'the gym',
                      offer: winBackOffer,
                      planName: risk.member.planName,
                      daysAbsent: risk.daysSinceLastVisit,
                    }),
                  )
                : null;
              return (
                <div
                  key={risk.member.id}
                  className="rounded-2xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.025] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(risk.member.id)}
                      className="min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <p className="text-xs sm:text-sm font-bold truncate hover:text-[#4D7C0F] dark:hover:text-[#82CB15]">
                        {risk.member.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C] truncate mt-0.5">
                        {risk.reasons.join(' · ')}
                      </p>
                    </button>
                    <StatusBadge
                      label={`${risk.score}/100 ${risk.tier === 'high' ? 'High' : 'Risk'}`}
                      tone={risk.tier === 'high' ? 'rose' : 'amber'}
                    />
                  </div>

                  {/* Risk bar */}
                  <div className="h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                    <div
                      className={
                        risk.tier === 'high'
                          ? 'h-full rounded-full bg-rose-500'
                          : 'h-full rounded-full bg-amber-400'
                      }
                      style={{ width: `${risk.score}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFreezeTarget(risk.member);
                        setFreezeDays(7);
                        setFreezeReason('Complimentary 7-day retention freeze');
                      }}
                      className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/12 text-[11px] font-semibold hover:border-[#82CB15]/50 cursor-pointer"
                    >
                      7d Freeze
                    </button>
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void markReminderSent(risk.member.id)}
                        className="h-8 px-3 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Send Win-Back
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedMemberId(risk.member.id)}
                        className="h-8 px-2.5 rounded-lg bg-black/5 dark:bg-white/8 text-[11px] font-semibold cursor-pointer"
                      >
                        Inspect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SolidPanel>
      )}

      {/* Configurable Widget Customizer Modal */}
      <Dialog
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Dashboard Widgets"
        subtitle="Show or hide operational panels for your workflow"
      >
        <div className="space-y-2.5">
          {WIDGET_LABELS.map((item) => {
            const enabled = widgets[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleWidget(item.key)}
                className="w-full solid-surface rounded-xl p-3.5 flex items-center justify-between gap-3 text-left hover:border-[#82CB15]/45 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                    {item.desc}
                  </p>
                </div>
                <span
                  className={[
                    'h-6 w-11 rounded-full transition-colors p-0.5 shrink-0 flex items-center',
                    enabled ? 'bg-[#82CB15] justify-end' : 'bg-black/15 dark:bg-white/15 justify-start',
                  ].join(' ')}
                >
                  <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                </span>
              </button>
            );
          })}
          <div className="pt-2 flex justify-end">
            <ActionButton variant="primary" size="sm" onClick={() => setCustomizeOpen(false)}>
              Done
            </ActionButton>
          </div>
        </div>
      </Dialog>

      {/* Member 360 Slide-Over Drawer */}
      <Member360Drawer
        member={selectedMember}
        payments={payments}
        attendance={attendance}
        tenant={tenant}
        currency={currency}
        onClose={() => setSelectedMemberId(null)}
        onEdit={(m) => setEditTarget(m)}
        onRenew={(m) => setRenewTarget(m)}
        onFreeze={(m) => {
          setFreezeTarget(m);
          setFreezeDays(7);
          setFreezeReason('Vacation / travel hold');
        }}
        onCheckIn={async (m) => {
          await recordCheckIn(m, 'Manual');
          toast.success(`Checked in ${m.name} at front desk.`);
        }}
        onMarkReminderSent={async (id) => {
          await markReminderSent(id);
          toast.info('WhatsApp reminder logged.');
        }}
        onViewReceipt={(p) => setReceiptPayment(p)}
      />

      <RenewMembershipModal
        open={Boolean(renewTarget)}
        member={renewTarget}
        plans={plans}
        currency={currency}
        onClose={() => setRenewTarget(null)}
        onConfirm={async (input) => {
          await renewMember(input);
          toast.success(`Renewed ${input.member.name} on ${input.plan.name}.`);
        }}
      />

      <EditMemberModal
        open={Boolean(editTarget)}
        member={editTarget}
        plans={plans}
        onClose={() => setEditTarget(null)}
        onSave={async (input) => {
          await updateMember(input);
          toast.success(`Updated ${input.name}.`);
        }}
      />

      <Dialog
        open={Boolean(freezeTarget)}
        onClose={() => setFreezeTarget(null)}
        title="Freeze Membership"
        subtitle={freezeTarget ? `Shift ${freezeTarget.name}’s expiry forward` : undefined}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dash-freeze-days" className="text-xs font-semibold block">
              Freeze Duration (Days)
            </label>
            <input
              id="dash-freeze-days"
              type="number"
              min={1}
              max={90}
              value={freezeDays}
              onChange={(e) => setFreezeDays(Number(e.target.value) || 7)}
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="dash-freeze-reason" className="text-xs font-semibold block">
              Reason
            </label>
            <input
              id="dash-freeze-reason"
              type="text"
              value={freezeReason}
              onChange={(e) => setFreezeReason(e.target.value)}
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" size="sm" onClick={() => setFreezeTarget(null)}>
              Cancel
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              disabled={freezing}
              onClick={() => void handleFreezeConfirm()}
            >
              {freezing ? 'Freezing...' : `Freeze ${freezeDays} Days`}
            </ActionButton>
          </div>
        </div>
      </Dialog>

      <PrintableInvoiceModal
        payment={receiptPayment}
        tenant={tenant}
        onClose={() => setReceiptPayment(null)}
      />

      {/* Batch WhatsApp Renewal Queue Modal */}
      <Dialog
        open={batchWhatsAppOpen}
        onClose={() => setBatchWhatsAppOpen(false)}
        title="Batch WhatsApp Renewal Queue"
        subtitle="Step through expiring & overdue members with tailored WhatsApp renewal templates"
      >
        {(() => {
          const batchList = [
            ...renewalRadar.expiringToday,
            ...renewalRadar.within3Days,
            ...renewalRadar.within7Days,
            ...renewalRadar.overdue,
          ];
          const uniqueMap = new Map<string, (typeof batchList)[number]>();
          for (const item of batchList) {
            if (!uniqueMap.has(item.member.id)) {
              uniqueMap.set(item.member.id, item);
            }
          }
          const queue = Array.from(uniqueMap.values());
          const safeIdx = queue.length > 0 ? Math.min(batchQueueIdx, queue.length - 1) : 0;
          const currentItem = queue[safeIdx] ?? null;

          const templateText =
            batchTemplateMode === 'due_today'
              ? 'Hi {name}, your {plan} membership at {gym} expires today ({expiry}). Pay directly via UPI on your Fixia Digital Pass or at the front desk to keep your streak alive!'
              : batchTemplateMode === 'overdue'
                ? 'Hi {name}, we missed you at {gym}! Your {plan} expired on {expiry}. Renew this week via UPI or ask the front desk for our comeback renewal offer.'
                : tenant?.whatsappTemplate ||
                  'Hi {name}, heads up — your {plan} at {gym} expires on {expiry}. Renew online via Direct UPI in 30 seconds to avoid any pass interruption.';

          const renderedMsg = currentItem
            ? renderWhatsAppMessage(templateText, {
                name: currentItem.member.name,
                plan: currentItem.member.planName || 'Membership',
                gym: tenant?.name || 'our gym',
                expiry: currentItem.expiryDate,
              })
            : '';

          const waHref =
            currentItem?.member.phone
              ? buildWhatsAppUrl(currentItem.member.phone, renderedMsg)
              : null;

          return (
            <div data-testid="batch-whatsapp-queue-modal" className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'reminder_7d', label: '7-Day Reminder' },
                    { id: 'due_today', label: 'Due Today' },
                    { id: 'overdue', label: 'Overdue Win-Back' },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setBatchTemplateMode(tpl.id)}
                    className={[
                      'h-8 px-3 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors',
                      batchTemplateMode === tpl.id
                        ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                        : 'border-black/10 dark:border-white/12 text-[#525E56] dark:text-[#9AA39C]',
                    ].join(' ')}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {!currentItem ? (
                <div className="py-8 text-center text-[#525E56] dark:text-[#9AA39C]">
                  No expiring or overdue members in the queue right now.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-black/10 dark:border-white/12 p-3.5 space-y-2 bg-black/[0.02] dark:bg-white/[0.02]">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">{currentItem.member.name}</p>
                        <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                          {currentItem.member.phone || 'No phone on file'} ·{' '}
                          {currentItem.member.planName || 'Plan'} · Exp {currentItem.expiryDate}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15]">
                        {safeIdx + 1} / {queue.length}
                      </span>
                    </div>

                    <div className="rounded-xl bg-white dark:bg-[#0A0C10] border border-black/8 dark:border-white/10 p-3 text-xs leading-relaxed text-[#2C3530] dark:text-[#D5DDD7]">
                      {renderedMsg}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={safeIdx === 0}
                      onClick={() => setBatchQueueIdx((i) => Math.max(0, i - 1))}
                      className="h-10 px-3.5 rounded-xl border border-black/10 dark:border-white/12 font-bold cursor-pointer disabled:opacity-40"
                    >
                      Previous
                    </button>

                    <div className="flex items-center gap-2">
                      {waHref && (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            void markReminderSent(currentItem.member.id);
                            if (safeIdx + 1 < queue.length) {
                              setBatchQueueIdx(safeIdx + 1);
                            }
                          }}
                          data-testid="batch-whatsapp-send-next-btn"
                          className="h-10 px-4 rounded-xl bg-[#20D477] text-[#0A0C10] font-bold inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Send WhatsApp &amp; Next
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={safeIdx + 1 >= queue.length}
                        onClick={() =>
                          setBatchQueueIdx((i) => Math.min(queue.length - 1, i + 1))
                        }
                        data-testid="batch-whatsapp-skip-btn"
                        className="h-10 px-3.5 rounded-xl border border-black/10 dark:border-white/12 font-bold cursor-pointer disabled:opacity-40"
                      >
                        Next Member
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
}
