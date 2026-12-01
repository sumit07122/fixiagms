import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import type { CurrencyCode, Member, Plan } from '../../types/schema';
import { calculateRenewalExpiryDate, computeMemberValidity } from '../../utils/gymOperations';
import { formatCurrency } from '../../utils/tenant';

export type ModalPaymentMethod = 'UPI' | 'Cash' | 'Card';

interface RenewMembershipModalProps {
  open: boolean;
  member: Member | null;
  plans: Plan[];
  currency: CurrencyCode;
  onClose: () => void;
  onConfirm: (input: {
    member: Member;
    plan: Plan;
    paymentMethod: ModalPaymentMethod;
  }) => Promise<void>;
}

const PAYMENT_METHODS: ModalPaymentMethod[] = ['UPI', 'Cash', 'Card'];

export function RenewMembershipModal({
  open,
  member,
  plans,
  currency,
  onClose,
  onConfirm,
}: RenewMembershipModalProps) {
  const activePlans = plans.filter((p) => p.isActive);
  const selectablePlans = activePlans.length > 0 ? activePlans : plans;

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ModalPaymentMethod>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !member) return;
    const matched =
      selectablePlans.find((p) => p.id === member.planId) ?? selectablePlans[0] ?? null;
    setSelectedPlanId(matched?.id ?? '');
    setPaymentMethod('UPI');
    setError(null);
    setSubmitting(false);
  }, [open, member, selectablePlans]);

  if (!open || !member) return null;

  const selectedPlan = selectablePlans.find((p) => p.id === selectedPlanId) ?? null;
  const validity = computeMemberValidity(member.expiryDate, member.status);
  const newExpiryDate = selectedPlan
    ? calculateRenewalExpiryDate(member.expiryDate, selectedPlan.durationDays)
    : member.expiryDate;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) {
      setError('Create an active membership plan before renewing.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onConfirm({ member, plan: selectedPlan, paymentMethod });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to renew membership.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="renew-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div>
            <h3 id="renew-modal-title" className="text-base font-bold">
              Renew Membership
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{member.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close renewal dialog"
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 p-4 flex items-center justify-between text-xs">
            <div>
              <p className="text-zinc-500 dark:text-zinc-400">Current Expiry</p>
              <p className="font-mono font-semibold text-sm tabular-nums mt-0.5">
                {member.expiryDate}
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                {validity.isExpired
                  ? `${validity.daysOverdue} days overdue`
                  : `${validity.daysRemaining} days left`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-zinc-500 dark:text-zinc-400">New Expiry</p>
              <p className="font-mono font-bold text-sm text-emerald-700 dark:text-lime-400 tabular-nums mt-0.5">
                {newExpiryDate}
              </p>
              <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                {selectedPlan ? `+${selectedPlan.durationDays} days` : 'Select plan'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="renew-plan" className="block text-xs font-semibold">
              Membership Plan
            </label>
            <select
              id="renew-plan"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            >
              {selectablePlans.length === 0 && (
                <option value="">No plans available</option>
              )}
              {selectablePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} · {plan.durationDays}d · {formatCurrency(plan.price, plan.currency)}
                </option>
              ))}
            </select>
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
            <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800 text-sm">
              <span className="text-zinc-600 dark:text-zinc-400">Amount Due</span>
              <span className="font-mono font-bold text-lg tabular-nums">
                {formatCurrency(selectedPlan.price, selectedPlan.currency || currency)}
              </span>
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
              disabled={submitting || !selectedPlan}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Confirm Renewal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
