import { useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Copy,
  CreditCard,
  Dumbbell,
  FileText,
  IndianRupee,
  KeyRound,
  MessageCircle,
  PauseCircle,
  Printer,
  RefreshCw,
  Save,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Payment } from '../../types/schema';
import { resolveRolePermissions } from '../../utils/tenant';
import {
  ActionButton,
  EmptyState,
  FilterBar,
  GlassCard,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';
import { RenewMembershipModal } from '../../components/owner/RenewMembershipModal';
import { PrintableInvoiceModal } from '../../components/owner/PrintableInvoiceModal';
import { computeMemberValidity, extractTimestampDate, formatLocalDateIso } from '../../utils/gymOperations';
import { formatCurrency } from '../../utils/tenant';
import { buildWhatsAppUrl, renderWhatsAppMessage } from '../../utils/billing';

type ProfileTab =
  | 'overview'
  | 'attendance'
  | 'payments'
  | 'installments'
  | 'wallet'
  | 'training'
  | 'notes';

function build35DayCalendar(visitedDates: Set<string>): Array<{ iso: string; visited: boolean; label: string }> {
  const days: Array<{ iso: string; visited: boolean; label: string }> = [];
  const today = new Date();
  for (let i = 34; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = formatLocalDateIso(d);
    days.push({
      iso,
      visited: visitedDates.has(iso),
      label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    });
  }
  return days;
}

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { tenant, role, realRole } = useAuth();
  const toast = useToast();
  const {
    members,
    plans,
    payments,
    attendance,
    rolePermissions: contextPermissions,
    renewMember,
    freezeMember,
    recordCheckIn,
    markReminderSent,
    issueMemberClaimCode,
  } = useOutletContext<OwnerOutletContext>();

  const effectiveRole = role ?? realRole ?? 'owner';
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canViewPhones =
    effectiveRole !== 'receptionist' || rolePermissions.receptionist.canViewMemberPhones;
  const canFreeze =
    effectiveRole === 'owner' ||
    effectiveRole === 'super_admin' ||
    (effectiveRole === 'manager'
      ? rolePermissions.manager.canFreezeMembers
      : rolePermissions.receptionist.canFreezeMembers);

  const currency = tenant?.currency ?? 'INR';
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [renewOpen, setRenewOpen] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [issuingClaimCode, setIssuingClaimCode] = useState(false);
  const [issuedClaim, setIssuedClaim] = useState<{
    claimCode: string;
    expiresAt: string;
    expiryMinutes: number;
    maxAttempts: number;
    lockoutMinutes: number;
  } | null>(null);
  const notesStorageKey = `fixia_member_notes_${tenant?.id || 'default'}_${id || 'none'}`;
  const [staffNote, setStaffNote] = useState('');
  const [savedNotes, setSavedNotes] = useState<Array<{ id: string; text: string; createdAt: string }>>(() => {
    if (typeof window === 'undefined' || !id) return [];
    try {
      const raw = localStorage.getItem(`fixia_member_notes_${tenant?.id || 'default'}_${id}`);
      return raw ? (JSON.parse(raw) as Array<{ id: string; text: string; createdAt: string }>) : [];
    } catch {
      return [];
    }
  });

  const member = useMemo(
    () => members.find((m) => m.id === id) ?? null,
    [members, id],
  );

  const memberPayments = useMemo(
    () =>
      payments
        .filter((p) => p.memberId === id)
        .sort((a, b) => {
          const da = extractTimestampDate(a.paidAt ?? a.createdAt)?.getTime() ?? 0;
          const db = extractTimestampDate(b.paidAt ?? b.createdAt)?.getTime() ?? 0;
          return db - da;
        }),
    [payments, id],
  );

  const memberAttendance = useMemo(
    () =>
      attendance
        .filter((a) => a.memberId === id)
        .sort((a, b) => {
          const da = extractTimestampDate(a.checkInTime ?? a.checkedInAt)?.getTime() ?? 0;
          const db = extractTimestampDate(b.checkInTime ?? b.checkedInAt)?.getTime() ?? 0;
          return db - da;
        }),
    [attendance, id],
  );

  const visitedDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const entry of memberAttendance) {
      if (entry.dateIso) set.add(entry.dateIso);
    }
    return set;
  }, [memberAttendance]);

  const calendarDays = useMemo(() => build35DayCalendar(visitedDateSet), [visitedDateSet]);
  const totalPaid = useMemo(
    () => memberPayments.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0),
    [memberPayments],
  );

  if (!member) {
    return (
      <div className="space-y-4">
        <Link
          to={`/owner/members${location.search}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Members Directory
        </Link>
        <EmptyState
          icon={UserCheck}
          title="Member profile not found"
          description="This member ID could not be located in the active gym workspace."
          action={
            <Link to={`/owner/members${location.search}`}>
              <ActionButton variant="primary" size="sm">
                Return to Directory
              </ActionButton>
            </Link>
          }
        />
      </div>
    );
  }

  const validity = computeMemberValidity(member.expiryDate, member.status);
  const waUrl = member.phone
    ? buildWhatsAppUrl(
        member.phone,
        renderWhatsAppMessage(
          tenant?.whatsappTemplate ||
            'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew now to keep training!',
          {
            name: member.name,
            plan: member.planName || 'Membership',
            gym: tenant?.name || 'our gym',
            expiry: member.expiryDate,
          },
        ),
      )
    : null;

  const handleSaveNote = () => {
    const trimmed = staffNote.trim();
    if (!trimmed) return;
    const nextNotes = [
      { id: `note_${Date.now()}`, text: trimmed, createdAt: formatLocalDateIso() },
      ...savedNotes,
    ];
    setSavedNotes(nextNotes);
    try {
      localStorage.setItem(notesStorageKey, JSON.stringify(nextNotes));
    } catch {
      // ignore storage quota errors
    }
    setStaffNote('');
    toast.success('Staff note saved to member timeline.');
  };

  return (
    <div className="space-y-5" data-testid="member-detail-page">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/owner/members${location.search}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Members Directory
        </Link>
        <StatusBadge
          label={
            validity.category === 'active'
              ? `Active · ${validity.daysRemaining}d left`
              : validity.category === 'expiring'
                ? `Expiring in ${validity.daysRemaining}d`
                : validity.category === 'paused'
                  ? 'Frozen'
                  : `Overdue ${validity.daysOverdue}d`
          }
          tone={
            validity.category === 'active'
              ? 'green'
              : validity.category === 'expiring'
                ? 'amber'
                : validity.category === 'paused'
                  ? 'neutral'
                  : 'rose'
          }
        />
      </div>

      <PageHeader
        eyebrow={`Member 360 · ${member.id}`}
        title={member.name}
        subtitle={`${member.planName || 'Unassigned Plan'} · ${
          canViewPhones ? member.phone || member.email || 'No contact on file' : member.email || 'Contact masked'
        }`}
        actions={
          <>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={UserCheck}
              onClick={() =>
                void recordCheckIn(member, 'Manual')
                  .then(() => toast.success(`Checked in ${member.name} at front desk.`))
                  .catch((err) =>
                    toast.error(err instanceof Error ? err.message : 'Unable to check in member.'),
                  )
              }
            >
              Check In
            </ActionButton>
            {canFreeze && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon={PauseCircle}
                onClick={() =>
                  void freezeMember(member.id, 7, 'Desk vacation freeze')
                    .then(() => toast.info(`Paused ${member.name} for 7 days.`))
                    .catch((err) =>
                      toast.error(err instanceof Error ? err.message : 'Unable to freeze membership.'),
                    )
                }
              >
                Freeze 7d
              </ActionButton>
            )}
            {canViewPhones && waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  void markReminderSent(member.id).catch((err) =>
                    toast.error(err instanceof Error ? err.message : 'Unable to mark reminder.'),
                  )
                }
                className="h-9 px-3 rounded-xl bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            )}
            <ActionButton
              variant="secondary"
              size="sm"
              icon={KeyRound}
              disabled={issuingClaimCode}
              data-testid="issue-member-claim-code-btn"
              onClick={() => {
                setIssuingClaimCode(true);
                void issueMemberClaimCode(member.id)
                  .then((res) => {
                    setIssuedClaim(res);
                    toast.success(`6-digit claim code ${res.claimCode} valid for ${res.expiryMinutes} minutes.`);
                  })
                  .catch((err) => {
                    toast.error(err instanceof Error ? err.message : 'Failed to generate claim code.');
                  })
                  .finally(() => setIssuingClaimCode(false));
              }}
            >
              {issuingClaimCode ? 'Generating…' : '6-Digit Claim Code'}
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              icon={RefreshCw}
              onClick={() => setRenewOpen(true)}
            >
              Renew Plan
            </ActionButton>
          </>
        }
      />

      {issuedClaim && (
        <SolidPanel
          data-testid="issued-member-claim-banner"
          className="p-4 border-[#82CB15]/40 bg-[#82CB15]/10 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#446E0B] dark:text-[#C6FF3D]">
              Active Member Claim Code · Expires in {issuedClaim.expiryMinutes} min
            </p>
            <div className="flex items-center gap-3 flex-wrap">
              <span
                data-testid="issued-claim-code-value"
                className="font-mono text-2xl font-bold tracking-[0.25em] text-[#0B0F14] dark:text-[#F5F7FA]"
              >
                {issuedClaim.claimCode}
              </span>
              <span className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                Gym Code: <strong className="font-mono">{tenant?.slug || tenant?.id}</strong> · Max{' '}
                {issuedClaim.maxAttempts} attempts (1-hour lockout on abuse)
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={Copy}
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  void navigator.clipboard.writeText(issuedClaim.claimCode);
                  toast.success('6-digit claim code copied.');
                }
              }}
            >
              Copy Code
            </ActionButton>
            {member.phone && (() => {
              const claimWaHref = buildWhatsAppUrl(
                member.phone,
                `Hi ${member.name}, use Gym Code "${tenant?.slug || tenant?.id}" and 6-digit Claim Code ${issuedClaim.claimCode} on Fixia GymOS to link your membership pass. Expires in ${issuedClaim.expiryMinutes} minutes.`,
              );
              return claimWaHref ? (
                <a
                  href={claimWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Send via WhatsApp
                </a>
              ) : null;
            })()}
          </div>
        </SolidPanel>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Membership Expiry"
          value={member.expiryDate || '—'}
          hint={validity.isExpired ? `${validity.daysOverdue}d overdue` : `${validity.daysRemaining}d remaining`}
          accent
        />
        <MetricCard
          label="Lifetime Paid"
          value={formatCurrency(totalPaid, currency)}
          hint={`${memberPayments.length} invoice${memberPayments.length === 1 ? '' : 's'}`}
        />
        <MetricCard
          label="Total Check-Ins"
          value={memberAttendance.length}
          hint="Verified sessions"
        />
        <MetricCard
          label="Wallet Credit"
          value={formatCurrency(member.walletBalance ?? 0, currency)}
          hint="Usable on store & renewals"
        />
      </div>

      <GlassCard className="p-2.5 sm:p-3">
        <FilterBar<ProfileTab>
          ariaLabel="Member 360 profile sections"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { id: 'overview', label: 'Overview' },
            { id: 'attendance', label: 'Attendance', count: memberAttendance.length },
            { id: 'payments', label: 'Payments', count: memberPayments.length },
            { id: 'installments', label: 'Installments' },
            { id: 'wallet', label: 'Wallet' },
            { id: 'training', label: 'Training' },
            { id: 'notes', label: 'Notes', count: savedNotes.length },
          ]}
        />
      </GlassCard>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SolidPanel title="Member Identity & Contact" subtitle="Core CRM record">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] p-3">
                <dt className="text-[11px] uppercase tracking-wider text-[#5A6778] dark:text-[#8B97A8]">Email</dt>
                <dd className="font-mono text-xs mt-1 truncate">{member.email || 'Not provided'}</dd>
              </div>
              <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] p-3">
                <dt className="text-[11px] uppercase tracking-wider text-[#5A6778] dark:text-[#8B97A8]">Phone</dt>
                <dd className="font-mono text-xs mt-1 tabular-nums">{member.phone || 'Not provided'}</dd>
              </div>
              <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] p-3">
                <dt className="text-[11px] uppercase tracking-wider text-[#5A6778] dark:text-[#8B97A8]">Start Date</dt>
                <dd className="font-mono text-xs mt-1 tabular-nums">{member.startDate || '—'}</dd>
              </div>
              <div className="rounded-xl bg-black/[0.025] dark:bg-white/[0.03] p-3">
                <dt className="text-[11px] uppercase tracking-wider text-[#5A6778] dark:text-[#8B97A8]">Emergency Contact</dt>
                <dd className="text-xs mt-1">{member.emergencyContact || 'Not recorded'}</dd>
              </div>
            </dl>
          </SolidPanel>

          <SolidPanel title="Active Membership Summary" subtitle="Plan status & portal linkage">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-black/6 dark:border-white/8">
                <span className="text-[#5A6778] dark:text-[#8B97A8]">Plan</span>
                <span className="font-bold text-sm">{member.planName || 'Unassigned'}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-black/6 dark:border-white/8">
                <span className="text-[#5A6778] dark:text-[#8B97A8]">Member App Account</span>
                <StatusBadge
                  label={member.uid ? 'Claimed & Linked' : 'Awaiting Member Claim'}
                  tone={member.uid ? 'green' : 'amber'}
                />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-black/6 dark:border-white/8">
                <span className="text-[#5A6778] dark:text-[#8B97A8]">Freeze Days Used</span>
                <span className="font-mono tabular-nums font-semibold">{member.freezeDaysUsed ?? 0} days</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[#5A6778] dark:text-[#8B97A8]">Last Renewal Reminder</span>
                <span className="font-mono tabular-nums">
                  {member.lastReminderSentAt ? String(member.lastReminderSentAt).slice(0, 10) : 'Never sent'}
                </span>
              </div>
            </div>
          </SolidPanel>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <SolidPanel
            title="35-Day Attendance Heatmap"
            subtitle="Daily check-in consistency (Volt Lime = attended)"
          >
            <div className="grid grid-cols-7 gap-2 max-w-md">
              {calendarDays.map((day) => (
                <div
                  key={day.iso}
                  title={`${day.label}: ${day.visited ? 'Checked in' : 'Rest day'}`}
                  className={[
                    'h-9 rounded-lg border text-[10px] font-mono tabular-nums flex items-center justify-center',
                    day.visited
                      ? 'bg-[#C6FF3D] text-[#0B0F14] border-[#C6FF3D] font-bold'
                      : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/6 dark:border-white/8 text-[#5A6778] dark:text-[#8B97A8]',
                  ].join(' ')}
                >
                  {day.iso.slice(8)}
                </div>
              ))}
            </div>
          </SolidPanel>

          <SolidPanel title="Recent Attendance Sessions" subtitle="Check-in method, timestamp & session duration">
            {memberAttendance.length === 0 ? (
              <p className="text-xs text-[#5A6778] dark:text-[#8B97A8] py-4">
                No check-ins logged for {member.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-black/6 dark:divide-white/8">
                {memberAttendance.map((entry) => (
                  <div key={entry.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <CalendarCheck2 className="h-4 w-4 text-[#5B8500] dark:text-[#C6FF3D]" />
                      <div>
                        <p className="font-semibold font-mono tabular-nums">{entry.dateIso}</p>
                        <p className="text-[#5A6778] dark:text-[#8B97A8]">
                          Method: {entry.method} {entry.durationMinutes ? `· ${entry.durationMinutes} min` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      label={entry.status === 'checked_in' ? 'In Gym Now' : 'Completed'}
                      tone={entry.status === 'checked_in' ? 'lime' : 'green'}
                    />
                  </div>
                ))}
              </div>
            )}
          </SolidPanel>
        </div>
      )}

      {activeTab === 'payments' && (
        <SolidPanel title="Payment History & GST Invoices" subtitle="Tap Print GST Invoice on any paid receipt">
          {memberPayments.length === 0 ? (
            <p className="text-xs text-[#5A6778] dark:text-[#8B97A8] py-4">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {memberPayments.map((pay) => (
                <div key={pay.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{pay.planName}</p>
                    <p className="text-xs font-mono text-[#5A6778] dark:text-[#8B97A8] tabular-nums">
                      {pay.invoiceNo || pay.id} · {pay.method} · {String(pay.paidAt || pay.createdAt || '').slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold tabular-nums text-sm">
                      {formatCurrency(pay.amount, pay.currency || currency)}
                    </span>
                    <StatusBadge label={pay.status.toUpperCase()} tone={pay.status === 'paid' ? 'green' : 'amber'} />
                    <ActionButton
                      variant="secondary"
                      size="sm"
                      icon={Printer}
                      onClick={() => setReceiptPayment(pay)}
                    >
                      GST Invoice
                    </ActionButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SolidPanel>
      )}

      {activeTab === 'installments' && (
        <SolidPanel title="Installment & EMI Schedule" subtitle="Split-payment tracking for annual & PT packages">
          <div className="rounded-xl border border-black/8 dark:border-white/8 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CreditCard className="h-5 w-5 text-[#5B8500] dark:text-[#C6FF3D]" />
              <div>
                <p className="text-sm font-bold">No Pending Installments</p>
                <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                  Current {member.planName || 'plan'} is paid in full. Configure multi-part EMIs from Finance & POS.
                </p>
              </div>
            </div>
            <StatusBadge label="₹0 Due" tone="green" />
          </div>
        </SolidPanel>
      )}

      {activeTab === 'wallet' && (
        <SolidPanel title="Prepaid Wallet Ledger" subtitle="Credits usable toward supplements, smoothies & renewals">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-black/[0.025] dark:bg-white/[0.03] p-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#C6FF3D]/15 text-[#5B8500] dark:text-[#C6FF3D] flex items-center justify-center">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">Available Prepaid Balance</p>
                <p className="font-display text-2xl font-bold tabular-nums">
                  {formatCurrency(member.walletBalance ?? 0, currency)}
                </p>
              </div>
            </div>
            <Link to={`/owner/finance${location.search}`}>
              <ActionButton variant="secondary" size="sm" icon={IndianRupee}>
                Top Up in Finance
              </ActionButton>
            </Link>
          </div>
        </SolidPanel>
      )}

      {activeTab === 'training' && (
        <SolidPanel title="Training Split & Coach Assignment" subtitle="Connected to Trainer Portal & Member Muscle Explorer">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-black/8 dark:border-white/8 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#5B8500] dark:text-[#C6FF3D]">
                <Dumbbell className="h-4 w-4" />
                Active Membership Plan
              </div>
              <p className="text-sm font-bold">{member.planName || 'No Plan Assigned'}</p>
              <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                Status: {member.status} · Valid through {member.expiryDate || 'N/A'}.
              </p>
            </div>
            <div className="rounded-xl border border-black/8 dark:border-white/8 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#3DD6FF]">
                <CheckCircle2 className="h-4 w-4" />
                Coach Assignment
              </div>
              <p className="text-sm font-bold">
                {member.assignedTrainerUid ? `Coach UID: ${member.assignedTrainerUid.slice(0, 8)}...` : 'No Dedicated Coach Assigned'}
              </p>
              <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                Assign a floor coach or AI workout draft from the Trainer workspace.
              </p>
            </div>
          </div>
        </SolidPanel>
      )}

      {activeTab === 'notes' && (
        <SolidPanel title="Front-Desk & Coach Notes" subtitle="Internal operational notes visible only to gym staff">
          <div className="space-y-4">
            <div className="space-y-2">
              <textarea
                rows={3}
                value={staffNote}
                onChange={(e) => setStaffNote(e.target.value)}
                placeholder="Log injury considerations, preferred slot, or payment follow-up notes..."
                className="w-full rounded-xl bg-white dark:bg-[#0B0F14] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:border-[#C6FF3D]"
              />
              <div className="flex justify-end">
                <ActionButton variant="primary" size="sm" icon={Save} onClick={handleSaveNote}>
                  Save Staff Note
                </ActionButton>
              </div>
            </div>
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {savedNotes.map((n) => (
                <div key={n.id} className="py-3 flex items-start gap-2.5 text-xs">
                  <FileText className="h-4 w-4 text-[#5A6778] dark:text-[#8B97A8] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[#0B0F14] dark:text-[#F5F7FA] leading-relaxed">{n.text}</p>
                    <p className="font-mono text-[11px] text-[#5A6778] dark:text-[#8B97A8] mt-1 tabular-nums">
                      Logged {n.createdAt}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SolidPanel>
      )}

      <RenewMembershipModal
        open={renewOpen}
        member={member}
        plans={plans}
        currency={currency}
        onClose={() => setRenewOpen(false)}
        onConfirm={async (input) => {
          await renewMember(input);
          toast.success(`Renewed ${input.member.name} on ${input.plan.name}.`);
        }}
      />

      <PrintableInvoiceModal
        payment={receiptPayment}
        tenant={tenant}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
