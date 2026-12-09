import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  DatabaseZap,
  Eye,
  IndianRupee,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import { calculatePlatformMetrics, formatCurrency } from '../../utils/tenant';
import { extractTimestampDate } from '../../utils/gymOperations';
import {
  ActionButton,
  MetricCard,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import {
  AnimatedAreaChart,
  AnimatedDonutChart,
  ChartPanel,
} from '../../components/ui/AnimatedCharts';
import { useToast } from '../../components/ui/ToastProvider';

export function SuperAdminOverview() {
  const {
    tenants,
    saasPayments,
    inquiries,
    loading,
    seedingDemo,
    notice,
    updatingId,
    inspectTenantAsOwner,
    deleteTenant,
    seedDemoData,
  } = useOutletContext<SuperAdminOutletContext>();
  const { toast } = useToast();
  const [seedError, setSeedError] = useState<string | null>(null);

  const metrics = calculatePlatformMetrics(tenants);
  const pendingUtrs = saasPayments.filter((p) => p.status === 'pending_verification').length;
  const trialingCount = tenants.filter((t) => t.subscriptionStatus === 'trialing').length;
  const newInquiries = inquiries.filter((i) => i.status === 'new').length;

  const revenueSeries = useMemo(() => {
    const paid = saasPayments.filter((p) => p.status === 'paid');
    const now = new Date();
    const buckets: Array<{ key: string; label: string; value: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      buckets.push({ key, label, value: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const pay of paid) {
      const dt = extractTimestampDate(pay.paidAt ?? pay.createdAt);
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.value += Number(pay.amountInr) || 0;
      }
    }
    return buckets.map(({ label, value }) => ({ label, value }));
  }, [saasPayments]);

  const tenantMix = useMemo(() => {
    const activePaid = tenants.filter(
      (t) => t.status === 'active' && t.onboardingFeePaid,
    ).length;
    const trialActive = tenants.filter(
      (t) => t.status === 'active' && !t.onboardingFeePaid,
    ).length;
    const suspended = tenants.filter((t) => t.status !== 'active').length;
    return [
      { label: 'Active Paid', value: activePaid, color: '#82CB15' },
      { label: '14-Day Trial', value: trialActive, color: '#20D477' },
      { label: 'Suspended', value: suspended, color: '#F59E0B' },
    ];
  }, [tenants]);

  const handleLoadDemo = async () => {
    setSeedError(null);
    try {
      const res = await seedDemoData();
      toast(`Loaded ${res.createdDocs} demo records across platform views.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load demo data.';
      setSeedError(msg);
      toast(msg, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Control"
        title="Fixia GMS Platform Health"
        subtitle="Live club subscriptions, 14-day trials, verified SaaS revenue, and pending onboarding leads."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/super-admin/billing"
              className="inline-flex items-center gap-2 h-10 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#151A18] hover:border-[#82CB15]/50 px-3.5 text-sm font-semibold text-zinc-900 dark:text-[#F5F7F5] transition-colors whitespace-nowrap"
            >
              Billing Queue ({pendingUtrs})
            </Link>
            <Link
              to="/super-admin/tenants?action=provision"
              className="inline-flex items-center gap-1.5 h-10 rounded-xl bg-[#82CB15] hover:bg-[#75B812] text-[#080B0A] px-4 text-sm font-bold transition-colors whitespace-nowrap shadow-[0_8px_20px_-6px_rgba(130,203,21,0.5)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Provision Gym
            </Link>
          </div>
        }
      />

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#82CB15]/35 bg-[#82CB15]/10 px-4 py-3 text-xs font-semibold text-zinc-900 dark:text-[#F5F7F5]"
        >
          {notice}
        </div>
      )}

      {seedError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          {seedError}
        </div>
      )}

      {/* 4 Glass Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Total Registered Gyms"
          value={loading ? '—' : String(metrics.totalGyms)}
          hint={`${trialingCount} trialing · ${metrics.suspendedGyms} suspended`}
          icon={Building2}
          accent="lime"
        />
        <MetricCard
          label="Active Subscriptions"
          value={loading ? '—' : String(metrics.activeSubscriptions)}
          hint="Live gyms with active member access"
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          label="Monthly Recurring (MRR)"
          value={loading ? '—' : formatCurrency(metrics.platformMrrInr, 'INR')}
          hint="₹4,999 onboarding + ₹999/mo · 0% GST"
          icon={IndianRupee}
          accent="lime"
        />
        <Link to="/super-admin/billing" className="block group">
          <MetricCard
            label="Pending UPI Approvals"
            value={loading ? '—' : String(pendingUtrs)}
            hint={`${newInquiries} new website demo inquiries`}
            icon={Clock}
            accent={pendingUtrs > 0 ? 'amber' : 'neutral'}
          />
        </Link>
      </div>

      {/* Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <ChartPanel
            title="Verified Platform Collections (6 Months)"
            subtitle="Paid SaaS onboarding & monthly renewal orders"
          >
            <AnimatedAreaChart
              data={revenueSeries}
              valueFormatter={(v) => formatCurrency(v, 'INR')}
              emptyMessage="Verified SaaS collections will appear here once payments are approved."
            />
          </ChartPanel>
        </div>

        <div className="lg:col-span-5">
          <div className="bento-dark-card rounded-[24px] p-5 sm:p-6 text-white h-full flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
                  Workspace Lifecycle Mix
                </h3>
                <p className="text-xs text-white/60 mt-0.5">
                  Distribution of paid, trialing &amp; suspended clubs
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#D3F36B] text-[#121316] px-2.5 py-1 text-[11px] font-bold tabular-nums shrink-0">
                {tenants.length} Clubs
              </span>
            </div>

            {/* Flux-style Lime & Lavender metric callouts */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-start gap-2.5">
                <span className="mt-1 h-8 w-1.5 rounded-full bg-[#D3F36B] shrink-0" />
                <div>
                  <p className="font-display text-2xl font-bold tabular-nums text-white leading-none">
                    {tenantMix[0]?.value ?? 0}
                  </p>
                  <p className="text-[11px] text-white/60 mt-1">Active Paid</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-1 h-8 w-1.5 rounded-full bg-[#BDB5F7] shrink-0" />
                <div>
                  <p className="font-display text-2xl font-bold tabular-nums text-white leading-none">
                    {tenantMix[1]?.value ?? 0}
                  </p>
                  <p className="text-[11px] text-white/60 mt-1">14-Day Trial</p>
                </div>
              </div>
            </div>

            {/* Striped Bento bar tracks */}
            <div className="space-y-3">
              {tenantMix.map((seg, idx) => {
                const total = Math.max(tenants.length, 1);
                const pct = Math.round((seg.value / total) * 100);
                const fillColor =
                  idx === 0 ? '#D3F36B' : idx === 1 ? '#BDB5F7' : '#F59E0B';
                return (
                  <div key={seg.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/80 font-medium">{seg.label}</span>
                      <span className="font-mono text-white/70 tabular-nums">
                        {seg.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full flux-striped-bar overflow-hidden p-0.5">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(pct, seg.value > 0 ? 8 : 0)}%`,
                          backgroundColor: fillColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {tenants.length === 0 && (
              <p className="text-xs text-white/55">
                Provision or register a gym workspace to see lifecycle breakdown.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Trial-to-Paid Conversion Funnel */}
      {(() => {
        const totalInquiries = inquiries.length;
        const paidActiveCount = tenants.filter((t) => t.status === 'active' && t.onboardingFeePaid).length;
        const trialActiveCount = tenants.filter((t) => t.status === 'active' && !t.onboardingFeePaid).length;
        const suspendedCount = tenants.filter((t) => t.status !== 'active').length;
        const baseMax = Math.max(totalInquiries, tenants.length, 1);
        const stages = [
          {
            id: 'inquiries',
            label: 'Demo Inquiries',
            count: totalInquiries,
            sub: `${newInquiries} new awaiting outreach`,
            pct: Math.round((totalInquiries / baseMax) * 100),
            barClass: 'bg-sky-500',
            to: '/super-admin/tenants',
          },
          {
            id: 'trials',
            label: '14-Day Free Trials',
            count: trialActiveCount,
            sub: 'Active clubs evaluating Fixia GymOS',
            pct: Math.round((trialActiveCount / baseMax) * 100),
            barClass: 'bg-[#20D477]',
            to: '/super-admin/tenants',
          },
          {
            id: 'paid',
            label: 'Paid Active Clubs',
            count: paidActiveCount,
            sub:
              tenants.length > 0
                ? `${Math.round((paidActiveCount / tenants.length) * 100)}% of provisioned gyms converted`
                : 'Setup fee + monthly SaaS active',
            pct: Math.round((paidActiveCount / baseMax) * 100),
            barClass: 'bg-[#82CB15]',
            to: '/super-admin/billing',
          },
          {
            id: 'suspended',
            label: 'Suspended / Churned',
            count: suspendedCount,
            sub: 'Require renewal follow-up or reactivation',
            pct: Math.round((suspendedCount / baseMax) * 100),
            barClass: 'bg-amber-500',
            to: '/super-admin/tenants',
          },
        ];
        return (
          <SolidPanel
            title="Trial-to-Paid Conversion Funnel"
            subtitle="Live acquisition pipeline from website demo inquiries to recurring SaaS clubs"
            action={
              <Link
                to="/super-admin/billing"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline"
              >
                Review Billing Queue
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {stages.map((stage) => (
                <Link
                  key={stage.id}
                  to={stage.to}
                  className="rounded-xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.02] hover:border-[#82CB15]/45 p-3.5 transition-colors flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-600 dark:text-[#9AA39C]">
                      {stage.label}
                    </span>
                    <span className="font-mono text-lg font-bold tabular-nums text-zinc-950 dark:text-[#F5F7F5]">
                      {loading ? '—' : stage.count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${stage.barClass} transition-all duration-300`}
                      style={{ width: `${Math.max(stage.count > 0 ? 10 : 0, Math.min(100, stage.pct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-[#9AA39C] leading-snug">
                    {stage.sub}
                  </p>
                </Link>
              ))}
            </div>
          </SolidPanel>
        );
      })()}

      {/* Registered Gyms Solid Operational List */}
      <SolidPanel
        title="Registered Gym Workspaces"
        subtitle={`${tenants.length} club workspace(s) on Fixia GymOS`}
        action={
          <Link
            to="/super-admin/tenants"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D7C0F] dark:text-[#82CB15] hover:underline"
          >
            Full Directory &amp; Map
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
        padded={false}
      >
        {tenants.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Sparkles className="h-6 w-6 mx-auto text-[#82CB15]" />
            <p className="text-sm font-medium text-zinc-900 dark:text-[#F5F7F5]">
              No gyms registered yet
            </p>
            <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
              Provision your first gym manually or load sample clubs to preview all modules.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {tenants.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-950 dark:text-[#F5F7F5] truncate">
                    {item.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-[#9AA39C]">
                    {item.city} · <span className="font-mono">{item.slug}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <StatusBadge
                    tone={item.onboardingFeePaid ? 'lime' : 'amber'}
                  >
                    {item.onboardingFeePaid ? 'Paid Setup' : item.subscriptionStatus || 'Trial'}
                  </StatusBadge>
                  <StatusBadge tone={item.status === 'active' ? 'emerald' : 'danger'}>
                    {item.status === 'active' ? 'Active' : 'Suspended'}
                  </StatusBadge>
                  <button
                    type="button"
                    onClick={() =>
                      void inspectTenantAsOwner(item).catch((err) =>
                        toast(err instanceof Error ? err.message : 'Unable to start inspect session.', 'error'),
                      )
                    }
                    className="h-8 px-2.5 rounded-lg border border-black/10 dark:border-white/10 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:border-[#82CB15]/50 inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect
                  </button>
                  <button
                    type="button"
                    disabled={updatingId === item.id}
                    onClick={() => {
                      if (!window.confirm(`Permanently delete "${item.name}" and its workspace data?`)) {
                        return;
                      }
                      void deleteTenant(item)
                        .then(() => toast(`Deleted ${item.name}.`, 'success'))
                        .catch((err) =>
                          toast(err instanceof Error ? err.message : 'Unable to delete gym.', 'error'),
                        );
                    }}
                    className="h-8 px-2.5 rounded-lg border border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SolidPanel>
    </div>
  );
}
