import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  WalletCards,
  XCircle,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../../utils/billing';
import type { SaasPayment } from '../../types/schema';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import {
  ActionButton,
  EmptyState,
  GlassCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';

export function SuperAdminBilling() {
  const {
    saasPayments,
    inquiries,
    updatingId,
    notice,
    reviewSaasUtr,
    updateInquiryStatus,
  } = useOutletContext<SuperAdminOutletContext>();
  const { toast } = useToast();

  const [error, setError] = useState<string | null>(null);
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);

  const sortedPayments = useMemo(
    () =>
      [...saasPayments].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      ),
    [saasPayments],
  );
  const pendingApprovals = useMemo(
    () => sortedPayments.filter((p) => p.status === 'pending_verification'),
    [sortedPayments],
  );
  const sortedInquiries = useMemo(
    () =>
      [...inquiries].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt)),
      ),
    [inquiries],
  );

  const handleReview = async (orderId: string, decision: 'approve' | 'reject') => {
    setError(null);
    try {
      await reviewSaasUtr(orderId, decision);
      toast(
        decision === 'approve'
          ? `Approved order ${orderId} & extended subscription.`
          : `Rejected order ${orderId}.`,
        decision === 'approve' ? 'success' : 'info',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to review payment.';
      setError(msg);
      toast(msg, 'error');
    }
  };

  const paymentColumns: DataTableColumn<SaasPayment>[] = [
    {
      key: 'orderId',
      header: 'Order ID',
      sortable: true,
      sortValue: (p) => p.orderId,
      csvValue: (p) => p.orderId,
      cell: (p) => <span className="font-mono text-xs">{p.orderId}</span>,
    },
    {
      key: 'tenantName',
      header: 'Gym Workspace',
      sortable: true,
      sortValue: (p) => p.tenantName,
      csvValue: (p) => p.tenantName,
      cell: (p) => <span className="font-semibold text-zinc-950 dark:text-[#F5F7F5]">{p.tenantName}</span>,
    },
    {
      key: 'paymentType',
      header: 'Type',
      sortable: true,
      sortValue: (p) => p.paymentType,
      csvValue: (p) => (p.paymentType === 'onboarding_and_month_1' ? 'Setup + M1' : 'Renewal'),
      cell: (p) => (
        <span className="text-xs text-zinc-600 dark:text-[#9AA39C]">
          {p.paymentType === 'onboarding_and_month_1' ? 'Setup + Month 1' : 'Monthly Renewal'}
        </span>
      ),
    },
    {
      key: 'ref',
      header: 'Gateway / UTR',
      csvValue: (p) => `${p.gateway} ${p.utr || p.gatewayPaymentId || ''}`.trim(),
      cell: (p) => (
        <span className="font-mono text-xs text-zinc-600 dark:text-[#9AA39C]">
          {p.gateway === 'cashfree' ? 'Cashfree' : 'Direct UPI'}
          {p.utr ? ` · ${p.utr}` : p.gatewayPaymentId ? ` · ${p.gatewayPaymentId}` : ''}
        </span>
      ),
    },
    {
      key: 'amountInr',
      header: 'Amount',
      align: 'right',
      sortable: true,
      sortValue: (p) => Number(p.amountInr) || 0,
      csvValue: (p) => Number(p.amountInr) || 0,
      cell: (p) => (
        <span className="font-mono font-bold tabular-nums text-zinc-950 dark:text-[#F5F7F5]">
          ₹{Number(p.amountInr).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (p) => p.status,
      csvValue: (p) => p.status,
      cell: (p) => (
        <StatusBadge
          tone={
            p.status === 'paid'
              ? 'lime'
              : p.status === 'pending_verification'
                ? 'amber'
                : 'danger'
          }
        >
          {p.status.replace('_', ' ')}
        </StatusBadge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Revenue & Leads"
        title="Billing Approvals & Onboarding Inquiries"
        subtitle="Verify incoming 12-digit UTR claims paid to Fixia GymOS, export SaaS orders, and convert website demo requests."
      />

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82CB15]/35 bg-[#82CB15]/10 px-4 py-3 text-sm text-zinc-900 dark:text-[#F5F7F5]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Pending UTR Verification Queue (Glass highlight) */}
      <GlassCard className="p-0 overflow-hidden border-[#82CB15]/35">
        <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] flex items-center justify-center">
              <Clock className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F7F5]">
                Pending UPI Approvals ({pendingApprovals.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                Match 12-digit UTR in your bank app before activating
              </p>
            </div>
          </div>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500 dark:text-[#9AA39C]">
            All caught up — no pending UTR verification requests right now.
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {pendingApprovals.map((pay) => {
              const busy = updatingId === pay.id;
              return (
                <div
                  key={pay.id}
                  className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-zinc-950 dark:text-[#F5F7F5]">
                        {pay.tenantName}
                      </span>
                      <StatusBadge tone="lime">
                        {pay.paymentType === 'onboarding_and_month_1'
                          ? 'Setup + Month 1 (₹4,999)'
                          : 'Monthly Renewal (₹999)'}
                      </StatusBadge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-[#9AA39C] font-mono">
                      <span>Order: {pay.orderId}</span>
                      <span>Owner: {pay.ownerEmail}</span>
                      {pay.utr && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(pay.utr!);
                            setCopiedUtr(pay.utr!);
                            toast('Copied UTR to clipboard', 'info');
                            window.setTimeout(() => setCopiedUtr(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[#4D7C0F] dark:text-[#82CB15] font-bold cursor-pointer"
                        >
                          UTR: {pay.utr}
                          <Copy className="h-3 w-3" />
                          {copiedUtr === pay.utr ? 'Copied' : ''}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <ActionButton
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleReview(pay.id, 'approve')}
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Approve &amp; Activate
                    </ActionButton>
                    <ActionButton
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => void handleReview(pay.id, 'reject')}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </ActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* All Fixia GMS Subscription Orders (Solid DataTable with CSV export + mobile cards) */}
      <SolidPanel
        title="All Subscription Orders"
        subtitle={`${sortedPayments.length} order(s) recorded`}
        action={<WalletCards className="h-4 w-4 text-[#82CB15]" />}
      >
        <DataTable
          data={sortedPayments}
          columns={paymentColumns}
          getRowId={(p) => p.id}
          exportFileName="fixia-saas-orders"
          emptyState={
            <EmptyState
              icon={WalletCards}
              title="No subscription transactions yet"
              description="Approved Cashfree and Direct UPI gym payments will appear here."
            />
          }
          renderMobileCard={(pay) => (
            <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0A0C10] p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-zinc-950 dark:text-[#F5F7F5]">
                    {pay.tenantName}
                  </p>
                  <p className="text-xs font-mono text-zinc-500 dark:text-[#9AA39C]">
                    {pay.orderId}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    pay.status === 'paid'
                      ? 'lime'
                      : pay.status === 'pending_verification'
                        ? 'amber'
                        : 'danger'
                  }
                >
                  {pay.status.replace('_', ' ')}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 dark:text-[#9AA39C]">
                  {pay.paymentType === 'onboarding_and_month_1' ? 'Setup + M1' : 'Renewal'} ·{' '}
                  {pay.gateway === 'cashfree' ? 'Cashfree' : 'UPI'}
                </span>
                <span className="font-mono font-bold text-zinc-950 dark:text-[#F5F7F5] tabular-nums">
                  ₹{Number(pay.amountInr).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}
        />
      </SolidPanel>

      {/* Onboarding Inquiries */}
      <SolidPanel
        title={`Website Demo & Onboarding Inquiries (${sortedInquiries.length})`}
        subtitle="Convert inbound gym leads directly into provisioned workspaces"
        action={<Mail className="h-4 w-4 text-[#82CB15]" />}
        padded={false}
      >
        {sortedInquiries.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500 dark:text-[#9AA39C]">
            No website demo requests submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {sortedInquiries.map((inq) => {
              const waUrl = buildWhatsAppUrl(
                inq.phone,
                `Hi ${inq.ownerName}, thanks for contacting Fixia GymOS about ${inq.gymName}! Ready for a quick walkthrough?`,
              );
              return (
                <div
                  key={inq.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-sm text-zinc-950 dark:text-[#F5F7F5]">
                        {inq.gymName}
                      </p>
                      <span className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                        by {inq.ownerName}
                      </span>
                      <StatusBadge
                        tone={
                          inq.status === 'onboarded'
                            ? 'lime'
                            : inq.status === 'contacted'
                              ? 'emerald'
                              : 'amber'
                        }
                      >
                        {inq.status}
                      </StatusBadge>
                    </div>
                    <p className="text-xs font-mono text-zinc-500 dark:text-[#9AA39C]">
                      {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                    </p>
                    {inq.notes && (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">{inq.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-lg bg-[#20D477]/15 text-[#0F8A4B] dark:text-[#20D477] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    {inq.status === 'new' && (
                      <button
                        type="button"
                        onClick={() => void updateInquiryStatus(inq.id, 'contacted')}
                        className="h-8 px-3 rounded-lg border border-black/10 dark:border-white/10 text-xs font-medium cursor-pointer hover:border-[#82CB15]/50"
                      >
                        Mark Contacted
                      </button>
                    )}
                    {inq.status !== 'onboarded' && (
                      <>
                        <Link
                          to={`/super-admin/tenants?inquiryId=${encodeURIComponent(inq.id)}`}
                          className="h-8 px-3 rounded-lg bg-zinc-950 dark:bg-[#F5F7F5] text-white dark:text-[#080B0A] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Building2 className="h-3.5 w-3.5" />
                          1-Click Provision
                        </Link>
                        <button
                          type="button"
                          onClick={() => void updateInquiryStatus(inq.id, 'onboarded')}
                          className="h-8 px-3 rounded-lg bg-[#82CB15] text-[#080B0A] text-xs font-bold cursor-pointer"
                        >
                          Mark Onboarded
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SolidPanel>
    </div>
  );
}
