import { useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageCircle,
  QrCode,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { AddMemberModal } from '../../components/owner/AddMemberModal';
import { CsvImportModal } from '../../components/owner/CsvImportModal';
import { RenewMembershipModal } from '../../components/owner/RenewMembershipModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Member, Payment } from '../../types/schema';
import {
  computeMemberValidity,
  extractTimestampDate,
  filterMembersList,
  type MemberFilterTab,
} from '../../utils/gymOperations';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  isRemindedToday,
} from '../../utils/billing';
import { canAddActiveMember, formatCurrency } from '../../utils/tenant';

const FILTER_TABS: Array<{ id: MemberFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'expiring', label: 'Expiring in 7 Days' },
  { id: 'expired', label: 'Expired' },
];

export function MembersPage() {
  const { tenant } = useAuth();
  const { plans, members, payments, loading, addMember, renewMember, markReminderSent, importMembersCsv } =
    useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';
  const gymName = tenant?.name || 'our gym';

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<MemberFilterTab>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  // Drawer & Renewal state
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [renewTarget, setRenewTarget] = useState<Member | null>(null);
  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);

  const memberQuota = useMemo(
    () => canAddActiveMember(tenant, members),
    [tenant, members],
  );

  const filterCounts = useMemo(() => {
    const now = new Date();
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const member of members) {
      const validity = computeMemberValidity(member.expiryDate, member.status, now);
      if (validity.isExpired) expired += 1;
      else if (validity.category !== 'paused' && validity.category !== 'pending') active += 1;
      if (validity.isExpiringSoon) expiring += 1;
    }
    return { all: members.length, active, expiring, expired };
  }, [members]);

  const filteredMembers = useMemo(
    () => filterMembersList(members, searchQuery, filterTab),
    [members, searchQuery, filterTab],
  );

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId],
  );

  const memberPayments = useMemo<Payment[]>(() => {
    if (!selectedMember) return [];
    return payments
      .filter((p) => p.memberId === selectedMember.id)
      .sort((a, b) => {
        const msA =
          (extractTimestampDate(a.paidAt) ?? extractTimestampDate(a.createdAt))?.getTime() ?? 0;
        const msB =
          (extractTimestampDate(b.paidAt) ?? extractTimestampDate(b.createdAt))?.getTime() ?? 0;
        return msB - msA;
      });
  }, [payments, selectedMember]);

  const selectedMemberWaUrl = useMemo(() => {
    if (!selectedMember) return null;
    const message = buildWhatsAppMessage(tenant?.whatsappTemplate, {
      name: selectedMember.name,
      gym: gymName,
      plan: selectedMember.planName || 'Membership',
      expiry: selectedMember.expiryDate,
    });
    return buildWhatsAppUrl(selectedMember.phone, message);
  }, [selectedMember, tenant?.whatsappTemplate, gymName]);

  const handleDownloadQrPass = () => {
    if (!selectedMember || !qrCanvasWrapperRef.current) return;
    const qrCanvas = qrCanvasWrapperRef.current.querySelector('canvas');
    if (!qrCanvas) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 420;
    exportCanvas.height = 520;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tenant?.name || 'Fixia GMS', 210, 46);

    ctx.fillStyle = '#52525b';
    ctx.font = '14px sans-serif';
    ctx.fillText(selectedMember.name, 210, 74);

    ctx.drawImage(qrCanvas, 85, 102, 250, 250);

    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(selectedMember.qrCodeToken || selectedMember.id, 210, 396);

    ctx.fillStyle = '#71717a';
    ctx.font = '13px sans-serif';
    ctx.fillText(
      `${selectedMember.planName || 'Membership'} · Valid until ${selectedMember.expiryDate}`,
      210,
      432,
    );

    const link = document.createElement('a');
    const safeName = selectedMember.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `qr-pass-${safeName || selectedMember.id}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {filterCounts.active} active · {filterCounts.expiring} expiring in 7 days ·{' '}
            {filterCounts.expired} expired
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">Members</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Enroll members, monitor dynamic expiry windows, and issue QR access passes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#82cb15]" aria-hidden="true" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="h-10 px-4 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add Member
          </button>
        </div>
      </div>

      {tenant?.saasPlan === 'starter' && !memberQuota.allowed && (
        <div
          data-testid="starter-member-quota-banner"
          className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          Member quota reached on legacy plan. Upgrade to All-Inclusive Fixia GMS for unlimited active members.
        </div>
      )}

      {/* Search & Segmented Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="member-search" className="sr-only">
            Search members by name or phone
          </label>
          <input
            id="member-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name or phone..."
            className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div
          role="group"
          aria-label="Filter members by membership status"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 self-start"
        >
          {FILTER_TABS.map((tab) => {
            const active = filterTab === tab.id;
            const count = filterCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={[
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-emerald-600 text-white dark:bg-lime-400 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                ].join(' ')}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500">
          Loading members directory...
        </div>
      ) : members.length === 0 ? (
        <EmptyStateCard
          icon={Users}
          title="No members added yet"
          description="Add your first gym member, assign a plan, and automatically generate their QR pass and initial invoice."
          actionLabel="Add Member"
          onAction={() => setAddOpen(true)}
        />
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
          <p className="text-sm font-semibold">No members match your current filter</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Clear your search query or switch back to All members.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterTab('all');
            }}
            className="mt-2 h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="py-3.5 px-5">Member</th>
                  <th className="py-3.5 px-4">Plan</th>
                  <th className="py-3.5 px-4">Expiry Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Pass</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                {filteredMembers.map((member) => {
                  const validity = computeMemberValidity(member.expiryDate, member.status);
                  return (
                    <tr
                      key={member.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(member.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-semibold text-zinc-950 dark:text-zinc-50 group-hover:text-emerald-700 dark:group-hover:text-lime-400 transition-colors">
                            {member.name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {member.phone || member.email || 'No contact listed'}
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          {member.planName || 'Membership'}
                        </p>
                        {member.qrCodeToken && (
                          <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {member.qrCodeToken}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                        {member.expiryDate}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {validity.category === 'pending' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Pending Activation
                          </span>
                        ) : validity.category === 'paused' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            Paused
                          </span>
                        ) : validity.isExpired ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Expired ({validity.daysOverdue}d ago)
                          </span>
                        ) : validity.isExpiringSoon ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Expiring in {validity.daysRemaining}d
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-lime-400 whitespace-nowrap">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Active ({validity.daysRemaining}d left)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(member.id)}
                          aria-label={`View ${member.name} QR pass and details`}
                          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 dark:hover:border-lime-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AddMemberModal
        open={addOpen}
        plans={plans}
        currency={currency}
        limitReachedReason={memberQuota.allowed ? null : (memberQuota.reason ?? null)}
        onClose={() => setAddOpen(false)}
        onSubmit={addMember}
        onSuccess={(created) => setSelectedMemberId(created.id)}
      />

      {/* Member Detail Slide-Over Drawer */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-member-name"
        >
          <div className="w-full max-w-md h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 id="drawer-member-name" className="text-base font-bold truncate">
                  {selectedMember.name}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {selectedMember.phone || selectedMember.email || 'Member Pass'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMemberId(null)}
                aria-label="Close member details drawer"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Scannable QR Pass */}
              <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-5 flex flex-col items-center gap-4">
                <div
                  ref={qrCanvasWrapperRef}
                  className="rounded-xl bg-white p-4 border border-zinc-200"
                >
                  <QRCodeCanvas
                    value={selectedMember.qrCodeToken || selectedMember.id}
                    size={172}
                    level="M"
                    bgColor="#ffffff"
                    fgColor="#09090b"
                  />
                </div>
                <div className="text-center">
                  <p className="font-mono text-xs font-semibold tracking-wide text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {selectedMember.qrCodeToken || selectedMember.id}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {selectedMember.planName || 'Membership'} · Valid until{' '}
                    <span className="font-mono tabular-nums">{selectedMember.expiryDate}</span>
                  </p>
                </div>

                <div className="w-full grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadQrPass}
                    className="h-10 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download QR Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenewTarget(selectedMember)}
                    className="h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Renew Plan
                  </button>
                </div>

                {/* 1-Click WhatsApp Reminder Action */}
                <div className="w-full pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                  {selectedMemberWaUrl ? (
                    <a
                      href={selectedMemberWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void markReminderSent(selectedMember.id)}
                      className="flex-1 h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Send WhatsApp
                    </a>
                  ) : (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      No phone number saved for WhatsApp
                    </span>
                  )}

                  {isRemindedToday(selectedMember.lastReminderSentAt) && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-lime-400 whitespace-nowrap shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Reminded today
                    </span>
                  )}
                </div>
              </section>

              {/* Membership Info */}
              <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Status</span>
                  {(() => {
                    const validity = computeMemberValidity(
                      selectedMember.expiryDate,
                      selectedMember.status,
                    );
                    if (validity.category === 'pending') {
                      return (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          Pending Activation
                        </span>
                      );
                    }
                    if (validity.category === 'paused') {
                      return (
                        <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                          Paused
                        </span>
                      );
                    }
                    if (validity.isExpired) {
                      return (
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          Expired ({validity.daysOverdue}d overdue)
                        </span>
                      );
                    }
                    if (validity.isExpiringSoon) {
                      return (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          Expiring in {validity.daysRemaining} days
                        </span>
                      );
                    }
                    return (
                      <span className="font-semibold text-emerald-700 dark:text-lime-400">
                        Active ({validity.daysRemaining} days remaining)
                      </span>
                    );
                  })()}
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Start Date</span>
                  <span className="font-mono tabular-nums">
                    {selectedMember.startDate || '—'}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Expiry Date</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {selectedMember.expiryDate}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Email</span>
                  <span className="truncate">{selectedMember.email || '—'}</span>
                </div>
              </section>

              {/* Payment History */}
              <section className="space-y-3">
                <h4 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Payment History
                </h4>
                {memberPayments.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
                    No payments recorded for this member yet.
                  </p>
                ) : (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                    {memberPayments.map((payment) => {
                      const dt =
                        extractTimestampDate(payment.paidAt) ??
                        extractTimestampDate(payment.createdAt);
                      return (
                        <div
                          key={payment.id}
                          className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">
                              {payment.planName || 'Membership Payment'}
                            </p>
                            <p className="text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                              {payment.invoiceNo || payment.id.slice(0, 8)} ·{' '}
                              {String(payment.method).toUpperCase()} ·{' '}
                              {dt ? dt.toLocaleDateString() : 'Today'}
                            </p>
                          </div>
                          <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-lime-400 shrink-0">
                            {formatCurrency(payment.amount, payment.currency || currency)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <RenewMembershipModal
        open={Boolean(renewTarget)}
        member={renewTarget}
        plans={plans}
        currency={currency}
        onClose={() => setRenewTarget(null)}
        onConfirm={async (input) => {
          await renewMember(input);
        }}
      />

      <CsvImportModal
        open={csvOpen}
        plans={plans}
        onClose={() => setCsvOpen(false)}
        onImport={importMembersCsv}
      />
    </div>
  );
}
