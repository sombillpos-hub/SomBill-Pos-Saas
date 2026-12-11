import * as XLSX from 'xlsx';
import type { CsvValue } from './csv';

export interface ExportKpi {
  label: string;
  value: string;
}

export interface ReportExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  branchName?: string;
  sheetName?: string;
  headers: string[];
  rows: CsvValue[][];
  summaryRow?: CsvValue[];
  kpis?: ExportKpi[];
  orientation?: 'portrait' | 'landscape';
}

function safeExcelCell(v: CsvValue): string | number | boolean {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) return `'${s}`;
  return s;
}

function escHtml(v: CsvValue): string {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatGeneratedAt(): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());
}

/**
 * Generates a structured, Excel-ready `.xlsx` workbook with a title banner,
 * metadata row, auto-filter, and auto-fitted column widths so columns never
 * truncate or display `###` when opened in Microsoft Excel.
 */
export function downloadExcel(opts: ReportExportOptions): void {
  const { filename, title, subtitle, branchName, sheetName = 'Report', headers, rows, summaryRow } = opts;
  const colCount = Math.max(headers.length, 1);
  const generatedAt = formatGeneratedAt();
  const metaLine = [
    branchName ? `Branch: ${branchName}` : null,
    subtitle || null,
    `Exported: ${generatedAt}`,
    `Records: ${rows.length}`,
  ]
    .filter(Boolean)
    .join('  •  ');

  const safeRows = rows.map((row) => headers.map((_, idx) => safeExcelCell(row[idx])));
  const sheetData: Array<Array<string | number | boolean>> = [
    [title],
    [metaLine],
    [],
    headers.map((h) => safeExcelCell(h)),
    ...safeRows,
  ];

  if (summaryRow && summaryRow.length > 0) {
    sheetData.push([]);
    sheetData.push(headers.map((_, idx) => safeExcelCell(summaryRow[idx])));
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  // Merge title and metadata rows across the full table width
  if (colCount > 1) {
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
    ];
  }

  // Enable Excel auto-filter on the header row (row index 3 -> Excel row 4)
  const lastDataRow = 4 + safeRows.length;
  const lastColLetter = XLSX.utils.encode_col(colCount - 1);
  ws['!autofilter'] = { ref: `A4:${lastColLetter}${lastDataRow}` };

  // Auto-calculate clean column widths
  ws['!cols'] = headers.map((header, colIdx) => {
    let maxLen = String(header).length;
    for (const row of safeRows) {
      const len = String(row[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    if (summaryRow && summaryRow[colIdx] !== undefined) {
      const sLen = String(summaryRow[colIdx] ?? '').length;
      if (sLen > maxLen) maxLen = sLen;
    }
    return { wch: Math.min(Math.max(maxLen + 5, 13), 48) };
  });

  // Set taller banner rows for visual breathing room
  ws['!rows'] = [{ hpt: 26 }, { hpt: 20 }, { hpt: 10 }, { hpt: 24 }];

  const wb = XLSX.utils.book_new();
  const cleanSheetName = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Report';
  XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);

  const outName = filename.endsWith('.xlsx') ? filename : `${filename.replace(/\.csv$/i, '')}.xlsx`;
  XLSX.writeFile(wb, outName);
}

function isNumericDisplay(v: CsvValue): boolean {
  if (typeof v === 'number') return true;
  if (typeof v !== 'string') return false;
  const s = v.trim();
  return /^[-−+]?(\$|€|£|SLSH|SOS)?\s?\d[\d,]*(\.\d+)?%?$/.test(s);
}

function statusBadgeTone(v: CsvValue): 'emerald' | 'amber' | 'rose' | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (['paid', 'completed', 'active', 'ready', 'approved', 'open', 'verified', 'live'].includes(s)) return 'emerald';
  if (['pending', 'preparing', 'partial', 'unverified', 'low', 'in_kitchen', 'draft'].includes(s)) return 'amber';
  if (['voided', 'cancelled', 'failed', 'refunded', 'inactive', 'out', 'overdue', 'expired'].includes(s)) return 'rose';
  return null;
}

/**
 * Generates a branded 2026 editorial A4 PDF report and triggers the browser's
 * Save-as-PDF / Print dialog (with hidden-iframe fallback if popups are blocked).
 */
export function downloadPdfReport(opts: ReportExportOptions): void {
  const { title, subtitle, branchName, headers, rows, summaryRow, kpis, orientation } = opts;
  const autoOrientation = orientation ?? (headers.length >= 7 ? 'landscape' : 'portrait');
  const generatedAt = formatGeneratedAt();

  const kpiHtml =
    kpis && kpis.length > 0
      ? `<div class="kpi-grid">${kpis
          .map(
            (k) =>
              `<div class="kpi-card"><div class="kpi-label">${escHtml(k.label)}</div><div class="kpi-val">${escHtml(k.value)}</div></div>`,
          )
          .join('')}</div>`
      : '';

  const theadHtml = `<tr>${headers
    .map((h, idx) => {
      const sample = rows[0]?.[idx];
      const align = isNumericDisplay(sample) ? ' class="num"' : '';
      return `<th${align}>${escHtml(h)}</th>`;
    })
    .join('')}</tr>`;

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}" class="empty">No records match the current filter.</td></tr>`
      : rows
          .map(
            (row) =>
              `<tr>${headers
                .map((_, idx) => {
                  const val = row[idx];
                  const num = isNumericDisplay(val);
                  const tone = statusBadgeTone(val);
                  if (tone) {
                    return `<td><span class="pill pill--${tone}">${escHtml(val)}</span></td>`;
                  }
                  return `<td${num ? ' class="num"' : ''}>${escHtml(val)}</td>`;
                })
                .join('')}</tr>`,
          )
          .join('');

  const tfootHtml =
    summaryRow && summaryRow.length > 0
      ? `<tfoot><tr>${headers
          .map((_, idx) => {
            const val = summaryRow[idx];
            const num = isNumericDisplay(val);
            return `<td${num ? ' class="num"' : ''}>${escHtml(val)}</td>`;
          })
          .join('')}</tr></tfoot>`
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escHtml(title)} — SomBill POS</title>
<style>
  @page { size: A4 ${autoOrientation}; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    color: #0f172a;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .hero {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding: 18px 22px;
    border-radius: 16px;
    background: linear-gradient(135deg, #1b0a06 0%, #3a120a 58%, #9a3412 100%);
    color: #ffffff;
    border-bottom: 3px solid #f97316;
    margin-bottom: 14px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #fdba74;
    margin-bottom: 4px;
  }
  .brand-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #f97316;
  }
  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .sub {
    margin: 4px 0 0;
    font-size: 11.5px;
    color: rgba(255, 245, 240, 0.78);
  }
  .meta-box {
    text-align: right;
    font-size: 10.5px;
    color: rgba(255, 245, 240, 0.86);
    line-height: 1.55;
    white-space: nowrap;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 10px;
    margin-bottom: 14px;
  }
  .kpi-card {
    padding: 10px 12px;
    border-radius: 12px;
    background: #fffaf7;
    border: 1px solid #fed7aa;
  }
  .kpi-label {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9a3412;
  }
  .kpi-val {
    margin-top: 3px;
    font-size: 15px;
    font-weight: 800;
    color: #0f172a;
    font-variant-numeric: tabular-nums;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
  }
  thead th {
    background: #f8fafc;
    color: #334155;
    font-size: 9.5px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 8px 10px;
    text-align: left;
    border-bottom: 2px solid #cbd5e1;
  }
  tbody td {
    padding: 7px 10px;
    border-bottom: 1px solid #f1f5f9;
    color: #1e293b;
    vertical-align: middle;
  }
  tbody tr:nth-child(even) td {
    background: #fffcf9;
  }
  tbody tr {
    page-break-inside: avoid;
  }
  tfoot td {
    padding: 9px 10px;
    background: #fff7ed;
    border-top: 2px solid #fb923c;
    font-weight: 800;
    color: #0f172a;
  }
  th.num, td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .pill {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 700;
    text-transform: capitalize;
  }
  .pill--emerald { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  .pill--amber { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
  .pill--rose { background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; }
  .empty { text-align: center; padding: 24px; color: #64748b; }
  .foot {
    margin-top: 14px;
    padding-top: 8px;
    border-top: 1px dashed #cbd5e1;
    display: flex;
    justify-content: space-between;
    font-size: 9.5px;
    color: #64748b;
  }
</style>
</head>
<body>
  <div class="hero">
    <div>
      <div class="brand-row"><span class="brand-dot"></span>SomBill POS · Official Report</div>
      <h1>${escHtml(title)}</h1>
      ${subtitle ? `<p class="sub">${escHtml(subtitle)}</p>` : ''}
    </div>
    <div class="meta-box">
      ${branchName ? `<div><strong>Branch:</strong> ${escHtml(branchName)}</div>` : ''}
      <div><strong>Generated:</strong> ${escHtml(generatedAt)}</div>
      <div><strong>Total rows:</strong> ${rows.length}</div>
    </div>
  </div>
  ${kpiHtml}
  <table>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml}</tbody>
    ${tfootHtml}
  </table>
  <div class="foot">
    <span>SomBill Hospitality Platform · Powered by SomLink</span>
    <span>Confidential — For internal management use</span>
  </div>
  <script>window.onload = () => { setTimeout(() => { window.print(); }, 180); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1024,height=768');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    return;
  }

  // Fallback to hidden iframe if browser blocks popups
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
  }
  setTimeout(() => frame.remove(), 60_000);
}
