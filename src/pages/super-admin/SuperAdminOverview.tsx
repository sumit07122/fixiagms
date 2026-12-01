import { Link, useOutletContext } from 'react-router-dom';
import { ArrowUpRight, Building2, CheckCircle2, IndianRupee } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import { calculatePlatformMetrics, formatCurrency } from '../../utils/tenant';

export function SuperAdminOverview() {
  const { tenants, loading } = useOutletContext<SuperAdminOutletContext>();
  const metrics = calculatePlatformMetrics(tenants);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
            Platform Overview
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            Multi-Tenant SaaS Performance
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Live subscription health across all gym workspaces registered in Cloud Firestore.
          </p>
        </div>
        <Link
          to="/super-admin/tenants"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          Manage Tenants
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* 3 Requested Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Total Gyms</span>
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums">
            {loading ? '—' : metrics.totalGyms}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {metrics.suspendedGyms} suspended · {metrics.proGyms} on Pro tier
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Active Subscriptions</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-lime-400">
            {loading ? '—' : metrics.activeSubscriptions}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Active tenants with live member access
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Platform MRR</span>
            <IndianRupee className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-4 text-3xl font-bold font-mono tabular-nums">
            {loading ? '—' : formatCurrency(metrics.platformMrrInr, 'INR')}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Starter ₹2,999/mo · Pro ₹6,999/mo
          </p>
        </div>
      </div>

      {/* Compact Recent Tenants Summary */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Registered Gyms</h3>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {tenants.length} total
          </span>
        </div>

        {tenants.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No gym tenants found yet. Register a gym via onboarding to populate the directory.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {tenants.slice(0, 5).map((item) => (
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
                <div className="flex items-center gap-4 text-xs shrink-0">
                  <span className="font-mono uppercase text-zinc-600 dark:text-zinc-300">
                    {item.saasPlan}
                  </span>
                  <span
                    className={
                      item.status === 'active'
                        ? 'font-semibold text-emerald-700 dark:text-lime-400'
                        : 'font-semibold text-red-600 dark:text-red-400'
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
