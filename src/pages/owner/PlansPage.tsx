import { useEffect, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Clock, Layers, Loader2, Pencil, Plus, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Plan } from '../../types/schema';
import { formatCurrency } from '../../utils/tenant';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FormField,
  GlassCard,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { useToast } from '../../components/ui/ToastProvider';

const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15] transition-colors';

export function PlansPage() {
  const { tenant } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { plans, members, loading, savePlan } = useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [name, setName] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [price, setPrice] = useState('2499');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingPlan(null);
    setName('');
    setDurationDays('30');
    setPrice(currency === 'INR' ? '2499' : '49');
    setDescription('');
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      openCreateModal();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEditModal = (plan: Plan) => {
    setEditingPlan(plan);
    setName(plan.name);
    setDurationDays(String(plan.durationDays));
    setPrice(String(plan.price));
    setDescription(plan.description);
    setIsActive(plan.isActive);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedDays = Number(durationDays);
    const parsedPrice = Number(price);

    if (name.trim().length < 2) {
      setError('Plan name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
      setError('Duration must be between 1 and 3650 days.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Enter a valid non-negative price.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await savePlan({
        id: editingPlan?.id,
        name: name.trim(),
        durationDays: Math.round(parsedDays),
        price: parsedPrice,
        description: description.trim(),
        isActive,
      });
      setModalOpen(false);
      toast.success(editingPlan ? `Updated ${name.trim()}.` : `Created plan ${name.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save plan.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = plans.filter((p) => p.isActive).length;
  const archivedCount = plans.length - activeCount;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${activeCount} active · ${archivedCount} archived`}
        title="Membership Plans"
        subtitle="Configure durations, pricing, and public club tiers for enrollments and renewals."
        actions={
          <ActionButton variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
            Add Plan
          </ActionButton>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : plans.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {plans.map((plan) => {
            const memberCount = members.filter((m) => m.planId === plan.id).length;
            return (
              <GlassCard
                key={plan.id}
                interactive
                className="p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold truncate">{plan.name}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={plan.isActive ? 'Active' : 'Archived'}
                          tone={plan.isActive ? 'green' : 'neutral'}
                          dot
                        />
                        <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#525E56] dark:text-[#9AA39C]">
                          <Clock className="h-3 w-3" /> {plan.durationDays}d
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditModal(plan)}
                      aria-label={`Edit ${plan.name}`}
                      className="h-9 w-9 rounded-xl bg-black/5 dark:bg-white/8 hover:text-[#82CB15] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-[#525E56] dark:text-[#9AA39C] leading-relaxed min-h-[2.5rem]">
                    {plan.description || 'Standard gym floor membership tier.'}
                  </p>
                </div>

                <div className="pt-4 border-t border-black/8 dark:border-white/8 flex items-end justify-between gap-2">
                  <div>
                    <span className="font-display text-2xl font-bold font-mono tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
                      {formatCurrency(plan.price, plan.currency || currency)}
                    </span>
                    <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C] inline-flex items-center gap-1 ml-2">
                      <Users className="h-3 w-3" /> {memberCount}
                    </p>
                  </div>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal(plan)}
                  >
                    Edit
                  </ActionButton>
                </div>
              </GlassCard>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Layers}
          title="No membership plans yet"
          description="Create your first monthly, quarterly, or annual plan to start enrolling members."
          action={
            <ActionButton variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
              Create First Plan
            </ActionButton>
          }
        />
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlan ? 'Edit Membership Plan' : 'Add Membership Plan'}
        subtitle="Changes apply immediately to new enrollments and public microsite pricing"
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          <FormField label="Plan Name" htmlFor="plan-name">
            <input
              id="plan-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Annual Elite"
              maxLength={100}
              required
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Duration (Days)" htmlFor="plan-duration">
              <input
                id="plan-duration"
                type="number"
                min={1}
                max={3650}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                required
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>

            <FormField label={`Price (${currency})`} htmlFor="plan-price">
              <input
                id="plan-price"
                type="number"
                min={0}
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="plan-description">
            <textarea
              id="plan-description"
              rows={3}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Gym access, coaching perks, locker inclusion..."
              className="w-full rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 p-3 text-sm focus:outline-none focus:border-[#82CB15]"
            />
          </FormField>

          <div className="flex items-center justify-between solid-surface rounded-xl px-4 py-3">
            <div>
              <p className="text-xs font-bold">Active Plan</p>
              <p className="text-[11px] text-[#525E56] dark:text-[#9AA39C]">
                Visible for new enrollments &amp; member renewals
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Toggle plan active status"
              onClick={() => setIsActive((prev) => !prev)}
              className={[
                'h-6 w-11 rounded-full transition-colors p-0.5 shrink-0 flex items-center cursor-pointer',
                isActive ? 'bg-[#82CB15] justify-end' : 'bg-black/20 dark:bg-white/20 justify-start',
              ].join(' ')}
            >
              <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="primary"
              size="sm"
              icon={submitting ? Loader2 : Plus}
              disabled={submitting}
            >
              {editingPlan ? 'Save Changes' : 'Create Plan'}
            </ActionButton>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
