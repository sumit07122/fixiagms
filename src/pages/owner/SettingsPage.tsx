import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  QrCode,
  ReceiptText,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import { ClubLocationPicker } from '../../components/maps/ClubLocationPicker';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
import { hasProFeatureAccess } from '../../utils/tenant';
import {
  ActionButton,
  FormField,
  GlassCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15] transition-colors';

export function SettingsPage() {
  const { tenant, realRole } = useAuth();
  const toast = useToast();
  const {
    trainerInvites,
    branches,
    updateTenantSettings,
    createTrainerInvite,
    revokeTrainerInvite,
    addBranch,
    deleteBranch,
  } = useOutletContext<OwnerOutletContext>();

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [operatingHours, setOperatingHours] = useState('');
  const [noticeBoard, setNoticeBoard] = useState('');

  // Club GPS Pin, Geofence Radius & Google Maps Directions
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [formattedAddress, setFormattedAddress] = useState<string | null>(null);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState<number>(100);
  const [geofenceAutoPrompt, setGeofenceAutoPrompt] = useState<boolean>(true);
  const [geofenceAttendance, setGeofenceAttendance] = useState<boolean>(true);

  // Tax & Invoicing
  const [taxLabel, setTaxLabel] = useState('GST');
  const [taxNumber, setTaxNumber] = useState('');
  const [taxRate, setTaxRate] = useState(0);
  const [stateCode, setStateCode] = useState('');

  // Direct Member UPI & WhatsApp
  const [gymUpiVpa, setGymUpiVpa] = useState('');
  const [gymPayeeName, setGymPayeeName] = useState('');
  const [whatsappTemplate, setWhatsappTemplate] = useState('');

  // Club Policies
  const [dailyCheckInLimit, setDailyCheckInLimit] = useState(2);
  const [classCancelCutoffMinutes, setClassCancelCutoffMinutes] = useState(60);
  const [selfFreezeMaxDays, setSelfFreezeMaxDays] = useState(14);
  const [defaultPtSplitPct, setDefaultPtSplitPct] = useState(40);
  const [hideTrainerPhone, setHideTrainerPhone] = useState(false);

  const [saving, setSaving] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState(false);

  // Staff invite form
  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'trainer' | 'manager' | 'receptionist'>('trainer');
  const [creatingInvite, setCreatingInvite] = useState(false);

  // Branch form
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [addingBranch, setAddingBranch] = useState(false);
  const canUseMultiBranch = hasProFeatureAccess(tenant, 'multiBranch');

  useEffect(() => {
    if (!tenant) return;
    setName(tenant.name || '');
    setCity(tenant.city || '');
    setAddress(tenant.address || '');
    setPhone(tenant.phone || '');
    setOperatingHours(tenant.operatingHours || '');
    setNoticeBoard(tenant.noticeBoard || '');
    setPlaceId(tenant.placeId ?? null);
    setFormattedAddress(tenant.formattedAddress ?? null);
    setLat(typeof tenant.lat === 'number' ? tenant.lat : null);
    setLng(typeof tenant.lng === 'number' ? tenant.lng : null);
    setGeofenceRadiusMeters(
      typeof tenant.geofenceRadiusMeters === 'number' ? tenant.geofenceRadiusMeters : 100,
    );
    setGeofenceAutoPrompt(tenant.geofenceAutoPrompt !== false);
    setGeofenceAttendance(tenant.featureFlags?.geofenceAttendance !== false);
    setTaxLabel(tenant.taxLabel || 'GST');
    setTaxNumber(tenant.taxNumber || '');
    setTaxRate(typeof tenant.taxRate === 'number' ? tenant.taxRate : 0);
    setStateCode(tenant.stateCode || '');
    setGymUpiVpa(tenant.gymUpiVpa || '');
    setGymPayeeName(tenant.gymPayeeName || tenant.name || '');
    setWhatsappTemplate(
      tenant.whatsappTemplate ||
        'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew now to keep training!',
    );
    setDailyCheckInLimit(tenant.dailyCheckInLimit ?? 2);
    setClassCancelCutoffMinutes(tenant.classCancelCutoffMinutes ?? 60);
    setSelfFreezeMaxDays(tenant.selfFreezeMaxDays ?? 14);
    setDefaultPtSplitPct(tenant.defaultPtSplitPct ?? 40);
    setHideTrainerPhone(Boolean(tenant.hideTrainerPhone));
  }, [tenant]);

  const publicClubUrl =
    typeof window !== 'undefined' && tenant?.slug
      ? `${window.location.origin}/club/${tenant.slug}`
      : '';

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateTenantSettings({
        name,
        city,
        address,
        phone,
        operatingHours,
        noticeBoard,
        placeId,
        formattedAddress,
        lat,
        lng,
        locationUpdatedAt: lat !== null && lng !== null ? new Date().toISOString() : null,
        geofenceRadiusMeters,
        geofenceAutoPrompt,
        geofenceAttendance,
        taxLabel,
        taxNumber,
        taxRate,
        stateCode,
        gymUpiVpa,
        gymPayeeName,
        whatsappTemplate,
        dailyCheckInLimit,
        classCancelCutoffMinutes,
        selfFreezeMaxDays,
        defaultPtSplitPct,
        hideTrainerPhone,
      });
      toast.success('Gym settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const invite = await createTrainerInvite({
        label: inviteLabel,
        allowedEmail: inviteEmail,
        role: inviteRole,
      });
      setInviteLabel('');
      setInviteEmail('');
      toast.success(`Generated ${inviteRole} invite code ${invite.code}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create invite code.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const copyUrl = async () => {
    if (!publicClubUrl) return;
    try {
      await navigator.clipboard.writeText(publicClubUrl);
      setCopiedSlug(true);
      toast.success('Public club link copied.');
      setTimeout(() => setCopiedSlug(false), 1800);
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace Configuration"
        title="Gym Settings & Staff Access"
        subtitle="Configure club identity, Google Maps address pin, Direct UPI, GST invoicing, and team invite codes."
        actions={
          <ActionButton
            variant="primary"
            size="sm"
            icon={saving ? Loader2 : Save}
            disabled={saving}
            onClick={(e) => void handleSave(e as unknown as FormEvent)}
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </ActionButton>
        }
      />

      {/* Public Microsite Share Banner */}
      {publicClubUrl && (
        <GlassCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#4D7C0F] dark:text-[#82CB15]">
              Public Club Microsite
            </p>
            <p className="text-xs sm:text-sm font-mono truncate mt-0.5 text-[#0A0C10] dark:text-[#F5F7F5]">
              {publicClubUrl}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={copiedSlug ? Check : Copy}
              onClick={() => void copyUrl()}
            >
              {copiedSlug ? 'Copied' : 'Copy Link'}
            </ActionButton>
            <a
              href={publicClubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3 rounded-xl bg-[#82CB15] hover:bg-[#73b610] text-[#0A0C10] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              Preview <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </GlassCard>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {/* Club Profile */}
        <SolidPanel className="p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[#82CB15]" />
            <h3 className="font-display text-base font-bold">Club Identity & Hours</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Gym Name" htmlFor="set-gym-name">
              <input
                id="set-gym-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="City" htmlFor="set-gym-city">
              <input
                id="set-gym-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Front Desk Phone" htmlFor="set-gym-phone">
              <input
                id="set-gym-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Operating Hours" htmlFor="set-gym-hours">
              <input
                id="set-gym-hours"
                type="text"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                placeholder="Mon–Sat 5:30 AM – 10:30 PM"
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField label="Street Address" htmlFor="set-gym-address">
            <input
              id="set-gym-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="100 Feet Road, Indiranagar, Bengaluru"
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            label="Member Notice Board"
            htmlFor="set-notice"
            hint="Displayed inside the Member Portal & Public Club Microsite."
          >
            <textarea
              id="set-notice"
              rows={2}
              value={noticeBoard}
              onChange={(e) => setNoticeBoard(e.target.value)}
              placeholder="e.g. Sunday Yoga batch starts at 7:00 AM this weekend."
              className="w-full rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15]"
            />
          </FormField>
        </SolidPanel>

        {/* Club GPS Pin, Geofence Check-In & Directions */}
        <SolidPanel className="p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-[#82CB15]" />
              <div>
                <h3 className="font-display text-base font-bold">
                  Club GPS Pin, Geofence Check-In &amp; Directions
                </h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                  Powers on-demand GPS Geofence Check-In inside the Member Pass and directions on your Public Club Microsite.
                </p>
              </div>
            </div>
            <StatusBadge
              label={lat !== null && lng !== null ? `GPS Ready · ${geofenceRadiusMeters}m` : 'Pin Needed'}
              tone={lat !== null && lng !== null ? 'green' : 'amber'}
            />
          </div>

          <ClubLocationPicker
            value={{
              placeId,
              formattedAddress: formattedAddress || address,
              lat,
              lng,
              geofenceRadiusMeters,
            }}
            onChange={(loc) => {
              setPlaceId(loc.placeId ?? null);
              setFormattedAddress(loc.formattedAddress ?? null);
              setLat(loc.lat);
              setLng(loc.lng);
              if (loc.formattedAddress && !address) setAddress(loc.formattedAddress);
            }}
          />

          <div className="rounded-xl border border-black/8 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold">GPS Check-In Geofence Radius</p>
                <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                  Members must be within this radius of your pinned club entrance to verify GPS check-in.
                </p>
              </div>
              <span className="font-mono text-sm font-extrabold text-[#4D7C0F] dark:text-[#82CB15]">
                {geofenceRadiusMeters} meters
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={geofenceRadiusMeters}
                onChange={(e) => setGeofenceRadiusMeters(Number(e.target.value))}
                aria-label="Geofence check-in radius in meters"
                className="flex-1 accent-[#82CB15] cursor-pointer"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                {[75, 100, 150, 250].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGeofenceRadiusMeters(preset)}
                    className={[
                      'h-8 px-2.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-colors',
                      geofenceRadiusMeters === preset
                        ? 'bg-[#82CB15] text-[#0A0C10] border-[#82CB15]'
                        : 'border-black/10 dark:border-white/10 text-[#525E56] dark:text-[#9AA39C]',
                    ].join(' ')}
                  >
                    {preset}m
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={geofenceAttendance}
                  onChange={(e) => setGeofenceAttendance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#82CB15] rounded"
                />
                <span>
                  <strong className="font-semibold text-[#0A0C10] dark:text-[#F5F7F5]">
                    Require GPS Geofence for Member Self Check-In (Optional)
                  </strong>
                  <span className="block text-[11px] text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                    When unchecked, members check in via Digital Pass or reception desk without browser location tracking.
                  </span>
                </span>
              </label>

              {geofenceAttendance && (
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={geofenceAutoPrompt}
                    onChange={(e) => setGeofenceAutoPrompt(e.target.checked)}
                    className="h-4 w-4 accent-[#82CB15] rounded"
                  />
                  <span>
                    Prompt members to confirm check-out when GPS detects they left the club zone
                  </span>
                </label>
              )}
            </div>
          </div>
        </SolidPanel>

        {/* Direct UPI & Tax Invoicing */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SolidPanel className="p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <QrCode className="h-4 w-4 text-[#82CB15]" />
              <h3 className="font-display text-base font-bold">Direct Member UPI</h3>
            </div>
            <FormField
              label="Gym UPI ID (VPA)"
              htmlFor="set-upi-vpa"
              hint="Members pay directly to this VPA and submit UTR for verification."
            >
              <input
                id="set-upi-vpa"
                type="text"
                value={gymUpiVpa}
                onChange={(e) => setGymUpiVpa(e.target.value)}
                placeholder="yourgym@okicici"
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
            <FormField label="UPI Payee Display Name" htmlFor="set-upi-name">
              <input
                id="set-upi-name"
                type="text"
                value={gymPayeeName}
                onChange={(e) => setGymPayeeName(e.target.value)}
                placeholder="IronForge Athletic Club"
                className={INPUT_CLASS}
              />
            </FormField>
          </SolidPanel>

          <SolidPanel className="p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <ReceiptText className="h-4 w-4 text-[#82CB15]" />
              <h3 className="font-display text-base font-bold">GST & Receipt Settings</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Tax Label" htmlFor="set-tax-label">
                <input
                  id="set-tax-label"
                  type="text"
                  value={taxLabel}
                  onChange={(e) => setTaxLabel(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Tax Rate (%)" htmlFor="set-tax-rate">
                <input
                  id="set-tax-rate"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="GSTIN / Tax ID" htmlFor="set-tax-num">
                <input
                  id="set-tax-num"
                  type="text"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  placeholder="29ABCDE1234F1Z5"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="State Code" htmlFor="set-state-code">
                <input
                  id="set-state-code"
                  type="text"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  placeholder="KA"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </FormField>
            </div>
          </SolidPanel>
        </div>

        {/* WhatsApp Template & Operational Policies */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SolidPanel className="p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <MessageCircle className="h-4 w-4 text-[#20D477]" />
              <h3 className="font-display text-base font-bold">WhatsApp Renewal Template</h3>
            </div>
            <FormField
              label="Message Template"
              htmlFor="set-wa-template"
              hint="Placeholders: {name}, {plan}, {gym}, {expiry}"
            >
              <textarea
                id="set-wa-template"
                rows={4}
                value={whatsappTemplate}
                onChange={(e) => setWhatsappTemplate(e.target.value)}
                className="w-full rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15]"
              />
            </FormField>
          </SolidPanel>

          <SolidPanel className="p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#82CB15]" />
              <h3 className="font-display text-base font-bold">Club Policies</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Daily Check-In Limit" htmlFor="set-checkin-limit">
                <input
                  id="set-checkin-limit"
                  type="number"
                  min={1}
                  max={20}
                  value={dailyCheckInLimit}
                  onChange={(e) => setDailyCheckInLimit(Number(e.target.value) || 2)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="Class Cancel Cutoff (min)" htmlFor="set-cutoff">
                <input
                  id="set-cutoff"
                  type="number"
                  min={0}
                  max={1440}
                  value={classCancelCutoffMinutes}
                  onChange={(e) => setClassCancelCutoffMinutes(Number(e.target.value) || 60)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="Self-Freeze Max Days" htmlFor="set-freeze-max">
                <input
                  id="set-freeze-max"
                  type="number"
                  min={0}
                  max={90}
                  value={selfFreezeMaxDays}
                  onChange={(e) => setSelfFreezeMaxDays(Number(e.target.value) || 14)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="Default PT Commission (%)" htmlFor="set-pt-split">
                <input
                  id="set-pt-split"
                  type="number"
                  min={0}
                  max={100}
                  value={defaultPtSplitPct}
                  onChange={(e) => setDefaultPtSplitPct(Number(e.target.value) || 40)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </div>
            <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={hideTrainerPhone}
                onChange={(e) => setHideTrainerPhone(e.target.checked)}
                className="h-4 w-4 accent-[#82CB15] rounded"
              />
              <span>Mask member phone numbers from trainers for privacy</span>
            </label>
          </SolidPanel>
        </div>

        <div className="flex justify-end">
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            icon={saving ? Loader2 : Save}
            disabled={saving}
          >
            {saving ? 'Saving Changes...' : 'Save All Settings'}
          </ActionButton>
        </div>
      </form>

      {/* Staff & Trainer Invite Codes */}
      <SolidPanel className="p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-[#82CB15]" />
          <div>
            <h3 className="font-display text-base font-bold">Staff & Trainer Invite Codes</h3>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
              Generate role-scoped codes for Trainers, Club Managers, or Front-Desk Receptionists.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleCreateInvite(e)}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <FormField label="Role" htmlFor="inv-role">
            <select
              id="inv-role"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as 'trainer' | 'manager' | 'receptionist')
              }
              className={INPUT_CLASS}
            >
              <option value="trainer">Trainer</option>
              <option value="manager">Manager</option>
              <option value="receptionist">Receptionist</option>
            </select>
          </FormField>
          <FormField label="Label / Shift" htmlFor="inv-label">
            <input
              id="inv-label"
              type="text"
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
              placeholder="Morning Coach"
              className={INPUT_CLASS}
            />
          </FormField>
          <FormField label="Restrict to Email (Optional)" htmlFor="inv-email">
            <input
              id="inv-email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="coach@gym.in"
              className={INPUT_CLASS}
            />
          </FormField>
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            icon={creatingInvite ? Loader2 : UserPlus}
            disabled={creatingInvite}
          >
            Generate Code
          </ActionButton>
        </form>

        {trainerInvites.length > 0 && (
          <div className="divide-y divide-black/6 dark:divide-white/6 rounded-xl border border-black/8 dark:border-white/8 overflow-hidden">
            {trainerInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                      {inv.code}
                    </span>
                    <StatusBadge label={inv.role || 'trainer'} tone="lime" />
                    <StatusBadge
                      label={inv.isActive ? 'Active' : 'Revoked'}
                      tone={inv.isActive ? 'green' : 'neutral'}
                    />
                  </div>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                    {inv.label || 'Staff invite'}
                    {inv.allowedEmail ? ` · Restricted to ${inv.allowedEmail}` : ''}
                  </p>
                </div>
                {inv.isActive && (
                  <ActionButton
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() =>
                      void revokeTrainerInvite(inv.id).then(() =>
                        toast.info(`Revoked invite ${inv.code}.`),
                      )
                    }
                  >
                    Revoke
                  </ActionButton>
                )}
              </div>
            ))}
          </div>
        )}
      </SolidPanel>

      {/* Multi-Branch Management (Pro Plan) */}
      {canUseMultiBranch ? (
        <SolidPanel className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-[#82CB15]" />
              <div>
                <h3 className="font-display text-base font-bold">Gym Branches</h3>
                <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                  Manage multiple gym locations and branch check-in zones ({branches.length} /{' '}
                  {tenant?.branchCountAllowed ?? 1} quota).
                </p>
              </div>
            </div>
            <StatusBadge label={`${branches.length} Active`} tone="lime" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAddingBranch(true);
              void addBranch({
                name: branchName,
                city: branchCity,
                address: branchAddress,
                geofenceRadiusMeters,
              })
                .then((created) => {
                  setBranchName('');
                  setBranchCity('');
                  setBranchAddress('');
                  toast.success(`Added branch ${created.name}.`);
                })
                .catch((err) =>
                  toast.error(err instanceof Error ? err.message : 'Unable to create branch.'),
                )
                .finally(() => setAddingBranch(false));
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <FormField label="Branch Name" htmlFor="branch-name">
              <input
                id="branch-name"
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Indiranagar Annex"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="City" htmlFor="branch-city">
              <input
                id="branch-city"
                type="text"
                required
                value={branchCity}
                onChange={(e) => setBranchCity(e.target.value)}
                placeholder="Bengaluru"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Address (Optional)" htmlFor="branch-addr">
              <input
                id="branch-addr"
                type="text"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="12th Main Road"
                className={INPUT_CLASS}
              />
            </FormField>
            <ActionButton
              type="submit"
              variant="primary"
              size="md"
              disabled={addingBranch}
              icon={addingBranch ? Loader2 : Building2}
            >
              Add Branch
            </ActionButton>
          </form>

          {branches.length > 0 && (
            <div className="divide-y divide-black/6 dark:divide-white/6 rounded-xl border border-black/8 dark:border-white/8 overflow-hidden">
              {branches.map((branch) => (
                <div
                  key={branch.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5]">
                        {branch.name}
                      </span>
                      {branch.isDefault && <StatusBadge label="Primary" tone="green" />}
                    </div>
                    <p className="text-xs text-[#525E56] dark:text-[#9AA39C] mt-0.5">
                      {branch.city}
                      {branch.address ? ` · ${branch.address}` : ''}
                    </p>
                  </div>
                  {!branch.isDefault && (
                    <ActionButton
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() =>
                        void deleteBranch(branch.id)
                          .then(() => toast.info(`Removed branch ${branch.name}.`))
                          .catch((err) =>
                            toast.error(
                              err instanceof Error ? err.message : 'Unable to remove branch.',
                            ),
                          )
                      }
                    >
                      Remove
                    </ActionButton>
                  )}
                </div>
              ))}
            </div>
          )}
        </SolidPanel>
      ) : (
        <ProFeatureGateCard
          feature="multiBranch"
          canUpgrade={realRole === 'owner' || realRole === 'super_admin'}
          currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
        />
      )}
    </div>
  );
}
