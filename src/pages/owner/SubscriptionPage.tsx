import { useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SaasCheckoutModal } from '../../components/billing/SaasCheckoutModal';
import type { SaasPayment } from '../../types/schema';
import { computeSubscriptionCheckoutAmount } from '../../utils/tenant';
import { extractTimestampDate } from '../../utils/gymOperations';
import type { OwnerOutletContext } from './OwnerLayout';

export function SubscriptionPage() {
  const { tenant, firebaseUser } = useAuth();
  const { saasPayments } = useOutletContext<OwnerOutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<SaasPayment | null>(null);
  const [verifyingCf, setVerifyingCf] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const cfOrderId = searchParams.get('cf_order_id');

  useEffect(() => {
    if (!cfOrderId || !firebaseUser) return;
    let cancelled = false;

    const verifyReturn = async () => {
      setVerifyingCf(true);
      setBannerErr(null);
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/billing/cashfree/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderId: cfOrderId }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          status?: string;
          error?: string;
        };
        if (!cancelled) {
          if (res.ok && data.status === 'paid') {
            setBannerMsg(
              `Order ${cfOrderId} verified! Your Fixia GMS plan has been extended +30 days.`,
            );
          } else if (data.error) {
            setBannerErr(data.error);
          }
          searchParams.delete('cf_order_id');
          setSearchParams(searchParams, { replace: true });
        }
      } catch (err) {
        if (!cancelled) {
          setBannerErr(err instanceof Error ? err.message : 'Unable to verify payment return.');
        }
      } finally {
        if (!cancelled) setVerifyingCf(false);
      }
    };

    void verifyReturn();
    return () => {
      cancelled = true;
    };
  }, [cfOrderId, firebaseUser, searchParams, setSearchParams]);

  if (!tenant) return null;

  const nextCharge = computeSubscriptionCheckoutAmount(tenant);
  const isTrialing = tenant.subscriptionStatus === 'trialing' || !tenant.onboardingFeePaid;
  const expiryDate = extractTimestampDate(
    isTrialing ? tenant.trialEndsAt : tenant.currentPeriodEnd,
  );
  const sortedPayments = [...saasPayments].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Fixia GMS Subscription</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Simple flat pricing: ₹4,999 one-time onboarding (incl. Month 1) + ₹999/month · Zero GST.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCheckoutOpen(true)}
          className="h-11 px-5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-xs"
        >
          <QrCode className="h-4 w-4" />
          {nextCharge.paymentType === 'onboarding_and_month_1'
            ? 'Activate Plan (₹4,999)'
            : 'Renew +30 Days (₹999)'}
        </button>
      </div>

      {verifyingCf && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex items-center gap-3 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#82cb15]" />
          <span>Confirming payment status for {cfOrderId}...</span>
        </div>
      )}

      {bannerMsg && (
        <div className="rounded-xl border border-[#82cb15]/40 bg-[#82cb15]/10 px-4 py-3 text-sm flex items-center gap-2.5 text-zinc-900 dark:text-zinc-100">
          <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {bannerErr && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {bannerErr}
        </div>
      )}

      {/* Plan Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Current Plan</p>
          <p className="text-xl font-bold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#82cb15]" />
            All-Inclusive Gym Plan
          </p>
          <p className="text-xs text-zinc-500">
            Status:{' '}
            <span className="font-semibold text-[#65a30d] dark:text-[#82cb15] capitalize">
              {tenant.subscriptionStatus || 'active'}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            {isTrialing ? 'Free Trial Ends' : 'Paid Access Until'}
          </p>
          <p className="text-xl font-bold font-mono tabular-nums">
            {expiryDate
              ? expiryDate.toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Active'}
          </p>
          <p className="text-xs text-zinc-500">
            {tenant.onboardingFeePaid
              ? 'One-time onboarding fee completed'
              : 'Onboarding fee due when trial finishes'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#82cb15]/40 bg-[#0a0c10] text-white p-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#82cb15]">
            Next Renewal Charge
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums">
            ₹{nextCharge.amountInr.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-zinc-400">
            Zero GST · Pay via UPI (<span className="font-mono text-zinc-200">fixiagms@nyes</span>) or Cards
          </p>
        </div>
      </div>

      {/* Billing History */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#82cb15]" />
            <h3 className="font-semibold text-base">Subscription Payment History</h3>
          </div>
          <span className="text-xs text-zinc-500 inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#82cb15]" />
            All invoices 0% GST
          </span>
        </div>

        {sortedPayments.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No subscription invoices yet. Use the button above whenever you are ready to activate or extend your cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-zinc-50 dark:bg-[#0a0c10] text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-6 py-3">Order / Invoice</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Gateway / UTR</th>
                  <th className="px-6 py-3">Amount</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {sortedPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-6 py-3.5 font-mono text-xs">
                      <p className="font-semibold text-zinc-950 dark:text-zinc-100">{pay.orderId}</p>
                      <p className="text-zinc-500">{pay.invoiceNo || '—'}</p>
                    </td>
                    <td className="px-6 py-3.5 text-xs sm:text-sm">
                      {pay.paymentType === 'onboarding_and_month_1'
                        ? 'Onboarding + Month 1'
                        : 'Monthly Renewal'}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-zinc-600 dark:text-zinc-300">
                      {pay.gateway === 'cashfree' ? 'Cashfree PG' : 'Direct UPI'}{' '}
                      {pay.utr ? `· UTR ${pay.utr}` : ''}
                    </td>
                    <td className="px-6 py-3.5 font-mono font-semibold tabular-nums">
                      ₹{Number(pay.amountInr).toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-3.5">
                      {pay.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15] px-2.5 py-0.5 text-xs font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Paid
                        </span>
                      ) : pay.status === 'pending_verification' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2.5 py-0.5 text-xs font-semibold">
                          <Clock className="h-3.5 w-3.5" />
                          Verifying UTR
                        </span>
                      ) : pay.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 px-2.5 py-0.5 text-xs font-semibold">
                          <XCircle className="h-3.5 w-3.5" />
                          Rejected
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-500 capitalize">
                          {pay.status.replace('_', ' ')}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {pay.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(pay)}
                          className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5 text-[#82cb15]" />
                          Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Fixia GMS SaaS Receipt Modal */}
      {receiptOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setReceiptOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div data-no-print className="flex items-center justify-between">
              <h3 className="text-base font-bold">Fixia GMS Subscription Receipt</h3>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <article
              id="printable-receipt"
              className="rounded-xl border border-zinc-200 bg-white text-zinc-950 p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
                <div>
                  <p className="text-base font-bold">Fixia GMS</p>
                  <p className="text-zinc-500">Gym Management System · support@fixia.in</p>
                </div>
                <span className="font-mono font-bold text-emerald-700">PAID</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Billed To</span>
                  <span className="font-semibold">{tenant.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Invoice / Order</span>
                  <span className="font-mono">{receiptOrder.invoiceNo || receiptOrder.orderId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Description</span>
                  <span>
                    {receiptOrder.paymentType === 'onboarding_and_month_1'
                      ? 'One-Time Setup + Month 1 Active'
                      : 'Monthly Platform Subscription (30 Days)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Payment Reference</span>
                  <span className="font-mono">
                    {receiptOrder.utr || receiptOrder.gatewayPaymentId || receiptOrder.orderId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">GST</span>
                  <span className="font-mono">₹0 (No GST)</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-zinc-200 text-sm font-bold">
                  <span>Total Paid</span>
                  <span className="font-mono">₹{Number(receiptOrder.amountInr).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </article>

            <button
              data-no-print
              type="button"
              onClick={() => window.print()}
              className="w-full h-10 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF Receipt
            </button>
          </div>
        </div>
      )}

      <SaasCheckoutModal
        open={checkoutOpen}
        tenant={tenant}
        onClose={() => setCheckoutOpen(false)}
        onSuccess={() => {
          setCheckoutOpen(false);
          setBannerMsg('Payment verified! Your Fixia GMS workspace is active for another 30 days.');
        }}
      />
    </div>
  );
}
