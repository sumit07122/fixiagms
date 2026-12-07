import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Loader2, QrCode, Save, ShieldCheck } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import type { TenantFeatureFlags } from '../../types/schema';
import {
  ActionButton,
  FormField,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

export function SuperAdminSettings() {
  const { platformConfig, updatingId, notice, savePlatformConfig } =
    useOutletContext<SuperAdminOutletContext>();
  const { toast } = useToast();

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
  const [defaultTrialDays, setDefaultTrialDays] = useState(platformConfig.defaultTrialDays ?? 14);
  const [maxStaffPerGymDefault, setMaxStaffPerGymDefault] = useState(
    platformConfig.maxStaffPerGymDefault ?? 12,
  );
  const [allowSelfServeGymSignup, setAllowSelfServeGymSignup] = useState(
    platformConfig.allowSelfServeGymSignup !== false,
  );
  const [maintenanceBanner, setMaintenanceBanner] = useState(
    platformConfig.maintenanceBanner ?? '',
  );
  const [globalFeatureFlags, setGlobalFeatureFlags] = useState<TenantFeatureFlags>(
    platformConfig.globalFeatureFlags ?? {
      aiCoach: true,
      erpFinance: true,
      posStore: true,
      multiBranch: true,
      geofenceAttendance: true,
      biometricBridge: false,
      publicMicrosite: true,
    },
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
    setDefaultTrialDays(platformConfig.defaultTrialDays ?? 14);
    setMaxStaffPerGymDefault(platformConfig.maxStaffPerGymDefault ?? 12);
    setAllowSelfServeGymSignup(platformConfig.allowSelfServeGymSignup !== false);
    setMaintenanceBanner(platformConfig.maintenanceBanner ?? '');
    if (platformConfig.globalFeatureFlags) {
      setGlobalFeatureFlags(platformConfig.globalFeatureFlags);
    }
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
        defaultTrialDays: Math.max(1, Math.min(90, Number(defaultTrialDays) || 14)),
        maxStaffPerGymDefault: Math.max(1, Math.min(200, Number(maxStaffPerGymDefault) || 12)),
        allowSelfServeGymSignup,
        maintenanceBanner: maintenanceBanner.trim() || null,
        globalFeatureFlags,
      });
      toast('Saved platform UPI, ERP defaults & governance settings.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save platform settings.';
      setError(msg);
      toast(msg, 'error');
    }
  };

  const inputClass =
    'w-full h-10 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#0A0C10] px-3.5 text-sm text-zinc-950 dark:text-[#F5F7F5] focus:outline-none focus:ring-2 focus:ring-[#82CB15]/50';

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        eyebrow="Platform Billing & ERP Governance"
        title="Fixia GMS Platform Settings"
        subtitle="Configure platform UPI merchant VPA, gateways, trial/staff defaults, maintenance notices, and global ERP module flags."
      />

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82CB15]/35 bg-[#82CB15]/10 px-4 py-3 text-sm flex items-center gap-2 text-zinc-900 dark:text-[#F5F7F5]"
        >
          <CheckCircle2 className="h-4 w-4 text-[#82CB15] shrink-0" />
          <span>{notice}</span>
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

      {/* Canonical Flat Pricing Readout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SolidPanel
          title="Standard Flat SaaS Pricing"
          action={<StatusBadge tone="lime">0% GST</StatusBadge>}
        >
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-[#9AA39C]">Free Trial Window</span>
              <span className="font-mono font-semibold tabular-nums">14 Days</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-[#9AA39C]">One-Time Onboarding (incl. M1)</span>
              <span className="font-mono font-semibold tabular-nums">₹4,999</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-[#9AA39C]">Monthly Subscription</span>
              <span className="font-mono font-semibold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                ₹999 / month
              </span>
            </div>
          </div>
        </SolidPanel>

        <SolidPanel
          title="Workspace Security Posture"
          action={<ShieldCheck className="h-4 w-4 text-[#82CB15]" />}
        >
          <p className="text-sm text-zinc-600 dark:text-[#9AA39C] leading-relaxed">
            Every gym&apos;s members, attendance, fee payments, classes, and workout plans are strictly
            isolated per club with server-verified subscription pricing and duplicate UTR protection.
          </p>
        </SolidPanel>
      </div>

      {/* Editable Platform UPI & Gateway Config */}
      <SolidPanel
        title="Platform Collection & Merchant Details"
        subtitle="Changes apply immediately to all club subscription checkout screens"
        action={<QrCode className="h-4 w-4 text-[#82CB15]" />}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Platform Receiving UPI ID (VPA)" htmlFor="sa-vpa">
              <input
                id="sa-vpa"
                type="text"
                required
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                placeholder="fixiagms@nyes"
                className={`${inputClass} font-mono`}
              />
            </FormField>

            <FormField label="UPI Display Payee Name" htmlFor="sa-payee">
              <input
                id="sa-payee"
                type="text"
                required
                value={upiPayeeName}
                onChange={(e) => setUpiPayeeName(e.target.value)}
                placeholder="Fixia GMS"
                className={inputClass}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Merchant Brand Name" htmlFor="sa-merchant">
              <input
                id="sa-merchant"
                type="text"
                required
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className={inputClass}
              />
            </FormField>
            <FormField label="Support Email" htmlFor="sa-email">
              <input
                id="sa-email"
                type="email"
                required
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className={inputClass}
              />
            </FormField>
            <FormField label="Support Phone" htmlFor="sa-phone">
              <input
                id="sa-phone"
                type="tel"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </FormField>
          </div>

          <FormField label="Registered Business Address (KYC)" htmlFor="sa-address">
            <input
              id="sa-address"
              type="text"
              value={registeredAddress}
              onChange={(e) => setRegisteredAddress(e.target.value)}
              className={inputClass}
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={enableManualUpi}
                onChange={(e) => setEnableManualUpi(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Enable Direct UPI QR Checkout ({upiVpa || 'fixiagms@nyes'})
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={enableCashfree}
                onChange={(e) => setEnableCashfree(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Enable Cashfree PG (Cards &amp; Netbanking)
            </label>
          </div>

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-[#F5F7F5]">
                  ERP Governance &amp; Tenant Onboarding Defaults
                </h3>
                <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                  Default limits and global module toggles applied when new gyms are provisioned.
                </p>
              </div>
              <StatusBadge tone="neutral">Global Policy</StatusBadge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Default Free Trial (Days)" htmlFor="sa-trial-days">
                <input
                  id="sa-trial-days"
                  type="number"
                  min={1}
                  max={90}
                  value={defaultTrialDays}
                  onChange={(e) => setDefaultTrialDays(Number(e.target.value) || 14)}
                  className={`${inputClass} font-mono`}
                />
              </FormField>
              <FormField label="Default Max Staff per Club" htmlFor="sa-max-staff">
                <input
                  id="sa-max-staff"
                  type="number"
                  min={1}
                  max={200}
                  value={maxStaffPerGymDefault}
                  onChange={(e) => setMaxStaffPerGymDefault(Number(e.target.value) || 12)}
                  className={`${inputClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField label="Platform Maintenance / Release Banner (Optional)" htmlFor="sa-banner">
              <input
                id="sa-banner"
                type="text"
                value={maintenanceBanner}
                onChange={(e) => setMaintenanceBanner(e.target.value)}
                placeholder="e.g. Scheduled UPI settlement maintenance tonight 02:00–02:30 IST"
                className={inputClass}
              />
            </FormField>

            <label className="inline-flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={allowSelfServeGymSignup}
                onChange={(e) => setAllowSelfServeGymSignup(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15]"
              />
              Allow self-serve gym trial signups from public marketing site
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                [
                  { key: 'erpFinance', label: 'ERP Finance & Expenses' },
                  { key: 'posStore', label: 'POS Store & Wallet' },
                  { key: 'aiCoach', label: 'AI Workout & Diet Coach' },
                  { key: 'geofenceAttendance', label: 'Optional GPS Geofence' },
                  { key: 'multiBranch', label: 'Multi-Branch Chains' },
                  { key: 'publicMicrosite', label: 'Public Club Microsite' },
                  { key: 'biometricBridge', label: 'Biometric / Door Bridge' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0A0C10] px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(globalFeatureFlags[item.key])}
                    onChange={(e) =>
                      setGlobalFeatureFlags((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#82CB15]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
            <ActionButton type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Platform Settings
            </ActionButton>
          </div>
        </form>
      </SolidPanel>
    </div>
  );
}
