import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  Eye,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import type {
  AuditLogRecord,
  SaasPlan,
  SubscriptionStatus,
  TenantFeatureFlags,
} from '../../types/schema';
import { SAAS_PLAN_PRICING_INR } from '../../types/schema';
import {
  ActionButton,
  EmptyState,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';
import { formatCurrency } from '../../utils/tenant';

const FEATURE_FLAG_KEYS: Array<{ key: keyof TenantFeatureFlags; label: string; hint: string }> = [
  { key: 'geofenceAttendance', label: 'Optional GPS Attendance', hint: 'Allow member geofence check-in alongside front-desk desk check-in' },
  { key: 'aiCoach', label: 'AI Workout & Diet Plans', hint: 'Enable Gemini coach generation inside Trainer Portal' },
  { key: 'erpFinance', label: 'GST & Expense Ledger', hint: 'Unlock GSTR-1 export, expenses, and payroll' },
  { key: 'posStore', label: 'Gym Store & POS', hint: 'Enable supplement & merch storefront' },
  { key: 'publicMicrosite', label: 'Public Club Microsite', hint: 'Expose /club/:slug lead capture page' },
  { key: 'multiBranch', label: 'Multi-Branch Support', hint: 'Permit multiple club locations under one owner' },
];

export function SuperAdminTenantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const toast = useToast();
  const {
    tenants,
    saasPayments,
    updatingId,
    toggleTenantStatus,
    extendTenantSubscription,
    deleteTenant,
    fetchAuditLogs,
    inspectTenantAsOwner,
  } = useOutletContext<SuperAdminOutletContext>();

  const [tenantLogs, setTenantLogs] = useState<AuditLogRecord[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<SaasPlan>('growth');
  const [selectedSubStatus, setSelectedSubStatus] = useState<SubscriptionStatus>('active');
  const [customRateInput, setCustomRateInput] = useState<string>('');

  const tenant = useMemo(
    () => tenants.find((t) => t.id === id) ?? null,
    [tenants, id],
  );

  const tenantPayments = useMemo(
    () => saasPayments.filter((p) => p.tenantId === id),
    [saasPayments, id],
  );

  useEffect(() => {
    if (!id) return;
    void fetchAuditLogs(id).then(setTenantLogs);
  }, [id, fetchAuditLogs]);

  useEffect(() => {
    if (!tenant) return;
    setSelectedPlan(tenant.saasPlan ?? 'starter');
    setSelectedSubStatus(tenant.subscriptionStatus ?? 'trialing');
    setCustomRateInput(
      typeof tenant.customMonthlyRateInr === 'number' ? String(tenant.customMonthlyRateInr) : '',
    );
  }, [tenant]);

  if (!tenant) {
    return (
      <div className="space-y-4">
        <Link
          to={`/super-admin/tenants${location.search}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Gyms Directory
        </Link>
        <EmptyState
          icon={Building2}
          title="Gym tenant not found"
          description="Verify the tenant ID or select a gym from the platform directory."
        />
      </div>
    );
  }

  const isBusy = updatingId === tenant.id;
  const flags: TenantFeatureFlags = {
    geofenceAttendance: tenant.featureFlags?.geofenceAttendance ?? true,
    aiCoach: tenant.featureFlags?.aiCoach ?? true,
    erpFinance: tenant.featureFlags?.erpFinance ?? true,
    posStore: tenant.featureFlags?.posStore ?? true,
    publicMicrosite: tenant.featureFlags?.publicMicrosite ?? true,
    multiBranch: tenant.featureFlags?.multiBranch ?? false,
  };

  const handleToggleFlag = async (key: keyof TenantFeatureFlags) => {
    const nextFlags: TenantFeatureFlags = { ...flags, [key]: !flags[key] };
    await extendTenantSubscription({
      tenantId: tenant.id,
      action: 'update_overrides',
      featureFlags: nextFlags,
    });
    toast.success(`Updated ${key} for ${tenant.name}.`);
  };

  return (
    <div className="space-y-5" data-testid="super-admin-tenant-detail">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/super-admin/tenants${location.search}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6778] dark:text-[#8B97A8] hover:text-[#0B0F14] dark:hover:text-[#F5F7FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Gyms Directory
        </Link>
        <StatusBadge
          label={tenant.status === 'active' ? 'ACTIVE' : 'SUSPENDED'}
          tone={tenant.status === 'active' ? 'green' : 'rose'}
        />
      </div>

      <PageHeader
        eyebrow={`Tenant Control · ${tenant.slug}`}
        title={tenant.name}
        subtitle={`${tenant.city} · ${tenant.formattedAddress || 'No street address recorded'}`}
        actions={
          <>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={CalendarPlus}
              disabled={isBusy}
              onClick={() =>
                void extendTenantSubscription({
                  tenantId: tenant.id,
                  action: 'extend_trial',
                  days: 7,
                }).then(() => toast.success(`Extended ${tenant.name} trial by +7 days.`))
              }
            >
              +7d Trial
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={CalendarPlus}
              disabled={isBusy}
              onClick={() =>
                void extendTenantSubscription({
                  tenantId: tenant.id,
                  action: 'extend_active',
                  days: 30,
                }).then(() => toast.success(`Extended ${tenant.name} active plan by +30 days.`))
              }
            >
              +30d Active
            </ActionButton>
            <ActionButton
              variant={tenant.status === 'active' ? 'danger' : 'primary'}
              size="sm"
              icon={ShieldAlert}
              disabled={isBusy}
              onClick={() =>
                void toggleTenantStatus(tenant).then(() =>
                  toast.info(
                    tenant.status === 'active'
                      ? `Suspended ${tenant.name}.`
                      : `Reactivated ${tenant.name}.`,
                  ),
                )
              }
            >
              {tenant.status === 'active' ? 'Suspend' : 'Reactivate'}
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              icon={Eye}
              onClick={() =>
                void inspectTenantAsOwner(tenant).catch((err) =>
                  toast.error(err instanceof Error ? err.message : 'Unable to start inspect session.'),
                )
              }
            >
              Inspect as Owner
            </ActionButton>
            <ActionButton
              variant="danger"
              size="sm"
              icon={Trash2}
              disabled={isBusy}
              onClick={() => {
                if (!window.confirm(`Permanently delete "${tenant.name}" and all its workspace data?`)) {
                  return;
                }
                void deleteTenant(tenant)
                  .then(() => toast.success(`Deleted ${tenant.name}.`))
                  .catch((err) =>
                    toast.error(err instanceof Error ? err.message : 'Unable to delete gym.'),
                  );
              }}
            >
              Delete Gym
            </ActionButton>
          </>
        }
      />

      <SolidPanel
        title="Manual Subscription & Plan Assignment"
        subtitle="Assign ₹999 Starter, ₹1,499 Growth, or ₹2,500 Pro Chain package or custom monthly rate"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-xs font-semibold">SaaS Package</label>
            <select
              value={selectedPlan}
              onChange={(e) => {
                const nextPlan = e.target.value as SaasPlan;
                setSelectedPlan(nextPlan);
                setCustomRateInput(String(SAAS_PLAN_PRICING_INR[nextPlan]));
              }}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] px-3 text-sm"
            >
              <option value="starter">Starter — ₹999/mo</option>
              <option value="growth">Growth — ₹1,499/mo</option>
              <option value="pro">Pro Chain — ₹2,500/mo</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Subscription Status</label>
            <select
              value={selectedSubStatus}
              onChange={(e) => setSelectedSubStatus(e.target.value as SubscriptionStatus)}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] px-3 text-sm"
            >
              <option value="trialing">Trialing (14-day)</option>
              <option value="active">Active (Paid)</option>
              <option value="expired">Expired</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Monthly Rate (₹)</label>
            <input
              type="number"
              min={0}
              value={customRateInput}
              onChange={(e) => setCustomRateInput(e.target.value)}
              placeholder={String(SAAS_PLAN_PRICING_INR[selectedPlan])}
              className="w-full h-10 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] px-3 text-sm font-mono"
            />
          </div>
          <ActionButton
            variant="primary"
            size="md"
            disabled={isBusy}
            onClick={() => {
              const rate = customRateInput.trim()
                ? Number(customRateInput)
                : SAAS_PLAN_PRICING_INR[selectedPlan];
              void extendTenantSubscription({
                tenantId: tenant.id,
                action: 'update_overrides',
                saasPlan: selectedPlan,
                subscriptionStatus: selectedSubStatus,
                onboardingFeePaid: selectedSubStatus === 'active',
                monthlyRateInr: rate,
                customMonthlyRateInr: rate,
              }).then(() => toast.success(`Assigned ${selectedPlan} (₹${rate}/mo) to ${tenant.name}.`));
            }}
          >
            Save Plan &amp; Status
          </ActionButton>
        </div>
      </SolidPanel>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Monthly Rate"
          value={formatCurrency(tenant.customMonthlyRateInr ?? tenant.monthlyRateInr ?? 999, tenant.currency || 'INR')}
          hint={tenant.subscriptionStatus || 'trialing'}
          accent
        />
        <MetricCard
          label="Branch Quota"
          value={tenant.branchCountAllowed ?? 1}
          hint={flags.multiBranch ? 'Multi-branch enabled' : 'Single location'}
        />
        <MetricCard
          label="Geofence Radius"
          value={`${tenant.geofenceRadiusMeters ?? 100}m`}
          hint={typeof tenant.lat === 'number' ? `${tenant.lat.toFixed(4)}, ${tenant.lng?.toFixed(4)}` : 'GPS unpinned'}
        />
        <MetricCard
          label="SaaS Invoices"
          value={tenantPayments.length}
          hint={tenant.onboardingFeePaid ? 'Onboarding fee paid' : 'Onboarding pending'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SolidPanel title="Feature Flag Overrides" subtitle="Toggle modules per gym without redeploying">
          <div className="divide-y divide-black/6 dark:divide-white/8">
            {FEATURE_FLAG_KEYS.map((item) => {
              const enabled = Boolean(flags[item.key]);
              return (
                <div key={item.key} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">{item.hint}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={isBusy}
                    onClick={() => void handleToggleFlag(item.key)}
                    className={[
                      'h-7 w-12 rounded-full transition-colors p-0.5 cursor-pointer shrink-0',
                      enabled ? 'bg-[#7C5CFF]' : 'bg-black/15 dark:bg-white/15',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'block h-6 w-6 rounded-full bg-white shadow-xs transition-transform',
                        enabled ? 'translate-x-5' : 'translate-x-0',
                      ].join(' ')}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </SolidPanel>

        <SolidPanel title="Tenant Audit Trail" subtitle="Recent platform admin events for this gym">
          {tenantLogs.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5A6778] dark:text-[#8B97A8] flex flex-col items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#7C5CFF]" />
              <span>No audit records logged for this gym yet.</span>
            </div>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {tenantLogs.map((log) => (
                <div key={log.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge label={log.action} tone="sky" />
                    <span className="font-mono text-[11px] text-[#5A6778] dark:text-[#8B97A8] tabular-nums">
                      {new Date(log.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <p className="text-[#5A6778] dark:text-[#8B97A8]">{log.actorEmail || log.actorUid}</p>
                </div>
              ))}
            </div>
          )}
          <div className="pt-3 border-t border-black/6 dark:border-white/8 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#5A6778] dark:text-[#8B97A8]">
              <MapPin className="h-3.5 w-3.5" />
              {tenant.city}
            </span>
            <Link
              to={`/super-admin/audit-log${location.search}`}
              className="font-semibold text-[#7C5CFF] hover:underline"
            >
              View Full Platform Audit Log →
            </Link>
          </div>
        </SolidPanel>
      </div>
    </div>
  );
}
