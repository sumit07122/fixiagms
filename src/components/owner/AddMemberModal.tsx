import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import type { CurrencyCode, Member, Plan } from '../../types/schema';
import type { AddMemberInput } from '../../pages/owner/OwnerLayout';
import type { ModalPaymentMethod } from './RenewMembershipModal';
import { addDaysToIsoDate, formatLocalDateIso } from '../../utils/gymOperations';
import { formatCurrency } from '../../utils/tenant';

const PAYMENT_METHODS: ModalPaymentMethod[] = ['UPI', 'Cash', 'Card'];

export interface AddMemberInitialValues {
  name?: string;
  phone?: string;
  email?: string;
  planId?: string;
  sourceLeadId?: string;
}

interface AddMemberModalProps {
  open: boolean;
  plans: Plan[];
  currency: CurrencyCode;
  initialValues?: AddMemberInitialValues | null;
  limitReachedReason?: string | null;
  title?: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (input: AddMemberInput) => Promise<Member>;
  onSuccess?: (member: Member) => void;
}

export function AddMemberModal({
  open,
  plans,
  currency,
  initialValues,
  limitReachedReason,
  title = 'Add New Member',
  submitLabel = 'Enroll Member',
  onClose,
  onSubmit,
  onSuccess,
}: AddMemberModalProps) {
  const activePlans = useMemo(() => plans.filter((p) => p.isActive), [plans]);
  const selectablePlans = activePlans.length > 0 ? activePlans : plans;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(() => formatLocalDateIso());
  const [paymentMethod, setPaymentMethod] = useState<ModalPaymentMethod>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialValues?.name ?? '');
    setPhone(initialValues?.phone ?? '');
    setEmail(initialValues?.email ?? '');
    setPlanId(initialValues?.planId || selectablePlans[0]?.id || '');
    setStartDate(formatLocalDateIso());
    setPaymentMethod('UPI');
    setFormError(null);
  }, [open, initialValues, selectablePlans]);

  const selectedPlan = useMemo(
    () => selectablePlans.find((p) => p.id === planId) ?? selectablePlans[0] ?? null,
    [selectablePlans, planId],
  );

  const previewExpiry = useMemo(() => {
    if (!selectedPlan) return '';
    return addDaysToIsoDate(startDate || formatLocalDateIso(), selectedPlan.durationDays);
  }, [selectedPlan, startDate]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (limitReachedReason) {
      setFormError(limitReachedReason);
      return;
    }
    if (!name.trim()) {
      setFormError('Member name is required.');
      return;
    }
    if (!selectedPlan) {
      setFormError('Create at least one membership plan before adding a member.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const created = await onSubmit({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        plan: selectedPlan,
        startDate,
        paymentMethod,
        sourceLeadId: initialValues?.sourceLeadId,
      });
      onClose();
      onSuccess?.(created);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-member-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <h3 id="add-member-title" className="text-base font-bold">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add member modal"
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {limitReachedReason && (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200"
            >
              {limitReachedReason}
            </div>
          )}

          {formError && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="member-name" className="block text-xs font-semibold">
              Full Name
            </label>
            <input
              id="member-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Aarav Verma"
              maxLength={120}
              required
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="member-phone" className="block text-xs font-semibold">
                Phone Number
              </label>
              <input
                id="member-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                maxLength={30}
                required
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-email" className="block text-xs font-semibold">
                Email Address
              </label>
              <input
                id="member-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@example.com"
                maxLength={254}
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="member-plan" className="block text-xs font-semibold">
                Membership Plan
              </label>
              <select
                id="member-plan"
                value={selectedPlan?.id ?? ''}
                onChange={(e) => setPlanId(e.target.value)}
                required
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {selectablePlans.length === 0 && (
                  <option value="">No active plans</option>
                )}
                {selectablePlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {formatCurrency(plan.price, plan.currency || currency)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="member-start-date" className="block text-xs font-semibold">
                Start Date
              </label>
              <input
                id="member-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold">Payment Method</span>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={[
                    'h-10 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    paymentMethod === method
                      ? 'border-emerald-600 bg-emerald-600 text-white dark:border-lime-400 dark:bg-lime-400 dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800',
                  ].join(' ')}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {selectedPlan && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4 flex items-center justify-between text-xs">
              <div>
                <p className="text-zinc-500 dark:text-zinc-400">Calculated Expiry Date</p>
                <p className="font-mono font-semibold text-sm tabular-nums mt-0.5">
                  {previewExpiry}
                </p>
              </div>
              <div className="text-right">
                <p className="text-zinc-500 dark:text-zinc-400">Initial Payment Logged</p>
                <p className="font-mono font-bold text-sm text-emerald-700 dark:text-lime-400 tabular-nums mt-0.5">
                  {formatCurrency(selectedPlan.price, selectedPlan.currency || currency)}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedPlan || Boolean(limitReachedReason)}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
