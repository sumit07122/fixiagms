import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PrintableInvoiceModal } from '../../components/owner/PrintableInvoiceModal';
import type { ModalPaymentMethod } from '../../components/owner/RenewMembershipModal';
import type { OwnerOutletContext } from './OwnerLayout';
import type { Payment } from '../../types/schema';
import {
  ActionButton,
  Dialog,
  EmptyState,
  FilterBar,
  FormField,
  GlassCard,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SearchField,
  SolidPanel,
  StatusBadge,
} from '../../components/ui/LiquidGlass';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { useToast } from '../../components/ui/ToastProvider';
import {
  normalizePaymentMethodLabel,
  summarizePayments,
} from '../../utils/billing';
import { computeGstTaxSplit, generateGstr1Csv } from '../../utils/gstReports';
import {
  extractTimestampDate,
  formatLocalDateIso,
} from '../../utils/gymOperations';
import { formatCurrency, resolveRolePermissions } from '../../utils/tenant';

type MethodFilter = 'All' | ModalPaymentMethod;
const MANUAL_METHODS: ModalPaymentMethod[] = ['UPI', 'Cash', 'Card'];
const UTR_REJECT_PRESETS = [
  'UTR not found in bank statement',
  'Amount mismatch against plan fee',
  'Duplicate or invalid UTR reference',
];
const INPUT_CLASS =
  'w-full h-10 rounded-xl bg-white dark:bg-[#0A0C10] border border-black/10 dark:border-white/10 px-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5] focus:outline-none focus:border-[#82CB15] transition-colors';

export function PaymentsPage() {
  const { tenant, role, realRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const {
    payments,
    members,
    plans,
    loading,
    rolePermissions: contextPermissions,
    recordManualPayment,
    reviewMemberUpiPayment,
  } = useOutletContext<OwnerOutletContext>();
  const currency = tenant?.currency ?? 'INR';
  const effectiveActorRole = role ?? realRole ?? 'owner';
  const rolePermissions = contextPermissions ?? resolveRolePermissions(tenant);
  const canApproveUpi =
    effectiveActorRole === 'owner' ||
    effectiveActorRole === 'super_admin' ||
    (effectiveActorRole === 'manager'
      ? rolePermissions.manager.canApprovePayments
      : effectiveActorRole === 'receptionist'
        ? rolePermissions.receptionist.canApproveMemberUpi
        : false);
  const canExportGstr =
    effectiveActorRole === 'owner' ||
    effectiveActorRole === 'super_admin' ||
    (effectiveActorRole === 'manager' ? rolePermissions.manager.canExportData : false);

  const [methodFilter, setMethodFilter] = useState<MethodFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null);
  const [rejectReason, setRejectReason] = useState(UTR_REJECT_PRESETS[0]);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [memberName, setMemberName] = useState('');
  const [planName, setPlanName] = useState('');
  const [planId, setPlanId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ModalPaymentMethod>('UPI');
  const [manualUtr, setManualUtr] = useState('');
  const [paidDate, setPaidDate] = useState(() => formatLocalDateIso());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openManualModal = () => {
    const firstMember = members[0];
    const firstPlan = plans[0];
    setSelectedMemberId(firstMember?.id ?? 'walk-in');
    setMemberName(firstMember?.name ?? '');
    setPlanId(firstPlan?.id ?? '');
    setPlanName(firstPlan?.name ?? 'Personal Training / Walk-In');
    setAmount(firstPlan ? String(firstPlan.price) : '');
    setMethod('UPI');
    setManualUtr('');
    setPaidDate(formatLocalDateIso());
    setFormError(null);
    setManualOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      openManualModal();
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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

  const gstSummary = useMemo(
    () =>
      computeGstTaxSplit({
        amount: summary.monthlyRevenue,
        taxRate: tenant?.taxRate ?? 0,
        clubStateCode: tenant?.stateCode,
        taxSplitMode: tenant?.taxSplitMode,
      }),
    [summary.monthlyRevenue, tenant?.taxRate, tenant?.stateCode, tenant?.taxSplitMode],
  );

  const pendingUpiApprovals = useMemo(
    () => sortedPayments.filter((p) => p.status === 'pending_verification'),
    [sortedPayments],
  );

  const handleExportGstr1 = () => {
    const csv = generateGstr1Csv(sortedPayments, tenant);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gstr1-${tenant?.slug || 'fixia-club'}-${formatLocalDateIso()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Exported GSTR-1 invoice ledger CSV.');
  };

  const handleReviewUpi = async (
    paymentId: string,
    decision: 'approve' | 'reject',
    rejectionReason?: string,
  ) => {
    setReviewingId(paymentId);
    try {
      await reviewMemberUpiPayment(paymentId, decision, rejectionReason);
      toast.success(
        decision === 'approve'
          ? 'UPI payment approved & membership extended.'
          : 'UPI submission rejected.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to review payment.');
    } finally {
      setReviewingId(null);
    }
  };

  const handleConfirmReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const cleanReason = rejectReason.trim();
    if (cleanReason.length < 3) {
      toast.error('Please enter a short reason for rejecting this UTR.');
      return;
    }
    setRejectSubmitting(true);
    try {
      await handleReviewUpi(rejectTarget.id, 'reject', cleanReason);
      setRejectTarget(null);
    } finally {
      setRejectSubmitting(false);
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
        payment.gatewayPaymentId ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [sortedPayments, methodFilter, searchQuery]);

  const handleMemberSelect = (nextMemberId: string) => {
    setSelectedMemberId(nextMemberId);
    if (nextMemberId === 'walk-in') {
      setMemberName('');
      return;
    }
    const found = members.find((m) => m.id === nextMemberId);
    if (found) setMemberName(found.name);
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

    const cleanedUtr = method === 'UPI' ? manualUtr.trim() : '';
    if (cleanedUtr && !/^\d{12}$/.test(cleanedUtr)) {
      setFormError('Optional UPI UTR reference must be an exact 12-digit number.');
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
        utrReference: cleanedUtr || null,
        paidAt: paidDate ? `${paidDate}T12:00:00.000Z` : undefined,
      });
      setManualOpen(false);
      setReceiptPayment(created);
      toast.success(`Logged payment of ${formatCurrency(numericAmount, currency)}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to log payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<Payment>[] = [
    {
      key: 'invoice',
      header: 'Invoice No',
      sortBy: (p) => p.invoiceNo || p.id,
      render: (p) => (
        <span className="font-mono text-xs font-semibold tabular-nums">
          {p.invoiceNo || `INV-${p.id.slice(0, 6).toUpperCase()}`}
        </span>
      ),
    },
    {
      key: 'member',
      header: 'Member',
      sortBy: (p) => p.memberName,
      render: (p) => (
        <div className="min-w-0">
          <p className="font-bold truncate">{p.memberName}</p>
          <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
            {p.planName || 'Membership Payment'}
          </p>
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Mode / UTR',
      sortBy: (p) => normalizePaymentMethodLabel(p.method),
      render: (p) => (
        <div className="space-y-0.5">
          <StatusBadge label={normalizePaymentMethodLabel(p.method)} tone="neutral" />
          {p.gatewayPaymentId && (
            <p className="font-mono text-[10px] text-[#525E56] dark:text-[#9AA39C]">
              UTR {p.gatewayPaymentId}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Audit',
      sortBy: (p) => p.status,
      render: (p) => {
        const verifiedDt = extractTimestampDate(p.verifiedAt);
        return (
          <div className="space-y-1">
            <StatusBadge
              label={p.status === 'paid' ? 'Paid' : p.status.replace('_', ' ')}
              tone={
                p.status === 'paid'
                  ? 'green'
                  : p.status === 'pending_verification'
                    ? 'amber'
                    : 'rose'
              }
              dot
            />
            {p.rejectionReason && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 max-w-[220px] truncate" title={p.rejectionReason}>
                Reason: {p.rejectionReason}
              </p>
            )}
            {(p.verifiedByEmail || p.verifiedByName) && (
              <p className="text-[10px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                {p.status === 'rejected' ? 'Rejected' : 'Verified'} by{' '}
                {p.verifiedByEmail || p.verifiedByName}
                {verifiedDt ? ` · ${verifiedDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'date',
      header: 'Date',
      hideOnTablet: true,
      sortBy: (p) =>
        (extractTimestampDate(p.paidAt) ?? extractTimestampDate(p.createdAt))?.getTime() ?? 0,
      render: (p) => {
        const dt = extractTimestampDate(p.paidAt) ?? extractTimestampDate(p.createdAt);
        return (
          <span className="font-mono text-xs tabular-nums text-[#525E56] dark:text-[#9AA39C]">
            {dt ? dt.toLocaleDateString('en-IN') : 'Today'}
          </span>
        );
      },
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortBy: (p) => Number(p.amount) || 0,
      render: (p) => (
        <span className="font-mono font-bold tabular-nums text-[#4D7C0F] dark:text-[#82CB15]">
          {formatCurrency(p.amount, p.currency || currency)}
        </span>
      ),
    },
    {
      key: 'receipt',
      header: 'Receipt',
      align: 'right',
      render: (p) => (
        <ActionButton
          variant="secondary"
          size="sm"
          icon={Receipt}
          onClick={() => setReceiptPayment(p)}
        >
          Receipt
        </ActionButton>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Payments & GST Ledger" subtitle="Loading transactions..." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          tenant?.taxNumber
            ? `${tenant.taxLabel || 'GST'}IN ${tenant.taxNumber} · ${tenant.taxRate ?? 0}%`
            : `${tenant?.taxLabel || 'GST'} Receipts Ready`
        }
        title="Payments & GST Ledger"
        subtitle="Verify direct UPI UTRs, record counter collections, export GSTR-1 CSV, and print receipts."
        actions={
          <>
            {canExportGstr && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={handleExportGstr1}
              >
                Export GSTR-1 CSV
              </ActionButton>
            )}
            <ActionButton
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={openManualModal}
            >
              Record Payment
            </ActionButton>
          </>
        }
      />

      {/* Pending UPI Verification Queue */}
      {pendingUpiApprovals.length > 0 && (
        <GlassCard className="p-5 border-[#82CB15]/45 space-y-4">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[#82CB15]" />
            <div>
              <h3 className="font-display text-base font-bold">
                Pending Member UPI Approvals ({pendingUpiApprovals.length})
              </h3>
              <p className="text-xs text-[#525E56] dark:text-[#9AA39C]">
                Approving locks the 12-digit UTR permanently and extends the member&apos;s pass.
              </p>
            </div>
          </div>

          <div
            role="note"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Verify this UTR in your bank app before approving</span>
          </div>

          <div className="space-y-2.5">
            {pendingUpiApprovals.map((pay) => (
              <SolidPanel
                key={pay.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-sm truncate">
                    {pay.memberName} ·{' '}
                    <span className="text-[#4D7C0F] dark:text-[#82CB15]">
                      {pay.planName || 'Membership Renewal'}
                    </span>
                  </p>
                  <p className="text-xs font-mono text-[#525E56] dark:text-[#9AA39C]">
                    UTR: <strong className="text-[#0A0C10] dark:text-[#F5F7F5]">{pay.gatewayPaymentId || '—'}</strong> ·{' '}
                    <strong>{formatCurrency(pay.amount, pay.currency || currency)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canApproveUpi ? (
                    <>
                      <ActionButton
                        variant="primary"
                        size="sm"
                        icon={reviewingId === pay.id ? Loader2 : CheckCircle2}
                        disabled={reviewingId === pay.id}
                        onClick={() => void handleReviewUpi(pay.id, 'approve')}
                      >
                        Approve &amp; Activate
                      </ActionButton>
                      <ActionButton
                        variant="danger"
                        size="sm"
                        icon={XCircle}
                        disabled={reviewingId === pay.id}
                        onClick={() => {
                          setRejectTarget(pay);
                          setRejectReason(UTR_REJECT_PRESETS[0]);
                        }}
                      >
                        Reject
                      </ActionButton>
                    </>
                  ) : (
                    <StatusBadge label="Owner / Manager approval required" tone="amber" />
                  )}
                </div>
              </SolidPanel>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricCard
          label="Revenue (This Month)"
          value={formatCurrency(summary.monthlyRevenue, currency)}
          hint={
            gstSummary.taxRate > 0
              ? `CGST ${formatCurrency(gstSummary.cgst, currency)} + SGST ${formatCurrency(gstSummary.sgst, currency)}`
              : 'Settled monthly collections'
          }
          icon={IndianRupee}
          accent
        />
        <MetricCard
          label="Total Transactions"
          value={summary.totalTransactions}
          hint="Paid receipts in ledger"
          icon={CreditCard}
        />
        <GlassCard className="p-4 sm:p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between text-xs text-[#525E56] dark:text-[#9AA39C]">
            <span className="font-medium">Payment Mode Split</span>
            <Wallet className="h-4 w-4 text-[#82CB15]" />
          </div>
          <div className="space-y-1.5 text-xs">
            {MANUAL_METHODS.map((mode) => (
              <div key={mode} className="flex items-center justify-between gap-2">
                <span className="text-[#525E56] dark:text-[#9AA39C]">
                  {mode} ({summary.modeCounts[mode]})
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {formatCurrency(summary.modeTotals[mode], currency)}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Filter & Search Bar */}
      <GlassCard className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterBar<MethodFilter>
          ariaLabel="Filter by payment method"
          value={methodFilter}
          onChange={setMethodFilter}
          options={[
            { id: 'All', label: 'All', count: sortedPayments.length },
            { id: 'UPI', label: 'UPI', count: summary.modeCounts.UPI },
            { id: 'Cash', label: 'Cash', count: summary.modeCounts.Cash },
            { id: 'Card', label: 'Card', count: summary.modeCounts.Card },
          ]}
        />
        <SearchField
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search member, invoice, or UTR..."
          ariaLabel="Search payments"
          className="w-full lg:w-72"
        />
      </GlassCard>

      {/* Ledger DataTable */}
      <DataTable
        rows={filteredPayments}
        columns={columns}
        pageSize={12}
        onExportCsv={canExportGstr ? handleExportGstr1 : undefined}
        exportLabel="GSTR-1 CSV"
        emptyState={
          <EmptyState
            icon={CreditCard}
            title={searchQuery ? 'No matching transactions' : 'No payments logged yet'}
            description="Initial invoices from new member enrollments, renewals, and manual payments appear here."
            action={
              !searchQuery ? (
                <ActionButton variant="primary" size="sm" icon={Plus} onClick={openManualModal}>
                  Record First Payment
                </ActionButton>
              ) : undefined
            }
          />
        }
        renderMobileCard={(p) => {
          const dt = extractTimestampDate(p.paidAt) ?? extractTimestampDate(p.createdAt);
          return (
            <SolidPanel className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{p.memberName}</p>
                  <p className="text-xs text-[#525E56] dark:text-[#9AA39C] truncate">
                    {p.planName || 'Membership'} · {normalizePaymentMethodLabel(p.method)}
                    {p.gatewayPaymentId ? ` · UTR ${p.gatewayPaymentId}` : ''}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#4D7C0F] dark:text-[#82CB15] shrink-0">
                  {formatCurrency(p.amount, p.currency || currency)}
                </span>
              </div>
              {p.rejectionReason && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Rejected: {p.rejectionReason}
                </p>
              )}
              {(p.verifiedByEmail || p.verifiedByName) && (
                <p className="text-[11px] font-mono text-[#525E56] dark:text-[#9AA39C]">
                  {p.status === 'rejected' ? 'Rejected' : 'Verified'} by{' '}
                  {p.verifiedByEmail || p.verifiedByName}
                </p>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-black/6 dark:border-white/6 text-xs">
                <span className="font-mono text-[#525E56] dark:text-[#9AA39C]">
                  {p.invoiceNo || p.id.slice(0, 8)} · {dt ? dt.toLocaleDateString('en-IN') : 'Today'}
                </span>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={Receipt}
                  onClick={() => setReceiptPayment(p)}
                >
                  Receipt
                </ActionButton>
              </div>
            </SolidPanel>
          );
        }}
      />

      {/* Record Manual Payment Dialog */}
      <Dialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Record Manual Payment"
        subtitle="Log counter UPI, Cash, or Card fee and generate an instant GST receipt"
      >
        <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Select Member" htmlFor="manual-member-select">
              <select
                id="manual-member-select"
                value={selectedMemberId}
                onChange={(e) => handleMemberSelect(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="walk-in">Walk-in / Custom Payer</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Payer / Member Name" htmlFor="manual-member-name">
              <input
                id="manual-member-name"
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="e.g. Rohan Sharma"
                maxLength={120}
                required
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Plan Preset (Optional)" htmlFor="manual-plan-preset">
              <select
                id="manual-plan-preset"
                value={planId}
                onChange={(e) => handlePlanPreset(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Custom item / PT add-on</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatCurrency(p.price, p.currency || currency)}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Item / Plan Label" htmlFor="manual-plan-name">
              <input
                id="manual-plan-name"
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Personal Training Pack"
                maxLength={100}
                required
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label={`Amount (${currency})`} htmlFor="manual-amount">
              <input
                id="manual-amount"
                type="number"
                min={0}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="2500"
                required
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>

            <FormField label="Payment Date" htmlFor="manual-paid-date">
              <input
                id="manual-paid-date"
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
                className={`${INPUT_CLASS} font-mono`}
              />
            </FormField>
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
                    'h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer',
                    method === m
                      ? 'border-[#82CB15] bg-[#82CB15] text-[#0A0C10]'
                      : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#151A18] text-[#525E56] dark:text-[#9AA39C]',
                  ].join(' ')}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {method === 'UPI' && (
            <FormField
              label="12-Digit UTR / Reference ID (Optional — prevents duplicate claims)"
              htmlFor="manual-utr-ref"
            >
              <input
                id="manual-utr-ref"
                type="text"
                inputMode="numeric"
                maxLength={12}
                value={manualUtr}
                onChange={(e) => setManualUtr(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 432198765432"
                className={`${INPUT_CLASS} font-mono tracking-wider`}
              />
            </FormField>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton variant="secondary" size="sm" onClick={() => setManualOpen(false)}>
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="primary"
              size="sm"
              icon={submitting ? Loader2 : Plus}
              disabled={submitting}
            >
              Save &amp; View Receipt
            </ActionButton>
          </div>
        </form>
      </Dialog>

      {/* Reject Member UPI Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!rejectSubmitting) setRejectTarget(null);
        }}
        title="Reject UPI Submission"
        subtitle={
          rejectTarget
            ? `${rejectTarget.memberName} · UTR ${rejectTarget.gatewayPaymentId || '—'} · ${formatCurrency(rejectTarget.amount, rejectTarget.currency || currency)}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleConfirmReject(e)} className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {UTR_REJECT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRejectReason(preset)}
                className={[
                  'px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors',
                  rejectReason === preset
                    ? 'border-[#82CB15] bg-[#82CB15]/15 text-[#4D7C0F] dark:text-[#82CB15]'
                    : 'border-black/10 dark:border-white/12 text-[#525E56] dark:text-[#9AA39C]',
                ].join(' ')}
              >
                {preset}
              </button>
            ))}
          </div>

          <FormField label="Rejection Reason (Recorded in Audit Log)" htmlFor="reject-upi-reason">
            <input
              id="reject-upi-reason"
              type="text"
              required
              minLength={3}
              maxLength={240}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this UTR is rejected"
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/8 dark:border-white/10">
            <ActionButton
              variant="secondary"
              size="sm"
              disabled={rejectSubmitting}
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </ActionButton>
            <ActionButton
              type="submit"
              variant="danger"
              size="sm"
              icon={rejectSubmitting ? Loader2 : XCircle}
              disabled={rejectSubmitting}
            >
              Confirm Rejection
            </ActionButton>
          </div>
        </form>
      </Dialog>

      <PrintableInvoiceModal
        payment={receiptPayment}
        tenant={tenant}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
