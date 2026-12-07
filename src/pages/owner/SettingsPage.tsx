import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  BellRing,
  Building2,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  MessageCircle,
  QrCode,
  ReceiptText,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import { ClubLocationPicker } from '../../components/maps/ClubLocationPicker';
import { ProFeatureGateCard } from '../../components/billing/ProFeatureGateCard';
import {
  DEFAULT_ROLE_PERMISSION_MATRIX,
  DEFAULT_WHATSAPP_TEMPLATES_EN,
  DEFAULT_WHATSAPP_TEMPLATES_HINGLISH,
  hasProFeatureAccess,
  resolveRolePermissions,
} from '../../utils/tenant';
import type { RolePermissionMatrix, WhatsAppTemplatesConfig } from '../../types/schema';
import {
  ActionButton,
  FormField,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 px-3.5 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#82cb15] transition-colors';

type ErpSettingsTab = 'club' | 'roles' | 'billing' | 'policies';

const SETTINGS_TABS: ReadonlyArray<{ id: ErpSettingsTab; label: string; icon: typeof Building2 }> = [
  { id: 'club', label: 'Club & Check-In', icon: Building2 },
  { id: 'roles', label: 'Team & Roles', icon: UserCog },
  { id: 'billing', label: 'Billing & GST', icon: ReceiptText },
  { id: 'policies', label: 'Alerts & Store', icon: ShieldCheck },
];

const MANAGER_PERMISSION_LABELS: Array<{
  key: keyof RolePermissionMatrix['manager'];
  label: string;
  hint: string;
}> = [
  { key: 'canViewFinancePnl', label: 'View Net Profit & P&L', hint: 'Access Finance & Expenses tabs' },
  { key: 'canManageExpenses', label: 'Log / Delete Expenses', hint: 'Add rent, utility & vendor expenses' },
  { key: 'canApprovePayments', label: 'Approve Member UPI / Cash', hint: 'Verify 12-digit UTR & record fees' },
  { key: 'canManageStaff', label: 'Manage Team Roster', hint: 'Update trainer/desk roles & invites' },
  { key: 'canEditErpSettings', label: 'Edit ERP Policies', hint: 'Modify club hours, tax & QR settings' },
  { key: 'canManageStore', label: 'Manage Store Catalog', hint: 'Add products & adjust stock levels' },
  { key: 'canExportData', label: 'Export GSTR-1 / CSV', hint: 'Download CA tax reports & member CSV' },
  { key: 'canFreezeMembers', label: 'Freeze / Hold Passes', hint: 'Approve membership pauses & shifts' },
];

const RECEPTIONIST_PERMISSION_LABELS: Array<{
  key: keyof RolePermissionMatrix['receptionist'];
  label: string;
  hint: string;
}> = [
  { key: 'canCheckInMembers', label: 'Front-Desk Check-In', hint: 'Scan QR passes & log attendance' },
  { key: 'canEnrollMembers', label: 'Enroll New Members', hint: 'Add walk-in signups & issue claim codes' },
  { key: 'canRecordCashPayments', label: 'Collect Cash / Counter Fees', hint: 'Record walk-in cash & card fees' },
  { key: 'canApproveMemberUpi', label: 'Approve Member UPI UTRs', hint: 'Verify 12-digit member UTR queue' },
  { key: 'canFreezeMembers', label: 'Freeze Member Passes', hint: 'Pause active member validity' },
  { key: 'canManageLeads', label: 'Walk-in Leads CRM', hint: 'Track trials & convert leads' },
  { key: 'canProcessPosSales', label: 'POS & Store Pickup', hint: 'Hand off supplement orders at desk' },
  { key: 'canViewMemberPhones', label: 'View Member Phones', hint: 'Show unmasked phone numbers at desk' },
];

const TRAINER_PERMISSION_LABELS: Array<{
  key: keyof RolePermissionMatrix['trainer'];
  label: string;
  hint: string;
}> = [
  { key: 'canViewMemberPhones', label: 'View Client Phone Numbers', hint: 'Enable 1-tap WhatsApp workout sharing' },
  { key: 'canAssignWorkouts', label: 'Assign AI Workout & Diet', hint: 'Generate & publish plans to members' },
  { key: 'canCreateClasses', label: 'Manage Group Classes', hint: 'Mark class attendance & rosters' },
  { key: 'canLogBodyMetrics', label: 'Log Body Metrics & PRs', hint: 'Record weight, fat % & 1RM lifts' },
  { key: 'canViewOwnPayouts', label: 'View PT Earnings & Splits', hint: 'Show monthly PT commission summary' },
  { key: 'canBookPtSessions', label: 'Schedule 1-on-1 PT Slots', hint: 'Log personal training sessions' },
];

const MEMBER_PERMISSION_LABELS: Array<{
  key: keyof RolePermissionMatrix['member'];
  label: string;
  hint: string;
}> = [
  { key: 'canSelfFreeze', label: 'Request Self-Service Freeze', hint: 'Pause membership up to max limit' },
  { key: 'canJoinWaitlist', label: 'Join Full Class Waitlists', hint: 'Auto-promote FIFO when spots open' },
  { key: 'canBrowseStore', label: 'Browse In-Club Store', hint: 'Order shakes, supplements & gear in app' },
  { key: 'canReferFriends', label: 'Referral QR & Buddy Pass', hint: 'Share invite code for bonus days' },
  { key: 'canViewLeaderboard', label: 'Check-In Streaks & Board', hint: 'Show streak counter in Member Pass' },
  { key: 'canSelfCheckInGeofence', label: 'GPS Geofence Self Check-In', hint: 'Verify arrival within club perimeter' },
];

export function SettingsPage() {
  const { tenant, role, realRole } = useAuth();
  const effectiveRole = role ?? realRole;
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const mappedInitialTab: ErpSettingsTab =
    rawTab === 'access'
      ? 'club'
      : rawTab === 'whatsapp' || rawTab === 'store'
        ? 'policies'
        : SETTINGS_TABS.some((t) => t.id === rawTab)
          ? (rawTab as ErpSettingsTab)
          : 'club';
  const [activeTab, setActiveTab] = useState<ErpSettingsTab>(mappedInitialTab);

  const {
    trainerInvites,
    branches,
    staffRoster,
    rolePermissions: resolvedPerms,
    updateTenantSettings,
    updateErpSettings,
    updateStaffMember,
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

  // Location & Geofence
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [formattedAddress, setFormattedAddress] = useState<string | null>(null);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState<number>(100);
  const [geofenceAutoPrompt, setGeofenceAutoPrompt] = useState<boolean>(true);
  const [geofenceAttendance, setGeofenceAttendance] = useState<boolean>(true);
  const [autoCheckInEnabled, setAutoCheckInEnabled] = useState<boolean>(false);
  const [autoCheckOutEnabled, setAutoCheckOutEnabled] = useState<boolean>(true);
  const [autoCheckOutAfterMinutes, setAutoCheckOutAfterMinutes] = useState<number>(120);

  // Access & Security ERP
  const [qrMode, setQrMode] = useState<'static' | 'dynamic_60s'>('static');
  const [qrGraceDays, setQrGraceDays] = useState<number>(3);
  const [dailyCheckInLimit, setDailyCheckInLimit] = useState<number>(2);
  const [requireWaiverOnCheckIn, setRequireWaiverOnCheckIn] = useState<boolean>(false);
  const [blockOverdueInstallmentCheckIn, setBlockOverdueInstallmentCheckIn] =
    useState<boolean>(false);
  const [biometricSecretToken, setBiometricSecretToken] = useState<string>('');

  // Billing, Tax & Invoices
  const [gymUpiVpa, setGymUpiVpa] = useState('');
  const [gymPayeeName, setGymPayeeName] = useState('');
  const [taxLabel, setTaxLabel] = useState('GST');
  const [taxNumber, setTaxNumber] = useState('');
  const [taxRate, setTaxRate] = useState<number>(0);
  const [stateCode, setStateCode] = useState('');
  const [taxSplitMode, setTaxSplitMode] = useState<'cgst_sgst' | 'igst'>('cgst_sgst');
  const [invoicePrefix, setInvoicePrefix] = useState('FIX');
  const [invoiceNextSeq, setInvoiceNextSeq] = useState<number>(101);
  const [receiptPrintFormat, setReceiptPrintFormat] = useState<'a4' | 'thermal_80mm'>('a4');
  const [installmentGraceDays, setInstallmentGraceDays] = useState<number>(5);

  // Retention, PT & Class Policies
  const [inactiveAtRiskDays, setInactiveAtRiskDays] = useState<number>(10);
  const [classCancelCutoffMinutes, setClassCancelCutoffMinutes] = useState<number>(60);
  const [selfFreezeMaxDays, setSelfFreezeMaxDays] = useState<number>(14);
  const [maxAnnualFreezes, setMaxAnnualFreezes] = useState<number>(3);
  const [waitlistAutoPromote, setWaitlistAutoPromote] = useState<boolean>(true);
  const [referralBonusDays, setReferralBonusDays] = useState<number>(7);
  const [defaultPtSplitPct, setDefaultPtSplitPct] = useState<number>(60);
  const [hideTrainerPhone, setHideTrainerPhone] = useState<boolean>(false);

  // WhatsApp Language & Multi-Templates
  const [whatsappLanguage, setWhatsappLanguage] = useState<'en' | 'hinglish'>('en');
  const [whatsappTemplate, setWhatsappTemplate] = useState('');
  const [whatsappTemplates, setWhatsappTemplates] = useState<WhatsAppTemplatesConfig>(
    DEFAULT_WHATSAPP_TEMPLATES_EN,
  );
  const [autoReminderEnabled, setAutoReminderEnabled] = useState<boolean>(true);
  const [autoSendWelcomeOnEnroll, setAutoSendWelcomeOnEnroll] = useState<boolean>(true);

  // Store & Wallet Ops
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(5);
  const [walletEnabled, setWalletEnabled] = useState<boolean>(true);
  const [maxWalletBalanceInr, setMaxWalletBalanceInr] = useState<number>(15000);

  // Role Permission Matrix
  const [roleMatrix, setRoleMatrix] = useState<RolePermissionMatrix>(DEFAULT_ROLE_PERMISSION_MATRIX);
  const [busyStaffUid, setBusyStaffUid] = useState<string | null>(null);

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
  const canEditRoleMatrix = effectiveRole === 'owner' || effectiveRole === 'super_admin';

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
    setAutoCheckInEnabled(Boolean(tenant.autoCheckInEnabled));
    setAutoCheckOutEnabled(tenant.autoCheckOutEnabled !== false);
    setAutoCheckOutAfterMinutes(tenant.autoCheckOutAfterMinutes ?? 120);

    setQrMode(tenant.qrMode ?? 'static');
    setQrGraceDays(tenant.qrGraceDays ?? 3);
    setDailyCheckInLimit(tenant.dailyCheckInLimit ?? 2);
    setRequireWaiverOnCheckIn(Boolean(tenant.requireWaiverOnCheckIn));
    setBlockOverdueInstallmentCheckIn(Boolean(tenant.blockOverdueInstallmentCheckIn));
    setBiometricSecretToken(tenant.biometricSecretToken ?? '');

    setGymUpiVpa(tenant.gymUpiVpa || '');
    setGymPayeeName(tenant.gymPayeeName || tenant.name || '');
    setTaxLabel(tenant.taxLabel || 'GST');
    setTaxNumber(tenant.taxNumber || '');
    setTaxRate(typeof tenant.taxRate === 'number' ? tenant.taxRate : 0);
    setStateCode(tenant.stateCode || '');
    setTaxSplitMode(tenant.taxSplitMode ?? 'cgst_sgst');
    setInvoicePrefix(tenant.invoicePrefix || 'FIX');
    setInvoiceNextSeq(tenant.invoiceNextSeq ?? 101);
    setReceiptPrintFormat(tenant.receiptPrintFormat ?? 'a4');
    setInstallmentGraceDays(tenant.installmentGraceDays ?? 5);

    setInactiveAtRiskDays(tenant.inactiveAtRiskDays ?? 10);
    setClassCancelCutoffMinutes(tenant.classCancelCutoffMinutes ?? 60);
    setSelfFreezeMaxDays(tenant.selfFreezeMaxDays ?? 14);
    setMaxAnnualFreezes(tenant.maxAnnualFreezes ?? 3);
    setWaitlistAutoPromote(tenant.waitlistAutoPromote !== false);
    setReferralBonusDays(tenant.referralBonusDays ?? 7);
    setDefaultPtSplitPct(tenant.defaultPtSplitPct ?? 60);
    setHideTrainerPhone(Boolean(tenant.hideTrainerPhone));

    const lang = tenant.whatsappLanguage ?? 'en';
    setWhatsappLanguage(lang);
    setWhatsappTemplate(
      tenant.whatsappTemplate ||
        'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew now to keep training!',
    );
    setWhatsappTemplates({
      ...(lang === 'hinglish'
        ? DEFAULT_WHATSAPP_TEMPLATES_HINGLISH
        : DEFAULT_WHATSAPP_TEMPLATES_EN),
      ...(tenant.whatsappTemplates ?? {}),
    });
    setAutoReminderEnabled(tenant.autoReminderEnabled !== false);
    setAutoSendWelcomeOnEnroll(tenant.autoSendWelcomeOnEnroll !== false);

    setLowStockThreshold(tenant.lowStockThreshold ?? 5);
    setWalletEnabled(tenant.walletEnabled !== false);
    setMaxWalletBalanceInr(tenant.maxWalletBalanceInr ?? 15000);
    setRoleMatrix(resolveRolePermissions(tenant));
  }, [tenant]);

  const publicClubUrl =
    typeof window !== 'undefined' && tenant?.slug
      ? `${window.location.origin}/club/${tenant.slug}`
      : '';

  const selectTab = (tab: ErpSettingsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const applyWhatsappPreset = (lang: 'en' | 'hinglish') => {
    const preset =
      lang === 'hinglish' ? DEFAULT_WHATSAPP_TEMPLATES_HINGLISH : DEFAULT_WHATSAPP_TEMPLATES_EN;
    setWhatsappLanguage(lang);
    setWhatsappTemplate(preset.renewal7d);
    setWhatsappTemplates(preset);
    toast.info(
      lang === 'hinglish'
        ? 'Applied Hinglish WhatsApp template pack (click Save ERP Settings).'
        : 'Applied English WhatsApp template pack (click Save ERP Settings).',
    );
  };

  const toggleMatrixPermission = <R extends keyof RolePermissionMatrix>(
    roleKey: R,
    capKey: keyof RolePermissionMatrix[R],
  ) => {
    setRoleMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...prev[roleKey],
        [capKey]: !prev[roleKey][capKey],
      },
    }));
  };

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
        autoCheckInEnabled,
        autoCheckOutEnabled,
        autoCheckOutAfterMinutes,
        autoReminderEnabled,
        autoSendWelcomeOnEnroll,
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
        qrMode,
        qrGraceDays,
        requireWaiverOnCheckIn,
        blockOverdueInstallmentCheckIn,
        taxSplitMode,
        invoicePrefix,
        invoiceNextSeq,
        receiptPrintFormat,
        installmentGraceDays,
        inactiveAtRiskDays,
        maxAnnualFreezes,
        waitlistAutoPromote,
        referralBonusDays,
        lowStockThreshold,
        walletEnabled,
        maxWalletBalanceInr,
        whatsappLanguage,
        whatsappTemplates,
        biometricSecretToken: biometricSecretToken.trim() || null,
        ...(canEditRoleMatrix ? { rolePermissions: roleMatrix } : {}),
      });

      await updateErpSettings({
        qrMode,
        qrGraceDays,
        requireWaiverOnCheckIn,
        blockOverdueInstallmentCheckIn,
        taxSplitMode,
        invoicePrefix,
        invoiceNextSeq,
        receiptPrintFormat,
        installmentGraceDays,
        inactiveAtRiskDays,
        maxAnnualFreezes,
        waitlistAutoPromote,
        referralBonusDays,
        lowStockThreshold,
        walletEnabled,
        maxWalletBalanceInr,
        whatsappLanguage,
        whatsappTemplates,
        biometricSecretToken: biometricSecretToken.trim() || null,
        operatingHours: operatingHours.trim() || null,
        noticeBoard: noticeBoard.trim() || null,
        dailyCheckInLimit,
        classCancelCutoffMinutes,
        selfFreezeMaxDays,
        defaultPtSplitPct,
        hideTrainerPhone,
        geofenceAttendance,
        geofenceRadiusMeters,
        geofenceAutoPrompt,
        autoCheckInEnabled,
        autoCheckOutEnabled,
        autoCheckOutAfterMinutes,
        autoReminderEnabled,
        autoSendWelcomeOnEnroll,
        ...(canEditRoleMatrix ? { rolePermissions: roleMatrix } : {}),
      });

      toast.success('All club ERP settings & role permissions saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save club settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleStaffUpdate = async (
    targetUid: string,
    patch: { role?: 'manager' | 'receptionist' | 'trainer'; status?: 'active' | 'suspended'; ptSplitPct?: number },
  ) => {
    setBusyStaffUid(targetUid);
    try {
      await updateStaffMember({ targetUid, ...patch });
      toast.success('Updated team member permissions.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update staff member.');
    } finally {
      setBusyStaffUid(null);
    }
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const invite = await createTrainerInvite({
        label: inviteLabel.trim() || `${inviteRole} pass`,
        allowedEmail: inviteEmail.trim() || undefined,
        role: inviteRole,
      });
      setInviteLabel('');
      setInviteEmail('');
      toast.success(`Generated ${inviteRole} invite code ${invite.code}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create invite.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const copyClubLink = async () => {
    if (!publicClubUrl || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(publicClubUrl);
      setCopiedSlug(true);
      toast.success('Copied public club microsite link.');
      setTimeout(() => setCopiedSlug(false), 2000);
    } catch {
      toast.error('Copy failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <PageHeader
        eyebrow="Club Settings"
        title="Club, Team & Billing Settings"
        subtitle="Organized in 4 simple views: Club & Check-In, Team & Roles, Billing & GST, and Alerts & Store."
      />

      {/* Responsive Tab Strip */}
      <div
        role="tablist"
        aria-label="ERP Settings Sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-zinc-200 dark:border-zinc-800"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(tab.id)}
              className={[
                'h-10 px-3.5 rounded-t-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors',
                active
                  ? 'border-[#82cb15] bg-[#82cb15]/10 text-[#4d7c0f] dark:text-[#82cb15]'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100',
              ].join(' ')}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main ERP Settings Form */}
      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        {activeTab === 'club' && (
          <div className="space-y-6">
            {/* Public Microsite Card */}
            {publicClubUrl && (
              <SolidPanel className="p-5 flex flex-wrap items-center justify-between gap-4 border-[#82cb15]/35">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge label="Public Storefront Live" tone="lime" />
                    <span className="text-xs text-zinc-500">Zero extra marketing tools needed</span>
                  </div>
                  <p className="font-mono text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1.5 truncate">
                    {publicClubUrl}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={copiedSlug ? Check : Copy}
                    onClick={() => void copyClubLink()}
                  >
                    {copiedSlug ? 'Copied' : 'Copy Link'}
                  </ActionButton>
                  <a
                    href={publicClubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    Open Microsite <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </SolidPanel>
            )}

            <SolidPanel className="p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-4 w-4 text-[#82cb15]" />
                <h3 className="font-display text-base font-bold">Club Identity, Hours &amp; Notice Board</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                <FormField label="Desk Phone" htmlFor="set-gym-phone">
                  <input
                    id="set-gym-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Street Address" htmlFor="set-gym-address">
                  <input
                    id="set-gym-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="100 Feet Road, Indiranagar"
                    className={INPUT_CLASS}
                  />
                </FormField>
                <FormField label="Operating Hours" htmlFor="set-gym-hours">
                  <input
                    id="set-gym-hours"
                    type="text"
                    value={operatingHours}
                    onChange={(e) => setOperatingHours(e.target.value)}
                    placeholder="5:30 AM – 10:30 PM (Mon–Sat) · 7:00 AM – 2:00 PM (Sun)"
                    className={INPUT_CLASS}
                  />
                </FormField>
              </div>

              <FormField
                label="Club Notice Board (Shown to Members & Trainers)"
                htmlFor="set-notice"
              >
                <textarea
                  id="set-notice"
                  rows={2}
                  maxLength={600}
                  value={noticeBoard}
                  onChange={(e) => setNoticeBoard(e.target.value)}
                  placeholder="Holiday timings, new HIIT batch, or transformation challenge..."
                  className="w-full rounded-xl bg-white dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-[#82cb15]"
                />
              </FormField>
            </SolidPanel>
          </div>
        )}

        {activeTab === 'roles' && (
          <div className="space-y-6">
            {/* Active Staff Roster Management */}
            <SolidPanel className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-[#82cb15]" />
                  <div>
                    <h3 className="font-display text-base font-bold">Team Roster &amp; Role Assignment</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Promote, reassign, or suspend Managers, Receptionists, and Trainers — or set custom PT commission splits.
                    </p>
                  </div>
                </div>
                <StatusBadge label={`${staffRoster.length} Staff`} tone="lime" />
              </div>

              {staffRoster.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3">
                  Generate a staff invite code below to add your first Manager, Receptionist, or Trainer.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        <th className="py-3 px-4">Team Member</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3">PT Split %</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {staffRoster.map((member) => {
                        const isOwnerRow = member.role === 'owner';
                        const isBusy = busyStaffUid === member.uid;
                        return (
                          <tr key={member.uid}>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                                {member.name}
                              </p>
                              <p className="text-xs font-mono text-zinc-500">{member.email}</p>
                            </td>
                            <td className="py-3 px-3">
                              {isOwnerRow ? (
                                <StatusBadge label="Owner" tone="lime" />
                              ) : (
                                <select
                                  aria-label={`Role for ${member.name}`}
                                  value={member.role}
                                  disabled={isBusy || !canEditRoleMatrix}
                                  onChange={(e) =>
                                    void handleStaffUpdate(member.uid, {
                                      role: e.target.value as 'manager' | 'receptionist' | 'trainer',
                                    })
                                  }
                                  className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-2 text-xs font-semibold"
                                >
                                  <option value="manager">Manager</option>
                                  <option value="receptionist">Receptionist</option>
                                  <option value="trainer">Trainer</option>
                                </select>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs">
                              {isOwnerRow ? (
                                '—'
                              ) : (
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  defaultValue={member.ptSplitPct ?? defaultPtSplitPct}
                                  disabled={isBusy}
                                  onBlur={(e) => {
                                    const next = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                                    if (next !== member.ptSplitPct) {
                                      void handleStaffUpdate(member.uid, { ptSplitPct: next });
                                    }
                                  }}
                                  className="w-16 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0a0c10] px-2 text-xs font-mono"
                                />
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <StatusBadge
                                label={member.status}
                                tone={member.status === 'active' ? 'green' : 'rose'}
                              />
                            </td>
                            <td className="py-3 px-4 text-right">
                              {!isOwnerRow && canEditRoleMatrix && (
                                <ActionButton
                                  variant="ghost"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleStaffUpdate(member.uid, {
                                      status: member.status === 'active' ? 'suspended' : 'active',
                                    })
                                  }
                                >
                                  {member.status === 'active' ? 'Suspend' : 'Reactivate'}
                                </ActionButton>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </SolidPanel>

            {/* Granular Role Permissions Matrix */}
            <SolidPanel className="p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#82cb15]" />
                  <div>
                    <h3 className="font-display text-base font-bold">
                      Role Permission Matrix (Owner Controlled)
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Control exactly what Managers, Receptionists, Trainers, and Members can access. Test changes live using Sandbox / View-As!
                    </p>
                  </div>
                </div>
                {canEditRoleMatrix && (
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={RotateCcw}
                    onClick={() => setRoleMatrix(DEFAULT_ROLE_PERMISSION_MATRIX)}
                  >
                    Reset Defaults
                  </ActionButton>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Manager Permissions */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm">Club Manager Permissions</h4>
                    <StatusBadge label="Manager" tone="lime" />
                  </div>
                  <div className="space-y-2.5">
                    {MANAGER_PERMISSION_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditRoleMatrix}
                          checked={Boolean(roleMatrix.manager[item.key])}
                          onChange={() => toggleMatrixPermission('manager', item.key)}
                          className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                        />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-zinc-500">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Receptionist Permissions */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm">Front-Desk Receptionist Permissions</h4>
                    <StatusBadge label="Receptionist" tone="sky" />
                  </div>
                  <div className="space-y-2.5">
                    {RECEPTIONIST_PERMISSION_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditRoleMatrix}
                          checked={Boolean(roleMatrix.receptionist[item.key])}
                          onChange={() => toggleMatrixPermission('receptionist', item.key)}
                          className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                        />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-zinc-500">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Trainer Permissions */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm">Trainer &amp; Coach Permissions</h4>
                    <StatusBadge label="Trainer" tone="green" />
                  </div>
                  <div className="space-y-2.5">
                    {TRAINER_PERMISSION_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditRoleMatrix}
                          checked={Boolean(roleMatrix.trainer[item.key])}
                          onChange={() => toggleMatrixPermission('trainer', item.key)}
                          className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                        />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-zinc-500">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Member Self-Service Permissions */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm">Member Self-Service Permissions</h4>
                    <StatusBadge label="Member" tone="neutral" />
                  </div>
                  <div className="space-y-2.5">
                    {MEMBER_PERMISSION_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditRoleMatrix}
                          checked={Boolean(roleMatrix.member[item.key])}
                          onChange={() => toggleMatrixPermission('member', item.key)}
                          className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                        />
                        <div>
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-zinc-500">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </SolidPanel>
          </div>
        )}

        {activeTab === 'club' && (
          <div className="space-y-6">
            <SolidPanel className="p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <QrCode className="h-4 w-4 text-[#82cb15]" />
                <div>
                  <h3 className="font-display text-base font-bold">QR Check-In, Anti-Proxy &amp; Gate Rules</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Configure check-in security, grace periods, EMI blocks, and biometric hardware bridges.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField label="Member QR Pass Mode" htmlFor="erp-qr-mode">
                  <select
                    id="erp-qr-mode"
                    value={qrMode}
                    onChange={(e) => setQrMode(e.target.value as 'static' | 'dynamic_60s')}
                    className={INPUT_CLASS}
                  >
                    <option value="static">Static Offline QR (Best for weak Wi-Fi)</option>
                    <option value="dynamic_60s">Anti-Proxy Dynamic 60s QR (Blocks screenshots)</option>
                  </select>
                </FormField>
                <FormField label="Post-Expiry Grace Days" htmlFor="erp-grace-days">
                  <input
                    id="erp-grace-days"
                    type="number"
                    min={0}
                    max={30}
                    value={qrGraceDays}
                    onChange={(e) => setQrGraceDays(Number(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
                <FormField label="Max Daily Check-Ins / Member" htmlFor="set-daily-limit">
                  <input
                    id="set-daily-limit"
                    type="number"
                    min={1}
                    max={20}
                    value={dailyCheckInLimit}
                    onChange={(e) => setDailyCheckInLimit(Number(e.target.value) || 1)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireWaiverOnCheckIn}
                    onChange={(e) => setRequireWaiverOnCheckIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>
                    <strong className="block text-zinc-900 dark:text-zinc-100">
                      Require Signed Digital Waiver / PAR-Q
                    </strong>
                    <span className="text-zinc-500">
                      Flag check-ins until member completes liability &amp; health form.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={blockOverdueInstallmentCheckIn}
                    onChange={(e) => setBlockOverdueInstallmentCheckIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>
                    <strong className="block text-zinc-900 dark:text-zinc-100">
                      Block Entry on Overdue EMI Installment
                    </strong>
                    <span className="text-zinc-500">
                      Halt QR / biometric entry if split payment installment is past grace date.
                    </span>
                  </span>
                </label>
              </div>

              <FormField
                label="Biometric / Turnstile Webhook Secret Token (eSSL / ZKTeco / Hikvision)"
                htmlFor="erp-bio-secret"
                hint="LAN agent sends this secret in X-Biometric-Secret when hitting POST /api/biometric/checkin"
              >
                <input
                  id="erp-bio-secret"
                  type="text"
                  value={biometricSecretToken}
                  onChange={(e) => setBiometricSecretToken(e.target.value)}
                  placeholder="Optional hardware bridge secret token..."
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </SolidPanel>

            <SolidPanel className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-[#82cb15]" />
                  <div>
                    <h3 className="font-display text-base font-bold">Optional GPS Geofence Verification</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Allow members to check in via smartphone GPS when inside your club radius.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={geofenceAttendance}
                    onChange={(e) => setGeofenceAttendance(e.target.checked)}
                    className="h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>{geofenceAttendance ? 'GPS Check-In ON' : 'GPS Check-In OFF'}</span>
                </label>
              </div>

              <ClubLocationPicker
                value={{
                  placeId,
                  formattedAddress,
                  lat,
                  lng,
                  geofenceRadiusMeters,
                }}
                onChange={(next) => {
                  setPlaceId(next.placeId ?? null);
                  setFormattedAddress(next.formattedAddress ?? null);
                  setLat(next.lat);
                  setLng(next.lng);
                  if (next.formattedAddress && !address.trim()) {
                    setAddress(next.formattedAddress);
                  }
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <FormField label={`Geofence Radius: ${geofenceRadiusMeters}m`} htmlFor="set-geofence-radius">
                  <input
                    id="set-geofence-radius"
                    type="range"
                    min={50}
                    max={500}
                    step={25}
                    value={geofenceRadiusMeters}
                    onChange={(e) => setGeofenceRadiusMeters(Number(e.target.value))}
                    className="w-full accent-[#82cb15]"
                  />
                </FormField>
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={geofenceAutoPrompt}
                    onChange={(e) => setGeofenceAutoPrompt(e.target.checked)}
                    className="h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>Auto-prompt member check-out when leaving club radius</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 items-center">
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCheckInEnabled}
                    onChange={(e) => setAutoCheckInEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>Auto check-in inside GPS radius</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCheckOutEnabled}
                    onChange={(e) => setAutoCheckOutEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#82cb15] rounded"
                  />
                  <span>Auto check-out stale sessions</span>
                </label>
                <FormField label="Auto Check-Out After (Minutes)" htmlFor="set-auto-checkout-min">
                  <input
                    id="set-auto-checkout-min"
                    type="number"
                    min={15}
                    max={720}
                    value={autoCheckOutAfterMinutes}
                    onChange={(e) => setAutoCheckOutAfterMinutes(Number(e.target.value) || 120)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
              </div>
            </SolidPanel>
          </div>
        )}

        {activeTab === 'billing' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SolidPanel className="p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <CreditCard className="h-4 w-4 text-[#82cb15]" />
                <h3 className="font-display text-base font-bold">Direct Member UPI Collection</h3>
              </div>
              <FormField label="Gym UPI ID (VPA)" htmlFor="set-upi-vpa">
                <input
                  id="set-upi-vpa"
                  type="text"
                  value={gymUpiVpa}
                  onChange={(e) => setGymUpiVpa(e.target.value)}
                  placeholder="yourgym@okicici"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="UPI Display Payee Name" htmlFor="set-upi-payee">
                <input
                  id="set-upi-payee"
                  type="text"
                  value={gymPayeeName}
                  onChange={(e) => setGymPayeeName(e.target.value)}
                  placeholder={name || 'IronForge Club'}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField label="Installment / EMI Grace Window (Days)" htmlFor="erp-emi-grace">
                <input
                  id="erp-emi-grace"
                  type="number"
                  min={0}
                  max={30}
                  value={installmentGraceDays}
                  onChange={(e) => setInstallmentGraceDays(Number(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </SolidPanel>

            <SolidPanel className="p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <ReceiptText className="h-4 w-4 text-[#82cb15]" />
                <h3 className="font-display text-base font-bold">GST, Invoice Sequence &amp; Print Format</h3>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Tax Label" htmlFor="set-tax-label">
                  <input
                    id="set-tax-label"
                    type="text"
                    value={taxLabel}
                    onChange={(e) => setTaxLabel(e.target.value)}
                    placeholder="GST"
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
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="GSTIN / Tax Registration #" htmlFor="set-tax-number">
                  <input
                    id="set-tax-number"
                    type="text"
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value.toUpperCase())}
                    placeholder="29AABCI1234F1Z5"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </FormField>
                <FormField label="GST Split Mode" htmlFor="erp-tax-split">
                  <select
                    id="erp-tax-split"
                    value={taxSplitMode}
                    onChange={(e) => setTaxSplitMode(e.target.value as 'cgst_sgst' | 'igst')}
                    className={INPUT_CLASS}
                  >
                    <option value="cgst_sgst">Intra-State (CGST + SGST)</option>
                    <option value="igst">Inter-State (IGST)</option>
                  </select>
                </FormField>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <FormField label="Invoice Prefix" htmlFor="erp-inv-prefix">
                  <input
                    id="erp-inv-prefix"
                    type="text"
                    maxLength={12}
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
                <FormField label="Next Seq #" htmlFor="erp-inv-seq">
                  <input
                    id="erp-inv-seq"
                    type="number"
                    min={1}
                    value={invoiceNextSeq}
                    onChange={(e) => setInvoiceNextSeq(Number(e.target.value) || 1)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </FormField>
                <FormField label="Receipt Format" htmlFor="erp-print-fmt">
                  <select
                    id="erp-print-fmt"
                    value={receiptPrintFormat}
                    onChange={(e) => setReceiptPrintFormat(e.target.value as 'a4' | 'thermal_80mm')}
                    className={INPUT_CLASS}
                  >
                    <option value="a4">A4 Tax PDF</option>
                    <option value="thermal_80mm">80mm Thermal POS</option>
                  </select>
                </FormField>
              </div>
              <FormField label="State Code (GSTIN 2-Digit)" htmlFor="set-state-code">
                <input
                  id="set-state-code"
                  type="text"
                  maxLength={4}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  placeholder="29 (Karnataka)"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </SolidPanel>
          </div>
        )}

        {activeTab === 'policies' && (
          <SolidPanel className="p-5 space-y-5">
            <div className="flex items-center gap-2.5">
              <BellRing className="h-4 w-4 text-[#82cb15]" />
              <div>
                <h3 className="font-display text-base font-bold">
                  Retention Radar, Freeze Limits, Classes &amp; Trainer Commissions
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Automate churn detection, class waitlist promotions, freeze rules, and referral rewards.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField label="At-Risk Inactive Alert (Days)" htmlFor="erp-at-risk-days">
                <input
                  id="erp-at-risk-days"
                  type="number"
                  min={3}
                  max={60}
                  value={inactiveAtRiskDays}
                  onChange={(e) => setInactiveAtRiskDays(Number(e.target.value) || 10)}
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
              <FormField label="Max Freezes / Year" htmlFor="erp-max-freezes">
                <input
                  id="erp-max-freezes"
                  type="number"
                  min={0}
                  max={12}
                  value={maxAnnualFreezes}
                  onChange={(e) => setMaxAnnualFreezes(Number(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="Referral Bonus Days" htmlFor="erp-ref-days">
                <input
                  id="erp-ref-days"
                  type="number"
                  min={0}
                  max={60}
                  value={referralBonusDays}
                  onChange={(e) => setReferralBonusDays(Number(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
              <FormField label="Class Cancel Cutoff (Min)" htmlFor="set-cutoff">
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
              <FormField label="Default Trainer PT Split (%)" htmlFor="set-pt-split">
                <input
                  id="set-pt-split"
                  type="number"
                  min={0}
                  max={100}
                  value={defaultPtSplitPct}
                  onChange={(e) => setDefaultPtSplitPct(Number(e.target.value) || 60)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={waitlistAutoPromote}
                  onChange={(e) => setWaitlistAutoPromote(e.target.checked)}
                  className="h-4 w-4 accent-[#82cb15] rounded"
                />
                <span>Auto-promote #1 waitlisted member FIFO on class cancellation</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideTrainerPhone}
                  onChange={(e) => setHideTrainerPhone(e.target.checked)}
                  className="h-4 w-4 accent-[#82cb15] rounded"
                />
                <span>Mask member phone numbers from trainers</span>
              </label>
            </div>
          </SolidPanel>
        )}

        {activeTab === 'policies' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7">
              <SolidPanel className="p-5 space-y-4 h-full">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="h-4 w-4 text-[#25d366]" />
                <div>
                  <h3 className="font-display text-base font-bold">
                    Multi-Language WhatsApp Templates (English &amp; Hinglish)
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Placeholders: {'{name}'}, {'{plan}'}, {'{gym}'}, {'{expiry}'}, {'{amount}'}, {'{invoiceNo}'}.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ActionButton
                  variant={whatsappLanguage === 'en' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => applyWhatsappPreset('en')}
                >
                  English Preset
                </ActionButton>
                <ActionButton
                  variant={whatsappLanguage === 'hinglish' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => applyWhatsappPreset('hinglish')}
                >
                  Hinglish Preset
                </ActionButton>
              </div>
            </div>

            <FormField label="Primary Renewal Reminder Template" htmlFor="set-wa-main">
              <textarea
                id="set-wa-main"
                rows={2}
                value={whatsappTemplate}
                onChange={(e) => setWhatsappTemplate(e.target.value)}
                className="w-full rounded-xl bg-white dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#82cb15]"
              />
            </FormField>

            <div className="flex flex-wrap gap-4 py-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoReminderEnabled}
                  onChange={(e) => setAutoReminderEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#82cb15] rounded"
                />
                <span>Enable Automated Due Reminder Queue on Dashboard</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSendWelcomeOnEnroll}
                  onChange={(e) => setAutoSendWelcomeOnEnroll(e.target.checked)}
                  className="h-4 w-4 accent-[#82cb15] rounded"
                />
                <span>Prepare WhatsApp Welcome on New Member Enrollment</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  { key: 'welcome', label: 'Welcome New Member' },
                  { key: 'receipt', label: 'Payment Confirmed Receipt' },
                  { key: 'installmentDue', label: 'EMI / Installment Reminder' },
                  { key: 'inactiveNudge', label: 'At-Risk Inactive Nudge' },
                ] as const
              ).map((tpl) => (
                <FormField key={tpl.key} label={tpl.label} htmlFor={`wa-${tpl.key}`}>
                  <textarea
                    id={`wa-${tpl.key}`}
                    rows={2}
                    value={whatsappTemplates[tpl.key] ?? ''}
                    onChange={(e) =>
                      setWhatsappTemplates((prev) => ({
                        ...prev,
                        [tpl.key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl bg-white dark:bg-[#0a0c10] border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs focus:outline-none focus:border-[#82cb15]"
                  />
                </FormField>
              ))}
            </div>
              </SolidPanel>
            </div>

            <div className="lg:col-span-5">
              <SolidPanel className="p-5 space-y-4 h-full">
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-4 w-4 text-[#82cb15]" />
              <div>
                <h3 className="font-display text-base font-bold">
                  Gym Store, Inventory &amp; Member Club Wallet
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Control low-stock alerts and prepaid wallet balances for shake bars &amp; merchandise.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
              <FormField label="Low-Stock Alert Threshold (Units)" htmlFor="erp-low-stock">
                <input
                  id="erp-low-stock"
                  type="number"
                  min={1}
                  max={100}
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value) || 5)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>

              <FormField label="Max Member Wallet Cap (INR)" htmlFor="erp-wallet-cap">
                <input
                  id="erp-wallet-cap"
                  type="number"
                  min={0}
                  max={500000}
                  value={maxWalletBalanceInr}
                  onChange={(e) => setMaxWalletBalanceInr(Number(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </FormField>

              <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={walletEnabled}
                  onChange={(e) => setWalletEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#82cb15] rounded"
                />
                <span>Enable Prepaid Member Club Wallet</span>
              </label>
            </div>
              </SolidPanel>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            icon={saving ? Loader2 : Save}
            disabled={saving}
          >
            {saving ? 'Saving ERP Settings...' : 'Save All ERP Settings'}
          </ActionButton>
        </div>
      </form>

      {/* Secondary Panels on Club / Roles tabs */}
      {activeTab === 'roles' && (
        <SolidPanel className="p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-[#82cb15]" />
            <div>
              <h3 className="font-display text-base font-bold">Staff &amp; Trainer Invite Codes</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Generate role-scoped onboarding codes for Trainers, Club Managers, or Front-Desk Receptionists.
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
                placeholder="Morning Desk"
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Restrict to Email (Optional)" htmlFor="inv-email">
              <input
                id="inv-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="staff@gym.in"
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
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {trainerInvites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#65a30d] dark:text-[#82cb15]">
                        {inv.code}
                      </span>
                      <StatusBadge label={inv.role || 'trainer'} tone="lime" />
                      <StatusBadge
                        label={inv.isActive ? 'Active' : 'Revoked'}
                        tone={inv.isActive ? 'green' : 'neutral'}
                      />
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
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
      )}

      {activeTab === 'club' &&
        (canUseMultiBranch ? (
          <SolidPanel className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-4 w-4 text-[#82cb15]" />
                <div>
                  <h3 className="font-display text-base font-bold">Gym Branches</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Manage multiple club locations ({branches.length} /{' '}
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
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {branches.map((branch) => (
                  <div
                    key={branch.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                          {branch.name}
                        </span>
                        {branch.isDefault && <StatusBadge label="Primary" tone="green" />}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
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
            canUpgrade={effectiveRole === 'owner' || effectiveRole === 'super_admin'}
            currentPlanLabel={tenant?.saasPlan === 'starter' ? 'Starter Plan' : 'Current Plan'}
          />
        ))}
    </div>
  );
}
