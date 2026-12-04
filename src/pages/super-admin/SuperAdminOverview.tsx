import { Link, useOutletContext } from 'react-router-dom';
import { ArrowUpRight, Building2, CheckCircle2, Clock, IndianRupee } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import { calculatePlatformMetrics, formatCurrency } from '../../utils/tenant';

export function SuperAdminOverview() {
  const { tenants, saasPayments, loading } = useOutletContext<SuperAdminOutletContext>();
  const metrics = calculatePlatformMetrics(tenants);
  const pendingUtrs = saasPayments.filter((p) => p.status === 'pending_verification').length;
  const trialingCount = tenants.filter((t) => t.subscriptionStatus === 'trialing').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
            Platform Overview
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">Fixia GMS Platform Health</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Live club subscriptions, 14-day trials, and monthly ₹999 billing across all registered gyms.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 self-start sm:self-auto">
          <Link
            to="/super-admin/billing"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#12151c] px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Billing Queue ({pendingUtrs})
          </Link>
          <Link
            to="/super-admin/tenants"
            className="inline-flex items-center gap-2 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Manage Gyms
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* 4 Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Total Gyms</span>
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums">
            {loading ? '—' : metrics.totalGyms}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {trialingCount} trialing · {metrics.suspendedGyms} suspended
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Active Subscriptions</span>
            <CheckCircle2 className="h-4 w-4 text-[#82cb15]" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums text-[#65a30d] dark:text-[#82cb15]">
            {loading ? '—' : metrics.activeSubscriptions}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Live gyms with active member access
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Monthly Recurring (MRR)</span>
            <IndianRupee className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums">
            {loading ? '—' : formatCurrency(metrics.platformMrrInr, 'INR')}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            ₹4,999 onboarding + ₹999/mo · Zero GST
          </p>
        </div>

        <Link
          to="/super-admin/billing"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 hover:border-[#82cb15] transition-colors"
        >
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Pending UPI Approvals</span>
            <Clock className="h-4 w-4 text-amber-500" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {loading ? '—' : pendingUtrs}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Click to review 12-digit UTR claims
          </p>
        </Link>
      </div>

      {/* Compact Recent Gyms Summary */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Registered Gyms</h3>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {tenants.length} total
          </span>
        </div>

        {tenants.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No gyms registered yet.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {tenants.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{item.name}</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {item.city} · <span className="font-mono">{item.slug}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="rounded-md px-2 py-0.5 text-xs font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 capitalize">
                    {item.onboardingFeePaid ? 'Paid Setup' : item.subscriptionStatus || 'Trial'}
                  </span>
                  <span
                    className={
                      item.status === 'active'
                        ? 'text-xs font-semibold text-[#65a30d] dark:text-[#82cb15]'
                        : 'text-xs font-semibold text-red-600 dark:text-red-400'
                    }
                  >
                    {item.status === 'active' ? 'Active' : 'Suspended'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
