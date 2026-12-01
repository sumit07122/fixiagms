import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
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
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import {
  AddMemberModal,
  type AddMemberInitialValues,
} from '../../components/owner/AddMemberModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Lead, LeadSource, LeadStage } from '../../types/schema';
import {
  buildLeadFollowUpWhatsAppUrl,
  LEAD_SOURCES,
  LEAD_STAGES,
  normalizeLeadStage,
} from '../../utils/billing';
import { formatLocalDateIso } from '../../utils/gymOperations';
import { canAddActiveMember, formatCurrency } from '../../utils/tenant';

type LeadViewMode = 'board' | 'table';

export function LeadsPage() {
  const { tenant } = useAuth();
  const navigate = useNavigate();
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

  // Convert Lead -> Member state
  const [convertInitialValues, setConvertInitialValues] =
    useState<AddMemberInitialValues | null>(null);
  const [convertedNotice, setConvertedNotice] = useState<string | null>(null);

  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const selectablePlans = activePlans.length > 0 ? activePlans : plans;

  const leadsByStage = useMemo(() => {
    const grouped: Record<LeadStage, Lead[]> = {
      'New Inquiry': [],
      'Trial Scheduled': [],
      'Follow-Up': [],
      Converted: [],
    };
    for (const lead of leads) {
      grouped[normalizeLeadStage(lead.status)].push(lead);
    }
    return grouped;
  }, [leads]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
            {leads.length} total leads · {leadsByStage.Converted.length} converted
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">Leads &amp; Walk-In CRM</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Track walk-in trials, follow up on WhatsApp, and convert prospects directly into active members.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <div
            role="group"
            aria-label="Leads view layout"
            className="flex items-center gap-1 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
          >
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                viewMode === 'board'
                  ? 'bg-emerald-600 text-white dark:bg-lime-400 dark:text-zinc-950'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800',
              ].join(' ')}
            >
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
              Pipeline Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={[
                'px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                viewMode === 'table'
                  ? 'bg-emerald-600 text-white dark:bg-lime-400 dark:text-zinc-950'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800',
              ].join(' ')}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              Table View
            </button>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add Lead
          </button>
        </div>
      </div>

      {convertedNotice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-800 dark:text-lime-300 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {convertedNotice}
          </span>
          <button
            type="button"
            onClick={() => navigate('/owner/members')}
            className="font-semibold underline cursor-pointer whitespace-nowrap"
          >
            View Member Directory
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500">
          Loading CRM pipeline...
        </div>
      ) : leads.length === 0 ? (
        <EmptyStateCard
          icon={UserPlus}
          title="No inquiries logged yet"
          description="Add walk-in visitors, Instagram DMs, or referrals and convert them directly into active gym members."
          actionLabel="Add Lead"
          onAction={openAddModal}
        />
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {LEAD_STAGES.map((stage) => {
            const stageLeads = leadsByStage[stage];
            return (
              <section
                key={stage}
                data-testid={`lead-column-${stage}`}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
              >
                <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                    {stage}
                  </h3>
                  <span className="font-mono text-xs font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                    {stageLeads.length}
                  </span>
                </div>

                <div className="p-3 space-y-3">
                  {stageLeads.length === 0 ? (
                    <p className="py-6 text-center text-xs text-zinc-400">
                      No leads in {stage}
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
                      const stageIndex = LEAD_STAGES.indexOf(stage);
                      const nextStage =
                        stageIndex >= 0 && stageIndex < LEAD_STAGES.length - 1
                          ? LEAD_STAGES[stageIndex + 1]
                          : null;

                      return (
                        <article
                          key={lead.id}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{lead.name}</p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                                {lead.phone || 'No phone'}
                              </p>
                            </div>
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                              {lead.source || 'Walk-in'}
                            </span>
                          </div>

                          <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                            {lead.interestPlanName && (
                              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                Plan: {lead.interestPlanName}
                              </p>
                            )}
                            {lead.followUpDate && (
                              <p className="font-mono text-[11px] tabular-nums">
                                Follow-up: {lead.followUpDate}
                              </p>
                            )}
                            {lead.notes && (
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                                {lead.notes}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-1.5">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                                WhatsApp
                              </a>
                            )}

                            {!isConverted && nextStage && nextStage !== 'Converted' && (
                              <button
                                type="button"
                                onClick={() => void updateLeadStage(lead.id, nextStage)}
                                className="h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-emerald-500 dark:hover:border-lime-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                Move to {nextStage}
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}

                            {!isConverted ? (
                              <button
                                type="button"
                                onClick={() => handleStartConvert(lead)}
                                className="h-8 px-2.5 rounded-md border border-emerald-600/40 dark:border-lime-400/40 text-emerald-700 dark:text-lime-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                Convert to Member
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-lime-400 inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Converted
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="py-3.5 px-5">Lead</th>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Interest Plan</th>
                  <th className="py-3.5 px-4">Follow-Up</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                {leads.map((lead) => {
                  const stage = normalizeLeadStage(lead.status);
                  const waUrl = buildLeadFollowUpWhatsAppUrl(
                    lead.phone,
                    lead.name,
                    gymName,
                    lead.interestPlanName,
                  );
                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-semibold">{lead.name}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                          {lead.phone || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                        {lead.source || 'Walk-in'}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {lead.interestPlanName || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {lead.followUpDate || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Change stage for ${lead.name}`}
                          value={stage}
                          onChange={(e) =>
                            void updateLeadStage(lead.id, e.target.value as LeadStage)
                          }
                          className="h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          {LEAD_STAGES.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              WhatsApp Follow-Up
                            </a>
                          )}
                          {stage !== 'Converted' && (
                            <button
                              type="button"
                              onClick={() => handleStartConvert(lead)}
                              className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 dark:hover:border-lime-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Convert to Member
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-lead-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <h3 id="add-lead-title" className="text-base font-bold">
                Add New Lead
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close add lead modal"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="lead-name" className="block text-xs font-semibold">
                    Full Name
                  </label>
                  <input
                    id="lead-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Siddharth Nair"
                    maxLength={120}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-phone" className="block text-xs font-semibold">
                    Phone Number
                  </label>
                  <input
                    id="lead-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9845011223"
                    maxLength={30}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="lead-source" className="block text-xs font-semibold">
                    Lead Source
                  </label>
                  <select
                    id="lead-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value as LeadSource)}
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-plan" className="block text-xs font-semibold">
                    Interest Plan
                  </label>
                  <select
                    id="lead-plan"
                    value={interestPlanId}
                    onChange={(e) => setInterestPlanId(e.target.value)}
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Undecided</option>
                    {selectablePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} · {formatCurrency(plan.price, plan.currency || currency)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lead-followup" className="block text-xs font-semibold">
                  Follow-Up Date
                </label>
                <input
                  id="lead-followup"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="lead-notes" className="block text-xs font-semibold">
                  Notes
                </label>
                <textarea
                  id="lead-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Preferred workout slot, fitness goals, or callback instructions..."
                  maxLength={500}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Lead -> Member Modal */}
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
          setConvertedNotice(
            `${member.name} has been enrolled and moved to Converted.`,
          );
        }}
      />
    </div>
  );
}
