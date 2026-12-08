import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Copy,
  DatabaseZap,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Map as MapIcon,
  Plus,
  Settings2,
  ShieldCheck,
  Table2,
  Trash2,
} from 'lucide-react';
import { ClubLocationPicker, type ClubLocationValue } from '../../components/maps/ClubLocationPicker';
import { PartnerGymsMap } from '../../components/maps/PartnerGymsMap';
import {
  SAAS_PLAN_PRICING_INR,
  type AuditLogRecord,
  type SaasPlan,
  type SubscriptionStatus,
  type Tenant,
  type TenantFeatureFlags,
} from '../../types/schema';
import { parseMembersCsv } from '../../utils/csvImport';
import { extractTimestampDate } from '../../utils/gymOperations';
import type {
  ProvisionGymResult,
  SuperAdminOutletContext,
} from './SuperAdminLayout';
import {
  ActionButton,
  Dialog,
  Drawer,
  EmptyState,
  FilterBar,
  PageHeader,
  SearchField,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';

const FEATURE_FLAG_ITEMS: Array<{ key: keyof TenantFeatureFlags; label: string }> = [
  { key: 'geofenceAttendance', label: 'Digital Pass & Front-Desk Attendance' },
  { key: 'aiCoach', label: 'Smart AI Workout & Diet Coach' },
  { key: 'erpFinance', label: 'Expense & EMI Finance Ledger' },
  { key: 'posStore', label: 'POS Supplements & Inventory' },
  { key: 'publicMicrosite', label: 'Public /club/:slug Microsite' },
  { key: 'multiBranch', label: 'Multi-Branch Selector' },
  { key: 'biometricBridge', label: 'Turnstile Biometric Webhook' },
];

export function SuperAdminTenants() {
  const {
    tenants,
    inquiries,
    claimInvites,
    loading,
    updatingId,
    seedingDemo,
    notice,
    toggleTenantStatus,
    changeSaasPlan,
    provisionGym,
    extendTenantSubscription,
    deleteTenant,
    fetchAuditLogs,
    inspectTenantAsOwner,
    seedDemoData,
  } = useOutletContext<SuperAdminOutletContext>();
  const { toast } = useToast();

  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'trial' | 'suspended'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table');

  // Provision Wizard State
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [trialDays, setTrialDays] = useState(14);
  const [markOnboardingPaid, setMarkOnboardingPaid] = useState(false);
  const [customMonthlyRateInr, setCustomMonthlyRateInr] = useState('999');
  const [branchCountAllowed, setBranchCountAllowed] = useState(1);
  const [inquiryId, setInquiryId] = useState<string | undefined>(undefined);
  const [locationVal, setLocationVal] = useState<ClubLocationValue>({
    lat: null,
    lng: null,
    formattedAddress: '',
    geofenceRadiusMeters: 100,
  });
  const [csvText, setCsvText] = useState('');
  const [provisioning, setProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState<string | null>(null);
  const [provisionResult, setProvisionResult] = useState<ProvisionGymResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tenant Override Drawer State
  const [manageTarget, setManageTarget] = useState<Tenant | null>(null);
  const [overridePlan, setOverridePlan] = useState<SaasPlan>('growth');
  const [overrideSubStatus, setOverrideSubStatus] = useState<SubscriptionStatus>('trialing');
  const [overrideRate, setOverrideRate] = useState('999');
  const [overrideBranches, setOverrideBranches] = useState(1);
  const [overrideFlags, setOverrideFlags] = useState<TenantFeatureFlags>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [drawerBusy, setDrawerBusy] = useState(false);
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);

  const openBlankProvisionModal = () => {
    setInquiryId(undefined);
    setGymName('');
    setCity('');
    setOwnerName('');
    setOwnerEmail('');
    setPhone('');
    setTrialDays(14);
    setMarkOnboardingPaid(false);
    setCustomMonthlyRateInr('999');
    setBranchCountAllowed(1);
    setLocationVal({
      lat: null,
      lng: null,
      formattedAddress: '',
      geofenceRadiusMeters: 100,
    });
    setCsvText('');
    setProvisionError(null);
    setProvisionResult(null);
    setProvisionOpen(true);
  };

  // Pre-fill Provision Wizard when arriving from Billing ("1-Click Provision") or quick action
  useEffect(() => {
    const action = searchParams.get('action');
    if (action === 'provision') {
      openBlankProvisionModal();
      setSearchParams({}, { replace: true });
      return;
    }
    const qParam = searchParams.get('q');
    if (qParam) {
      setSearchQuery(qParam);
    }
    const inqParam = searchParams.get('inquiryId');
    if (!inqParam) return;
    const match = inquiries.find((i) => i.id === inqParam);
    if (!match) return;
    setInquiryId(match.id);
    setGymName(match.gymName);
    setCity(match.city || '');
    setOwnerName(match.ownerName);
    setOwnerEmail(match.email);
    setPhone(match.phone || '');
    setProvisionResult(null);
    setProvisionError(null);
    setProvisionOpen(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, inquiries, setSearchParams]);

  // Keep manageTarget synced with live tenants updates
  useEffect(() => {
    if (!manageTarget) return;
    const latest = tenants.find((t) => t.id === manageTarget.id);
    if (latest) {
      setManageTarget(latest);
    }
  }, [tenants, manageTarget]);

  const openManageDrawer = async (tenant: Tenant) => {
    setManageTarget(tenant);
    setOverridePlan(tenant.saasPlan ?? 'starter');
    setOverrideSubStatus(tenant.subscriptionStatus ?? 'trialing');
    setOverrideRate(String(tenant.customMonthlyRateInr ?? tenant.monthlyRateInr ?? 999));
    setOverrideBranches(tenant.branchCountAllowed ?? 1);
    setOverrideFlags(
      tenant.featureFlags ?? {
        geofenceAttendance: true,
        aiCoach: true,
        erpFinance: true,
        publicMicrosite: true,
      },
    );
    setDrawerNotice(null);
    setLoadingLogs(true);
    try {
      const logs = await fetchAuditLogs(tenant.id);
      setAuditLogs(logs);
    } finally {
      setLoadingLogs(false);
    }
  };

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tenants.filter((item) => {
      if (statusFilter === 'active' && (item.status !== 'active' || !item.onboardingFeePaid)) {
        return false;
      }
      if (statusFilter === 'trial' && (item.status !== 'active' || item.onboardingFeePaid)) {
        return false;
      }
      if (statusFilter === 'suspended' && item.status === 'active') {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
      );
    });
  }, [tenants, searchQuery, statusFilter]);

  const parsedCsv = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseMembersCsv(csvText, [], null);
  }, [csvText]);

  const handleProvisionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProvisionError(null);
    setProvisioning(true);
    try {
      const rateNum = Number(customMonthlyRateInr);
      const res = await provisionGym({
        gymName: gymName.trim(),
        city: city.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        phone: phone.trim() || undefined,
        trialDays,
        markOnboardingPaid,
        customMonthlyRateInr: Number.isFinite(rateNum) ? rateNum : 999,
        branchCountAllowed,
        formattedAddress: locationVal.formattedAddress || undefined,
        placeId: locationVal.placeId || undefined,
        lat: locationVal.lat,
        lng: locationVal.lng,
        inquiryId,
        initialMembers: parsedCsv?.validRows.map((row) => ({
          name: row.name,
          email: row.email || undefined,
          phone: row.phone || undefined,
          planName: row.planName || undefined,
          expiryDate: row.expiryDate || undefined,
        })),
      });
      setProvisionResult(res);
      toast(`Provisioned ${gymName.trim()} (${res.claimCode})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to provision gym.';
      setProvisionError(msg);
      toast(msg, 'error');
    } finally {
      setProvisioning(false);
    }
  };

  const handleCopy = (val: string, key: string) => {
    void navigator.clipboard.writeText(val);
    setCopiedKey(key);
    toast('Copied to clipboard', 'info');
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDrawerExtend = async (
    action: 'extend_trial' | 'extend_active' | 'mark_offline_paid' | 'update_overrides',
    days?: number,
  ) => {
    if (!manageTarget) return;
    setDrawerBusy(true);
    setDrawerNotice(null);
    try {
      await extendTenantSubscription({
        tenantId: manageTarget.id,
        action,
        days,
        ...(action === 'update_overrides'
          ? {
              saasPlan: overridePlan,
              subscriptionStatus: overrideSubStatus,
              onboardingFeePaid: overrideSubStatus === 'active',
              monthlyRateInr: Number(overrideRate) || 0,
              customMonthlyRateInr: Number(overrideRate) || 0,
              branchCountAllowed: Math.max(1, Number(overrideBranches) || 1),
              featureFlags: overrideFlags,
            }
          : {}),
      });
      const msg =
        action === 'update_overrides'
          ? 'Saved custom rate, branch quota & feature flags.'
          : action === 'extend_trial'
            ? 'Extended trial by +7 days.'
            : 'Activated and extended cycle by +30 days.';
      setDrawerNotice(msg);
      toast(msg, 'success');
      const logs = await fetchAuditLogs(manageTarget.id);
      setAuditLogs(logs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save override.';
      setDrawerNotice(msg);
      toast(msg, 'error');
    } finally {
      setDrawerBusy(false);
    }
  };

  const tenantColumns: DataTableColumn<Tenant>[] = [
    {
      key: 'name',
      header: 'Gym Workspace',
      sortable: true,
      sortValue: (t) => t.name,
      csvValue: (t) => `${t.name} (${t.city})`,
      cell: (t) => (
        <div>
          <p className="font-semibold text-zinc-950 dark:text-[#F5F7F5] leading-snug">{t.name}</p>
          <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
            {t.city} · {t.currency}
            {typeof t.lat === 'number' ? ' · Map Pinned' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'slug',
      header: 'Gym Code',
      sortable: true,
      sortValue: (t) => t.slug,
      csvValue: (t) => t.slug,
      cell: (t) => <span className="font-mono text-xs text-zinc-600 dark:text-[#9AA39C]">{t.slug}</span>,
    },
    {
      key: 'cycle',
      header: 'Billing Cycle',
      csvValue: (t) => (t.onboardingFeePaid ? 'Paid Setup' : '14-Day Trial'),
      cell: (t) => {
        const cycleDate = extractTimestampDate(
          t.onboardingFeePaid ? t.currentPeriodEnd : t.trialEndsAt,
        );
        return (
          <div className="space-y-0.5">
            <StatusBadge tone={t.onboardingFeePaid ? 'lime' : 'amber'}>
              {t.onboardingFeePaid ? '₹4,999 Paid' : '14-Day Trial'}
            </StatusBadge>
            <p className="font-mono text-[11px] text-zinc-500 dark:text-[#9AA39C]">
              {cycleDate ? `Until ${cycleDate.toLocaleDateString('en-IN')}` : 'Active'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'rate',
      header: 'Rate',
      sortable: true,
      sortValue: (t) => t.customMonthlyRateInr ?? t.monthlyRateInr ?? 999,
      csvValue: (t) => t.customMonthlyRateInr ?? t.monthlyRateInr ?? 999,
      cell: (t) => (
        <div className="font-mono text-xs tabular-nums">
          <p className="font-bold text-zinc-950 dark:text-[#F5F7F5]">
            ₹{t.customMonthlyRateInr ?? t.monthlyRateInr ?? 999}/mo
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-[#9AA39C]">
            {t.branchCountAllowed ?? 1} branch(es)
          </p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      csvValue: (t) => t.saasPlan,
      cell: (t) => (
        <select
          aria-label={`Plan for ${t.name}`}
          value={t.saasPlan}
          disabled={updatingId === t.id}
          onChange={(e) => void changeSaasPlan(t, e.target.value as SaasPlan)}
          className="h-8 rounded-lg border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#0A0C10] px-2 text-xs font-semibold text-zinc-900 dark:text-[#F5F7F5] focus:outline-none focus:ring-2 focus:ring-[#82CB15]/50 cursor-pointer disabled:opacity-50"
        >
          <option value="all_in_one">All-Inclusive</option>
          <option value="pro">Legacy Pro</option>
          <option value="starter">Legacy Starter</option>
        </select>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (t) => t.status,
      csvValue: (t) => t.status,
      cell: (t) => (
        <StatusBadge tone={t.status === 'active' ? 'emerald' : 'danger'}>
          {t.status === 'active' ? 'Active' : 'Suspended'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (t) => {
        const busy = updatingId === t.id;
        const isActive = t.status === 'active';
        return (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openManageDrawer(t)}
              className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1 hover:border-[#82CB15]/50 cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Manage
            </button>
            <button
              type="button"
              onClick={() => void inspectTenantAsOwner(t).catch(() => {})}
              className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1 hover:border-[#82CB15]/50 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              Inspect
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleTenantStatus(t)}
              className={[
                'h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap',
                isActive
                  ? 'border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10'
                  : 'bg-[#82CB15] hover:bg-[#75B812] text-[#080B0A]',
              ].join(' ')}
            >
              {busy ? 'Saving...' : isActive ? 'Suspend' : 'Activate'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Permanently delete "${t.name}" and its workspace data?`)) {
                  return;
                }
                void deleteTenant(t)
                  .then(() => toast(`Deleted ${t.name}.`, 'success'))
                  .catch((err) =>
                    toast(err instanceof Error ? err.message : 'Unable to delete gym.', 'error'),
                  );
              }}
              aria-label={`Delete ${t.name}`}
              title={`Delete ${t.name}`}
              className="h-8 w-8 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  const inputClass =
    'w-full h-10 rounded-xl border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#0A0C10] px-3 text-sm text-zinc-950 dark:text-[#F5F7F5] focus:outline-none focus:ring-2 focus:ring-[#82CB15]/50';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Registered Clubs Directory & Map"
        title="All Gym Workspaces"
        subtitle="Provision clubs with claim codes, inspect club pins on Google Maps, and manage custom enterprise overrides."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#151A18] p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={[
                  'h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  viewMode === 'table'
                    ? 'bg-[#82CB15] text-[#080B0A]'
                    : 'text-zinc-600 dark:text-[#9AA39C]',
                ].join(' ')}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={[
                  'h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  viewMode === 'map'
                    ? 'bg-[#82CB15] text-[#080B0A]'
                    : 'text-zinc-600 dark:text-[#9AA39C]',
                ].join(' ')}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Map
              </button>
            </div>

            <ActionButton
              data-testid="open-provision-gym-btn"
              onClick={openBlankProvisionModal}
            >
              <Plus className="h-4 w-4" />
              Provision New Gym
            </ActionButton>
          </div>
        }
      />

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82CB15]/35 bg-[#82CB15]/10 px-4 py-2.5 text-sm text-zinc-900 dark:text-[#F5F7F5]"
        >
          {notice}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <SearchField
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Filter gym, code, city..."
            ariaLabel="Filter gym workspaces"
          />
        </div>
        <FilterBar
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All', count: tenants.length },
            {
              value: 'active',
              label: 'Paid Active',
              count: tenants.filter((t) => t.status === 'active' && t.onboardingFeePaid).length,
            },
            {
              value: 'trial',
              label: '14-Day Trial',
              count: tenants.filter((t) => t.status === 'active' && !t.onboardingFeePaid).length,
            },
            {
              value: 'suspended',
              label: 'Suspended',
              count: tenants.filter((t) => t.status !== 'active').length,
            },
          ]}
        />
      </div>

      {viewMode === 'map' ? (
        <SolidPanel
          title="Partner Clubs Map (Google Maps)"
          subtitle={`${filteredTenants.filter((t) => typeof t.lat === 'number').length} of ${filteredTenants.length} club(s) pinned`}
        >
          <div className="space-y-3">
            <PartnerGymsMap
              tenants={filteredTenants}
              onSelectTenant={(t) => void openManageDrawer(t)}
            />
            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-[#9AA39C] px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#82CB15]" />
                Active Club
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                14-Day Trial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                Suspended / Expired
              </span>
            </div>
          </div>
        </SolidPanel>
      ) : (
        <SolidPanel padded={false}>
          <div className="p-4">
            <DataTable
              data={filteredTenants}
              columns={tenantColumns}
              getRowId={(t) => t.id}
              loading={loading}
              exportFileName="fixia-gyms-directory"
              emptyState={
                <EmptyState
                  icon={Building2}
                  title="No matching gym workspaces"
                  description="Try clearing your filter or provision a new club workspace."
                />
              }
              renderMobileCard={(t) => {
                const isActive = t.status === 'active';
                return (
                  <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0A0C10] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-zinc-950 dark:text-[#F5F7F5]">
                          {t.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                          {t.city} · <span className="font-mono">{t.slug}</span>
                        </p>
                      </div>
                      <StatusBadge tone={isActive ? 'emerald' : 'danger'}>
                        {isActive ? 'Active' : 'Suspended'}
                      </StatusBadge>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <StatusBadge tone={t.onboardingFeePaid ? 'lime' : 'amber'}>
                        {t.onboardingFeePaid ? '₹4,999 Paid' : '14-Day Trial'}
                      </StatusBadge>
                      <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-[#F5F7F5]">
                        ₹{t.customMonthlyRateInr ?? t.monthlyRateInr ?? 999}/mo
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void openManageDrawer(t)}
                        className="flex-1 h-9 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        Manage
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void inspectTenantAsOwner(t).catch((err) =>
                            toast(
                              err instanceof Error ? err.message : 'Unable to start inspect session.',
                              'error',
                            ),
                          )
                        }
                        className="flex-1 h-9 rounded-lg bg-[#82CB15] text-[#080B0A] text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === t.id}
                        onClick={() => {
                          if (!window.confirm(`Permanently delete "${t.name}" and its workspace data?`)) {
                            return;
                          }
                          void deleteTenant(t)
                            .then(() => toast(`Deleted ${t.name}.`, 'success'))
                            .catch((err) =>
                              toast(err instanceof Error ? err.message : 'Unable to delete gym.', 'error'),
                            );
                        }}
                        className="h-9 px-3 rounded-lg border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              }}
            />
          </div>
        </SolidPanel>
      )}

      {/* Owner Claim Invites */}
      {claimInvites.length > 0 && (
        <SolidPanel
          title={`Owner Claim Invites (${claimInvites.length})`}
          subtitle="Share /onboarding?claim= links with club owners"
          action={<KeyRound className="h-4 w-4 text-[#82CB15]" />}
          padded={false}
        >
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {claimInvites.map((inv) => {
              const claimUrl = `${window.location.origin}/onboarding?claim=${inv.code}`;
              return (
                <div
                  key={inv.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-sm text-zinc-950 dark:text-[#F5F7F5]">
                      {inv.tenantName}{' '}
                      <span className="font-mono text-xs text-[#4D7C0F] dark:text-[#82CB15]">
                        ({inv.code})
                      </span>
                    </p>
                    <p className="text-zinc-500 dark:text-[#9AA39C]">
                      For {inv.ownerName} ({inv.ownerEmail}) · Status:{' '}
                      <span className="uppercase font-semibold">{inv.status}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(claimUrl, inv.id)}
                    className="h-8 px-3 rounded-lg border border-black/10 dark:border-white/10 font-semibold inline-flex items-center gap-1.5 hover:border-[#82CB15]/50 cursor-pointer shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedKey === inv.id ? 'Copied Claim Link' : 'Copy Claim Link'}
                  </button>
                </div>
              );
            })}
          </div>
        </SolidPanel>
      )}

      {/* Manual Provision Gym Dialog */}
      <Dialog
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title="Manual Gym Provisioning Wizard"
        subtitle="Create a pre-configured club workspace, pin its Google Maps address, import CSV members, and generate an Owner Claim Link."
        maxWidthClass="max-w-2xl"
      >
        {provisionResult ? (
          <div className="space-y-4 rounded-xl border border-[#82CB15]/40 bg-[#82CB15]/10 p-5">
            <div className="flex items-center gap-2 text-[#4D7C0F] dark:text-[#82CB15] font-bold">
              <CheckCircle2 className="h-5 w-5" />
              <span>Gym Provisioned Successfully!</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3">
                <p className="text-zinc-500 dark:text-[#9AA39C]">Gym Slug / Public URL</p>
                <p className="font-mono font-bold mt-0.5">/club/{provisionResult.slug}</p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3">
                <p className="text-zinc-500 dark:text-[#9AA39C]">Owner Claim Code</p>
                <p className="font-mono font-bold text-[#4D7C0F] dark:text-[#82CB15] mt-0.5">
                  {provisionResult.claimCode}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                size="sm"
                onClick={() =>
                  handleCopy(
                    `${window.location.origin}${provisionResult.claimUrl}`,
                    'modal-claim-url',
                  )
                }
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedKey === 'modal-claim-url'
                  ? 'Copied Onboarding Link'
                  : 'Copy /onboarding?claim= Link'}
              </ActionButton>
              <ActionButton
                size="sm"
                variant="secondary"
                onClick={() => setProvisionOpen(false)}
              >
                Done
              </ActionButton>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleProvisionSubmit(e)} className="space-y-4">
            {provisionError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                {provisionError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Gym Name</label>
                <input
                  type="text"
                  required
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="Titan Strength Club"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">City</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ahmedabad"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Owner Full Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Arjun Mehta"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Owner Email</label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="arjun@titanstrength.in"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Owner Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98201 55443"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold">Trial Days</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={trialDays}
                    onChange={(e) => setTrialDays(Number(e.target.value))}
                    className={`${inputClass} px-2.5 font-mono`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold">₹/Month</label>
                  <input
                    type="number"
                    min={0}
                    value={customMonthlyRateInr}
                    onChange={(e) => setCustomMonthlyRateInr(e.target.value)}
                    className={`${inputClass} px-2.5 font-mono`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold">Branches</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={branchCountAllowed}
                    onChange={(e) => setBranchCountAllowed(Number(e.target.value))}
                    className={`${inputClass} px-2.5 font-mono`}
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={markOnboardingPaid}
                onChange={(e) => setMarkOnboardingPaid(e.target.checked)}
                className="h-4 w-4 rounded accent-[#82CB15]"
              />
              <span>Mark ₹4,999 onboarding fee paid offline (activate Month 1 immediately)</span>
            </label>

            <div className="space-y-2">
              <label className="text-xs font-semibold">
                Club Address &amp; Directions Pin (Google Maps)
              </label>
              <ClubLocationPicker
                value={locationVal}
                onChange={setLocationVal}
                heightClass="h-48"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#82CB15]" />
                Assisted Member CSV Paste (Optional — name, phone, email, plan, expiry_date)
              </label>
              <textarea
                rows={3}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="name,phone,email,plan,start_date,expiry_date,amount,payment_method"
                className="w-full rounded-xl border border-black/10 dark:border-white/10 bg-zinc-50 dark:bg-[#0A0C10] p-2.5 text-xs font-mono"
              />
              {parsedCsv && (
                <p className="text-[11px] text-zinc-500 dark:text-[#9AA39C]">
                  Detected{' '}
                  <strong className="text-[#4D7C0F] dark:text-[#82CB15]">
                    {parsedCsv.validRows.length}
                  </strong>{' '}
                  valid member row(s)
                  {parsedCsv.invalidRows.length > 0
                    ? ` (${parsedCsv.invalidRows.length} skipped)`
                    : ''}
                  .
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.06]">
              <ActionButton variant="secondary" onClick={() => setProvisionOpen(false)}>
                Cancel
              </ActionButton>
              <ActionButton type="submit" disabled={provisioning}>
                {provisioning ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Provisioning...
                  </>
                ) : (
                  'Provision Gym & Generate Claim Link'
                )}
              </ActionButton>
            </div>
          </form>
        )}
      </Dialog>

      {/* Tenant Override & Audit Glass Drawer */}
      <Drawer
        open={Boolean(manageTarget)}
        onClose={() => setManageTarget(null)}
        title={manageTarget?.name ?? 'Manage Club'}
        subtitle={
          manageTarget ? `${manageTarget.slug} · ${manageTarget.city}` : undefined
        }
      >
        {manageTarget && (
          <div className="space-y-5">
            {drawerNotice && (
              <div className="rounded-xl border border-[#82CB15]/35 bg-[#82CB15]/10 px-3.5 py-2 text-xs text-zinc-900 dark:text-[#F5F7F5]">
                {drawerNotice}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  void inspectTenantAsOwner(manageTarget).catch((err) =>
                    toast(
                      err instanceof Error ? err.message : 'Unable to start inspect session.',
                      'error',
                    ),
                  )
                }
                className="w-full h-10 rounded-xl bg-zinc-950 dark:bg-[#F5F7F5] text-white dark:text-[#080B0A] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                Inspect Workspace as Gym Owner
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={drawerBusy}
                  onClick={() => void handleDrawerExtend('extend_trial', 7)}
                  className="h-9 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#82CB15]/50 cursor-pointer"
                >
                  +7d Trial
                </button>
                <button
                  type="button"
                  disabled={drawerBusy}
                  onClick={() => void handleDrawerExtend('extend_active', 30)}
                  className="h-9 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#82CB15]/50 cursor-pointer"
                >
                  +30d Active
                </button>
                <button
                  type="button"
                  disabled={drawerBusy}
                  onClick={() => void handleDrawerExtend('mark_offline_paid', 30)}
                  className="h-9 rounded-xl bg-[#82CB15] text-[#080B0A] text-xs font-bold cursor-pointer"
                >
                  Offline Paid
                </button>
              </div>
            </div>

            <SolidPanel
              title="Custom Commercials & Feature Flags"
              action={<ShieldCheck className="h-4 w-4 text-[#82CB15]" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">SaaS Package</label>
                    <select
                      value={overridePlan}
                      onChange={(e) => {
                        const nextPlan = e.target.value as SaasPlan;
                        setOverridePlan(nextPlan);
                        setOverrideRate(String(SAAS_PLAN_PRICING_INR[nextPlan]));
                      }}
                      className={`${inputClass} h-9`}
                    >
                      <option value="starter">Starter (₹999)</option>
                      <option value="growth">Growth (₹1,499)</option>
                      <option value="all_in_one">All-in-One (₹1,499)</option>
                      <option value="pro">Pro Chain (₹2,500)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Billing Status</label>
                    <select
                      value={overrideSubStatus}
                      onChange={(e) => setOverrideSubStatus(e.target.value as SubscriptionStatus)}
                      className={`${inputClass} h-9`}
                    >
                      <option value="trialing">Trialing (14-day)</option>
                      <option value="active">Active (Paid)</option>
                      <option value="expired">Expired</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Monthly Rate (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={overrideRate}
                      onChange={(e) => setOverrideRate(e.target.value)}
                      className={`${inputClass} h-9 font-mono`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Allowed Branches</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={overrideBranches}
                      onChange={(e) => setOverrideBranches(Number(e.target.value))}
                      className={`${inputClass} h-9 font-mono`}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  {FEATURE_FLAG_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between text-xs py-1 cursor-pointer"
                    >
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(overrideFlags[item.key])}
                        onChange={(e) =>
                          setOverrideFlags((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-[#82CB15]"
                      />
                    </label>
                  ))}
                </div>

                <ActionButton
                  className="w-full"
                  disabled={drawerBusy}
                  onClick={() => void handleDrawerExtend('update_overrides')}
                >
                  {drawerBusy ? 'Saving...' : 'Save Overrides & Flags'}
                </ActionButton>
              </div>
            </SolidPanel>

            <div className="space-y-2.5">
              <h4 className="text-sm font-bold text-zinc-950 dark:text-[#F5F7F5]">
                Platform Audit Trail
              </h4>
              {loadingLogs ? (
                <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">Loading audit logs...</p>
              ) : auditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                  No audit entries recorded for this club yet.
                </p>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06] rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#151A18]">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="p-3 text-xs space-y-0.5">
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-bold text-[#4D7C0F] dark:text-[#82CB15]">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-zinc-500 dark:text-[#9AA39C]">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-zinc-600 dark:text-[#9AA39C]">
                        By {log.actorEmail || log.actorUid} ({log.actorRole})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
