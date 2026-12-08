import { useEffect, useState } from 'react';
import { Printer, ReceiptText, X } from 'lucide-react';
import type { Payment, Tenant } from '../../types/schema';
import { normalizePaymentMethodLabel } from '../../utils/billing';
import { computeGstTaxSplit } from '../../utils/gstReports';
import { extractTimestampDate } from '../../utils/gymOperations';
import { formatCurrency } from '../../utils/tenant';

interface PrintableInvoiceModalProps {
  payment: Payment | null;
  tenant: Tenant | null;
  onClose: () => void;
}

export function PrintableInvoiceModal({
  payment,
  tenant,
  onClose,
}: PrintableInvoiceModalProps) {
  const [thermalMode, setThermalMode] = useState(
    () => tenant?.receiptPrintFormat === 'thermal_80mm',
  );

  useEffect(() => {
    setThermalMode(tenant?.receiptPrintFormat === 'thermal_80mm');
  }, [tenant?.receiptPrintFormat, payment?.id]);

  if (!payment) return null;

  const currency = payment.currency || tenant?.currency || 'INR';
  const taxLabel = payment.taxLabel?.trim() || tenant?.taxLabel?.trim() || 'GST';
  const taxNumber =
    payment.taxNumber !== undefined ? payment.taxNumber : (tenant?.taxNumber ?? null);
  const taxRate =
    typeof payment.taxRate === 'number'
      ? payment.taxRate
      : typeof tenant?.taxRate === 'number'
        ? tenant.taxRate
        : 0;

  const computedGst = computeGstTaxSplit({
    amount: payment.amount,
    taxRate,
    clubStateCode: tenant?.stateCode,
    taxSplitMode: tenant?.taxSplitMode,
  });
  const hasSnapshottedTax =
    typeof payment.cgstAmount === 'number' ||
    typeof payment.sgstAmount === 'number' ||
    typeof payment.igstAmount === 'number';
  const gstSplit = hasSnapshottedTax
    ? {
        ...computedGst,
        cgst: payment.cgstAmount ?? 0,
        sgst: payment.sgstAmount ?? 0,
        igst: payment.igstAmount ?? 0,
        taxAmount:
          (payment.cgstAmount ?? 0) + (payment.sgstAmount ?? 0) + (payment.igstAmount ?? 0),
        subtotal: Math.max(
          0,
          Math.round(
            (payment.amount -
              ((payment.cgstAmount ?? 0) + (payment.sgstAmount ?? 0) + (payment.igstAmount ?? 0))) *
              100,
          ) / 100,
        ),
        supplyType: (payment.igstAmount ?? 0) > 0 ? ('inter_state' as const) : ('intra_state' as const),
      }
    : computedGst;

  const paidDate =
    extractTimestampDate(payment.paidAt) ?? extractTimestampDate(payment.createdAt);
  const formattedDate = paidDate
    ? paidDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Today';

  const invoiceNo = payment.invoiceNo || `INV-${payment.id.slice(0, 8).toUpperCase()}`;
  const methodLabel = normalizePaymentMethodLabel(payment.method);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div
          data-no-print
          className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0"
        >
          <h3 id="receipt-modal-title" className="text-base font-bold">
            Tax Invoice / Receipt
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setThermalMode((prev) => !prev)}
              className={[
                'h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer',
                thermalMode
                  ? 'border-[#82cb15] bg-[#82cb15]/15 text-[#4d7c0f] dark:text-[#82cb15]'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300',
              ].join(' ')}
            >
              <ReceiptText className="h-3.5 w-3.5" />
              {thermalMode ? '80mm Thermal' : 'A4 Invoice'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto bg-zinc-50 dark:bg-zinc-950/50 flex justify-center">
          <article
            id="printable-receipt"
            className={[
              'rounded-xl border border-zinc-200 bg-white text-zinc-950 shadow-xs transition-all',
              thermalMode
                ? 'w-[300px] p-4 space-y-4 font-mono text-xs'
                : 'w-full p-6 sm:p-8 space-y-6',
            ].join(' ')}
          >
            {/* Brand Header */}
            <header
              className={[
                'flex justify-between gap-4 border-b border-zinc-200 pb-4',
                thermalMode ? 'flex-col text-center' : 'flex-col sm:flex-row sm:items-start',
              ].join(' ')}
            >
              <div className="space-y-1">
                <p className={thermalMode ? 'text-base font-bold' : 'text-lg font-bold tracking-tight'}>
                  {tenant?.name || 'Fixia GMS'}
                </p>
                {(tenant?.address || tenant?.city) && (
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {[
                      tenant?.address,
                      tenant?.city &&
                      !tenant?.address?.toLowerCase().includes(tenant.city.toLowerCase())
                        ? tenant.city
                        : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {tenant?.phone && (
                  <p className="text-xs text-zinc-600 font-mono tabular-nums">
                    Ph: {tenant.phone}
                  </p>
                )}
                {taxNumber && (
                  <p
                    data-testid="receipt-tax-number"
                    className="text-xs font-mono font-semibold text-zinc-800 pt-0.5"
                  >
                    {taxLabel}IN: {taxNumber}
                  </p>
                )}
              </div>

              <div className={thermalMode ? 'space-y-0.5' : 'sm:text-right space-y-1 shrink-0'}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  {gstSplit.taxRate > 0 ? `${taxLabel} Invoice` : 'Payment Receipt'}
                </p>
                <p
                  data-testid="receipt-invoice-no"
                  className="font-mono text-sm font-bold tabular-nums"
                >
                  {invoiceNo}
                </p>
                <p className="text-xs text-zinc-600 font-mono tabular-nums">
                  Date: {formattedDate}
                </p>
              </div>
            </header>

            {/* Billed To & Payment Meta */}
            <section className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-zinc-500">Billed To</p>
                <p className="font-semibold text-sm text-zinc-950 mt-0.5">
                  {payment.memberName}
                </p>
              </div>
              <div className="text-right">
                <p className="text-zinc-500">Payment Mode</p>
                <p className="font-semibold text-sm text-zinc-950 mt-0.5">
                  {methodLabel} · Paid
                </p>
              </div>
            </section>

            {/* Line Item */}
            <section className="border-t border-b border-zinc-200 py-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <span>Description</span>
                <span>Taxable</span>
              </div>
              <div className="flex items-baseline justify-between gap-4 text-sm pt-1">
                <span className="font-medium text-zinc-900">
                  {payment.planName || 'Gym Membership Fee'}
                </span>
                <span className="font-mono font-semibold tabular-nums shrink-0">
                  {formatCurrency(gstSplit.subtotal, currency)}
                </span>
              </div>
            </section>

            {/* Totals Breakdown with CGST / SGST */}
            <section className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-zinc-600">
                <span>Taxable Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(gstSplit.subtotal, currency)}
                </span>
              </div>

              {gstSplit.taxRate > 0 && gstSplit.supplyType === 'intra_state' ? (
                <>
                  <div className="flex items-center justify-between text-zinc-600">
                    <span>CGST ({(gstSplit.taxRate / 2).toFixed(1)}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(gstSplit.cgst, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-zinc-600">
                    <span>SGST ({(gstSplit.taxRate / 2).toFixed(1)}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(gstSplit.sgst, currency)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between text-zinc-600">
                  <span>
                    {taxLabel} ({gstSplit.taxRate}%)
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(gstSplit.taxAmount, currency)}
                  </span>
                </div>
              )}

              <div className="pt-2.5 border-t border-zinc-200 flex items-center justify-between text-sm font-bold text-zinc-950">
                <span>Grand Total</span>
                <span
                  data-testid="receipt-grand-total"
                  className="font-mono text-base tabular-nums"
                >
                  {formatCurrency(gstSplit.total, currency)}
                </span>
              </div>
            </section>

            <footer className="pt-4 border-t border-dashed border-zinc-200 text-center text-[11px] text-zinc-500">
              Thank you for training with {tenant?.name || 'us'}. Computer-generated receipt.
            </footer>
          </article>
        </div>

        <div
          data-no-print
          className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2.5 shrink-0"
        >
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
