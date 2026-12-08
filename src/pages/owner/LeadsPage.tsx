import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Columns3,
  Loader2,
  MessageCircle,
  Plus,
  Table2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AddMemberModal,
  type AddMemberInitialValues,
} from '../../components/owner/AddMemberModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Lead, LeadSource, LeadStage } from '../../types/schema';
import {
  buildLeadFollowUpWhatsAppUrl,
  LEAD_SOURCES,
  LEAD_STAGE_LABELS,
  LEAD_STAGES,
  normalizeLeadStage,
} from '../../utils/billing';
import { formatLocalDateIso } from '../../utils/gymOperations';
import { canAddActiveMember, formatCurrency } from '../../utils/tenant';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FormField,
  GlassCard,
  LoadingSkeleton,
  PageHeader,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';

type LeadViewMode = 'board' | 'table';
const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0B0F14] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0B0F14] dark:text-[#F5F7FA] focus:outline-none focus:border-[#C6FF3D]';

const STAGE_ACCENTS: Record<LeadStage, { bar: string; tone: 'neutral' | 'sky' | 'amber' | 'lime' | 'green' | 'rose' }> = {
  'New Inquiry': { bar: 'bg-[#3DD6FF]', tone: 'sky' },
  'Follow-Up': { bar: 'bg-amber-400', tone: 'amber' },
  'Trial Scheduled': { bar: 'bg-[#7C5CFF]', tone: 'neutral' },
  Visited: { bar: 'bg-[#FF8A3D]', tone: 'amber' },
  Converted: { bar: 'bg-[#C6FF3D]', tone: 'green' },
  Lost: { bar: 'bg-rose-500/70', tone: 'rose' },
};

export function LeadsPage() {
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { leads, plans, members, loading, addLead, updateLeadStage, addMember } =
    useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';
  const gymName = tenant?.name || 'our gym';

  const memberQuota = useMemo(
    () => canAddActiveMember(tenant, members),
    [tenant, members],
  );

  const [viewMode, setViewMode] = useState<LeadViewMode>('board');
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<LeadSource>('Walk-in');
  const [interestPlanId, setInterestPlanId] = useState('');
  const [followUpDate, setFollowUpDate] = useState(() => formatLocalDateIso());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [convertInitialValues, setConvertInitialValues] =
    useState<AddMemberInitialValues | null>(null);

  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const selectablePlans = activePlans.length > 0 ? activePlans : plans;

  const openAddModal = () => {
    setName('');
    setPhone('');
    setSource('Walk-in');
    setInterestPlanId(selectablePlans[0]?.id ?? '');
    setFollowUpDate(formatLocalDateIso());
    setNotes('');
    setFormError(null);
    setAddOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      openAddModal();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const leadsByStage = useMemo(() => {
    const grouped: Record<LeadStage, Lead[]> = {
      'New Inquiry': [],
      'Follow-Up': [],
      'Trial Scheduled': [],
      Visited: [],
      Converted: [],
      Lost: [],
    };
    for (const lead of leads) {
      grouped[normalizeLeadStage(lead.status)].push(lead);
    }
    return grouped;
  }, [leads]);

  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Lead name is required.');
      return;
    }

    const chosenPlan = selectablePlans.find((p) => p.id === interestPlanId);
    setSubmitting(true);
    setFormError(null);
    try {
      await addLead({
        name: name.trim(),
        phone: phone.trim(),
        source,
        interestPlanId: chosenPlan?.id || null,
        interestPlanName: chosenPlan?.name || null,
        followUpDate,
        notes: notes.trim(),
      });
      setAddOpen(false);
      toast.success(`Added lead ${name.trim()} to pipeline.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartConvert = (lead: Lead) => {
    setConvertInitialValues({
      name: lead.name,
      phone: lead.phone ?? '',
      email: lead.email ?? '',
      planId: lead.interestPlanId ?? undefined,
      sourceLeadId: lead.id,
    });
  };

  const tableColumns: DataTableColumn<Lead>[] = [
    {
      key: 'name',
      header: 'Lead',
      sortBy: (l) => l.name,
      render: (l) => (
        <div>
          <p className="font-bold">{l.name}</p>
          <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">{l.phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      sortBy: (l) => l.source || '',
      render: (l) => <StatusBadge label={l.source || 'Walk-in'} tone="neutral" />,
    },
    {
      key: 'plan',
      header: 'Interest Plan',
      hideOnTablet: true,
      render: (l) => <span className="text-xs">{l.interestPlanName || 'Undecided'}</span>,
    },
    {
      key: 'followup',
      header: 'Follow-Up',
      sortBy: (l) => l.followUpDate || '',
      render: (l) => (
        <span className="font-mono text-xs text-[#525E56] dark:text-[#9AA39C]">
          {l.followUpDate || '—'}
        </span>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      render: (l) => {
        const stage = normalizeLeadStage(l.status);
        return (
          <select
            aria-label={`Change stage for ${l.name}`}
            value={stage}
            onChange={(e) =>
              void updateLeadStage(l.id, e.target.value as LeadStage)
                .then(() => toast.info(`Moved ${l.name} to ${e.target.value}.`))
                .catch((err) =>
                  toast.error(err instanceof Error ? err.message : 'Unable to update lead stage.'),
                )
            }
            className="h-8 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#0A0C10] px-2 text-xs font-semibold"
          >
            {LEAD_STAGES.map((opt) => (
              <option key={opt} value={opt}>
                {LEAD_STAGE_LABELS[opt]}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (l) => {
        const stage = normalizeLeadStage(l.status);
        const wa = buildLeadFollowUpWhatsAppUrl(l.phone, l.name, gymName, l.interestPlanName);
        return (
          <div className="inline-flex items-center gap-1.5">
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-2.5 rounded-lg bg-[#20D477]/15 text-[#15803D] dark:text-[#20D477] text-xs font-semibold inline-flex items-center gap-1"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WA
              </a>
            )}
            {stage !== 'Converted' && (
              <ActionButton
                variant="primary"
                size="sm"
                icon={UserCheck}
                onClick={() => handleStartConvert(l)}
              >
                Convert
              </ActionButton>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${leads.length} total leads · ${leadsByStage.Converted.length} converted`}
        title="Leads & Walk-In CRM"
        subtitle="Track walk-in trials, follow up on WhatsApp, and convert prospects directly into members."
        actions={
          <>
            <GlassCard className="p-1 inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={[
                  'px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  viewMode === 'board'
                    ? 'bg-[#C6FF3D] text-[#0B0F14]'
                    : 'text-[#5A6778] dark:text-[#8B97A8]',
                ].join(' ')}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Kanban (6)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={[
                  'px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                  viewMode === 'table'
                    ? 'bg-[#C6FF3D] text-[#0B0F14]'
                    : 'text-[#5A6778] dark:text-[#8B97A8]',
                ].join(' ')}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </button>
            </GlassCard>

            <ActionButton variant="primary" size="sm" icon={UserPlus} onClick={openAddModal}>
              Add Lead
            </ActionButton>
          </>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No inquiries logged yet"
          description="Add walk-in visitors, Instagram DMs, or referrals and convert them directly into members."
          action={
            <ActionButton variant="primary" size="sm" icon={UserPlus} onClick={openAddModal}>
              Add First Lead
            </ActionButton>
          }
        />
      ) : viewMode === 'board' ? (
        <div
          data-testid="leads-kanban-board"
          className="flex gap-4 overflow-x-auto pb-3 snap-x lg:grid lg:grid-cols-3 2xl:grid-cols-6 items-start"
        >
          {LEAD_STAGES.map((stage) => {
            const stageLeads = leadsByStage[stage];
            const accent = STAGE_ACCENTS[stage];
            const stageLabel = LEAD_STAGE_LABELS[stage];
            return (
              <SolidPanel
                key={stage}
                className="overflow-hidden min-w-[270px] lg:min-w-0 shrink-0 snap-start"
              >
                <div className={`h-1 w-full ${accent.bar}`} />
                <div className="px-3.5 py-3 border-b border-black/8 dark:border-white/8 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider truncate">{stageLabel}</h3>
                  <StatusBadge label={String(stageLeads.length)} tone={accent.tone} />
                </div>

                <div className="p-3 space-y-2.5">
                  {stageLeads.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#5A6778] dark:text-[#8B97A8]">
                      No leads in {stageLabel}
                    </p>
                  ) : (
                    stageLeads.map((lead) => {
                      const waUrl = buildLeadFollowUpWhatsAppUrl(
                        lead.phone,
                        lead.name,
                        gymName,
                        lead.interestPlanName,
                      );
                      const isConverted = stage === 'Converted';
                      const isLost = stage === 'Lost';
                      const stageIndex = LEAD_STAGES.indexOf(stage);
                      const nextStage =
                        stageIndex >= 0 && stageIndex < 4
                          ? LEAD_STAGES[stageIndex + 1]
                          : null;

                      return (
                        <article
                          key={lead.id}
                          className="rounded-xl border border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{lead.name}</p>
                              <p className="text-xs text-[#5A6778] dark:text-[#8B97A8] font-mono mt-0.5 tabular-nums">
                                {lead.phone || 'No phone'}
                              </p>
                            </div>
                            <StatusBadge label={lead.source || 'Walk-in'} tone="neutral" />
                          </div>

                          <div className="text-xs text-[#5A6778] dark:text-[#8B97A8] space-y-1">
                            {lead.interestPlanName && (
                              <p className="font-semibold text-[#0B0F14] dark:text-[#F5F7FA] truncate">
                                {lead.interestPlanName}
                              </p>
                            )}
                            {lead.followUpDate && (
                              <p className="font-mono text-[11px] tabular-nums">Follow-up: {lead.followUpDate}</p>
                            )}
                            {lead.notes && (
                              <p className="text-[11px] line-clamp-2">{lead.notes}</p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-black/6 dark:border-white/6 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-8 px-2.5 rounded-lg bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  WA
                                </a>
                              )}

                              {!isConverted && !isLost && nextStage && nextStage !== 'Converted' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateLeadStage(lead.id, nextStage)
                                      .then(() =>
                                        toast.info(`Moved ${lead.name} to ${LEAD_STAGE_LABELS[nextStage]}.`),
                                      )
                                      .catch((err) =>
                                        toast.error(
                                          err instanceof Error ? err.message : 'Unable to update lead stage.',
                                        ),
                                      )
                                  }
                                  className="h-8 px-2 rounded-lg border border-black/10 dark:border-white/10 text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[#C6FF3D]/60 cursor-pointer"
                                >
                                  {LEAD_STAGE_LABELS[nextStage]}
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}

                              {!isConverted ? (
                                <button
                                  type="button"
                                  onClick={() => handleStartConvert(lead)}
                                  className="h-8 px-2.5 rounded-lg bg-[#C6FF3D] text-[#0B0F14] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <UserCheck className="h-3 w-3" />
                                  Convert
                                </button>
                              ) : (
                                <span className="text-[11px] font-semibold text-[#5B8500] dark:text-[#C6FF3D] inline-flex items-center gap-1">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Member Enrolled
                                </span>
                              )}
                            </div>

                            {!isConverted && (
                              <select
                                aria-label={`Move ${lead.name} to stage`}
                                value={stage}
                                onChange={(e) => {
                                  const target = e.target.value as LeadStage;
                                  void updateLeadStage(lead.id, target)
                                    .then(() =>
                                      toast.info(`Moved ${lead.name} to ${LEAD_STAGE_LABELS[target]}.`),
                                    )
                                    .catch((err) =>
                                      toast.error(
                                        err instanceof Error ? err.message : 'Unable to update lead stage.',
                                      ),
                                    );
                                }}
                                className="w-full h-7 rounded-lg border border-black/10 dark:border-white/10 bg-white dark:bg-[#0B0F14] px-2 text-[11px] font-medium"
                              >
                                {LEAD_STAGES.map((opt) => (
                                  <option key={opt} value={opt}>
                                    Stage: {LEAD_STAGE_LABELS[opt]}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </SolidPanel>
            );
          })}
        </div>
      ) : (
        <DataTable
          rows={leads}
          columns={tableColumns}
          pageSize={12}
          emptyState={
            <EmptyState
              icon={UserPlus}
              title="No leads yet"
              description="Add walk-in inquiries to start tracking conversions."
            />
          }
          renderMobileCard={(lead) => {
            const stage = normalizeLeadStage(lead.status);
            return (
              <SolidPanel className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{lead.name}</p>
                    <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
                      {lead.phone || 'No phone'}
                    </p>
                  </div>
                  <StatusBadge label={stage} tone={stage === 'Converted' ? 'green' : 'lime'} />
                </div>
                {stage !== 'Converted' && (
                  <ActionButton
                    variant="primary"
                    size="sm"
                    icon={UserCheck}
                    className="w-full"
                    onClick={() => handleStartConvert(lead)}
                  >
                    Convert to Member
                  </ActionButton>
                )}
              </SolidPanel>
            );
          }}
        />
      )}

      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Lead"
        subtitle="Capture walk-in, Instagram, or referral prospects"
      >
        <form onSubmit={(e) => void handleCreateLead(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Full Name" htmlFor="lead-name">
              <input
                id="lead-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Siddharth Nair"
                maxLength={120}
                required
                className={INPUT_CLASS}
              />
            </FormField>
            <FormField label="Phone Number" htmlFor="lead-phone">
              <input
                id="lead-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9845011223"
                maxLength={30}
                required
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Lead Source" htmlFor="lead-source">
              <select
                id="lead-source"
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className={INPUT_CLASS}
              >
                {LEAD_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Interest Plan" htmlFor="lead-plan">
              <select
                id="lead-plan"
                value={interestPlanId}
                onChange={(e) => setInterestPlanId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Undecided</option>
                {selectablePlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {formatCurrency(plan.price, plan.currency || currency)}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Follow-Up Date" htmlFor="lead-followup">
            <input
              id="lead-followup"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </FormField>

          <FormField label="Notes" htmlFor="lead-notes">
            <textarea
              id="lead-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred workout slot, fitness goals, callback instructions..."
              maxLength={500}
              className="w-full rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:border-[#82CB15]"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton variant="secondary" size="sm" onClick={() => setAddOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="primary"
              size="sm"
              icon={submitting ? Loader2 : Plus}
              disabled={submitting}
            >
              Save Lead
            </ActionButton>
          </div>
        </form>
      </Dialog>

      <AddMemberModal
        open={Boolean(convertInitialValues)}
        plans={plans}
        currency={currency}
        initialValues={convertInitialValues}
        limitReachedReason={memberQuota.allowed ? null : (memberQuota.reason ?? null)}
        title="Convert Lead to Member"
        submitLabel="Convert & Enroll"
        onClose={() => setConvertInitialValues(null)}
        onSubmit={addMember}
        onSuccess={(member) => {
          toast.success(`${member.name} enrolled! Redirecting to directory...`);
          navigate(`/owner/members?member=${encodeURIComponent(member.id)}`);
        }}
      />
    </div>
  );
}
