import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import type { SaasPlan } from '../../types/schema';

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
          <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
            Live Firestore Directory
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">All Gym Tenants</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Toggle tenant lifecycle status or switch SaaS plans in real time.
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
            aria-label="Filter gym tenants"
            className="w-full h-10 pl-9 pr-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="py-3.5 px-5">Gym</th>
                <th className="py-3.5 px-4">Gym Code</th>
                <th className="py-3.5 px-4">City / Currency</th>
                <th className="py-3.5 px-4">SaaS Plan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading live tenants from Cloud Firestore...
                    </span>
                  </td>
                </tr>
              ) : filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500 dark:text-zinc-400">
                    No matching gym tenants found.
                  </td>
                </tr>
              ) : (
                filteredTenants.map((tenant) => {
                  const busy = updatingId === tenant.id;
                  const isActive = tenant.status === 'active';
                  return (
                    <tr
                      key={tenant.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
                        {tenant.name}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {tenant.slug}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {tenant.city} · <span className="font-mono text-xs">{tenant.currency}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          aria-label={`SaaS plan for ${tenant.name}`}
                          value={tenant.saasPlan}
                          disabled={busy}
                          onChange={(e) =>
                            void changeSaasPlan(tenant, e.target.value as SaasPlan)
                          }
                          className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                        >
                          <option value="starter">Starter</option>
                          <option value="pro">Pro</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            isActive
                              ? 'text-xs font-semibold text-emerald-700 dark:text-lime-400'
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
                              : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950',
                          ].join(' ')}
                        >
                          {busy ? 'Saving...' : isActive ? 'Suspend' : 'Activate'}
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
