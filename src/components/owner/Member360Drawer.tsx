import { useMemo, useState } from 'react';
import {
  Activity,
  CalendarCheck2,
  Clock,
  CreditCard,
  Mail,
  MessageCircle,
  PauseCircle,
  Pencil,
  Phone,
  Printer,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { Attendance, CurrencyCode, Member, Payment, Tenant } from '../../types/schema';
import {
  ActionButton,
  Drawer,
  FilterBar,
  GlassCard,
  SolidPanel,
  StatusBadge,
  type BadgeTone,
} from '../ui/LiquidGlass';
import { RadialProgressRing } from '../ui/AnimatedCharts';
import {
  computeMemberValidity,
  extractTimestampDate,
  getAttendanceDate,
} from '../../utils/gymOperations';
import { formatAttendanceMethodLabel, computeCheckInStreak } from '../../utils/gstReports';
import { formatCurrency } from '../../utils/tenant';
import { buildWhatsAppUrl, renderWhatsAppMessage } from '../../utils/billing';

type DrawerTab = 'overview' | 'payments' | 'attendance' | 'timeline';

interface Member360DrawerProps {
  member: Member | null;
  payments: Payment[];
  attendance: Attendance[];
  tenant: Tenant | null;
  currency: CurrencyCode;
  canFreeze?: boolean;
  canViewPhones?: boolean;
  onClose: () => void;
  onEdit: (member: Member) => void;
  onRenew: (member: Member) => void;
  onFreeze: (member: Member) => void;
  onCheckIn: (member: Member) => Promise<void>;
  onMarkReminderSent: (memberId: string) => Promise<void>;
  onViewReceipt: (payment: Payment) => void;
}

function statusBadgeTone(category: string): BadgeTone {
  if (category === 'active') return 'green';
  if (category === 'expiring') return 'amber';
  if (category === 'expired') return 'rose';
  return 'neutral';
}

export function Member360Drawer({
  member,
  payments,
  attendance,
  tenant,
  currency,
  canFreeze = true,
  canViewPhones = true,
  onClose,
  onEdit,
  onRenew,
  onFreeze,
  onCheckIn,
  onMarkReminderSent,
  onViewReceipt,
}: Member360DrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [checkingIn, setCheckingIn] = useState(false);

  const memberPayments = useMemo(() => {
    if (!member) return [];
    return payments
      .filter((p) => p.memberId === member.id || (member.uid && p.memberId === member.uid))
      .sort((a, b) => {
        const da = extractTimestampDate(a.paidAt ?? a.createdAt)?.getTime() ?? 0;
        const db = extractTimestampDate(b.paidAt ?? b.createdAt)?.getTime() ?? 0;
        return db - da;
      });
  }, [member, payments]);

  const memberAttendance = useMemo(() => {
    if (!member) return [];
    return attendance
      .filter((a) => a.memberId === member.id || (member.uid && a.memberId === member.uid))
      .sort((a, b) => {
        const da = getAttendanceDate(a)?.getTime() ?? 0;
        const db = getAttendanceDate(b)?.getTime() ?? 0;
        return db - da;
      });
  }, [member, attendance]);

  const timeline = useMemo(() => {
    if (!member) return [];
    const events: Array<{ id: string; dateMs: number; title: string; subtitle: string; tone: BadgeTone }> = [];
    for (const p of memberPayments) {
      const dt = extractTimestampDate(p.paidAt ?? p.createdAt);
      events.push({
        id: `pay-${p.id}`,
        dateMs: dt?.getTime() ?? 0,
        title: `Payment ${p.status === 'paid' ? 'Received' : p.status.replace('_', ' ')} · ${formatCurrency(p.amount, p.currency || currency)}`,
        subtitle: `${p.planName || 'Membership'} via ${p.method}${p.invoiceNo ? ` · ${p.invoiceNo}` : ''}`,
        tone: p.status === 'paid' ? 'green' : p.status === 'pending_verification' ? 'amber' : 'neutral',
      });
    }
    for (const a of memberAttendance.slice(0, 20)) {
      const dt = getAttendanceDate(a);
      events.push({
        id: `att-${a.id}`,
        dateMs: dt?.getTime() ?? 0,
        title: `Gym Visit · ${formatAttendanceMethodLabel(a.method)}`,
        subtitle: a.durationMinutes ? `Session ${a.durationMinutes} min` : a.status === 'checked_out' ? 'Checked out' : 'Checked in',
        tone: 'lime',
      });
    }
    const createdDt = extractTimestampDate(member.createdAt);
    if (createdDt) {
      events.push({
        id: `join-${member.id}`,
        dateMs: createdDt.getTime(),
        title: 'Joined Club',
        subtitle: `Enrolled on ${member.planName || 'Membership'}`,
        tone: 'sky',
      });
    }
    return events.sort((a, b) => b.dateMs - a.dateMs).slice(0, 30);
  }, [member, memberPayments, memberAttendance, currency]);

  if (!member) {
    return (
      <Drawer open={false} onClose={onClose} title="Member 360">
        <div />
      </Drawer>
    );
  }

  const validity = computeMemberValidity(member.expiryDate, member.status);
  const streak = computeCheckInStreak(memberAttendance);
  const totalPaid = memberPayments
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  const progressPct = validity.isExpired
    ? 0
    : Math.min(100, Math.max(8, Math.round((validity.daysRemaining / 30) * 100)));

  const waUrl = member.phone
    ? buildWhatsAppUrl(
        member.phone,
        renderWhatsAppMessage(
          tenant?.whatsappTemplate ||
            'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew now to keep your streak going!',
          {
            name: member.name,
            plan: member.planName || 'Gym Membership',
            gym: tenant?.name || 'our gym',
            expiry: member.expiryDate,
          },
        ),
      )
    : null;

  const handleFrontDeskCheckIn = async () => {
    setCheckingIn(true);
    try {
      await onCheckIn(member);
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <Drawer
      open={Boolean(member)}
      onClose={onClose}
      title={member.name}
      subtitle={`${member.planName || 'No Active Plan'} · Member 360`}
      widthClass="sm:max-w-xl"
    >
      <div className="space-y-4">
        {/* Top Glass Summary Strip */}
        <GlassCard className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={
                  validity.category === 'expired'
                    ? `Overdue ${validity.daysOverdue}d`
                    : validity.category === 'expiring'
                      ? `Expiring in ${validity.daysRemaining}d`
                      : validity.category === 'paused'
                        ? 'Frozen / Paused'
                        : 'Active Member'
                }
                tone={statusBadgeTone(validity.category)}
                dot
              />
              {streak > 0 && <StatusBadge label={`${streak}d Streak`} tone="lime" />}
            </div>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] font-mono tabular-nums">
              Valid: {member.startDate || '—'} → {member.expiryDate || '—'}
            </p>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Lifetime paid:{' '}
              <strong className="font-mono text-[#0A0C10] dark:text-[#F5F7F5]">
                {formatCurrency(totalPaid, currency)}
              </strong>{' '}
              · {memberAttendance.length} visits
            </p>
          </div>
          <RadialProgressRing
            percent={progressPct}
            valueLabel={validity.isExpired ? '0d' : `${validity.daysRemaining}d`}
            label="left"
            size={78}
            color={validity.isExpired ? '#EF4444' : validity.isExpiringSoon ? '#F59E0B' : '#82CB15'}
          />
        </GlassCard>

        {/* Fast Action Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            variant="primary"
            size="sm"
            icon={RefreshCw}
            onClick={() => onRenew(member)}
          >
            Renew Plan
          </ActionButton>
          <ActionButton
            variant="secondary"
            size="sm"
            icon={UserCheck}
            disabled={checkingIn}
            onClick={() => void handleFrontDeskCheckIn()}
          >
            {checkingIn ? 'Logging...' : 'Check In Now'}
          </ActionButton>
          <ActionButton
            variant="secondary"
            size="sm"
            icon={Pencil}
            onClick={() => onEdit(member)}
          >
            Edit
          </ActionButton>
          {canFreeze && (
            <ActionButton
              variant="secondary"
              size="sm"
              icon={PauseCircle}
              onClick={() => onFreeze(member)}
            >
              Freeze
            </ActionButton>
          )}
          {waUrl && canViewPhones && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void onMarkReminderSent(member.id)}
              className="h-9 px-3 rounded-xl bg-[#20D477]/15 border border-[#20D477]/35 text-[#15803D] dark:text-[#20D477] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#20D477]/25 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
          )}
        </div>

        {/* Tab Switcher */}
        <FilterBar<DrawerTab>
          ariaLabel="Member 360 tabs"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'overview', label: 'Overview' },
            { id: 'payments', label: 'Payments', count: memberPayments.length },
            { id: 'attendance', label: 'Attendance', count: memberAttendance.length },
            { id: 'timeline', label: 'Timeline', count: timeline.length },
          ]}
        />

        {/* Tab Content (Solid operational surfaces for crisp readability) */}
        {tab === 'overview' && (
          <SolidPanel className="p-4 space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C]">
              Contact & Account Profile
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-3 flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-[#82CB15] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Phone</p>
                  <p className="font-mono font-semibold truncate">
                    {canViewPhones ? member.phone || 'Not provided' : 'Masked by owner RBAC'}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-3 flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-[#82CB15] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Email</p>
                  <p className="font-medium truncate">{member.email || 'Not provided'}</p>
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-3 flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#20D477] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Digital Pass Status</p>
                  <p className="font-semibold truncate">
                    {member.uid ? 'Linked to Member App' : 'Front-Desk Managed'}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] p-3 flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-[#20D477] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-[#525E56] dark:text-[#9AA39C]">Freeze Days Used</p>
                  <p className="font-mono font-semibold">
                    {member.freezeDaysUsed ?? 0} days
                    {member.freezeUntil ? ` · until ${member.freezeUntil}` : ''}
                  </p>
                </div>
              </div>
            </div>
            {member.lastReminderSentAt && (
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                Last renewal reminder sent:{' '}
                <span className="font-mono">{member.lastReminderSentAt.slice(0, 10)}</span>
              </p>
            )}
          </SolidPanel>
        )}

        {tab === 'payments' && (
          <SolidPanel className="divide-y divide-black/6 dark:divide-white/6 overflow-hidden">
            {memberPayments.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#525E56] dark:text-[#9AA39C]">
                No payments recorded for this member yet.
              </div>
            ) : (
              memberPayments.map((p) => {
                const dt = extractTimestampDate(p.paidAt ?? p.createdAt);
                return (
                  <div
                    key={p.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-3.5 w-3.5 text-[#82CB15] shrink-0" />
                        <p className="text-xs font-bold truncate">
                          {p.planName || 'Membership Fee'}
                        </p>
                        <StatusBadge
                          label={p.status.replace('_', ' ')}
                          tone={p.status === 'paid' ? 'green' : p.status === 'pending_verification' ? 'amber' : 'neutral'}
                        />
                      </div>
                      <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] font-mono mt-0.5">
                        {p.method} · {dt ? dt.toLocaleDateString('en-IN') : 'Recent'}
                        {p.invoiceNo ? ` · ${p.invoiceNo}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {formatCurrency(p.amount, p.currency || currency)}
                      </span>
                      {p.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(p)}
                          aria-label="Print receipt"
                          className="h-8 w-8 rounded-lg bg-black/5 dark:bg-white/8 hover:text-[#82CB15] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </SolidPanel>
        )}

        {tab === 'attendance' && (
          <SolidPanel className="divide-y divide-black/6 dark:divide-white/6 overflow-hidden">
            {memberAttendance.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#525E56] dark:text-[#9AA39C]">
                No gym visits logged yet. Use “Check In Now” to log a front-desk visit.
              </div>
            ) : (
              memberAttendance.slice(0, 25).map((entry) => {
                const dt = getAttendanceDate(entry);
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CalendarCheck2 className="h-4 w-4 text-[#82CB15] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {dt
                            ? dt.toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : entry.dateIso || 'Visit'}
                        </p>
                        <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                          {formatAttendanceMethodLabel(entry.method)}
                          {entry.durationMinutes ? ` · ${entry.durationMinutes} min` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      label={entry.status === 'checked_out' ? 'Checked Out' : 'Checked In'}
                      tone={entry.status === 'checked_out' ? 'neutral' : 'lime'}
                    />
                  </div>
                );
              })
            )}
          </SolidPanel>
        )}

        {tab === 'timeline' && (
          <SolidPanel className="p-4 space-y-3">
            {timeline.length === 0 ? (
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C] text-center py-4">
                No activity events recorded yet.
              </p>
            ) : (
              timeline.map((ev) => (
                <div key={ev.id} className="flex items-start gap-3 text-xs">
                  <div className="h-7 w-7 rounded-lg bg-[#82CB15]/12 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center shrink-0 mt-0.5">
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                        {ev.title}
                      </p>
                      <span className="font-mono text-[10px] text-[#525E56] dark:text-[#9AA39C] shrink-0">
                        {ev.dateMs > 0
                          ? new Date(ev.dateMs).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })
                          : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      {ev.subtitle}
                    </p>
                  </div>
                </div>
              ))
            )}
          </SolidPanel>
        )}
      </div>
    </Drawer>
  );
}
