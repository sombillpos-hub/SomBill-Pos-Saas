import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Download, FileSpreadsheet, FileText, Sparkles, Table } from 'lucide-react';
import { useOptionalAuth } from '@sombill/shared-hooks/AuthCtx';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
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
  /** Optional business logo URL for branded PDF exports. */
  logoUrl?: string | null;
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

interface PopoverPos {
  top: number;
  left: number;
  width: number;
  theme: 'light' | 'obsidian';
}

const MENU_WIDTH = 288;
const MENU_EST_HEIGHT = 248;

export function ExportMenu({
  filename,
  title,
  subtitle,
  branchName,
  logoUrl,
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
  const [pos, setPos] = useState<PopoverPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useDashboardLang();
  const authRestaurant = useOptionalAuth()?.restaurant ?? null;
  const effectiveBranchName = branchName ?? authRestaurant?.name;
  const effectiveLogoUrl = logoUrl !== undefined ? logoUrl : (authRestaurant?.logo_url ?? null);

  const computePos = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(MENU_WIDTH, vw - 24);

    // Align menu right edge with trigger right edge, clamped inside viewport
    let left = rect.right - width;
    if (left < 12) left = 12;
    if (left + width > vw - 12) left = vw - width - 12;

    // Flip upwards if not enough room below
    const spaceBelow = vh - rect.bottom - 12;
    const actualH = menuRef.current?.offsetHeight || MENU_EST_HEIGHT;
    const top =
      spaceBelow >= actualH || rect.top < actualH + 12
        ? Math.min(rect.bottom + 8, vh - actualH - 12)
        : Math.max(12, rect.top - actualH - 8);

    const detected = btn.closest('[data-sb-theme]')?.getAttribute('data-sb-theme');
    const theme: 'light' | 'obsidian' = detected === 'obsidian' ? 'obsidian' : 'light';
    setPos({ top, left, width, theme });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    computePos();
  }, [open, computePos]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => computePos();

    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, computePos]);

  const run = async (kind: 'excel' | 'pdf' | 'csv') => {
    setBusy(kind);
    try {
      const resolvedRows = typeof rows === 'function' ? await rows() : rows;
      if (kind === 'excel') {
        await downloadExcel({
          filename,
          title,
          subtitle,
          branchName: effectiveBranchName,
          logoUrl: effectiveLogoUrl,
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
          branchName: effectiveBranchName,
          logoUrl: effectiveLogoUrl,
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

  const isObsidian = pos?.theme === 'obsidian';

  const portalMenu =
    open && pos && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Export options"
            data-sb-theme={pos.theme}
            style={{
              position: 'fixed',
              top: `${pos.top}px`,
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              zIndex: 9999,
            }}
            className={`no-print overflow-hidden rounded-2xl border shadow-[0_22px_55px_-12px_rgba(15,23,42,0.32)] backdrop-blur-xl transition-opacity duration-150 ${
              isObsidian
                ? 'border-orange-500/30 bg-[#15090d]/95 text-white ring-1 ring-white/10'
                : 'border-orange-200/90 bg-white text-slate-900 ring-1 ring-slate-900/5'
            }`}
          >
            {/* Signature SomBill 3-tone top accent stripe */}
            <div className="h-[3px] w-full bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fbbf24]" />

            <div className="p-2">
              <div
                className={`mb-1.5 flex items-center justify-between gap-2 px-2.5 pt-1 text-[10px] font-extrabold uppercase tracking-[0.12em] ${
                  isObsidian ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span className="truncate">Export · {title}</span>
                <Sparkles className="h-3 w-3 shrink-0 text-orange-500" aria-hidden />
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy !== null}
                  onClick={() => void run('pdf')}
                  className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-all disabled:opacity-50 ${
                    isObsidian
                      ? 'hover:bg-gradient-to-r hover:from-red-500/15 hover:to-orange-500/15'
                      : 'hover:bg-gradient-to-r hover:from-red-50 hover:to-orange-50/90'
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-sm shadow-orange-500/25 transition-transform group-hover:scale-105">
                    <FileText className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[13px] font-bold leading-tight ${
                        isObsidian ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Save as PDF
                    </span>
                    <span className={`mt-0.5 block text-[11px] ${isObsidian ? 'text-slate-400' : 'text-slate-500'}`}>
                      Executive Obsidian-Ember report
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
                      isObsidian
                        ? 'bg-orange-500/20 text-orange-300'
                        : 'bg-orange-100 text-orange-700'
                    }`}
                  >
                    .PDF
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={busy !== null}
                  onClick={() => void run('excel')}
                  className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-all disabled:opacity-50 ${
                    isObsidian ? 'hover:bg-emerald-500/15' : 'hover:bg-emerald-50/90'
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-transform group-hover:scale-105">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[13px] font-bold leading-tight ${
                        isObsidian ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      Save as Excel
                    </span>
                    <span className={`mt-0.5 block text-[11px] ${isObsidian ? 'text-slate-400' : 'text-slate-500'}`}>
                      Auto-fit columns, KPIs &amp; filters
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
                      isObsidian
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    .XLSX
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={busy !== null}
                  onClick={() => void run('csv')}
                  className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-all disabled:opacity-50 ${
                    isObsidian ? 'hover:bg-white/[0.07]' : 'hover:bg-slate-100/90'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${
                      isObsidian ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Table className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[13px] font-bold leading-tight ${
                        isObsidian ? 'text-slate-100' : 'text-slate-800'
                      }`}
                    >
                      CSV Data
                    </span>
                    <span className={`mt-0.5 block text-[11px] ${isObsidian ? 'text-slate-400' : 'text-slate-500'}`}>
                      UTF-8 universal spreadsheet
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
                      isObsidian ? 'bg-white/10 text-slate-300' : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    .CSV
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="no-print relative inline-flex">
      <button
        ref={triggerRef}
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
        <span>{busy ? (busy === 'pdf' ? 'Building PDF…' : busy === 'excel' ? 'Building Excel…' : 'Exporting…') : t(label)}</span>
        <ChevronDown className={`h-3.5 w-3.5 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {portalMenu}
    </div>
  );
}
