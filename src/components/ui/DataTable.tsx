import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUpDown, CheckSquare, ChevronLeft, ChevronRight, Download, Square } from 'lucide-react';
import { buildCsvDocument } from '../../utils/dashboardAnalytics';
import { ActionButton, LoadingSkeleton } from './LiquidGlass';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  sortBy?: (row: T) => string | number;
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string | number | null | undefined;
  render?: (row: T) => ReactNode;
  cell?: (row: T) => ReactNode;
  hideOnTablet?: boolean;
}

export function DataTable<T extends { id: string }>({
  rows,
  data,
  columns,
  renderMobileCard,
  getRowId,
  loading = false,
  pageSize = 10,
  selectable = false,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  bulkActions,
  onExportCsv,
  exportFileName,
  exportLabel = 'Export CSV',
  emptyState,
  onRowClick,
}: {
  rows?: T[];
  data?: T[];
  columns: DataTableColumn<T>[];
  renderMobileCard: (row: T, isSelected: boolean, toggleSelect?: () => void) => ReactNode;
  getRowId?: (row: T) => string;
  loading?: boolean;
  pageSize?: number;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: (ids: string[]) => void;
  bulkActions?: ReactNode;
  onExportCsv?: () => void;
  exportFileName?: string;
  exportLabel?: string;
  emptyState: ReactNode;
  onRowClick?: (row: T) => void;
}) {
  const sourceRows = rows ?? data ?? [];
  const resolveId = (row: T) => (getRowId ? getRowId(row) : row.id);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const sortedRows = useMemo(() => {
    if (!sortKey) return sourceRows;
    const col = columns.find((c) => c.key === sortKey);
    const getter = col?.sortBy ?? col?.sortValue;
    if (!getter) return sourceRows;
    return [...sourceRows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [sourceRows, columns, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedRows, safePage, pageSize],
  );

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const handleBuiltInExport = () => {
    if (onExportCsv) {
      onExportCsv();
      return;
    }
    if (!exportFileName) return;
    const exportCols = columns.filter((c) => c.csvValue || c.sortValue || c.sortBy);
    if (exportCols.length === 0) return;
    const headers = exportCols.map((c) => c.header);
    const body = sortedRows.map((row) =>
      exportCols.map((c) => (c.csvValue ? c.csvValue(row) : (c.sortValue ?? c.sortBy)?.(row) ?? '')),
    );
    const csv = buildCsvDocument(headers, body);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canExport = Boolean(onExportCsv || exportFileName);

  if (loading && sourceRows.length === 0) {
    return <LoadingSkeleton rows={4} />;
  }

  if (sourceRows.length === 0) {
    return <>{emptyState}</>;
  }

  const allPageSelected =
    selectable &&
    selectedIds &&
    pageRows.length > 0 &&
    pageRows.every((r) => selectedIds.has(resolveId(r)));

  const selectedCount = selectedIds?.size ?? 0;

  return (
    <div className="space-y-3">
      {(selectedCount > 0 || canExport) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {selectedCount > 0 ? (
            <div className="glass-chrome rounded-xl px-3 py-2 flex flex-wrap items-center gap-2.5 border-[#82CB15]/35">
              <span className="text-xs font-semibold tabular-nums text-[#0A0C10] dark:text-[#F5F7F5]">
                {selectedCount} selected
              </span>
              {bulkActions}
            </div>
          ) : (
            <p className="text-xs text-[#525E56] dark:text-[#9AA39C] tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedRows.length)} of {sortedRows.length}
            </p>
          )}

          {canExport && (
            <ActionButton variant="secondary" size="sm" icon={Download} onClick={handleBuiltInExport}>
              {exportLabel}
            </ActionButton>
          )}
        </div>
      )}

      {/* Desktop & Tablet Crisp Solid Table */}
      <div className="hidden md:block solid-surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.02]">
                {selectable && onToggleSelectAll && (
                  <th className="w-11 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleSelectAll(pageRows.map((r) => resolveId(r)))}
                      aria-label={allPageSelected ? 'Deselect all visible rows' : 'Select all visible rows'}
                      className="text-[#525E56] dark:text-[#9AA39C] hover:text-[#82CB15] cursor-pointer"
                    >
                      {allPageSelected ? (
                        <CheckSquare className="h-4 w-4 text-[#82CB15]" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </th>
                )}
                {columns.map((col) => {
                  const isSortable = Boolean(col.sortBy || col.sortValue || col.sortable);
                  return (
                    <th
                      key={col.key}
                      className={[
                        'px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#525E56] dark:text-[#9AA39C] whitespace-nowrap',
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                        col.hideOnTablet ? 'hidden lg:table-cell' : '',
                      ].join(' ')}
                    >
                      {isSortable ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-[#0A0C10] dark:hover:text-[#F5F7F5] cursor-pointer"
                        >
                          <span>{col.header}</span>
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6 dark:divide-white/6">
              {pageRows.map((row) => {
                const rowId = resolveId(row);
                const isSelected = Boolean(selectedIds?.has(rowId));
                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={[
                      'transition-colors duration-150',
                      onRowClick ? 'cursor-pointer' : '',
                      isSelected
                        ? 'bg-[#82CB15]/8'
                        : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]',
                    ].join(' ')}
                  >
                    {selectable && onToggleSelect && (
                      <td
                        className="px-4 py-3.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleSelect(rowId)}
                          aria-label={isSelected ? 'Deselect row' : 'Select row'}
                          className="text-[#525E56] dark:text-[#9AA39C] hover:text-[#82CB15] cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-[#82CB15]" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    )}
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={[
                          'px-4 py-3.5 text-sm text-[#0A0C10] dark:text-[#F5F7F5]',
                          col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left',
                          col.hideOnTablet ? 'hidden lg:table-cell' : '',
                        ].join(' ')}
                      >
                        {col.render ? col.render(row) : col.cell ? col.cell(row) : null}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Scannable Solid Card List (Zero Horizontal Table Overflow) */}
      <div className="md:hidden space-y-2.5">
        {pageRows.map((row) => {
          const rowId = resolveId(row);
          const isSelected = Boolean(selectedIds?.has(rowId));
          return (
            <div key={rowId}>
              {renderMobileCard(
                row,
                isSelected,
                selectable && onToggleSelect ? () => onToggleSelect(rowId) : undefined,
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[#525E56] dark:text-[#9AA39C] tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <ActionButton
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              icon={ChevronLeft}
            >
              Prev
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </ActionButton>
          </div>
        </div>
      )}
    </div>
  );
}
