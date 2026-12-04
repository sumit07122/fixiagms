import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Copy, KeyRound, Loader2, MessageSquare, Plus, QrCode, Receipt, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  buildWhatsAppMessage,
  DEFAULT_WHATSAPP_TEMPLATE,
} from '../../utils/billing';

const TEMPLATE_TOKENS = ['{name}', '{gym}', '{plan}', '{expiry}'] as const;

export function SettingsPage() {
  const { tenant } = useAuth();
  const { updateTenantSettings, trainerInvites, createTrainerInvite, revokeTrainerInvite } =
    useOutletContext<OwnerOutletContext>();

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [taxLabel, setTaxLabel] = useState('GST');
  const [taxNumber, setTaxNumber] = useState('');
  const [taxRate, setTaxRate] = useState('18');
  const [whatsappTemplate, setWhatsappTemplate] = useState(DEFAULT_WHATSAPP_TEMPLATE);
  const [gymUpiVpa, setGymUpiVpa] = useState('');
  const [gymPayeeName, setGymPayeeName] = useState('');

  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!tenant) return;
    setName(tenant.name ?? '');
    setCity(tenant.city ?? '');
    setPhone(tenant.phone ?? '');
    setAddress(tenant.address ?? '');
    setTaxLabel(tenant.taxLabel ?? 'GST');
    setTaxNumber(tenant.taxNumber ?? '');
    setTaxRate(
      typeof tenant.taxRate === 'number' && Number.isFinite(tenant.taxRate)
        ? String(tenant.taxRate)
        : '0',
    );
    setWhatsappTemplate(tenant.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE);
    setGymUpiVpa(tenant.gymUpiVpa ?? '');
    setGymPayeeName(tenant.gymPayeeName ?? '');
  }, [tenant]);

  const previewMessage = useMemo(
    () =>
      buildWhatsAppMessage(whatsappTemplate, {
        name: 'Neha Kapoor',
        gym: name.trim() || tenant?.name || 'IronForge Athletic Club',
        plan: 'Monthly Membership',
        expiry: '2026-12-10',
      }),
    [whatsappTemplate, name, tenant?.name],
  );

  const handleAppendToken = (token: string) => {
    setWhatsappTemplate((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const parsedRate = Number(taxRate);
    if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      setError('Tax rate must be between 0% and 100%.');
      return;
    }

    setSaving(true);
    try {
      await updateTenantSettings({
        name,
        city,
        address,
        phone,
        taxLabel: taxLabel || 'GST',
        taxNumber,
        taxRate: parsedRate,
        whatsappTemplate,
        gymUpiVpa,
        gymPayeeName,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
          {tenant?.slug ? `Gym Code: ${tenant.slug}` : 'Workspace Configuration'}
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">Gym Billing &amp; Messaging</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Configure printed tax invoice headers and your default WhatsApp renewal reminder template.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {savedNotice && (
        <div
          data-testid="settings-saved-banner"
          className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-800 dark:text-lime-300 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Billing and WhatsApp settings saved to your gym profile.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Business & GST Billing Details */}
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
            <Receipt className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Gym Profile &amp; Tax Invoices</h3>
          </div>

          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="settings-name" className="block text-xs font-semibold">
                  Gym Name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  required
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-city" className="block text-xs font-semibold">
                  City
                </label>
                <input
                  id="settings-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={80}
                  required
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="settings-phone" className="block text-xs font-semibold">
                  Front-Desk Phone
                </label>
                <input
                  id="settings-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 80 4123 8899"
                  maxLength={30}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-address" className="block text-xs font-semibold">
                  Street Address (on Receipts)
                </label>
                <input
                  id="settings-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="100 Feet Road, Indiranagar, Bengaluru"
                  maxLength={240}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="settings-tax-label" className="block text-xs font-semibold">
                  Tax Label
                </label>
                <input
                  id="settings-tax-label"
                  type="text"
                  value={taxLabel}
                  onChange={(e) => setTaxLabel(e.target.value)}
                  placeholder="GST"
                  maxLength={20}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-tax-number" className="block text-xs font-semibold">
                  Tax Number / GSTIN (Optional)
                </label>
                <input
                  id="settings-tax-number"
                  type="text"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value.toUpperCase())}
                  placeholder="29AABCI1234F1Z5"
                  maxLength={40}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-tax-rate" className="block text-xs font-semibold">
                  Tax Rate (%)
                </label>
                <input
                  id="settings-tax-rate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>
        </section>

        {/* WhatsApp Renewal Template */}
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
            <MessageSquare
              className="h-4 w-4 text-emerald-600 dark:text-lime-400"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold">WhatsApp Renewal Reminder Template</h3>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="settings-wa-template" className="text-xs font-semibold">
                Message Body
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {TEMPLATE_TOKENS.map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => handleAppendToken(token)}
                    className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 hover:border-emerald-500 dark:hover:border-lime-400 cursor-pointer"
                  >
                    + {token}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="settings-wa-template"
              rows={3}
              value={whatsappTemplate}
              onChange={(e) => setWhatsappTemplate(e.target.value)}
              maxLength={600}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
            />

            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Live Preview
              </p>
              <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {previewMessage}
              </p>
            </div>
          </div>
        </section>

        {/* Gym Member UPI Collection */}
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
            <QrCode className="h-4 w-4 text-[#82cb15]" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Direct Member UPI Collection (0% Fee)</h3>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-gym-vpa" className="block text-xs font-semibold">
                Gym UPI ID (VPA) for Member Renewals
              </label>
              <input
                id="settings-gym-vpa"
                type="text"
                value={gymUpiVpa}
                onChange={(e) => setGymUpiVpa(e.target.value)}
                placeholder="yourgym@okaxis"
                maxLength={120}
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
              />
              <p className="text-[11px] text-zinc-500">
                Members pay directly to this UPI ID inside their Member app and submit their 12-digit UTR for your approval.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-gym-payee" className="block text-xs font-semibold">
                Bank / Display Payee Name
              </label>
              <input
                id="settings-gym-payee"
                type="text"
                value={gymPayeeName}
                onChange={(e) => setGymPayeeName(e.target.value)}
                placeholder={name || 'IronForge Athletic Club'}
                maxLength={120}
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
              />
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </button>
        </div>
      </form>

      {/* Trainer Invite Codes */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-[#82cb15]" aria-hidden="true" />
          <h3 className="text-sm font-semibold">Trainer Invite Codes</h3>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-zinc-500">
            Generate a private single-use invite code before onboarding a coach so only verified staff can join your club&apos;s trainer roster.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
              placeholder="Role label (e.g. Morning Strength Coach)"
              className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Restrict to email (optional)"
              className="h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm"
            />
            <button
              type="button"
              disabled={creatingInvite}
              onClick={() => {
                setInviteError(null);
                setCreatingInvite(true);
                void createTrainerInvite({ label: inviteLabel, allowedEmail: inviteEmail })
                  .then(() => {
                    setInviteLabel('');
                    setInviteEmail('');
                  })
                  .catch((err) => {
                    setInviteError(
                      err instanceof Error ? err.message : 'Unable to generate trainer invite.',
                    );
                  })
                  .finally(() => setCreatingInvite(false));
              }}
              className="h-10 px-4 rounded-lg bg-[#0a0c10] dark:bg-[#82cb15] text-white dark:text-[#0a0c10] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {creatingInvite ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Generate Invite Code
            </button>
          </div>

          {inviteError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2 text-xs text-red-600 dark:text-red-300">
              {inviteError}
            </div>
          )}

          {trainerInvites.length > 0 && (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
              {trainerInvites.map((inv) => (
                <div key={inv.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-mono font-bold text-sm text-zinc-950 dark:text-zinc-100">
                      {inv.code}
                    </span>
                    <span className="ml-2 text-zinc-500">
                      {inv.label || 'Coach Invite'}
                      {inv.allowedEmail ? ` · ${inv.allowedEmail}` : ''}
                    </span>
                    <span
                      className={[
                        'ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold',
                        inv.isActive
                          ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500',
                      ].join(' ')}
                    >
                      {inv.isActive ? 'Unused' : 'Used'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {inv.isActive && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(inv.code);
                          setCopiedCode(inv.code);
                          window.setTimeout(() => setCopiedCode(null), 1500);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedCode === inv.code ? 'Copied' : 'Copy'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void revokeTrainerInvite(inv.id)}
                      aria-label={`Delete invite ${inv.code}`}
                      className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
