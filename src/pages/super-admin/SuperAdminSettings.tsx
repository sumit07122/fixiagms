import { Settings, ShieldCheck } from 'lucide-react';
import { EmptyStateCard } from '../../components/EmptyStateCard';

export function SuperAdminSettings() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
          Governance &amp; Configuration
        </p>
        <h2 className="text-2xl font-bold tracking-tight mt-1">Platform Settings</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
          Global SaaS pricing tiers, billing defaults, and security controls.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">SaaS Tier Defaults</h3>
            <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">INR Base</span>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Starter Plan</span>
              <span className="font-mono font-semibold tabular-nums">₹2,999 / month</span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-zinc-600 dark:text-zinc-400">Pro Plan</span>
              <span className="font-mono font-semibold tabular-nums">₹6,999 / month</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-lime-400" />
            <h3 className="text-base font-semibold">Firestore Isolation Posture</h3>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Every gym subcollection (<code className="font-mono text-xs">plans</code>,{' '}
            <code className="font-mono text-xs">members</code>,{' '}
            <code className="font-mono text-xs">payments</code>,{' '}
            <code className="font-mono text-xs">attendance</code>,{' '}
            <code className="font-mono text-xs">leads</code>) is enforced under{' '}
            <code className="font-mono text-xs">tenants/{'{tenantId}'}</code> with strict
            tenant ownership checks.
          </p>
        </div>
      </div>

      <EmptyStateCard
        icon={Settings}
        title="Platform Automation & Billing Webhooks"
        description="Configure automated SaaS invoicing, trial durations, and email providers in the next milestone."
        actionLabel="Configure Billing Rules"
        nextStepHint="Platform settings configuration is ready to connect to SaaS billing workflows."
      />
    </div>
  );
}
