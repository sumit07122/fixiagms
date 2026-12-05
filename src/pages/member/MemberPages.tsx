import { useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Loader2,
  LogOut,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { MemberOutletContext } from './MemberLayout';
import type { Plan } from '../../types/schema';
import { formatCurrency } from '../../utils/tenant';
import { computeMemberValidity } from '../../utils/gymOperations';

export function MemberPassPage() {
  const { profile, tenant } = useAuth();
  const { memberRecord, isPreviewFallbackMember, loading } =
    useOutletContext<MemberOutletContext>();

  const gymName = tenant?.name || 'Fixia GMS';
  const memberName = memberRecord?.name || profile?.name || 'Member';
  const expiryDate = memberRecord?.expiryDate || '';
  const planName = memberRecord?.planName || 'Membership';
  const passToken =
    memberRecord?.qrCodeToken ||
    memberRecord?.id ||
    `${tenant?.slug || 'gym'}-${(profile?.uid || 'member').slice(0, 8)}`.toUpperCase();

  const validity = expiryDate
    ? computeMemberValidity(expiryDate, memberRecord?.status)
    : null;

  const statusLabel =
    validity?.category === 'pending'
      ? 'Pending Activation'
      : validity?.category === 'paused'
        ? 'Paused'
        : validity?.isExpired
          ? 'Expired'
          : validity?.isExpiringSoon
            ? 'Expiring Soon'
            : 'Active';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* Hero Membership Card */}
      <section className="lg:col-span-6 rounded-2xl bg-[#0a0c10] text-zinc-50 border border-zinc-800 p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#82cb15] truncate">{gymName}</p>
            <h2 className="text-xl font-bold tracking-tight mt-0.5 truncate">{memberName}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">{planName}</p>
          </div>

          <span
            className={[
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold shrink-0 border',
              validity?.isExpired
                ? 'bg-red-500/20 text-red-300 border-red-500/30'
                : validity?.isExpiringSoon ||
                    validity?.category === 'pending' ||
                    validity?.category === 'paused'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  : 'bg-[#82cb15]/20 text-[#82cb15] border-[#82cb15]/30',
            ].join(' ')}
          >
            {validity?.isExpired ||
            validity?.isExpiringSoon ||
            validity?.category === 'pending' ||
            validity?.category === 'paused' ? (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {statusLabel}
          </span>
        </div>

        {/* Real Scannable QR Check-in Code */}
        <div className="rounded-xl bg-white text-zinc-950 p-5 flex flex-col items-center justify-center gap-3">
          {loading ? (
            <div className="w-[180px] h-[180px] rounded-lg bg-zinc-100 animate-pulse" />
          ) : (
            <div
              data-testid="member-qr-code"
              aria-label="Member QR Check-in Code"
              className="p-2 rounded-lg bg-white"
            >
              <QRCodeCanvas
                value={passToken}
                size={172}
                level="M"
                bgColor="#ffffff"
                fgColor="#09090b"
              />
            </div>
          )}
          <p
            data-testid="member-qr-token"
            className="text-xs font-mono font-semibold text-zinc-700 tabular-nums"
          >
            {passToken}
          </p>
          <p className="text-[11px] text-zinc-500 text-center">
            Show this QR pass at the front desk scanner for instant check-in.
          </p>
        </div>

        <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs">
          <div>
            <p className="text-zinc-400">Valid Until</p>
            <p className="font-mono font-semibold text-sm text-zinc-100 tabular-nums mt-0.5">
              {expiryDate || 'Not set'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-zinc-400">Club Location</p>
            <p className="font-medium text-sm text-zinc-100 mt-0.5">
              {tenant?.city || 'Main Branch'}
            </p>
          </div>
        </div>
      </section>

      <div className="lg:col-span-6 space-y-4">
        <Link
          to="/member/plans"
          className="w-full h-11 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          <span>View Plans &amp; Pay Online</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        {validity?.category === 'pending' && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            Your member profile is registered with <span className="font-semibold">{gymName}</span>.
            Choose a membership plan or visit the front desk to activate QR check-ins.
          </div>
        )}

        {isPreviewFallbackMember && (
          <div className="rounded-xl border border-[#82cb15]/40 bg-[#82cb15]/10 p-3.5 text-xs text-zinc-800 dark:text-zinc-200">
            Previewing pass for active gym member <span className="font-semibold">{memberName}</span>.
          </div>
        )}

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <ShieldCheck className="h-4 w-4 text-[#65a30d] dark:text-[#82cb15] shrink-0" />
          <span>Your entry pass stays available even with weak gym Wi-Fi.</span>
        </div>
      </div>
    </div>
  );
}

interface MemberUpiOrder {
  orderId: string;
  planName: string;
  amountInr: number;
  vpa: string;
  payeeName: string;
  upiLink: string;
  deepLinks: { gpay: string; phonepe: string; paytm: string; bhim: string };
  qrDataUrl: string;
}

export function MemberPlansPage() {
  const { firebaseUser, tenant } = useAuth();
  const { plans, memberPayments, loading } = useOutletContext<MemberOutletContext>();
  const activePlans = plans.filter((p) => p.isActive);

  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [upiOrder, setUpiOrder] = useState<MemberUpiOrder | null>(null);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const gymHasUpi = Boolean(tenant?.gymUpiVpa && tenant.gymUpiVpa.includes('@'));
  const pendingVerifications = memberPayments.filter((p) => p.status === 'pending_verification');

  const startMemberUpiOrder = async (plan: Plan) => {
    setCheckoutPlan(plan);
    setUpiOrder(null);
    setUtr('');
    setSubmittedNotice(null);
    setError(null);

    if (!firebaseUser) {
      setError('Sign in with your verified member account to generate a live UPI payment QR.');
      return;
    }

    setCreatingOrder(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/member-payments/upi/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = (await res.json().catch(() => ({}))) as MemberUpiOrder & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not create UPI checkout order.');
      }
      setUpiOrder(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start UPI checkout.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!upiOrder || !firebaseUser) return;
    if (!/^\d{12}$/.test(utr.trim())) {
      setError('Please enter your exact 12-digit numeric UTR number.');
      return;
    }
    setSubmittingUtr(true);
    setError(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/member-payments/upi/verify-utr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: upiOrder.orderId, utr: utr.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit UTR.');
      }
      setSubmittedNotice(
        data.message || 'UTR submitted! Your gym owner will approve and extend your pass shortly.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit UTR.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Membership Plans</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          {gymHasUpi
            ? `Renew anytime directly via UPI to ${tenant?.gymPayeeName || tenant?.name}`
            : 'Available subscription packages at your gym.'}
        </p>
      </div>

      {pendingVerifications.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-semibold">
            <Clock className="h-4 w-4 shrink-0" />
            <span>Pending Owner Verification ({pendingVerifications.length})</span>
          </div>
          {pendingVerifications.map((p) => (
            <p key={p.id} className="font-mono text-[11px]">
              {p.planName} · UTR {p.gatewayPaymentId} · {formatCurrency(p.amount, p.currency)}
            </p>
          ))}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 text-center text-sm text-zinc-500">
          Loading gym plans...
        </div>
      ) : activePlans.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {activePlans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold">{plan.name}</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      {plan.durationDays} days
                    </p>
                  </div>
                  <span className="text-base font-bold font-mono tabular-nums text-[#65a30d] dark:text-[#82cb15] shrink-0">
                    {formatCurrency(plan.price, plan.currency)}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {plan.description}
                </p>
              </div>
              {gymHasUpi && (
                <button
                  type="button"
                  onClick={() => void startMemberUpiOrder(plan)}
                  className="w-full h-9 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer mt-1"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  Pay via UPI ({formatCurrency(plan.price, plan.currency)})
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <EmptyStateCard
          icon={Layers}
          title="No plans published yet"
          description="Ask your gym front desk about upcoming membership packages."
          actionLabel="Refresh Plans"
          nextStepHint="Your gym will publish active plans here once configured."
        />
      )}

      {/* Member UPI Checkout Modal */}
      {checkoutPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setCheckoutPlan(null)}
        >
          <div
            className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#65a30d] dark:text-[#82cb15]">
                  Direct Gym UPI Payment
                </p>
                <h3 className="text-base font-bold">{checkoutPlan.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-600">
                {error}
              </div>
            )}

            {submittedNotice ? (
              <div className="space-y-3 text-center py-4">
                <CheckCircle2 className="h-10 w-10 text-[#82cb15] mx-auto" />
                <p className="text-sm font-semibold">{submittedNotice}</p>
                <button
                  type="button"
                  onClick={() => setCheckoutPlan(null)}
                  className="w-full h-10 rounded-xl bg-[#82cb15] text-[#0a0c10] text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : creatingOrder ? (
              <div className="py-10 flex flex-col items-center gap-2 text-xs text-zinc-500">
                <Loader2 className="h-5 w-5 animate-spin text-[#82cb15]" />
                <span>Generating UPI QR...</span>
              </div>
            ) : upiOrder ? (
              <div className="space-y-3">
                <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 border border-zinc-200">
                  <img src={upiOrder.qrDataUrl} alt="Gym UPI QR" className="h-36 w-36" />
                  <div className="flex items-center gap-2 text-xs font-mono text-zinc-800">
                    <span>{upiOrder.vpa}</span>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(upiOrder.vpa)}
                      className="text-[#65a30d] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <a
                    href={upiOrder.deepLinks.gpay}
                    className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center font-medium"
                  >
                    Google Pay
                  </a>
                  <a
                    href={upiOrder.deepLinks.phonepe}
                    className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center font-medium"
                  >
                    PhonePe
                  </a>
                </div>

                <form onSubmit={(e) => void handleSubmitUtr(e)} className="space-y-2 pt-1">
                  <label className="block text-[11px] font-semibold">
                    12-Digit UTR Number after paying{' '}
                    {formatCurrency(upiOrder.amountInr, tenant?.currency ?? 'INR')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      required
                      value={utr}
                      onChange={(e) => setUtr(e.target.value.replace(/\D/g, ''))}
                      placeholder="432198765432"
                      className="flex-1 h-10 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3 text-xs font-mono"
                    />
                    <button
                      type="submit"
                      disabled={submittingUtr}
                      className="h-10 px-4 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
                    >
                      {submittingUtr ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit'}
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export function MemberProfilePage() {
  const { profile, tenant, logout } = useAuth();

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Profile</h2>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
          Personal details and connected gym account.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Name</span>
          <span className="font-semibold truncate">{profile?.name || 'Member'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Email</span>
          <span className="font-mono text-xs truncate">{profile?.email || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Gym</span>
          <span className="font-semibold truncate">{tenant?.name || '—'}</span>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <span className="text-zinc-500 dark:text-zinc-400">Currency</span>
          <span className="font-mono text-xs">{tenant?.currency || 'INR'}</span>
        </div>
      </div>

      <Link
        to="/member/plans"
        className="w-full h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <Layers className="h-4 w-4 text-[#82cb15]" />
        View Plans &amp; Renewals
      </Link>

      <button
        type="button"
        onClick={() => void logout()}
        className="w-full h-11 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign Out
      </button>
    </div>
  );
}
