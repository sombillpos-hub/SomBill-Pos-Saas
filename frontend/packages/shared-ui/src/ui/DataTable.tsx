import type { ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { EmptyState, ErrorState, TableSkeleton } from './Feedback';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

export interface SortState {
  key: string;
  dir: 'asc' | 'desc';
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: ReactNode;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  onRowClick?: (row: T) => void;
  footer?: ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  empty,
  sort,
  onSort,
  onRowClick,
  footer,
}: Props<T>) {
  const { t } = useDashboardLang();
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading) return <TableSkeleton cols={Math.min(columns.length, 6)} />;
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse">
        <thead className="border-b-2 border-orange-200/70 bg-gradient-to-r from-[#fff8f3] via-[#faf6f0] to-[#fff8f3] [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-none [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "th py-3.5 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400",
                    c.align === 'right' && 'text-right',
                    c.align === 'center' && 'text-center',
                    c.className,
                  )}
                  aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {c.sortable && onSort ? (
                    <button
                      type="button"
                      className={cn(
                        'inline-flex items-center gap-1 uppercase transition-colors hover:text-brand-orange',
                        active && 'text-brand-orange',
                      )}
                      onClick={() => onSort({ key: c.key, dir: active && sort!.dir === 'asc' ? 'desc' : 'asc' })}
                    >
                      {t(c.header)}
                      {active ? (
                        sort!.dir === 'asc' ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )
                      ) : null}
                    </button>
                  ) : (
                    t(c.header)
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100/90 bg-white [[data-sb-theme='obsidian']_&]:divide-white/[0.07] [[data-sb-theme='obsidian']_&]:bg-transparent">
          {rows.map((r, idx) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cn(
                'group border-l-[3px] border-l-transparent transition-all duration-150 hover:border-l-orange-500',
                idx % 2 === 1 && "bg-slate-50/35 [[data-sb-theme='obsidian']_&]:bg-white/[0.015]",
                onRowClick
                  ? "cursor-pointer hover:bg-orange-50/60 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/10"
                  : "hover:bg-orange-50/40 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.04]",
              )}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cn(
                    'td',
                    c.align === 'right' && 'text-right tabular-nums',
                    c.align === 'center' && 'text-center',
                    c.className,
                  )}
                >
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot className="bg-slate-50 font-semibold">{footer}</tfoot>}
      </table>
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:text-slate-300">
      <span>
        Showing <b>{from}</b>–<b>{to}</b> of <b>{total}</b>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-2xs transition hover:border-orange-300 hover:text-brand-orange disabled:opacity-40 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 font-mono text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200">
          Page {page} of {pages}
        </span>
        <button
          type="button"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-2xs transition hover:border-orange-300 hover:text-brand-orange disabled:opacity-40 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300"
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
