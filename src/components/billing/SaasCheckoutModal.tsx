import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import QRCode from 'qrcode';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../lib/firebase';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { SAAS_PLAN_PRICING_INR, type SaasPaymentType, type Tenant } from '../../types/schema';
import { computeSubscriptionCheckoutAmount } from '../../utils/tenant';

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: { paymentSessionId: string; redirectTarget?: string }) => Promise<unknown>;
    };
  }
}

async function loadCashfreeSdk(): Promise<NonNullable<Window['Cashfree']>> {
  if (typeof window !== 'undefined' && window.Cashfree) {
    return window.Cashfree;
  }
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree SDK.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Cashfree PG SDK.'));
    document.head.appendChild(script);
  });
  if (!window.Cashfree) {
    throw new Error('Cashfree PG SDK did not initialize.');
  }
  return window.Cashfree;
}

interface SaasCheckoutModalProps {
  open: boolean;
  tenant: Tenant;
  onClose: () => void;
  onSuccess: () => void;
}

interface UpiOrderState {
  orderId: string;
  amountInr: number;
  paymentType: SaasPaymentType;
  vpa: string;
  payeeName: string;
  upiLink: string;
  deepLinks: {
    gpay: string;
    phonepe: string;
    paytm: string;
    bhim: string;
  };
  qrDataUrl: string;
}

type CheckoutTab = 'upi' | 'cashfree';

export function SaasCheckoutModal({
  open,
  tenant,
  onClose,
  onSuccess,
}: SaasCheckoutModalProps) {
  const { firebaseUser, isDevPreviewSession, inspectSession, isInspectReadOnly } = useAuth();
  const preview = computeSubscriptionCheckoutAmount(tenant);

  const [tab, setTab] = useState<CheckoutTab>('upi');
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [upiOrder, setUpiOrder] = useState<UpiOrderState | null>(null);
  const [cashfreeEnabled, setCashfreeEnabled] = useState<boolean>(false);
  const [utr, setUtr] = useState('');
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const getToken = async (): Promise<string> => {
    if (!firebaseUser) {
      throw new Error('Please sign in again to complete checkout.');
    }
    return firebaseUser.getIdToken();
  };

  useEffect(() => {
    if (!open) {
      setUpiOrder(null);
      setPendingOrderId(null);
      setUtr('');
      setError(null);
      setSuccessMsg(null);
      setSecondsLeft(600);
      return;
    }

    let cancelled = false;
    const checkStatus = async () => {
      try {
        const token = await getToken();
        const statusRes = await fetch(
          `/api/billing/status?tenantId=${encodeURIComponent(tenant.id)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const statusData = (await statusRes.json().catch(() => ({}))) as {
          cashfreeConfigured?: boolean;
        };
        if (!cancelled) {
          setCashfreeEnabled(Boolean(statusData.cashfreeConfigured));
        }
      } catch {
        // Ignore transient status fetch failure
      }
    };
    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, [open, tenant.id]);

  // Create Direct UPI order lazily only when on UPI tab and not already created
  useEffect(() => {
    if (!open || tab !== 'upi' || upiOrder) return;
    let cancelled = false;

    const createUpi = async () => {
      setLoadingOrder(true);
      setError(null);
      try {
        if (!isDevPreviewSession) {
          if (!firebaseUser) {
            throw new Error('Authentication required to generate a UPI payment order.');
          }
          if (isInspectReadOnly) {
            throw new Error('Read & Assist Only: Billing mutations are disabled during inspection.');
          }
          const token = await getToken();
          const orderRes = await fetch('/api/billing/upi/create-order', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              ...(inspectSession?.sessionId
                ? { 'X-Inspect-Session-Id': inspectSession.sessionId }
                : {}),
            },
            body: JSON.stringify({ tenantId: tenant.id }),
          });
          if (orderRes.ok) {
            const orderData = (await orderRes.json()) as UpiOrderState & { expiresAt?: string };
            if (!cancelled) {
              setUpiOrder(orderData);
              const expMs = orderData.expiresAt ? new Date(orderData.expiresAt).getTime() : NaN;
              const remaining = Number.isFinite(expMs)
                ? Math.max(0, Math.floor((expMs - Date.now()) / 1000))
                : 600;
              setSecondsLeft(remaining);
            }
            return;
          }
          const errBody = (await orderRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Could not generate UPI checkout QR right now.');
        }

        // Dev preview offline QR generation (no Firestore write)
        let vpa = 'fixiagms@nyes';
        let payeeName = 'Fixia GMS';
        const cfgSnap = await getDoc(doc(db, 'platformConfig', 'billing')).catch(() => null);
        if (cfgSnap?.exists()) {
          const cfg = cfgSnap.data() as { upiVpa?: string; payeeName?: string };
          if (cfg.upiVpa?.trim()) vpa = cfg.upiVpa.trim();
          if (cfg.payeeName?.trim()) payeeName = cfg.payeeName.trim();
        }

        const orderId = `FIXUPI_${tenant.id.slice(0, 8).toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
        const query = new URLSearchParams({
          pa: vpa,
          pn: payeeName.slice(0, 60),
          am: preview.amountInr.toFixed(2),
          cu: 'INR',
          tn: `Fixia GMS ${tenant.name}`.replace(/[^a-zA-Z0-9 ._-]/g, ' ').trim().slice(0, 50),
          tr: orderId,
        });
        const qs = query.toString();
        const upiLink = `upi://pay?${qs}`;
        const qrDataUrl = await QRCode.toDataURL(upiLink, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'M',
        });

        if (!cancelled) {
          setUpiOrder({
            orderId,
            amountInr: preview.amountInr,
            paymentType: preview.paymentType,
            vpa,
            payeeName,
            upiLink,
            deepLinks: {
              gpay: `tez://upi/pay?${qs}`,
              phonepe: `phonepe://pay?${qs}`,
              paytm: `paytmmp://pay?${qs}`,
              bhim: `bhim://upi/pay?${qs}`,
            },
            qrDataUrl,
          });
          setSecondsLeft(600);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to start UPI checkout.');
        }
      } finally {
        if (!cancelled) {
          setLoadingOrder(false);
        }
      }
    };

    void createUpi();
    return () => {
      cancelled = true;
    };
  }, [open, tab, upiOrder, tenant.id, tenant.name, preview.amountInr, preview.paymentType, firebaseUser, isDevPreviewSession]);

  // Countdown timer for UPI QR session
  useEffect(() => {
    if (!open || !upiOrder || pendingOrderId) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, upiOrder, pendingOrderId]);

  // Poll payment verification every 5s after submission
  useEffect(() => {
    if (!open || !pendingOrderId) return;
    const poller = window.setInterval(() => {
      void (async () => {
        try {
          const token = await getToken();
          if (pendingOrderId.startsWith('FIXCF_')) {
            const verifyRes = await fetch('/api/billing/cashfree/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ orderId: pendingOrderId }),
            });
            const verifyData = (await verifyRes.json().catch(() => ({}))) as { status?: string };
            if (verifyRes.ok && verifyData.status === 'paid') {
              setSuccessMsg('Cashfree payment verified! Your Fixia GMS workspace is now active.');
              window.setTimeout(() => onSuccessRef.current(), 700);
              return;
            }
          }

          const res = await fetch(`/api/billing/status?tenantId=${encodeURIComponent(tenant.id)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) return;
          const data = (await res.json()) as { accessBlocked?: boolean; subscriptionStatus?: string };
          if (data.accessBlocked === false && data.subscriptionStatus === 'active') {
            setSuccessMsg('Payment verified! Your Fixia GMS workspace is now active.');
            window.setTimeout(() => onSuccessRef.current(), 700);
          }
        } catch {
          // Continue polling cleanly
        }
      })();
    }, 5000);
    return () => window.clearInterval(poller);
  }, [open, pendingOrderId, tenant.id]);

  if (!open) return null;

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleCopyVpa = async () => {
    if (!upiOrder?.vpa) return;
    await navigator.clipboard.writeText(upiOrder.vpa);
    setCopiedVpa(true);
    window.setTimeout(() => setCopiedVpa(false), 2000);
  };

  const handleSubmitUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!upiOrder) return;
    setError(null);
    const cleaned = utr.trim();
    if (!/^\d{12}$/.test(cleaned)) {
      setError('Please enter the exact 12-digit numeric UTR / UPI Reference ID.');
      return;
    }

    setSubmittingUtr(true);
    try {
      if (isDevPreviewSession) {
        setPendingOrderId(upiOrder.orderId);
        setSuccessMsg('UTR submitted in preview mode! Super Admin will verify your transfer shortly.');
        return;
      }

      if (!firebaseUser) {
        throw new Error('Authentication required to submit UTR.');
      }
      if (isInspectReadOnly) {
        throw new Error('Read & Assist Only: Billing mutations are disabled during inspection.');
      }

      const token = await getToken();
      const res = await fetch('/api/billing/upi/verify-utr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
        },
        body: JSON.stringify({ orderId: upiOrder.orderId, utr: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit UTR.');
      }
      setPendingOrderId(upiOrder.orderId);
      setSuccessMsg(
        data.message || 'UTR submitted! Our team verifies UPI transfers within a few minutes.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit UTR.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  const handleCashfreeCheckout = async () => {
    setError(null);
    setSubmittingUtr(true);
    try {
      if (isInspectReadOnly) {
        throw new Error('Read & Assist Only: Billing mutations are disabled during inspection.');
      }
      const token = await getToken();
      const res = await fetch('/api/billing/cashfree/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(inspectSession?.sessionId ? { 'X-Inspect-Session-Id': inspectSession.sessionId } : {}),
        },
        body: JSON.stringify({
          tenantId: tenant.id,
          returnOrigin: window.location.origin,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        orderId?: string;
        paymentSessionId?: string;
        env?: 'sandbox' | 'production';
      };
      if (!res.ok || !data.paymentSessionId || !data.orderId) {
        throw new Error(data.error || 'Cashfree order could not be created right now.');
      }
      setPendingOrderId(data.orderId);

      const CashfreeSdk = await loadCashfreeSdk();
      const cashfree = CashfreeSdk({ mode: data.env === 'production' ? 'production' : 'sandbox' });
      await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: '_modal',
      });
      // Immediately check order status once modal returns
      const verifyRes = await fetch('/api/billing/cashfree/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: data.orderId }),
      });
      const verifyData = (await verifyRes.json().catch(() => ({}))) as { status?: string };
      if (verifyRes.ok && verifyData.status === 'paid') {
        setSuccessMsg('Cashfree payment confirmed! Unlocking your workspace...');
        window.setTimeout(() => onSuccessRef.current(), 700);
      } else if (verifyData.status === 'active' || verifyData.status === 'expired' || verifyData.status === 'cancelled') {
        setPendingOrderId(null);
        setError('Cashfree checkout was closed before payment completed. You can retry or pay via UPI QR.');
      } else {
        setSuccessMsg('Checking Cashfree payment confirmation...');
      }
    } catch (err) {
      setPendingOrderId(null);
      setError(err instanceof Error ? err.message : 'Cashfree checkout unavailable.');
    } finally {
      setSubmittingUtr(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saas-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      onClick={() => {
        if (!pendingOrderId && !submittingUtr) {
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 sm:p-7 shadow-2xl space-y-5 my-auto text-zinc-950 dark:text-zinc-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
              Fixia GMS Billing · Zero GST
            </p>
            <h2 id="saas-checkout-title" className="text-xl font-bold tracking-tight mt-0.5">
              {preview.paymentType === 'onboarding_and_month_1'
                ? 'One-Time Setup + Month 1 Activation'
                : 'Monthly Subscription Renewal'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
        if (!pendingOrderId && !submittingUtr) {
          onClose();
        }
      }}
            aria-label="Close payment modal"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Amount Summary Banner */}
        <div className="rounded-xl border border-[#82cb15]/30 bg-[#82cb15]/10 px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">{tenant.name}</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {preview.paymentType === 'onboarding_and_month_1'
                ? `Includes full onboarding + 30 days active · Then ₹${(
                    tenant.customMonthlyRateInr ??
                    tenant.monthlyRateInr ??
                    SAAS_PLAN_PRICING_INR[tenant.saasPlan] ??
                    999
                  ).toLocaleString('en-IN')}/mo`
                : 'Extends club workspace by +30 days'}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white">
              ₹{preview.amountInr.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] font-medium text-[#4d7c0f] dark:text-[#82cb15]">
              Final Total · 0% GST
            </p>
          </div>
        </div>

        {/* Gateway Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-[#0a0c10]">
          <button
            type="button"
            onClick={() => {
              setTab('upi');
              setError(null);
            }}
            className={[
              'h-9 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
              tab === 'upi'
                ? 'bg-white dark:bg-[#1a1f28] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200',
            ].join(' ')}
          >
            <QrCode className="h-4 w-4 text-[#82cb15]" />
            Direct UPI (Zero Fee)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('cashfree');
              setError(null);
            }}
            className={[
              'h-9 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
              tab === 'cashfree'
                ? 'bg-white dark:bg-[#1a1f28] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200',
            ].join(' ')}
          >
            <CreditCard className="h-4 w-4" />
            Cards / Netbanking
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="rounded-lg border border-[#82cb15]/40 bg-[#82cb15]/10 px-4 py-3 text-sm text-zinc-800 dark:text-zinc-100 flex items-start gap-2.5"
          >
            <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {tab === 'upi' ? (
          loadingOrder ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-zinc-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#82cb15]" />
              <span>Generating secure UPI QR for ₹{preview.amountInr}...</span>
            </div>
          ) : upiOrder ? (
            <div className="space-y-4">
              {!pendingOrderId && (
                <>
                  <div className="flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4">
                    <div className="rounded-xl bg-white p-2 border border-zinc-200 shrink-0">
                      <img
                        src={upiOrder.qrDataUrl}
                        alt={`Scan UPI QR to pay ₹${upiOrder.amountInr}`}
                        className="h-36 w-36 object-contain"
                      />
                    </div>
                    <div className="space-y-2.5 flex-1 text-center sm:text-left w-full">
                      <div className="flex items-center justify-center sm:justify-between gap-2 text-xs text-zinc-500">
                        <span>Scan with any UPI App</span>
                        <span className="inline-flex items-center gap-1 font-mono text-zinc-700 dark:text-zinc-300">
                          <Clock className="h-3.5 w-3.5 text-[#82cb15]" />
                          {formatCountdown(secondsLeft)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] px-3 py-2">
                        <span className="font-mono text-xs sm:text-sm font-semibold truncate">
                          {upiOrder.vpa}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyVpa()}
                          className="text-xs font-semibold text-[#65a30d] dark:text-[#82cb15] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedVpa ? 'Copied' : 'Copy'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <a
                          href={upiOrder.deepLinks.gpay}
                          className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Google Pay
                        </a>
                        <a
                          href={upiOrder.deepLinks.phonepe}
                          className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          PhonePe
                        </a>
                        <a
                          href={upiOrder.deepLinks.paytm}
                          className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Paytm
                        </a>
                        <a
                          href={upiOrder.upiLink}
                          className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Other UPI
                        </a>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={(e) => void handleSubmitUtr(e)} className="space-y-3">
                    <div className="space-y-1.5">
                      <label htmlFor="saas-utr-input" className="text-xs font-semibold">
                        Enter 12-Digit UPI Reference / UTR Number after paying ₹
                        {upiOrder.amountInr.toLocaleString('en-IN')}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="saas-utr-input"
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={12}
                          value={utr}
                          onChange={(e) => setUtr(e.target.value.replace(/\D/g, ''))}
                          placeholder="e.g. 432198765432"
                          className="flex-1 h-11 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
                        />
                        <button
                          type="submit"
                          disabled={submittingUtr}
                          className="h-11 px-5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          {submittingUtr ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'Submit UTR'
                          )}
                        </button>
                      </div>
                    </div>
                  </form>
                </>
              )}

              {pendingOrderId && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold">Order ID: {pendingOrderId}</p>
                    <p className="text-zinc-500 mt-0.5">
                      Status: Awaiting Verification (auto-checks every 5s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          ) : null
        ) : (
          <div className="space-y-4 py-2">
            {cashfreeEnabled ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-5 space-y-4">
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  Pay instantly with Debit Card, Credit Card, Netbanking, or UPI Intent via Cashfree
                  PG (Zero convenience markup on Fixia GMS).
                </p>
                <button
                  type="button"
                  onClick={() => void handleCashfreeCheckout()}
                  disabled={submittingUtr}
                  className="w-full h-11 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submittingUtr ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      Pay ₹{preview.amountInr.toLocaleString('en-IN')} with Cashfree
                      <ExternalLink className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-5 space-y-3 text-sm text-zinc-600 dark:text-zinc-400">
                <p className="font-semibold text-zinc-950 dark:text-white">
                  Instant Card &amp; Netbanking checkout is awaiting merchant activation
                </p>
                <p>
                  Please use the <strong>Direct UPI (Zero Fee)</strong> tab right next to this to pay
                  instantly to <span className="font-mono text-[#82cb15]">fixiagms@nyes</span> and
                  activate your workspace today.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('upi')}
                  className="h-9 px-4 rounded-lg bg-[#82cb15] text-[#0a0c10] text-xs font-semibold cursor-pointer"
                >
                  Switch to Direct UPI QR
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#82cb15]" />
            Verified server-side pricing · Zero hidden fees
          </span>
          <a
            href={`https://wa.me/917017936338?text=${encodeURIComponent(
              `Hi Fixia GMS support, I paid for ${tenant.name} (UPI: fixiagms@nyes) and need activation help.`,
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[#15803d] dark:text-[#25d366] hover:underline"
          >
            <WhatsAppIcon className="h-3.5 w-3.5" />
            <span>+91 70179 36338</span>
          </a>
        </div>
      </div>
    </div>
  );
}
