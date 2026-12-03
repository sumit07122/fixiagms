import { useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import type { Plan } from '../../types/schema';
import {
  parseMembersCsv,
  SAMPLE_MEMBERS_CSV,
  type CsvParseResult,
} from '../../utils/csvImport';

interface CsvImportModalProps {
  open: boolean;
  plans: Plan[];
  onClose: () => void;
  onImport: (rows: CsvParseResult['validRows']) => Promise<{ importedCount: number }>;
}

export function CsvImportModal({
  open,
  plans,
  onClose,
  onImport,
}: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<CsvParseResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const defaultPlan = plans.find((p) => p.isActive) ?? plans[0] ?? null;

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(parseMembersCsv(text, plans, defaultPlan));
    setError(null);
  };

  const handleTextChange = (val: string) => {
    setCsvText(val);
    if (val.trim()) {
      setPreview(parseMembersCsv(val, plans, defaultPlan));
    } else {
      setPreview(null);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_MEMBERS_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fixia-gms-members-sample.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.validRows.length === 0) {
      setError('No valid member rows found to import.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await onImport(preview.validRows);
      setCsvText('');
      setPreview(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import CSV rows.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151c] p-6 space-y-5 shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-[#82cb15]/15 text-[#65a30d] dark:text-[#82cb15] flex items-center justify-center">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold">Import Members from Excel / CSV</h3>
              <p className="text-xs text-zinc-500">
                Upload your exported CSV sheet to add active members in bulk.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="h-10 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer">
            <Upload className="h-4 w-4 text-[#82cb15]" />
            Choose CSV File
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-[#65a30d] dark:text-[#82cb15] inline-flex items-center gap-1.5 hover:underline cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample CSV
          </button>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="Or paste CSV lines here (name,phone,email,plan,startDate,expiryDate,paymentMethod)..."
          className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0a0c10] p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#82cb15]"
        />

        {error && (
          <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {preview && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0c10] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#65a30d] dark:text-[#82cb15]">
                {preview.validRows.length} valid members ready to import
              </span>
              {preview.invalidRows.length > 0 && (
                <span className="text-red-500 font-medium">
                  {preview.invalidRows.length} rows skipped (check missing fields)
                </span>
              )}
            </div>
            {preview.validRows.slice(0, 4).map((r) => (
              <div
                key={r.rowNumber}
                className="flex items-center justify-between text-zinc-600 dark:text-zinc-300 border-t border-zinc-200/70 dark:border-zinc-800 pt-1.5"
              >
                <span className="font-medium">{r.name}</span>
                <span className="font-mono">
                  {r.planName} · exp {r.expiryDate}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmImport()}
            disabled={importing || !preview || preview.validRows.length === 0}
            className="h-10 px-5 rounded-xl bg-[#82cb15] hover:bg-[#75b812] text-[#0a0c10] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              `Import ${preview?.validRows.length ?? 0} Members`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
