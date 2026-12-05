import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Save, X } from 'lucide-react';
import type { Member, Plan } from '../../types/schema';
import type { UpdateMemberInput } from '../../pages/owner/OwnerLayout';

interface EditMemberModalProps {
  open: boolean;
  member: Member | null;
  plans: Plan[];
  onClose: () => void;
  onSave: (input: UpdateMemberInput) => Promise<void>;
}

export function EditMemberModal({
  open,
  member,
  plans,
  onClose,
  onSave,
}: EditMemberModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !member) return;
    setName(member.name || '');
    setPhone(member.phone || '');
    setEmail(member.email || '');
    setPlanId(member.planId || '');
    setStartDate(member.startDate || '');
    setExpiryDate(member.expiryDate || '');
    setError(null);
  }, [open, member]);

  if (!open || !member) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Member name is required.');
      return;
    }
    if (!expiryDate.trim()) {
      setError('Expiry date is required.');
      return;
    }

    const selectedPlan = plans.find((p) => p.id === planId) ?? null;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        memberId: member.id,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        planId: selectedPlan?.id ?? (planId || null),
        planName: selectedPlan?.name ?? (member.planName || 'Membership'),
        startDate: startDate.trim() || member.startDate || expiryDate,
        expiryDate: expiryDate.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-member-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <h3 id="edit-member-modal-title" className="text-base font-bold">
            Edit Member Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit member modal"
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="edit-member-name" className="block text-xs font-semibold">
              Full Name
            </label>
            <input
              id="edit-member-name"
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="edit-member-phone" className="block text-xs font-semibold">
                Phone Number
              </label>
              <input
                id="edit-member-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-member-email" className="block text-xs font-semibold">
                Email Address
              </label>
              <input
                id="edit-member-email"
                type="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@email.com"
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="edit-member-plan" className="block text-xs font-semibold">
              Assigned Plan
            </label>
            <select
              id="edit-member-plan"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">Custom / Keep Current Plan</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.durationDays} days)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="edit-member-start" className="block text-xs font-semibold">
                Start Date
              </label>
              <input
                id="edit-member-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-member-expiry" className="block text-xs font-semibold">
                Expiry Date
              </label>
              <input
                id="edit-member-expiry"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
