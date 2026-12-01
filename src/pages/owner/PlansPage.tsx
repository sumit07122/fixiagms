import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CheckCircle2, Layers, Loader2, Pencil, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Plan } from '../../types/schema';
import { formatCurrency } from '../../utils/tenant';

export function PlansPage() {
  const { tenant } = useAuth();
  const { plans, loading, savePlan } = useOutletContext<OwnerOutletContext>();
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {activeCount} active · {archivedCount} archived
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">Membership Plans</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Configure billing durations, pricing, and active tiers for your gym.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Plan
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse"
            />
          ))}
        </div>
      ) : plans.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold truncate">{plan.name}</h3>
                    <div className="mt-1 flex items-center gap-2 text-xs">
                      <span
                        className={
                          plan.isActive
                            ? 'inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-lime-400'
                            : 'font-medium text-zinc-500 dark:text-zinc-400'
                        }
                      >
                        {plan.isActive && (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {plan.isActive ? 'Active' : 'Archived'}
                      </span>
                      <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {plan.durationDays} days
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(plan)}
                    aria-label={`Edit ${plan.name}`}
                    className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed min-h-[2.5rem]">
                  {plan.description || 'Standard gym floor membership tier.'}
                </p>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono tabular-nums">
                  {formatCurrency(plan.price, plan.currency || currency)}
                </span>
                <button
                  type="button"
                  onClick={() => openEditModal(plan)}
                  className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-lime-400 cursor-pointer whitespace-nowrap"
                >
                  Edit details
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyStateCard
          icon={Layers}
          title="No membership plans yet"
          description="Create your first monthly, quarterly, or annual plan to start enrolling members."
          actionLabel="Add Plan"
          onAction={openCreateModal}
        />
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <h3 id="plan-modal-title" className="text-base font-bold">
                {editingPlan ? 'Edit Membership Plan' : 'Add Membership Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close plan modal"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="plan-name" className="block text-xs font-semibold">
                  Plan Name
                </label>
                <input
                  id="plan-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Annual Elite"
                  maxLength={100}
                  required
                  className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="plan-duration" className="block text-xs font-semibold">
                    Duration (Days)
                  </label>
                  <input
                    id="plan-duration"
                    type="number"
                    min={1}
                    max={3650}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="plan-price" className="block text-xs font-semibold">
                    Price ({currency})
                  </label>
                  <input
                    id="plan-price"
                    type="number"
                    min={0}
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="plan-description" className="block text-xs font-semibold">
                  Description
                </label>
                <textarea
                  id="plan-description"
                  rows={3}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Gym access, coaching perks, locker inclusion..."
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">Active Plan</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Visible for new member enrollment and renewals
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  aria-label="Toggle plan active status"
                  onClick={() => setIsActive((prev) => !prev)}
                  className={[
                    'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer',
                    isActive ? 'bg-emerald-600 dark:bg-lime-400' : 'bg-zinc-300 dark:bg-zinc-700',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'pointer-events-none inline-block h-5 w-5 rounded-full bg-white dark:bg-zinc-950 shadow-sm transition-transform',
                      isActive ? 'translate-x-5' : 'translate-x-0',
                    ].join(' ')}
                  />
                </button>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingPlan ? 'Save Changes' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
