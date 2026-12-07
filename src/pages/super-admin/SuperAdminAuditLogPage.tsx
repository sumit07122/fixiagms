import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router-dom';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import type { SuperAdminOutletContext } from './SuperAdminLayout';
import type { AuditLogRecord } from '../../types/schema';
import {
  ActionButton,
  EmptyState,
  GlassCard,
  LoadingSkeleton,
  PageHeader,
  SearchField,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';

function actionTone(action: string): 'lime' | 'green' | 'amber' | 'rose' | 'sky' | 'neutral' {
  if (action.includes('APPROVE') || action.includes('PROVISION')) return 'green';
  if (action.includes('REJECT') || action.includes('SUSPEND')) return 'rose';
  if (action.includes('INSPECT')) return 'sky';
  if (action.includes('EXTEND')) return 'lime';
  return 'neutral';
}

export function SuperAdminAuditLogPage() {
  const location = useLocation();
  const { fetchAuditLogs, tenants } = useOutletContext<SuperAdminOutletContext>();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');

  const loadLogs = async () => {
    setLoading(true);
    try {
      const next = await fetchAuditLogs(tenantFilter === 'all' ? undefined : tenantFilter);
      setLogs(next);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantFilter]);

  const uniqueActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs],
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        (entry.actorEmail ?? '').toLowerCase().includes(q) ||
        (entry.targetTenantId ?? '').toLowerCase().includes(q) ||
        (entry.detailsJson ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter]);

  return (
    <div className="space-y-5" data-testid="super-admin-audit-log">
      <PageHeader
        eyebrow="Append-Only Security Trail"
        title="Platform Audit Log"
        subtitle="Immutable record of gym provisioning, UTR approvals, subscription extensions, and inspect-mode sessions."
        actions={
          <ActionButton
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={() => void loadLogs()}
          >
            Refresh Trail
          </ActionButton>
        }
      />

      <GlassCard className="p-3.5 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter audit logs by tenant"
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            className="h-10 rounded-xl bg-white dark:bg-[#111722] border border-black/10 dark:border-white/10 px-3 text-xs font-semibold"
          >
            <option value="all">All Gyms ({tenants.length})</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter audit logs by action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-10 rounded-xl bg-white dark:bg-[#111722] border border-black/10 dark:border-white/10 px-3 text-xs font-semibold"
          >
            <option value="all">All Actions</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search actor, action, tenant, payload..."
          ariaLabel="Search audit logs"
          className="w-full md:w-72"
        />
      </GlassCard>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No matching audit records"
          description="Try clearing your filter criteria or perform a provisioning/approval action to inspect new entries."
        />
      ) : (
        <SolidPanel
          title={`${filteredLogs.length} Audit Event${filteredLogs.length === 1 ? '' : 's'}`}
          subtitle="Server-written, read-only trail"
          padded={false}
        >
          <div className="divide-y divide-black/6 dark:divide-white/8">
            {filteredLogs.map((entry) => (
              <div
                key={entry.id}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={entry.action} tone={actionTone(entry.action)} />
                    {entry.targetTenantId && (
                      <Link
                        to={`/super-admin/tenants/${encodeURIComponent(entry.targetTenantId)}${location.search}`}
                        className="font-mono text-xs text-[#7C5CFF] hover:underline"
                      >
                        {entry.targetTenantId}
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-[#5A6778] dark:text-[#8B97A8]">
                    Actor:{' '}
                    <span className="font-semibold text-[#0B0F14] dark:text-[#F5F7FA]">
                      {entry.actorEmail || entry.actorUid}
                    </span>{' '}
                    ({entry.actorRole})
                  </p>
                  {entry.detailsJson && (
                    <pre className="text-[11px] font-mono text-[#5A6778] dark:text-[#8B97A8] bg-black/[0.03] dark:bg-white/[0.03] rounded-lg px-2.5 py-1.5 overflow-x-auto max-w-2xl">
                      {entry.detailsJson}
                    </pre>
                  )}
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-mono text-xs tabular-nums text-[#5A6778] dark:text-[#8B97A8]">
                    {new Date(entry.createdAt).toLocaleString('en-IN')}
                  </p>
                  <p className="font-mono text-[10px] text-[#5A6778]/70 dark:text-[#8B97A8]/70">
                    Event #{entry.id}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </SolidPanel>
      )}
    </div>
  );
}
