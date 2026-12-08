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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SaasCheckoutModal } from '../../components/billing/SaasCheckoutModal';
import { SAAS_PLAN_PRICING_INR, type SaasPayment } from '../../types/schema';
import { computeSubscriptionCheckoutAmount } from '../../utils/tenant';
import { extractTimestampDate } from '../../utils/gymOperations';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  Dialog,
  EmptyState,
  GlassCard,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';

export function SubscriptionPage() {
  const { tenant, firebaseUser, isInspectReadOnly } = useAuth();
  const { saasPayments } = useOutletContext<OwnerOutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<SaasPayment | null>(null);
  const [verifyingCf, setVerifyingCf] = useState(false);

  const cfOrderId = searchParams.get('cf_order_id');

  useEffect(() => {
    if (!cfOrderId || !firebaseUser) return;
    let cancelled = false;

    const verifyReturn = async () => {
      setVerifyingCf(true);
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
            toast.success(`Order ${cfOrderId} verified! Your Fixia GymOS plan extended +30 days.`);
          } else if (data.error) {
            toast.error(data.error);
          }
          searchParams.delete('cf_order_id');
          setSearchParams(searchParams, { replace: true });
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Unable to verify payment return.');
        }
      } finally {
        if (!cancelled) setVerifyingCf(false);
      }
    };

    void verifyReturn();
    return () => {
      cancelled = true;
    };
  }, [cfOrderId, firebaseUser, searchParams, setSearchParams, toast]);

  if (!tenant) return null;

  const nextCharge = computeSubscriptionCheckoutAmount(tenant);
  const isTrialing = tenant.subscriptionStatus === 'trialing' || !tenant.onboardingFeePaid;
  const expiryDate = extractTimestampDate(
    isTrialing ? tenant.trialEndsAt : tenant.currentPeriodEnd,
  );
  const sortedPayments = [...saasPayments].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  );

  const columns: DataTableColumn<SaasPayment>[] = [
    {
      key: 'order',
      header: 'Order / Invoice',
      render: (pay) => (
        <div className="font-mono text-xs">
          <p className="font-bold">{pay.orderId}</p>
          <p className="text-[#525E56] dark:text-[#9AA39C]">{pay.invoiceNo || '—'}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Plan Cycle',
      render: (pay) => (
        <span className="text-xs font-medium">
          {pay.paymentType === 'onboarding_and_month_1'
            ? 'Onboarding + Month 1'
            : 'Monthly Renewal'}
        </span>
      ),
    },
    {
      key: 'gateway',
      header: 'Gateway / UTR',
      hideOnTablet: true,
      render: (pay) => (
        <span className="font-mono text-xs text-[#525E56] dark:text-[#9AA39C]">
          {pay.gateway === 'cashfree' ? 'Cashfree PG' : 'Direct UPI'}
          {pay.utr ? ` · ${pay.utr}` : ''}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (pay) => (
        <span className="font-mono font-bold tabular-nums">
          ₹{Number(pay.amountInr).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (pay) => (
        <div className="space-y-1">
          <StatusBadge
            label={
              pay.status === 'paid'
                ? 'Paid'
                : pay.status === 'pending_verification'
                  ? 'Verifying UTR'
                  : pay.status === 'rejected'
                    ? 'Rejected'
                    : pay.status.replace('_', ' ')
            }
            tone={
              pay.status === 'paid'
                ? 'green'
                : pay.status === 'pending_verification'
                  ? 'amber'
                  : pay.status === 'rejected'
                    ? 'rose'
                    : 'neutral'
            }
            dot
          />
          {pay.rejectionReason && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 max-w-[220px] truncate" title={pay.rejectionReason}>
              {pay.rejectionReason}
            </p>
          )}
          {(pay.verifiedByEmail || pay.verifiedByName) && (
            <p className="text-[10px] font-mono text-[#525E56] dark:text-[#9AA39C]">
              {pay.status === 'rejected' ? 'Rejected' : 'Verified'} by{' '}
              {pay.verifiedByEmail || pay.verifiedByName}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'receipt',
      header: 'Receipt',
      align: 'right',
      render: (pay) =>
        pay.status === 'paid' ? (
          <ActionButton
            variant="secondary"
            size="sm"
            icon={Receipt}
            onClick={() => setReceiptOrder(pay)}
          >
            Receipt
          </ActionButton>
        ) : (
          <span className="text-xs text-[#525E56] dark:text-[#9AA39C]">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Flat Transparent SaaS Pricing · Zero GST"
        title="Fixia GymOS Subscription"
        subtitle={`₹${(
          tenant.customMonthlyRateInr ??
          tenant.monthlyRateInr ??
          SAAS_PLAN_PRICING_INR[tenant.saasPlan] ??
          999
        ).toLocaleString('en-IN')}/month for unlimited members & staff.`}
        actions={
          <ActionButton
            variant="primary"
            size="md"
            icon={QrCode}
            disabled={isInspectReadOnly}
            onClick={() => {
              if (isInspectReadOnly) {
                toast.error('Read & Assist Only: Super-admin inspection blocks billing changes.');
                return;
              }
              setCheckoutOpen(true);
            }}
          >
            {nextCharge.paymentType === 'onboarding_and_month_1'
              ? `Activate Plan (₹${nextCharge.amountInr.toLocaleString('en-IN')})`
              : `Renew +30 Days (₹${nextCharge.amountInr.toLocaleString('en-IN')})`}
          </ActionButton>
        }
      />

      {isInspectReadOnly && (
        <GlassCard className="p-4 text-xs text-amber-800 dark:text-amber-200 border border-amber-500/35 bg-amber-500/10">
          Super Admin Inspection Mode is Read &amp; Assist Only. Exit inspection to manage billing or ask the gym owner to complete payment.
        </GlassCard>
      )}

      {verifyingCf && (
        <GlassCard className="p-4 flex items-center gap-3 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#82CB15]" />
          <span>Confirming Cashfree payment status for {cfOrderId}...</span>
        </GlassCard>
      )}

      {/* Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          label="Current Plan"
          value={
            tenant.saasPlan === 'starter'
              ? 'Starter'
              : tenant.saasPlan === 'pro'
                ? 'Pro'
                : 'Growth & All-in-One'
          }
          hint={`Status: ${tenant.subscriptionStatus || 'active'}`}
          delta="Unlimited"
          deltaTone="lime"
          icon={Sparkles}
        />
        <MetricCard
          label={isTrialing ? 'Free Trial Ends' : 'Paid Access Until'}
          value={
            expiryDate
              ? expiryDate.toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Active'
          }
          hint={
            tenant.onboardingFeePaid
              ? 'One-time setup completed'
              : 'Setup fee due after 14-day trial'
          }
          icon={Clock}
        />
        <MetricCard
          label="Next Renewal Charge"
          value={`₹${nextCharge.amountInr.toLocaleString('en-IN')}`}
          hint="0% GST · Direct UPI or Cashfree"
          delta="Pay Now"
          deltaTone="green"
          icon={CreditCard}
          accent
          onClick={() => {
            if (isInspectReadOnly) {
              toast.error('Read & Assist Only: Super-admin inspection blocks billing changes.');
              return;
            }
            setCheckoutOpen(true);
          }}
        />
      </div>

      {/* Billing History */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">Subscription Payment History</h3>
          <StatusBadge label="All Invoices 0% GST" tone="green" />
        </div>

        <DataTable
          rows={sortedPayments}
          columns={columns}
          pageSize={10}
          emptyState={
            <EmptyState
              icon={ShieldCheck}
              title="No subscription invoices yet"
              description="Activate or extend your Fixia GymOS cycle anytime via Direct UPI or Cashfree."
              action={
                <ActionButton
                  variant="primary"
                  size="sm"
                  icon={QrCode}
                  onClick={() => setCheckoutOpen(true)}
                >
                  Open Billing Checkout
                </ActionButton>
              }
            />
          }
          renderMobileCard={(pay) => (
            <SolidPanel className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold font-mono truncate">{pay.orderId}</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                    {pay.paymentType === 'onboarding_and_month_1'
                      ? 'Onboarding + Month 1'
                      : 'Monthly Renewal'}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums">
                  ₹{Number(pay.amountInr).toLocaleString('en-IN')}
                </span>
              </div>
              {pay.rejectionReason && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Rejected: {pay.rejectionReason}
                </p>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-black/6 dark:border-white/6">
                <StatusBadge
                  label={pay.status.replace('_', ' ')}
                  tone={pay.status === 'paid' ? 'green' : pay.status === 'pending_verification' ? 'amber' : 'rose'}
                />
                {pay.status === 'paid' && (
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={Receipt}
                    onClick={() => setReceiptOrder(pay)}
                  >
                    Receipt
                  </ActionButton>
                )}
              </div>
            </SolidPanel>
          )}
        />
      </div>

      {/* Printable Receipt Dialog */}
      <Dialog
        open={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        title="Fixia GymOS Subscription Receipt"
        maxWidth="max-w-md"
      >
        {receiptOrder && (
          <div className="space-y-4">
            <article
              id="printable-receipt"
              className="rounded-xl border border-black/10 bg-white text-zinc-950 p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-zinc-200 pb-3">
                <div>
                  <p className="text-base font-bold">Fixia GymOS</p>
                  <p className="text-zinc-500">Gym Management System · support@fixia.in</p>
                </div>
                <span className="font-mono font-bold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> PAID
                </span>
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
                  <span className="font-mono">
                    ₹{Number(receiptOrder.amountInr).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </article>

            <ActionButton
              variant="primary"
              size="md"
              icon={Printer}
              className="w-full"
              onClick={() => window.print()}
            >
              Print / Save PDF Receipt
            </ActionButton>
          </div>
        )}
      </Dialog>

      <SaasCheckoutModal
        open={checkoutOpen}
        tenant={tenant}
        onClose={() => setCheckoutOpen(false)}
        onSuccess={() => {
          setCheckoutOpen(false);
          toast.success('Payment verified! Your Fixia GymOS workspace is active for another 30 days.');
        }}
      />
    </div>
  );
}
