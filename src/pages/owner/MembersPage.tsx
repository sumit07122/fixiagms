import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  MessageCircle,
  PauseCircle,
  Pencil,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { Member, Payment } from '../../types/schema';
import type { OwnerOutletContext } from './OwnerLayout';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FilterBar,
  GlassCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SearchField,
  SolidPanel,
  StatusBadge,
  type BadgeTone,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';
import { AddMemberModal } from '../../components/owner/AddMemberModal';
import { EditMemberModal } from '../../components/owner/EditMemberModal';
import { RenewMembershipModal } from '../../components/owner/RenewMembershipModal';
import { CsvImportModal } from '../../components/owner/CsvImportModal';
import { PrintableInvoiceModal } from '../../components/owner/PrintableInvoiceModal';
import { Member360Drawer } from '../../components/owner/Member360Drawer';
import { buildCsvDocument, buildRenewalRadar } from '../../utils/dashboardAnalytics';
import { computeChurnRiskMembers } from '../../utils/gstReports';
import { computeMemberValidity } from '../../utils/gymOperations';
import { canAddActiveMember, resolveRolePermissions } from '../../utils/tenant';
import { buildWhatsAppUrl, renderWhatsAppMessage } from '../../utils/billing';

type MemberTab = 'all' | 'active' | 'expiring' | 'expired' | 'risk';

function validityTone(category: string): BadgeTone {
  if (category === 'active') return 'green';
  if (category === 'expiring') return 'amber';
  if (category === 'expired') return 'rose';
  return 'neutral';
}

export function MembersPage() {
  const { tenant, role, realRole } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const {
    plans,
    members,
    payments,
    attendance,
    loading,
    rolePermissions: contextPermissions,
    addMember,
    updateMember,
    freezeMember,
    renewMember,
    recordCheckIn,
    markReminderSent,
    importMembersCsv,
  } = useOutletContext<OwnerOutletContext>();

  const effectiveActorRole = role ?? realRole ?? 'owner';
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canViewPhones =
    effectiveActorRole !== 'receptionist' || rolePermissions.receptionist.canViewMemberPhones;
  const canFreeze =
    effectiveActorRole !== 'receptionist' || rolePermissions.receptionist.canFreezeMembers;
  const canExportCsv =
    effectiveActorRole === 'owner' ||
    effectiveActorRole === 'super_admin' ||
    (effectiveActorRole === 'manager' ? rolePermissions.manager.canExportData : false);

  const currency = tenant?.currency ?? 'INR';
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<MemberTab>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Member | null>(null);
  const [renewTarget, setRenewTarget] = useState<Member | null>(null);
  const [freezeTarget, setFreezeTarget] = useState<Member | null>(null);
  const [freezeDays, setFreezeDays] = useState(7);
  const [freezeReason, setFreezeReason] = useState('Vacation / travel hold');
  const [freezing, setFreezing] = useState(false);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);

  // Honor URL query parameters from Command Palette / Quick Actions / Notifications
  useEffect(() => {
    const action = searchParams.get('action');
    const memberParam = searchParams.get('member');
    const filterParam = searchParams.get('filter');

    if (action === 'add') {
      setAddOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    if (memberParam) {
      setSelectedMemberId(memberParam);
    }
    if (
      filterParam === 'active' ||
      filterParam === 'expiring' ||
      filterParam === 'expired' ||
      filterParam === 'risk'
    ) {
      setTab(filterParam);
    }
  }, [searchParams, setSearchParams]);

  const churnRisks = useMemo(
    () => computeChurnRiskMembers(members, attendance),
    [members, attendance],
  );
  const churnRiskMap = useMemo(
    () => new Map(churnRisks.map((r) => [r.member.id, r])),
    [churnRisks],
  );
  const renewalRadar = useMemo(() => buildRenewalRadar(members), [members]);
  const quota = useMemo(() => canAddActiveMember(tenant, members), [tenant, members]);

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const m of members) {
      const v = computeMemberValidity(m.expiryDate, m.status);
      if (v.category === 'active') active += 1;
      else if (v.category === 'expiring') expiring += 1;
      else if (v.category === 'expired') expired += 1;
    }
    return { all: members.length, active, expiring, expired, risk: churnRisks.length };
  }, [members, churnRisks]);

  const filteredMembers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return members.filter((m) => {
      const v = computeMemberValidity(m.expiryDate, m.status);
      if (tab === 'active' && v.category !== 'active') return false;
      if (tab === 'expiring' && v.category !== 'expiring') return false;
      if (tab === 'expired' && v.category !== 'expired') return false;
      if (tab === 'risk' && !churnRiskMap.has(m.id)) return false;

      if (!needle) return true;
      return (
        m.name.toLowerCase().includes(needle) ||
        (m.phone ?? '').toLowerCase().includes(needle) ||
        (m.email ?? '').toLowerCase().includes(needle) ||
        (m.planName ?? '').toLowerCase().includes(needle)
      );
    });
  }, [members, tab, search, churnRiskMap]);

  const selectedMember = useMemo(
    () => (selectedMemberId ? members.find((m) => m.id === selectedMemberId) ?? null : null),
    [members, selectedMemberId],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (ids: string[]) => {
    setSelectedIds((prev) => {
      const allSelected = ids.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const exportCsv = (subset?: Member[]) => {
    const source = subset && subset.length > 0 ? subset : filteredMembers;
    const csv = buildCsvDocument(
      ['Name', 'Phone', 'Email', 'Plan', 'Status', 'Start Date', 'Expiry Date'],
      source.map((m) => [
        m.name,
        canViewPhones ? m.phone ?? '' : 'MASKED',
        m.email ?? '',
        m.planName ?? '',
        computeMemberValidity(m.expiryDate, m.status).category,
        m.startDate ?? '',
        m.expiryDate ?? '',
      ]),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fixia-members-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${source.length} members to CSV.`);
  };

  const buildWaLink = (m: Member) =>
    canViewPhones && m.phone
      ? buildWhatsAppUrl(
          m.phone,
          renderWhatsAppMessage(
            tenant?.whatsappTemplate ||
              'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Renew now to keep training!',
            {
              name: m.name,
              plan: m.planName || 'Membership',
              gym: tenant?.name || 'our gym',
              expiry: m.expiryDate,
            },
          ),
        )
      : null;

  const columns: DataTableColumn<Member>[] = [
    {
      key: 'name',
      header: 'Member',
      sortBy: (m) => m.name,
      render: (m) => {
        const risk = churnRiskMap.get(m.id);
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                {m.name}
              </span>
              {risk && (
                <StatusBadge
                  label={risk.riskLevel === 'high' ? 'High Risk' : 'Inactive'}
                  tone={risk.riskLevel === 'high' ? 'rose' : 'amber'}
                />
              )}
            </div>
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate font-mono">
              {canViewPhones ? m.phone || m.email || 'No contact' : m.email || 'Phone masked'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'plan',
      header: 'Plan',
      sortBy: (m) => m.planName || '',
      render: (m) => (
        <span className="text-xs font-medium text-[#0A0C10] dark:text-[#F5F7F5]">
          {m.planName || 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'expiry',
      header: 'Expiry',
      sortBy: (m) => m.expiryDate || '',
      render: (m) => {
        const v = computeMemberValidity(m.expiryDate, m.status);
        return (
          <div className="font-mono text-xs tabular-nums">
            <p className="font-semibold">{m.expiryDate || '—'}</p>
            <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
              {v.isExpired
                ? `${v.daysOverdue}d overdue`
                : v.category === 'paused'
                  ? 'Frozen'
                  : `${v.daysRemaining}d left`}
            </p>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortBy: (m) => computeMemberValidity(m.expiryDate, m.status).category,
      render: (m) => {
        const v = computeMemberValidity(m.expiryDate, m.status);
        return (
          <StatusBadge
            label={
              v.category === 'expiring'
                ? 'Expiring ≤7d'
                : v.category === 'expired'
                  ? 'Overdue'
                  : v.category === 'paused'
                    ? 'Frozen'
                    : 'Active'
            }
            tone={validityTone(v.category)}
            dot
          />
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (m) => {
        const wa = buildWaLink(m);
        return (
          <div
            className="inline-flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                void recordCheckIn(m, 'Manual').then(() =>
                  toast.success(`Checked in ${m.name}.`),
                )
              }
              title="Front-Desk Check-In"
              aria-label={`Check in ${m.name}`}
              className="h-8 w-8 rounded-lg bg-black/5 dark:bg-white/8 hover:text-[#82CB15] inline-flex items-center justify-center cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRenewTarget(m)}
              title="Renew Membership"
              aria-label={`Renew ${m.name}`}
              className="h-8 w-8 rounded-lg bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15] hover:bg-[#82CB15]/25 inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void markReminderSent(m.id)}
                title="WhatsApp Reminder"
                aria-label={`WhatsApp ${m.name}`}
                className="h-8 w-8 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] hover:bg-[#20D477]/25 inline-flex items-center justify-center"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setEditTarget(m)}
              title="Edit Member"
              aria-label={`Edit ${m.name}`}
              className="h-8 w-8 rounded-lg bg-black/5 dark:bg-white/8 hover:text-[#C6FF3D] inline-flex items-center justify-center cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <Link
              to={`/owner/members/${encodeURIComponent(m.id)}${location.search}`}
              title="Open 7-Tab Member 360 Profile"
              aria-label={`Open full profile for ${m.name}`}
              className="h-8 px-2 rounded-lg bg-black/5 dark:bg-white/8 hover:bg-[#C6FF3D]/20 text-[11px] font-semibold inline-flex items-center gap-1"
            >
              360°
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        );
      },
    },
  ];

  const handleFreezeConfirm = async () => {
    if (!freezeTarget) return;
    setFreezing(true);
    try {
      await freezeMember(freezeTarget.id, freezeDays, freezeReason);
      toast.success(`Paused ${freezeTarget.name} for ${freezeDays} days.`);
      setFreezeTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to freeze membership.');
    } finally {
      setFreezing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Members Directory" subtitle="Loading members..." />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Member CRM & Member 360"
        title="Members Directory"
        subtitle="Tap any member to open Member 360 with payments, receipts, attendance & timeline."
        actions={
          <>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={FileSpreadsheet}
              onClick={() => setCsvOpen(true)}
            >
              Import CSV
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              icon={UserPlus}
              onClick={() => setAddOpen(true)}
            >
              Add Member
            </ActionButton>
          </>
        }
      />

      {quota.limit !== null && (
        <div
          data-testid="starter-member-quota-banner"
          className={[
            'rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs',
            quota.allowed
              ? 'border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.03]'
              : 'border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-200',
          ].join(' ')}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-4 w-4 shrink-0 text-[#7FB000] dark:text-[#C6FF3D]" aria-hidden="true" />
            <span>
              <strong>
                Starter Member Quota: {quota.activeCount} / {quota.limit} active members
              </strong>{' '}
              {quota.allowed
                ? `(${quota.limit - quota.activeCount} slots remaining)`
                : '— Limit reached. Upgrade to Fixia Pro for unlimited members.'}
            </span>
          </div>
          <Link
            to={`/owner/subscription${location.search}`}
            className="inline-flex items-center gap-1 rounded-xl bg-[#C6FF3D] hover:bg-[#A8E01F] text-[#0B0F14] font-bold px-3 py-1.5 text-xs shrink-0"
          >
            Upgrade to Pro
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Quick KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Total Members"
          value={counts.all}
          hint={`${counts.active} active`}
          icon={Users}
          accent
        />
        <MetricCard
          label="Expiring ≤ 7 Days"
          value={counts.expiring}
          hint={`${renewalRadar.expiringToday.length} expiring today`}
          delta={counts.expiring > 0 ? 'Follow up' : 'Clear'}
          deltaTone={counts.expiring > 0 ? 'amber' : 'green'}
          icon={RefreshCw}
          onClick={() => setTab('expiring')}
        />
        <MetricCard
          label="Overdue Passes"
          value={counts.expired}
          hint="Expired memberships"
          deltaTone={counts.expired > 0 ? 'rose' : 'green'}
          icon={AlertTriangle}
          onClick={() => setTab('expired')}
        />
        <MetricCard
          label="Churn Risk Watch"
          value={counts.risk}
          hint="Inactive 10+ days"
          icon={PauseCircle}
          onClick={() => setTab('risk')}
        />
      </div>

      {/* Filter & Search Toolbar */}
      <GlassCard className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterBar<MemberTab>
          ariaLabel="Filter members by status"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'all', label: 'All', count: counts.all },
            { id: 'active', label: 'Active', count: counts.active },
            { id: 'expiring', label: 'Expiring ≤7d', count: counts.expiring },
            { id: 'expired', label: 'Overdue', count: counts.expired },
            { id: 'risk', label: 'Churn Risk', count: counts.risk },
          ]}
        />
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search name, phone, email, plan..."
          ariaLabel="Search members"
          className="w-full lg:w-72"
        />
      </GlassCard>

      {/* Members DataTable (Crisp Solid Desktop Table + Mobile Scannable Cards) */}
      <DataTable
        rows={filteredMembers}
        columns={columns}
        pageSize={12}
        selectable={canExportCsv}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onToggleSelectAll={toggleSelectAll}
        onRowClick={(m) => setSelectedMemberId(m.id)}
        onExportCsv={canExportCsv ? () => exportCsv() : undefined}
        exportLabel="Export CSV"
        bulkActions={
          canExportCsv ? (
            <div className="flex items-center gap-2">
              <ActionButton
                variant="primary"
                size="sm"
                icon={Download}
                onClick={() =>
                  exportCsv(members.filter((m) => selectedIds.has(m.id)))
                }
              >
                Export Selected
              </ActionButton>
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </ActionButton>
            </div>
          ) : undefined
        }
        emptyState={
          <EmptyState
            icon={Users}
            title={search ? 'No matching members found' : 'No members in this view yet'}
            description={
              search
                ? 'Try clearing your search term or switching status tabs.'
                : 'Enroll your first gym member or import your existing spreadsheet via CSV.'
            }
            action={
              !search ? (
                <ActionButton variant="primary" size="sm" icon={UserPlus} onClick={() => setAddOpen(true)}>
                  Enroll First Member
                </ActionButton>
              ) : undefined
            }
          />
        }
        renderMobileCard={(m) => {
          const v = computeMemberValidity(m.expiryDate, m.status);
          const wa = buildWaLink(m);
          return (
            <SolidPanel className="p-4 space-y-3">
              <button
                type="button"
                onClick={() => setSelectedMemberId(m.id)}
                className="w-full text-left flex items-start justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0A0C10] dark:text-[#F5F7F5] truncate">
                    {m.name}
                  </p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] font-mono truncate">
                    {canViewPhones ? m.phone || m.email || 'No phone' : m.email || 'Phone masked'}
                  </p>
                </div>
                <StatusBadge
                  label={
                    v.isExpired
                      ? `Overdue ${v.daysOverdue}d`
                      : v.category === 'expiring'
                        ? `${v.daysRemaining}d left`
                        : v.category === 'paused'
                          ? 'Frozen'
                          : 'Active'
                  }
                  tone={validityTone(v.category)}
                  dot
                />
              </button>

              <div className="flex items-center justify-between text-xs text-[#525E56] dark:text-[#9AA39C] border-t border-black/6 dark:border-white/6 pt-2.5">
                <span className="font-medium truncate">{m.planName || 'No Plan'}</span>
                <span className="font-mono tabular-nums shrink-0">Exp {m.expiryDate || '—'}</span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <ActionButton
                  variant="primary"
                  size="sm"
                  icon={RefreshCw}
                  className="flex-1"
                  onClick={() => setRenewTarget(m)}
                >
                  Renew
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={UserCheck}
                  onClick={() =>
                    void recordCheckIn(m, 'Manual').then(() =>
                      toast.success(`Checked in ${m.name}.`),
                    )
                  }
                >
                  Check In
                </ActionButton>
                <Link
                  to={`/owner/members/${encodeURIComponent(m.id)}${location.search}`}
                  className="h-9 px-3 rounded-xl bg-black/5 dark:bg-white/8 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  360°
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void markReminderSent(m.id)}
                    aria-label={`WhatsApp ${m.name}`}
                    className="h-9 w-9 rounded-xl bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] inline-flex items-center justify-center shrink-0"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
              </div>
            </SolidPanel>
          );
        }}
      />

      {/* Member 360 Slide-Over Drawer */}
      <Member360Drawer
        member={selectedMember}
        payments={payments}
        attendance={attendance}
        tenant={tenant}
        currency={currency}
        canFreeze={canFreeze}
        canViewPhones={canViewPhones}
        onClose={() => {
          setSelectedMemberId(null);
          if (searchParams.has('member')) {
            searchParams.delete('member');
            setSearchParams(searchParams, { replace: true });
          }
        }}
        onEdit={(m) => setEditTarget(m)}
        onRenew={(m) => setRenewTarget(m)}
        onFreeze={(m) => {
          setFreezeTarget(m);
          setFreezeDays(7);
          setFreezeReason('Vacation / travel hold');
        }}
        onCheckIn={async (m) => {
          await recordCheckIn(m, 'Manual');
          toast.success(`Checked in ${m.name} at front desk.`);
        }}
        onMarkReminderSent={async (id) => {
          await markReminderSent(id);
          toast.info('WhatsApp reminder logged.');
        }}
        onViewReceipt={(p) => setReceiptPayment(p)}
      />

      <AddMemberModal
        open={addOpen}
        plans={plans}
        currency={currency}
        limitReachedReason={!quota.allowed ? quota.reason : null}
        onClose={() => setAddOpen(false)}
        onSubmit={addMember}
        onSuccess={(created) => {
          toast.success(`Enrolled ${created.name} successfully.`);
          setSelectedMemberId(created.id);
        }}
      />

      <EditMemberModal
        open={Boolean(editTarget)}
        member={editTarget}
        plans={plans}
        onClose={() => setEditTarget(null)}
        onSave={async (input) => {
          await updateMember(input);
          toast.success(`Updated ${input.name}.`);
        }}
      />

      <RenewMembershipModal
        open={Boolean(renewTarget)}
        member={renewTarget}
        plans={plans}
        currency={currency}
        onClose={() => setRenewTarget(null)}
        onConfirm={async (input) => {
          await renewMember(input);
          toast.success(`Renewed ${input.member.name} on ${input.plan.name}.`);
        }}
      />

      <CsvImportModal
        open={csvOpen}
        plans={plans}
        onClose={() => setCsvOpen(false)}
        onImport={async (rows) => {
          const result = await importMembersCsv(rows);
          toast.success(`Imported ${result.importedCount} members from CSV.`);
          return result;
        }}
      />

      <Dialog
        open={Boolean(freezeTarget)}
        onClose={() => setFreezeTarget(null)}
        title="Freeze Membership"
        subtitle={freezeTarget ? `Shift ${freezeTarget.name}’s expiry forward` : undefined}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="mem-freeze-days" className="text-xs font-semibold block">
              Freeze Duration (Days)
            </label>
            <input
              id="mem-freeze-days"
              type="number"
              min={1}
              max={90}
              value={freezeDays}
              onChange={(e) => setFreezeDays(Number(e.target.value) || 7)}
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="mem-freeze-reason" className="text-xs font-semibold block">
              Reason
            </label>
            <input
              id="mem-freeze-reason"
              type="text"
              value={freezeReason}
              onChange={(e) => setFreezeReason(e.target.value)}
              className="w-full h-10 rounded-xl bg-white dark:bg-[#151A18] border border-black/10 dark:border-white/10 px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" size="sm" onClick={() => setFreezeTarget(null)}>
              Cancel
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              disabled={freezing}
              onClick={() => void handleFreezeConfirm()}
            >
              {freezing ? 'Freezing...' : `Freeze ${freezeDays} Days`}
            </ActionButton>
          </div>
        </div>
      </Dialog>

      <PrintableInvoiceModal
        payment={receiptPayment}
        tenant={tenant}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
