import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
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
import type { SuperAdminOutletContext } from './SuperAdminLayout';

export function SuperAdminBilling() {
  const {
    saasPayments,
    inquiries,
    updatingId,
    notice,
    reviewSaasUtr,
    updateInquiryStatus,
  } = useOutletContext<SuperAdminOutletContext>();

  const [error, setError] = useState<string | null>(null);
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);

  const sortedPayments = [...saasPayments].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );
  const pendingApprovals = sortedPayments.filter((p) => p.status === 'pending_verification');
  const sortedInquiries = [...inquiries].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );

  const handleReview = async (orderId: string, decision: 'approve' | 'reject') => {
    setError(null);
    try {
      await reviewSaasUtr(orderId, decision);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review payment.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
          Platform Revenue &amp; Leads
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">
          Billing Approvals &amp; Onboarding Inquiries
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Verify incoming 12-digit UTRs paid to Fixia GMS, inspect SaaS invoices, and manage incoming gym demo requests.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82cb15]/40 bg-[#82cb15]/10 px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Pending UTR Verification Queue */}
      <section className="rounded-2xl border-2 border-[#82cb15]/40 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#82cb15]" />
            <h3 className="text-base font-bold">
              Pending UPI Approvals ({pendingApprovals.length})
            </h3>
          </div>
          <span className="text-xs text-zinc-500">Match UTR in bank app before approving</span>
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            All caught up! No pending UTR verification requests right now.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {pendingApprovals.map((pay) => {
              const busy = updatingId === pay.id;
              return (
                <div
                  key={pay.id}
                  className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{pay.tenantName}</span>
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 font-mono text-[11px]">
                        {pay.paymentType === 'onboarding_and_month_1'
                          ? 'Setup + Month 1 (₹4,999)'
                          : 'Monthly Renewal (₹999)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 font-mono">
                      <span>Order: {pay.orderId}</span>
                      <span>Owner: {pay.ownerEmail}</span>
                      {pay.utr && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(pay.utr!);
                            setCopiedUtr(pay.utr!);
                            window.setTimeout(() => setCopiedUtr(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 text-[#65a30d] dark:text-[#82cb15] font-bold cursor-pointer"
                        >
                          UTR: {pay.utr}
                          <Copy className="h-3 w-3" />
                          {copiedUtr === pay.utr ? 'Copied' : ''}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview(pay.id, 'approve')}
                      className="h-9 px-4 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReview(pay.id, 'reject')}
                      className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SaaS Revenue Ledger */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
          <WalletCards className="h-4 w-4 text-[#82cb15]" />
          <h3 className="text-base font-bold">All Fixia GMS Subscription Orders</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-zinc-50 dark:bg-[#0a0c10] text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-6 py-3">Order ID</th>
                <th className="px-6 py-3">Gym</th>
                <th className="px-6 py-3">Type</th>
                <th className="px-6 py-3">Gateway / Ref</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {sortedPayments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-zinc-500">
                    No Fixia GMS subscription transactions yet.
                  </td>
                </tr>
              ) : (
                sortedPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-6 py-3 font-mono text-xs">{pay.orderId}</td>
                    <td className="px-6 py-3 font-semibold">{pay.tenantName}</td>
                    <td className="px-6 py-3 text-xs">
                      {pay.paymentType === 'onboarding_and_month_1' ? 'Setup + M1' : 'Renewal'}
                    </td>
                    <td className="px-6 py-3 font-mono text-xs">
                      {pay.gateway === 'cashfree' ? 'Cashfree' : 'UPI'}{' '}
                      {pay.utr ? `· ${pay.utr}` : pay.gatewayPaymentId ? `· ${pay.gatewayPaymentId}` : ''}
                    </td>
                    <td className="px-6 py-3 font-mono font-bold tabular-nums">
                      ₹{Number(pay.amountInr).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-3 capitalize text-xs font-semibold">
                      {pay.status.replace('_', ' ')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Onboarding Inquiries */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#82cb15]" />
            <h3 className="text-base font-bold">
              Website Demo &amp; Onboarding Inquiries ({sortedInquiries.length})
            </h3>
          </div>
        </div>

        {sortedInquiries.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No website demo requests submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {sortedInquiries.map((inq) => {
              const waUrl = buildWhatsAppUrl(
                inq.phone,
                `Hi ${inq.ownerName}, thanks for contacting Fixia GMS about ${inq.gymName}! Ready for a quick walkthrough?`,
              );
              return (
                <div
                  key={inq.id}
                  className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-sm">{inq.gymName}</p>
                      <span className="text-xs text-zinc-500">by {inq.ownerName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold capitalize">
                        {inq.status}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-zinc-500">
                      {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                    </p>
                    {inq.notes && <p className="text-xs text-zinc-600 dark:text-zinc-300">{inq.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-8 px-3 rounded-lg bg-[#25d366]/15 text-[#15803d] dark:text-[#25d366] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    {inq.status === 'new' && (
                      <button
                        type="button"
                        onClick={() => void updateInquiryStatus(inq.id, 'contacted')}
                        className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium cursor-pointer"
                      >
                        Mark Contacted
                      </button>
                    )}
                    {inq.status !== 'onboarded' && (
                      <button
                        type="button"
                        onClick={() => void updateInquiryStatus(inq.id, 'onboarded')}
                        className="h-8 px-3 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
                      >
                        Mark Onboarded
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
