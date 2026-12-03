import { useMemo, useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  Search,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { PrintableInvoiceModal } from '../../components/owner/PrintableInvoiceModal';
import type { ModalPaymentMethod } from '../../components/owner/RenewMembershipModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Payment } from '../../types/schema';
import {
  normalizePaymentMethodLabel,
  summarizePayments,
} from '../../utils/billing';
import {
  extractTimestampDate,
  formatLocalDateIso,
} from '../../utils/gymOperations';
import { formatCurrency } from '../../utils/tenant';

type MethodFilter = 'All' | ModalPaymentMethod;
const METHOD_FILTERS: MethodFilter[] = ['All', 'UPI', 'Cash', 'Card'];
const MANUAL_METHODS: ModalPaymentMethod[] = ['UPI', 'Cash', 'Card'];

export function PaymentsPage() {
  const { tenant } = useAuth();
  const { payments, members, plans, loading, recordManualPayment, reviewMemberUpiPayment } =
    useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';

  const [methodFilter, setMethodFilter] = useState<MethodFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Record Manual Payment modal state
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [memberName, setMemberName] = useState('');
  const [planName, setPlanName] = useState('');
  const [planId, setPlanId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ModalPaymentMethod>('UPI');
  const [paidDate, setPaidDate] = useState(() => formatLocalDateIso());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const sortedPayments = useMemo(() => {
    return [...payments].sort((a, b) => {
      const msA =
        (extractTimestampDate(a.paidAt) ?? extractTimestampDate(a.createdAt))?.getTime() ?? 0;
      const msB =
        (extractTimestampDate(b.paidAt) ?? extractTimestampDate(b.createdAt))?.getTime() ?? 0;
      return msB - msA;
    });
  }, [payments]);

  const summary = useMemo(() => summarizePayments(payments), [payments]);

  const pendingUpiApprovals = useMemo(
    () => sortedPayments.filter((p) => p.status === 'pending_verification'),
    [sortedPayments],
  );

  const handleReviewUpi = async (paymentId: string, decision: 'approve' | 'reject') => {
    setReviewError(null);
    setReviewingId(paymentId);
    try {
      await reviewMemberUpiPayment(paymentId, decision);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to review payment.');
    } finally {
      setReviewingId(null);
    }
  };

  const filteredPayments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortedPayments.filter((payment) => {
      if (
        methodFilter !== 'All' &&
        normalizePaymentMethodLabel(payment.method) !== methodFilter
      ) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        payment.memberName,
        payment.invoiceNo ?? '',
        payment.planName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [sortedPayments, methodFilter, searchQuery]);

  const openManualModal = () => {
    const firstMember = members[0];
    const firstPlan = plans[0];
    setSelectedMemberId(firstMember?.id ?? 'walk-in');
    setMemberName(firstMember?.name ?? '');
    setPlanId(firstPlan?.id ?? '');
    setPlanName(firstPlan?.name ?? 'Personal Training / Walk-In');
    setAmount(firstPlan ? String(firstPlan.price) : '');
    setMethod('UPI');
    setPaidDate(formatLocalDateIso());
    setFormError(null);
    setManualOpen(true);
  };

  const handleMemberSelect = (nextMemberId: string) => {
    setSelectedMemberId(nextMemberId);
    if (nextMemberId === 'walk-in') {
      setMemberName('');
      return;
    }
    const found = members.find((m) => m.id === nextMemberId);
    if (found) {
      setMemberName(found.name);
    }
  };

  const handlePlanPreset = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    if (!nextPlanId) return;
    const found = plans.find((p) => p.id === nextPlanId);
    if (found) {
      setPlanName(found.name);
      setAmount(String(found.price));
    }
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!memberName.trim()) {
      setFormError('Member or payer name is required.');
      return;
    }
    if (!planName.trim()) {
      setFormError('Enter a plan or payment description.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setFormError('Enter a valid non-negative amount.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const created = await recordManualPayment({
        memberId: selectedMemberId || 'walk-in',
        memberName: memberName.trim(),
        planId: planId || null,
        planName: planName.trim(),
        amount: numericAmount,
        method,
        paidAt: paidDate ? `${paidDate}T12:00:00.000Z` : undefined,
      });
      setManualOpen(false);
      setReceiptPayment(created);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to log payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-lime-400">
            {tenant?.taxNumber
              ? `${tenant.taxLabel || 'GST'}IN ${tenant.taxNumber} · ${tenant.taxRate ?? 0}%`
              : `${tenant?.taxLabel || 'GST'} Receipts Ready`}
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5">Payments Ledger</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Track member fee collections, log walk-in add-ons, and print GST/tax receipts.
          </p>
        </div>

        <button
          type="button"
          onClick={openManualModal}
          className="h-10 px-4 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Record Manual Payment
        </button>
      </div>

      {reviewError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {reviewError}
        </div>
      )}

      {pendingUpiApprovals.length > 0 && (
        <section className="rounded-2xl border-2 border-[#82cb15]/50 bg-[#82cb15]/5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-5 w-5 text-[#65a30d] dark:text-[#82cb15]" />
              <div>
                <h3 className="text-base font-bold">
                  Pending Member UPI Approvals ({pendingUpiApprovals.length})
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Match each 12-digit UTR in your bank/UPI app, then click Approve to activate their membership.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {pendingUpiApprovals.map((pay) => (
              <div
                key={pay.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-sm">
                    {pay.memberName} ·{' '}
                    <span className="text-[#65a30d] dark:text-[#82cb15]">
                      {pay.planName || 'Membership Renewal'}
                    </span>
                  </p>
                  <p className="text-xs font-mono text-zinc-500">
                    UTR: <strong className="text-zinc-900 dark:text-zinc-100">{pay.gatewayPaymentId || '—'}</strong> ·{' '}
                    Amount: <strong>{formatCurrency(pay.amount, pay.currency || currency)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={reviewingId === pay.id}
                    onClick={() => void handleReviewUpi(pay.id, 'approve')}
                    className="h-9 px-3.5 rounded-lg bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {reviewingId === pay.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Approve &amp; Activate
                  </button>
                  <button
                    type="button"
                    disabled={reviewingId === pay.id}
                    onClick={() => void handleReviewUpi(pay.id, 'reject')}
                    className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3 Top Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Total Revenue (This Month)</span>
            <IndianRupee
              className="h-4 w-4 text-emerald-600 dark:text-lime-400"
              aria-hidden="true"
            />
          </div>
          <p
            data-testid="payments-monthly-revenue"
            className="mt-4 text-3xl font-bold font-mono tabular-nums"
          >
            {loading ? '—' : formatCurrency(summary.monthlyRevenue, currency)}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Settled collections for current month
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Total Transactions</span>
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          </div>
          <p
            data-testid="payments-total-count"
            className="mt-4 text-3xl font-bold font-mono tabular-nums"
          >
            {loading ? '—' : summary.totalTransactions}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            Paid receipts recorded in ledger
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span className="text-sm font-medium">Payment Mode Split</span>
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="mt-3.5 space-y-1.5 text-xs">
            {MANUAL_METHODS.map((mode) => (
              <div key={mode} className="flex items-center justify-between gap-2">
                <span className="text-zinc-600 dark:text-zinc-400">
                  {mode} ({summary.modeCounts[mode]})
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrency(summary.modeTotals[mode], currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="payment-search" className="sr-only">
            Search by member name or invoice number
          </label>
          <input
            id="payment-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search member name or invoice no..."
            className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div
          role="group"
          aria-label="Filter payments by payment method"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 self-start"
        >
          {METHOD_FILTERS.map((filter) => {
            const active = methodFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setMethodFilter(filter)}
                className={[
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-emerald-600 text-white dark:bg-lime-400 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                ].join(' ')}
              >
                {filter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ledger Table */}
      {loading ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500">
          Loading payments ledger...
        </div>
      ) : payments.length === 0 ? (
        <EmptyStateCard
          icon={CreditCard}
          title="No payments logged yet"
          description="Initial invoices from new member signups, renewals, and manual walk-in payments appear here automatically."
          actionLabel="Record Manual Payment"
          onAction={openManualModal}
        />
      ) : filteredPayments.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
          <p className="text-sm font-semibold">No transactions match this filter</p>
          <button
            type="button"
            onClick={() => {
              setMethodFilter('All');
              setSearchQuery('');
            }}
            className="mt-2 h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="py-3.5 px-5">Invoice No</th>
                  <th className="py-3.5 px-4">Member</th>
                  <th className="py-3.5 px-4">Plan / Item</th>
                  <th className="py-3.5 px-4">Method</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                {filteredPayments.map((payment) => {
                  const dt =
                    extractTimestampDate(payment.paidAt) ??
                    extractTimestampDate(payment.createdAt);
                  return (
                    <tr
                      key={payment.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                        {payment.invoiceNo || `INV-${payment.id.slice(0, 6).toUpperCase()}`}
                      </td>
                      <td className="py-3.5 px-4 font-semibold">{payment.memberName}</td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600 dark:text-zinc-400">
                        {payment.planName || 'Membership Payment'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">
                        {normalizePaymentMethodLabel(payment.method)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {dt ? dt.toLocaleDateString('en-IN') : 'Today'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-lime-400">
                        {formatCurrency(payment.amount, payment.currency || currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(payment)}
                          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 dark:hover:border-lime-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Manual Payment Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-payment-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <h3 id="manual-payment-title" className="text-base font-bold">
                Record Manual Payment
              </h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close manual payment modal"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="manual-member-select" className="block text-xs font-semibold">
                    Select Member
                  </label>
                  <select
                    id="manual-member-select"
                    value={selectedMemberId}
                    onChange={(e) => handleMemberSelect(e.target.value)}
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="walk-in">Walk-in / Custom Payer</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="manual-member-name" className="block text-xs font-semibold">
                    Payer / Member Name
                  </label>
                  <input
                    id="manual-member-name"
                    type="text"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                    maxLength={120}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="manual-plan-preset" className="block text-xs font-semibold">
                    Plan Preset (Optional)
                  </label>
                  <select
                    id="manual-plan-preset"
                    value={planId}
                    onChange={(e) => handlePlanPreset(e.target.value)}
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Custom item / PT add-on</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {formatCurrency(p.price, p.currency || currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="manual-plan-name" className="block text-xs font-semibold">
                    Item / Plan Label
                  </label>
                  <input
                    id="manual-plan-name"
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="Personal Training Pack"
                    maxLength={100}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="manual-amount" className="block text-xs font-semibold">
                    Amount ({currency})
                  </label>
                  <input
                    id="manual-amount"
                    type="number"
                    min={0}
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="manual-paid-date" className="block text-xs font-semibold">
                    Payment Date
                  </label>
                  <input
                    id="manual-paid-date"
                    type="date"
                    value={paidDate}
                    onChange={(e) => setPaidDate(e.target.value)}
                    required
                    className="w-full h-11 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold">Payment Method</span>
                <div className="grid grid-cols-3 gap-2">
                  {MANUAL_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={[
                        'h-10 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        method === m
                          ? 'border-emerald-600 bg-emerald-600 text-white dark:border-lime-400 dark:bg-lime-400 dark:text-zinc-950'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800',
                      ].join(' ')}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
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
                  Save &amp; View Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintableInvoiceModal
        payment={receiptPayment}
        tenant={tenant}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
