import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Table } from 'lucide-react';
import { downloadCsv, type CsvValue } from '@sombill/shared-utils/csv';
import {
  downloadExcel,
  downloadPdfReport,
  type ExportChartItem,
  type ExportKpi,
  type ExportRoleBadge,
} from '@sombill/shared-utils/export';

function inferRoleBadge(): ExportRoleBadge {
  if (typeof window === 'undefined') return 'EXECUTIVE REPORT';
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/manager')) return 'MANAGER ANALYTICS';
  if (p.startsWith('/cashier')) return 'CASHIER POS LEDGER';
  if (p.startsWith('/waiter')) return 'WAITER FLOOR REPORT';
  if (p.startsWith('/kitchen')) return 'KITCHEN OPS REPORT';
  if (p.startsWith('/super-admin')) return 'PLATFORM EXECUTIVE';
  return 'EXECUTIVE REPORT';
}

export interface ExportMenuProps {
  /** Base filename without extension (e.g. "sales-report"). */
  filename: string;
  /** Report title shown at the top of Excel & PDF exports. */
  title: string;
  /** Optional subtitle / date-range description. */
  subtitle?: string;
  /** Optional branch/restaurant name shown in metadata. */
  branchName?: string;
  /** Column headers. */
  headers: string[];
  /** Data rows, or lazy getter for async/large datasets. */
  rows: CsvValue[][] | (() => CsvValue[][] | Promise<CsvValue[][]>);
  /** Optional totals/summary row rendered at the bottom of Excel & PDF exports. */
  summaryRow?: CsvValue[];
  /** Optional KPI summary cards rendered at the top of PDF reports. */
  kpis?: ExportKpi[];
  /** Optional chart data rendered as a visual bar distribution in PDF reports. */
  chartTitle?: string;
  chartData?: ExportChartItem[];
  /** Optional methodology/audit note callout in PDF reports. */
  note?: string;
  /** Optional role badge pill in PDF header (auto-detected from route if omitted). */
  roleBadge?: ExportRoleBadge | string;
  /** Optional PDF orientation override. */
  orientation?: 'portrait' | 'landscape';
  disabled?: boolean;
  label?: string;
  size?: 'sm' | 'md';
}

export function ExportMenu({
  filename,
  title,
  subtitle,
  branchName,
  headers,
  rows,
  summaryRow,
  kpis,
  chartTitle,
  chartData,
  note,
  roleBadge,
  orientation,
  disabled = false,
  label = 'Export',
  size = 'md',
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'excel' | 'pdf' | 'csv' | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = async (kind: 'excel' | 'pdf' | 'csv') => {
    setBusy(kind);
    try {
      const resolvedRows = typeof rows === 'function' ? await rows() : rows;
      if (kind === 'excel') {
        await downloadExcel({
          filename,
          title,
          subtitle,
          branchName,
          headers,
          rows: resolvedRows,
          summaryRow,
          kpis,
          note,
        });
      } else if (kind === 'pdf') {
        await downloadPdfReport({
          filename,
          title,
          subtitle,
          branchName,
          headers,
          rows: resolvedRows,
          summaryRow,
          kpis,
          chartTitle,
          chartData,
          note,
          roleBadge: roleBadge ?? inferRoleBadge(),
          orientation,
        });
      } else {
        downloadCsv(filename, headers, resolvedRows);
      }
      setOpen(false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div ref={ref} className="no-print relative inline-flex">
      <button
        type="button"
        disabled={disabled || busy !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white font-semibold text-slate-700 shadow-sm transition hover:border-orange-400/60 hover:bg-orange-50/40 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-100 [[data-sb-theme='obsidian']_&]:hover:border-orange-400/50 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.1] ${
          size === 'sm' ? 'h-9 px-3 text-xs' : 'h-10 px-3.5 text-[13px]'
        }`}
      >
        <Download className="h-4 w-4 shrink-0 text-orange-600 [[data-sb-theme='obsidian']_&]:text-orange-400" aria-hidden />
        <span>{busy ? 'Exporting…' : label}</span>
        <ChevronDown className={`h-3.5 w-3.5 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Export options"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-2xl border border-orange-200/70 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-[#16090b]/95"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-400">
            Choose Format · {title}
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => void run('pdf')}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-orange-50/80 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/15"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
              <FileText className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-slate-800 [[data-sb-theme='obsidian']_&]:text-white">
                Save as PDF (.pdf)
              </span>
              <span className="block text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                Executive Obsidian-Ember report
              </span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => void run('excel')}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-emerald-50/80 [[data-sb-theme='obsidian']_&]:hover:bg-emerald-500/15"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-300">
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-slate-800 [[data-sb-theme='obsidian']_&]:text-white">
                Save as Excel (.xlsx / XLS)
              </span>
              <span className="block text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                Auto-fit columns, KPIs &amp; filters
              </span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => void run('csv')}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-100 [[data-sb-theme='obsidian']_&]:hover:bg-white/10"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-700 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-200">
              <Table className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-bold text-slate-800 [[data-sb-theme='obsidian']_&]:text-white">
                CSV Data (.csv)
              </span>
              <span className="block text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                UTF-8 universal spreadsheet file
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
