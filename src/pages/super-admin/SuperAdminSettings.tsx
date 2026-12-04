import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Loader2, QrCode, Save, ShieldCheck } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';

export function SuperAdminSettings() {
  const { platformConfig, updatingId, notice, savePlatformConfig } =
    useOutletContext<SuperAdminOutletContext>();

  const [merchantName, setMerchantName] = useState(platformConfig.merchantName);
  const [upiVpa, setUpiVpa] = useState(platformConfig.upiVpa);
  const [upiPayeeName, setUpiPayeeName] = useState(platformConfig.upiPayeeName);
  const [enableManualUpi, setEnableManualUpi] = useState(platformConfig.enableManualUpi);
  const [enableCashfree, setEnableCashfree] = useState(platformConfig.enableCashfree);
  const [supportEmail, setSupportEmail] = useState(platformConfig.supportEmail);
  const [supportPhone, setSupportPhone] = useState(platformConfig.supportPhone ?? '');
  const [registeredAddress, setRegisteredAddress] = useState(
    platformConfig.registeredAddress ?? '',
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMerchantName(platformConfig.merchantName);
    setUpiVpa(platformConfig.upiVpa);
    setUpiPayeeName(platformConfig.upiPayeeName);
    setEnableManualUpi(platformConfig.enableManualUpi);
    setEnableCashfree(platformConfig.enableCashfree);
    setSupportEmail(platformConfig.supportEmail);
    setSupportPhone(platformConfig.supportPhone ?? '');
    setRegisteredAddress(platformConfig.registeredAddress ?? '');
  }, [platformConfig]);

  const saving = updatingId === 'platform-config';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!upiVpa.trim().includes('@')) {
      setError('Please enter a valid UPI ID (e.g. fixiagms@nyes).');
      return;
    }
    try {
      await savePlatformConfig({
        merchantName: merchantName.trim() || 'Fixia GMS',
        upiVpa: upiVpa.trim(),
        upiPayeeName: upiPayeeName.trim() || 'Fixia GMS',
        enableManualUpi,
        enableCashfree,
        supportEmail: supportEmail.trim() || 'support@fixia.in',
        supportPhone: supportPhone.trim() || null,
        registeredAddress: registeredAddress.trim() || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save platform settings.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
          Platform Billing &amp; Gateway Settings
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">Fixia GMS Platform Settings</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Configure your UPI merchant collection VPA, payment gateways, and official support identity.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82cb15]/40 bg-[#82cb15]/10 px-4 py-3 text-sm flex items-center gap-2 text-zinc-900 dark:text-zinc-100"
        >
          <CheckCircle2 className="h-4 w-4 text-[#82cb15] shrink-0" />
          <span>{notice}</span>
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

      {/* Canonical Flat Pricing Readout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Standard Fixia GMS Pricing</h3>
            <span className="text-xs font-mono text-[#65a30d] dark:text-[#82cb15]">No GST</span>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Free Trial Window</span>
              <span className="font-mono font-semibold tabular-nums">14 Days</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">One-Time Onboarding (incl. M1)</span>
              <span className="font-mono font-semibold tabular-nums">₹4,999</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Monthly Subscription</span>
              <span className="font-mono font-semibold tabular-nums text-[#65a30d] dark:text-[#82cb15]">
                ₹999 / month
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#82cb15]" />
            <h3 className="text-base font-semibold">Workspace Security Posture</h3>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Every gym&apos;s members, attendance, fee payments, classes, and workout plans are isolated
            per club with server-verified subscription pricing and duplicate UTR protection.
          </p>
        </div>
      </div>

      {/* Editable Platform UPI & Gateway Config */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-5"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <QrCode className="h-4 w-4 text-[#82cb15]" />
          <h3 className="text-base font-bold">Platform Collection &amp; Merchant Details</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="sa-vpa" className="text-xs font-semibold">
              Platform Receiving UPI ID (VPA)
            </label>
            <input
              id="sa-vpa"
              type="text"
              required
              value={upiVpa}
              onChange={(e) => setUpiVpa(e.target.value)}
              placeholder="fixiagms@nyes"
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sa-payee" className="text-xs font-semibold">
              UPI Display Payee Name
            </label>
            <input
              id="sa-payee"
              type="text"
              required
              value={upiPayeeName}
              onChange={(e) => setUpiPayeeName(e.target.value)}
              placeholder="Fixia GMS"
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="sa-merchant" className="text-xs font-semibold">
              Merchant Brand Name
            </label>
            <input
              id="sa-merchant"
              type="text"
              required
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sa-email" className="text-xs font-semibold">
              Support Email
            </label>
            <input
              id="sa-email"
              type="email"
              required
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sa-phone" className="text-xs font-semibold">
              Support Phone
            </label>
            <input
              id="sa-phone"
              type="tel"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm font-mono"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sa-address" className="text-xs font-semibold">
            Registered Business Address (KYC)
          </label>
          <input
            id="sa-address"
            type="text"
            value={registeredAddress}
            onChange={(e) => setRegisteredAddress(e.target.value)}
            className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0a0c10] px-3.5 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={enableManualUpi}
              onChange={(e) => setEnableManualUpi(e.target.checked)}
              className="h-4 w-4 accent-[#82cb15]"
            />
            Enable Direct UPI QR Checkout (fixiagms@nyes)
          </label>
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={enableCashfree}
              onChange={(e) => setEnableCashfree(e.target.checked)}
              className="h-4 w-4 accent-[#82cb15]"
            />
            Enable Cashfree PG (Cards &amp; Netbanking)
          </label>
        </div>

        <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Platform Settings
          </button>
        </div>
      </form>
    </div>
  );
}
