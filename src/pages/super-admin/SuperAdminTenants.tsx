import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import type { SaasPlan } from '../../types/schema';
import { extractTimestampDate } from '../../utils/gymOperations';

export function SuperAdminTenants() {
  const { tenants, loading, updatingId, notice, toggleTenantStatus, changeSaasPlan } =
    useOutletContext<SuperAdminOutletContext>();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q),
    );
  }, [tenants, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#65a30d] dark:text-[#82cb15]">
            Registered Clubs Directory
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">All Gym Workspaces</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Monitor trial expiration dates, onboarding status, and apply Admin Hold locks when required.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by gym, code, or city..."
            aria-label="Filter gym workspaces"
            className="w-full h-10 pl-9 pr-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-[#82cb15]/40 bg-[#82cb15]/10 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
        >
          {notice}
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="py-3.5 px-5">Gym</th>
                <th className="py-3.5 px-4">Gym Code</th>
                <th className="py-3.5 px-4">Onboarding / Cycle</th>
                <th className="py-3.5 px-4">Plan Tier</th>
                <th className="py-3.5 px-4">Access</th>
                <th className="py-3.5 px-5 text-right">Admin Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading gym directory...
                    </span>
                  </td>
                </tr>
              ) : filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    No matching gym workspaces found.
                  </td>
                </tr>
              ) : (
                filteredTenants.map((tenant) => {
                  const busy = updatingId === tenant.id;
                  const isActive = tenant.status === 'active';
                  const cycleDate = extractTimestampDate(
                    tenant.onboardingFeePaid ? tenant.currentPeriodEnd : tenant.trialEndsAt,
                  );
                  return (
                    <tr
                      key={tenant.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                          {tenant.name}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {tenant.city} · {tenant.currency}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {tenant.slug}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                        <span
                          className={[
                            'inline-block px-2 py-0.5 rounded-md font-semibold mb-0.5',
                            tenant.onboardingFeePaid
                              ? 'bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
                          ].join(' ')}
                        >
                          {tenant.onboardingFeePaid ? '₹4,999 Paid' : '14-Day Trial'}
                        </span>
                        <p className="font-mono text-zinc-500">
                          {cycleDate ? `Until ${cycleDate.toLocaleDateString('en-IN')}` : 'Active'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          aria-label={`Plan for ${tenant.name}`}
                          value={tenant.saasPlan}
                          disabled={busy}
                          onChange={(e) =>
                            void changeSaasPlan(tenant, e.target.value as SaasPlan)
                          }
                          className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0a0c10] px-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#82cb15] cursor-pointer disabled:opacity-50"
                        >
                          <option value="all_in_one">All-Inclusive</option>
                          <option value="pro">Legacy Pro</option>
                          <option value="starter">Legacy Starter</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            isActive
                              ? 'text-xs font-semibold text-[#65a30d] dark:text-[#82cb15]'
                              : 'text-xs font-semibold text-red-600 dark:text-red-400'
                          }
                        >
                          {isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void toggleTenantStatus(tenant)}
                          className={[
                            'h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap',
                            isActive
                              ? 'border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50'
                              : 'bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10]',
                          ].join(' ')}
                        >
                          {busy ? 'Saving...' : isActive ? 'Suspend (Hold)' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
