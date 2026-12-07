import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { CurrencyCode, Plan } from '../../types/schema';
import {
  parseMembersCsv,
  SAMPLE_MEMBERS_CSV,
  type ParsedCsvMemberRow,
} from '../../utils/csvImport';
import { formatCurrency } from '../../utils/tenant';

interface BulkCsvImportModalProps {
  open: boolean;
  plans: Plan[];
  currency: CurrencyCode;
  remainingQuota: number | null;
  onClose: () => void;
  onImport: (rows: ParsedCsvMemberRow[], recordPayments: boolean) => Promise<number>;
}

export function BulkCsvImportModal({
  open,
  plans,
  currency,
  remainingQuota,
  onClose,
  onImport,
}: BulkCsvImportModalProps) {
  const [csvText, setCsvText] = useState(SAMPLE_MEMBERS_CSV);
  const [recordPayments, setRecordPayments] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);

  const parsedResult = useMemo(
    () => parseMembersCsv(csvText, plans, plans.find((p) => p.isActive) ?? plans[0] ?? null),
    [csvText, plans],
  );

  if (!open) return null;

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportedCount(null);
    try {
      const text = await file.text();
      setCsvText(text);
    } catch {
      setError('Unable to read the selected CSV file.');
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_MEMBERS_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fixia-members-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = async () => {
    setError(null);
    if (parsedResult.validRows.length === 0) {
      setError('No valid member rows found to import. Check the CSV format below.');
      return;
    }

    if (remainingQuota !== null && parsedResult.validRows.length > remainingQuota) {
      setError(
        `Starter plan has ${remainingQuota} active member slot(s) remaining, but this CSV has ${parsedResult.validRows.length} rows. Reduce the CSV rows or upgrade to Pro for unlimited imports.`,
      );
      return;
    }

    setImporting(true);
    try {
      const count = await onImport(parsedResult.validRows, recordPayments);
      setImportedCount(count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk CSV import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet
              className="h-5 w-5 text-emerald-600 dark:text-lime-400"
              aria-hidden="true"
            />
            <div>
              <h3 id="csv-import-modal-title" className="text-base font-bold">
                Bulk CSV Member Importer
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Migrate your existing member roster with GPS location check-in support &amp; phone
                auto-link keys.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {importedCount !== null && (
            <div
              role="status"
              data-testid="csv-import-success-banner"
              className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-lime-300"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-semibold">
                  Successfully imported {importedCount} member(s) into your gym directory!
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload .CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadSample}
              className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Sample CSV Template
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="csv-raw-input" className="block text-xs font-semibold">
              CSV Data (Columns: name, phone, email, plan, start_date, expiry_date, amount,
              payment_method)
            </label>
            <textarea
              id="csv-raw-input"
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setImportedCount(null);
              }}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={recordPayments}
              onChange={(e) => setRecordPayments(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              Also generate paid GST/tax invoice records for rows with a positive amount
            </span>
          </label>

          {/* Validation Summary & Preview Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">
                Preview:{' '}
                <span className="text-emerald-700 dark:text-lime-400">
                  {parsedResult.validRows.length} valid row(s)
                </span>
                {parsedResult.invalidRows.length > 0 && (
                  <span className="text-red-600 dark:text-red-400 ml-2">
                    · {parsedResult.invalidRows.length} error(s)
                  </span>
                )}
              </span>
              {remainingQuota !== null && (
                <span className="text-zinc-500 dark:text-zinc-400 font-mono">
                  Starter quota remaining: {remainingQuota}
                </span>
              )}
            </div>

            {parsedResult.invalidRows.length > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                {parsedResult.invalidRows.slice(0, 5).map((row) => (
                  <p key={row.rowNumber}>
                    <span className="font-mono font-bold">Row {row.rowNumber}:</span>{' '}
                    {row.errors.join(', ')}
                  </p>
                ))}
              </div>
            )}

            {parsedResult.validRows.length > 0 && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-500">
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Phone / Email</th>
                      <th className="py-2 px-3">Plan</th>
                      <th className="py-2 px-3">Expiry</th>
                      <th className="py-2 px-3 text-right">Fee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {parsedResult.validRows.slice(0, 15).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="py-2 px-3 font-semibold">{row.name}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-zinc-500">
                          {row.phone || row.email || '—'}
                        </td>
                        <td className="py-2 px-3">{row.planName}</td>
                        <td className="py-2 px-3 font-mono">{row.expiryDate}</td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(row.amountPaid, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={importing || parsedResult.validRows.length === 0}
            onClick={() => void handleConfirmImport()}
            className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {importing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Importing Roster...</span>
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" />
                <span>Import {parsedResult.validRows.length} Member(s)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
