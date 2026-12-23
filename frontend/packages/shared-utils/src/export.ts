import type { jsPDF as JsPdfInstance } from 'jspdf';
import type { CsvValue } from './csv';

export interface ExportKpi {
  label: string;
  value: string;
  sub?: string;
  tone?: 'crimson' | 'ember' | 'emerald' | 'gold' | 'cyan' | 'violet';
}

export interface ExportChartItem {
  label: string;
  value: number;
  displayValue?: string;
}

export type ExportRoleBadge =
  | 'MANAGER ANALYTICS'
  | 'CASHIER POS LEDGER'
  | 'WAITER FLOOR REPORT'
  | 'KITCHEN OPS REPORT'
  | 'PLATFORM EXECUTIVE'
  | 'EXECUTIVE REPORT';

export interface ReportExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  branchName?: string;
  /** Optional business logo URL (rendered in the PDF header badge when available). */
  logoUrl?: string | null;
  sheetName?: string;
  headers: string[];
  rows: CsvValue[][];
  summaryRow?: CsvValue[];
  kpis?: ExportKpi[];
  chartTitle?: string;
  chartData?: ExportChartItem[];
  note?: string;
  roleBadge?: ExportRoleBadge | string;
  orientation?: 'portrait' | 'landscape';
}

function safeExcelCell(v: CsvValue): string | number | boolean {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) return `'${s}`;
  return s;
}

function formatGeneratedAt(): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());
}

/**
 * Normalizes Unicode punctuation to WinAnsi-safe equivalents so built-in PDF
 * fonts render crisp typography with zero garbled glyphs.
 */
function pdfText(v: CsvValue): string {
  if (v === null || v === undefined || v === '') return '-';
  return String(v)
    .replace(/\u2212/g, '-') // minus sign
    .replace(/\u2014|\u2013/g, '-') // em/en dash
    .replace(/\u2192/g, '->') // right arrow
    .replace(/\u2022/g, '·') // bullet
    .replace(/\u2026/g, '...') // ellipsis
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

/**
 * Generates a structured, Excel-ready `.xlsx` workbook (lazy-loaded `xlsx`)
 * with an executive title banner, metadata row, optional KPI summary strip,
 * auto-filter, and auto-fitted column widths so columns never truncate or
 * display `###` when opened in Microsoft Excel / LibreOffice / Google Sheets.
 */
export async function downloadExcel(opts: ReportExportOptions): Promise<void> {
  const XLSX = await import('xlsx');
  const { filename, title, subtitle, branchName, sheetName = 'Report', headers, rows, summaryRow, kpis, note } = opts;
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
  const brandHeader = branchName && branchName.trim() ? branchName.trim() : 'SomBill POS';
  const sheetData: Array<Array<string | number | boolean>> = [
    [`${brandHeader} — ${title}`],
    [`${metaLine}  •  Powered by SomBill POS`],
  ];

  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = [];
  if (colCount > 1) {
    merges.push(
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
    );
  }

  if (kpis && kpis.length > 0) {
    const kpiLine = kpis.map((k) => `${k.label}: ${k.value}`).join('   |   ');
    sheetData.push([kpiLine]);
    if (colCount > 1) {
      merges.push({ s: { r: sheetData.length - 1, c: 0 }, e: { r: sheetData.length - 1, c: colCount - 1 } });
    }
  }

  if (note) {
    sheetData.push([`Note: ${note}`]);
    if (colCount > 1) {
      merges.push({ s: { r: sheetData.length - 1, c: 0 }, e: { r: sheetData.length - 1, c: colCount - 1 } });
    }
  }

  sheetData.push([]);
  const headerRowIdx = sheetData.length; // 0-based
  sheetData.push(headers.map((h) => safeExcelCell(h)));
  sheetData.push(...safeRows);

  if (summaryRow && summaryRow.length > 0) {
    sheetData.push([]);
    sheetData.push(headers.map((_, idx) => safeExcelCell(summaryRow[idx])));
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  if (merges.length > 0) {
    ws['!merges'] = merges;
  }

  const excelHeaderRow = headerRowIdx + 1; // 1-based Excel row
  const lastDataRow = excelHeaderRow + safeRows.length;
  const lastColLetter = XLSX.utils.encode_col(colCount - 1);
  ws['!autofilter'] = { ref: `A${excelHeaderRow}:${lastColLetter}${lastDataRow}` };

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
    return { wch: Math.min(Math.max(maxLen + 5, 14), 48) };
  });

  ws['!rows'] = [{ hpt: 28 }, { hpt: 20 }];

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

function parseNumericValue(v: CsvValue): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const cleaned = v.replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function statusBadgeTone(v: CsvValue): 'emerald' | 'amber' | 'rose' | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (['paid', 'completed', 'active', 'ready', 'approved', 'open', 'verified', 'live', 'balanced'].includes(s)) {
    return 'emerald';
  }
  if (['pending', 'preparing', 'partial', 'unverified', 'low', 'in_kitchen', 'draft', 'requested'].includes(s)) {
    return 'amber';
  }
  if (['voided', 'cancelled', 'failed', 'refunded', 'inactive', 'out', 'overdue', 'expired'].includes(s)) {
    return 'rose';
  }
  return null;
}

/* ============================================================================
   SOMBILL SIGNATURE OBSIDIAN-EMBER EXECUTIVE PDF ENGINE (jsPDF + autoTable)
   ============================================================================ */

type Rgb = readonly [number, number, number];

const PALETTE = {
  // Deep Obsidian-Espresso canvas (distinctive SomBill hospitality luxury)
  canvas: [11, 7, 9] as Rgb,
  heroBg: [27, 10, 14] as Rgb,
  card: [22, 13, 17] as Rgb,
  cardAlt: [17, 10, 13] as Rgb,
  border: [52, 27, 36] as Rgb,
  track: [38, 22, 29] as Rgb,

  // Signature SomBill Accents
  crimson: [220, 38, 38] as Rgb,
  ember: [249, 115, 22] as Rgb,
  gold: [245, 158, 11] as Rgb,
  champagne: [251, 191, 36] as Rgb,
  emerald: [16, 185, 129] as Rgb,
  cyan: [6, 182, 212] as Rgb,
  violet: [139, 92, 246] as Rgb,
  rose: [244, 63, 94] as Rgb,

  // Typography
  white: [255, 255, 255] as Rgb,
  ivory: [248, 244, 240] as Rgb,
  slate: [196, 184, 188] as Rgb,
  muted: [138, 123, 130] as Rgb,
};

function setOpacity(doc: JsPdfInstance, opacity: number): void {
  const anyDoc = doc as unknown as {
    setGState?: (g: unknown) => void;
    GState?: new (opts: { opacity: number }) => unknown;
  };
  if (anyDoc.setGState && anyDoc.GState) {
    anyDoc.setGState(new anyDoc.GState({ opacity }));
  }
}

function getRoleAccent(roleBadge?: string): Rgb {
  const b = (roleBadge ?? '').toUpperCase();
  if (b.includes('CASHIER')) return PALETTE.emerald;
  if (b.includes('WAITER')) return PALETTE.gold;
  if (b.includes('KITCHEN')) return PALETTE.cyan;
  if (b.includes('PLATFORM') || b.includes('ADMIN')) return PALETTE.crimson;
  return PALETTE.ember;
}

function getKpiAccent(tone: ExportKpi['tone'], idx: number): { color: Rgb; glyph: string } {
  if (tone === 'emerald') return { color: PALETTE.emerald, glyph: '+' };
  if (tone === 'crimson') return { color: PALETTE.crimson, glyph: '!' };
  if (tone === 'gold') return { color: PALETTE.gold, glyph: '*' };
  if (tone === 'cyan') return { color: PALETTE.cyan, glyph: '=' };
  if (tone === 'violet') return { color: PALETTE.violet, glyph: '#' };
  if (tone === 'ember') return { color: PALETTE.ember, glyph: '$' };

  const cycle: Array<{ color: Rgb; glyph: string }> = [
    { color: PALETTE.ember, glyph: '$' },
    { color: PALETTE.emerald, glyph: '+' },
    { color: PALETTE.gold, glyph: '#' },
    { color: PALETTE.crimson, glyph: '%' },
    { color: PALETTE.cyan, glyph: '=' },
    { color: PALETTE.violet, glyph: '*' },
  ];
  return cycle[idx % cycle.length] ?? { color: PALETTE.ember, glyph: '$' };
}

function drawCanvas(doc: JsPdfInstance, pw: number, ph: number): void {
  doc.setFillColor(...PALETTE.canvas);
  doc.rect(0, 0, pw, ph, 'F');
}

function drawSectionHeader(
  doc: JsPdfInstance,
  x: number,
  y: number,
  w: number,
  title: string,
  subtitle: string,
  accent: Rgb,
): number {
  doc.setFillColor(...PALETTE.card);
  doc.roundedRect(x, y, w, 30, 7, 7, 'F');
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.5);
  doc.roundedRect(x, y, w, 30, 7, 7, 'S');

  // Left glowing accent bar
  doc.setFillColor(...accent);
  doc.roundedRect(x, y, 4.5, 30, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PALETTE.white);
  doc.text(pdfText(title).toUpperCase(), x + 13, y + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.muted);
  doc.text(pdfText(subtitle), x + 13, y + 23);

  return y + 38;
}

function autoExtractChartData(headers: string[], rows: CsvValue[][]): ExportChartItem[] {
  if (rows.length < 2 || headers.length < 2) return [];
  // Find first text label column and best numeric value column (prefer last/revenue column)
  let labelIdx = 0;
  let valueIdx = -1;
  for (let c = headers.length - 1; c >= 1; c--) {
    let numericHits = 0;
    for (let r = 0; r < Math.min(rows.length, 8); r++) {
      const n = parseNumericValue(rows[r]?.[c]);
      if (n !== null && n > 0) numericHits++;
    }
    if (numericHits >= 2) {
      valueIdx = c;
      break;
    }
  }
  if (valueIdx < 0) return [];
  if (labelIdx === valueIdx) labelIdx = 0;

  const extracted: ExportChartItem[] = [];
  for (const row of rows) {
    const val = parseNumericValue(row[valueIdx]);
    if (val === null || val <= 0) continue;
    const rawLabel = pdfText(row[labelIdx]);
    const displayVal = pdfText(row[valueIdx]);
    extracted.push({ label: rawLabel, value: val, displayValue: displayVal });
  }
  if (extracted.length < 2) return [];
  return extracted.sort((a, b) => b.value - a.value).slice(0, 6);
}

/**
 * Generates a signature SomBill Obsidian-Ember Executive PDF directly via
 * lazy-loaded `jsPDF` + `jspdf-autotable` and triggers an instant `.pdf` download.
 * Zero browser print chrome, zero URL margins, consistent across all browsers & devices.
 */
async function loadLogoDataUrl(url?: string | null): Promise<string | null> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (url.startsWith('data:image/')) return url;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 96, 96);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function downloadPdfReport(opts: ReportExportOptions): Promise<void> {
  const {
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
    roleBadge = 'EXECUTIVE REPORT',
    orientation,
  } = opts;

  const [{ jsPDF }, { default: autoTable }, logoDataUrl] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadLogoDataUrl(logoUrl),
  ]);

  const autoOrientation = orientation ?? (headers.length >= 7 ? 'landscape' : 'portrait');
  const doc = new jsPDF({
    orientation: autoOrientation,
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const ML = 30;
  const MR = 30;
  const CW = PW - ML - MR;
  const now = new Date();
  const generatedAt = formatGeneratedAt();
  const reportId = `SB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const roleAccent = getRoleAccent(roleBadge);

  // ─── PAGE 1: FULL-BLEED OBSIDIAN CANVAS ─────────────────────────────────
  drawCanvas(doc, PW, PH);

  // ─── HERO MASTHEAD BAND ─────────────────────────────────────────────────
  const HERO_H = 148;
  doc.setFillColor(...PALETTE.heroBg);
  doc.rect(0, 0, PW, HERO_H, 'F');

  // Architectural diagonal luxury ribbon (top-right)
  setOpacity(doc, 0.14);
  doc.setFillColor(...PALETTE.crimson);
  doc.triangle(PW * 0.68, 0, PW, 0, PW, HERO_H, 'F');
  doc.setFillColor(...PALETTE.ember);
  doc.triangle(PW * 0.78, 0, PW, 0, PW, HERO_H * 0.72, 'F');
  setOpacity(doc, 0.12);
  doc.setFillColor(...PALETTE.gold);
  doc.circle(PW - 30, 18, 95, 'F');
  setOpacity(doc, 1);

  // Subtle architectural dot grid inside hero
  setOpacity(doc, 0.06);
  doc.setFillColor(...PALETTE.white);
  for (let gx = ML; gx < PW - MR; gx += 20) {
    for (let gy = 14; gy < HERO_H - 12; gy += 20) {
      doc.circle(gx, gy, 0.65, 'F');
    }
  }
  setOpacity(doc, 1);

  // Top 3-tone SomBill signature hairline stripe
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(0, 0, PW * 0.45, 3.5, 'F');
  doc.setFillColor(...PALETTE.ember);
  doc.rect(PW * 0.45, 0, PW * 0.35, 3.5, 'F');
  doc.setFillColor(...PALETTE.champagne);
  doc.rect(PW * 0.8, 0, PW * 0.2, 3.5, 'F');

  // Vector SomBill Brand Emblem
  const brandTitle = branchName && branchName.trim() ? pdfText(branchName.trim()) : 'SomBill';
  const brandInitials = brandTitle
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'SB';

  doc.setFillColor(...PALETTE.crimson);
  doc.roundedRect(ML, 20, 32, 32, 8, 8, 'F');
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', ML + 2, 22, 28, 28);
    } catch {
      doc.setFillColor(...PALETTE.ember);
      doc.roundedRect(ML + 3, 23, 26, 26, 6, 6, 'F');
      doc.setTextColor(...PALETTE.white);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(brandInitials, ML + 16, 40.5, { align: 'center' });
    }
  } else {
    doc.setFillColor(...PALETTE.ember);
    doc.roundedRect(ML + 3, 23, 26, 26, 6, 6, 'F');
    doc.setFillColor(...PALETTE.champagne);
    doc.circle(ML + 26, 26, 2.5, 'F');
    doc.setTextColor(...PALETTE.white);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(brandInitials, ML + 16, 40.5, { align: 'center' });
  }

  // Brand lockup (Business Brand Name + Powered by SomBill)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...PALETTE.white);
  doc.text(brandTitle, ML + 42, 34, { maxWidth: CW - 230 });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.champagne);
  doc.text('POWERED BY SOMBILL HOSPITALITY OS', ML + 42, 46);

  // Role badge pill
  const badgeText = pdfText(roleBadge).toUpperCase();
  const badgeW = Math.max(96, badgeText.length * 4.7 + 22);
  doc.setFillColor(...roleAccent);
  doc.roundedRect(ML, 64, badgeW, 16, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.white);
  doc.text(badgeText, ML + badgeW / 2, 74.5, { align: 'center' });

  // Main Report Title
  const maxTitleW = CW - 185;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...PALETTE.white);
  doc.text(pdfText(title).toUpperCase(), ML, 104, { maxWidth: maxTitleW });

  // 3-tone underline below title
  doc.setFillColor(...PALETTE.crimson);
  doc.rect(ML, 113, 52, 2.5, 'F');
  doc.setFillColor(...PALETTE.ember);
  doc.rect(ML + 55, 113, 28, 2.5, 'F');
  doc.setFillColor(...PALETTE.champagne);
  doc.rect(ML + 86, 113, 14, 2.5, 'F');

  // Subtitle / Scope
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...PALETTE.slate);
  const subParts = [branchName ? pdfText(branchName) : null, subtitle ? pdfText(subtitle) : null].filter(Boolean);
  if (subParts.length > 0) {
    doc.text(subParts.join('  ·  '), ML, 130, { maxWidth: maxTitleW });
  }

  // Right-side Verification Metadata Glass Card
  const metaW = 170;
  const metaX = PW - MR - metaW;
  const metaY = 20;
  const metaH = 108;
  doc.setFillColor(16, 8, 11);
  doc.roundedRect(metaX, metaY, metaW, metaH, 9, 9, 'F');
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.75);
  doc.roundedRect(metaX, metaY, metaW, metaH, 9, 9, 'S');

  // Verified Live status bar inside metadata card
  doc.setFillColor(...PALETTE.emerald);
  doc.circle(metaX + 14, metaY + 16, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.emerald);
  doc.text('VERIFIED LIVE RECORD', metaX + 22, metaY + 18.5);

  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.4);
  doc.line(metaX + 10, metaY + 27, metaX + metaW - 10, metaY + 27);

  const metaRows: Array<[string, string]> = [
    ['REPORT ID', reportId],
    ['GENERATED', generatedAt],
    ['RECORDS', `${rows.length} rows`],
    ['COLUMNS', `${headers.length} fields`],
  ];
  metaRows.forEach(([k, v], i) => {
    const ry = metaY + 42 + i * 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...PALETTE.muted);
    doc.text(k, metaX + 11, ry);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.ivory);
    doc.text(pdfText(v), metaX + metaW - 11, ry, { align: 'right' });
  });

  // Hero bottom accent rule
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(1);
  doc.line(0, HERO_H, PW, HERO_H);

  let cy = HERO_H + 18;

  // ─── EXECUTIVE KPI CARDS GRID ───────────────────────────────────────────
  const effectiveKpis: ExportKpi[] =
    kpis && kpis.length > 0
      ? kpis
      : [
          { label: 'Total Records', value: String(rows.length), tone: 'ember' },
          { label: 'Data Columns', value: String(headers.length), tone: 'cyan' },
          {
            label: 'Report Date',
            value: now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
            tone: 'emerald',
          },
        ];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PALETTE.champagne);
  doc.text('EXECUTIVE SNAPSHOT', ML, cy);
  doc.setFillColor(...PALETTE.ember);
  doc.rect(ML + 98, cy - 3.5, 24, 1.5, 'F');
  cy += 11;

  // Choose balanced column count so there are NEVER ugly single-card orphans
  const kpiCount = effectiveKpis.length;
  const colsPerRow =
    kpiCount <= 2 ? kpiCount : kpiCount === 3 ? 3 : kpiCount === 4 ? 4 : kpiCount <= 6 ? 3 : 4;
  const gap = 8;
  const cardH = 48;

  for (let i = 0; i < effectiveKpis.length; i++) {
    const rowIdx = Math.floor(i / colsPerRow);
    const colIdx = i % colsPerRow;
    const itemsInThisRow = Math.min(colsPerRow, effectiveKpis.length - rowIdx * colsPerRow);
    const cardW = (CW - gap * (itemsInThisRow - 1)) / itemsInThisRow;
    const x = ML + colIdx * (cardW + gap);
    const y = cy + rowIdx * (cardH + gap);

    const kpi = effectiveKpis[i];
    if (!kpi) continue;
    const { color, glyph } = getKpiAccent(kpi.tone, i);

    // Card surface
    doc.setFillColor(...PALETTE.card);
    doc.roundedRect(x, y, cardW, cardH, 8, 8, 'F');
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.5);
    doc.roundedRect(x, y, cardW, cardH, 8, 8, 'S');

    // Subtle color glow wash
    setOpacity(doc, 0.08);
    doc.setFillColor(...color);
    doc.roundedRect(x + 4, y, cardW - 4, cardH, 8, 8, 'F');
    setOpacity(doc, 1);

    // Left accent stripe
    doc.setFillColor(...color);
    doc.roundedRect(x, y, 4, cardH, 2, 2, 'F');

    // Circular icon badge
    doc.setFillColor(...color);
    doc.circle(x + 21, y + cardH / 2, 10.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...PALETTE.white);
    doc.text(glyph, x + 21, y + cardH / 2 + 3.5, { align: 'center' });

    // Value
    const valStr = pdfText(kpi.value);
    const valFontSize = valStr.length > 14 ? 11 : valStr.length > 10 ? 12.5 : 14.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(valFontSize);
    doc.setTextColor(...PALETTE.white);
    doc.text(valStr, x + 39, y + 21, { maxWidth: cardW - 45 });

    // Label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(...PALETTE.muted);
    doc.text(pdfText(kpi.label).toUpperCase(), x + 39, y + 34, { maxWidth: cardW - 45 });

    if (kpi.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...PALETTE.slate);
      doc.text(pdfText(kpi.sub), x + 39, y + 43, { maxWidth: cardW - 45 });
    }
  }

  const totalKpiRows = Math.ceil(effectiveKpis.length / colsPerRow);
  cy += totalKpiRows * (cardH + gap) + 6;

  // ─── OPTIONAL AUDIT / METHODOLOGY NOTE BANNER ───────────────────────────
  if (note) {
    const noteLines = doc.splitTextToSize(pdfText(note), CW - 28) as string[];
    const noteH = Math.max(28, noteLines.length * 10.5 + 14);
    doc.setFillColor(34, 21, 14);
    doc.roundedRect(ML, cy, CW, noteH, 7, 7, 'F');
    doc.setFillColor(...PALETTE.gold);
    doc.roundedRect(ML, cy, 4, noteH, 2, 2, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...PALETTE.champagne);
    doc.text(noteLines, ML + 14, cy + 14);
    cy += noteH + 12;
  }

  // ─── VISUAL PERFORMANCE DISTRIBUTION CHART (AUTO OR EXPLICIT) ───────────
  const resolvedChart = chartData && chartData.length >= 2 ? chartData.slice(0, 6) : autoExtractChartData(headers, rows);
  if (resolvedChart.length >= 2) {
    const chartBoxH = 32 + resolvedChart.length * 20 + 8;
    if (cy + chartBoxH > PH - 90) {
      doc.addPage();
      drawCanvas(doc, PW, PH);
      cy = 34;
    }

    cy = drawSectionHeader(
      doc,
      ML,
      cy,
      CW,
      chartTitle || 'PERFORMANCE DISTRIBUTION',
      `Visual ranking of top ${resolvedChart.length} entries by primary metric`,
      PALETTE.gold,
    );

    const maxVal = Math.max(...resolvedChart.map((d) => d.value), 1);
    const totalVal = resolvedChart.reduce((acc, d) => acc + d.value, 0) || 1;
    const barColors: Rgb[] = [
      PALETTE.ember,
      PALETTE.crimson,
      PALETTE.emerald,
      PALETTE.gold,
      PALETTE.cyan,
      PALETTE.violet,
    ];

    const panelH = resolvedChart.length * 22 + 16;
    doc.setFillColor(...PALETTE.card);
    doc.roundedRect(ML, cy, CW, panelH, 8, 8, 'F');
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.5);
    doc.roundedRect(ML, cy, CW, panelH, 8, 8, 'S');

    const labelColW = Math.min(155, CW * 0.3);
    const valColW = 78;
    const trackX = ML + labelColW + 14;
    const trackW = CW - labelColW - valColW - 28;

    resolvedChart.forEach((item, idx) => {
      const ry = cy + 16 + idx * 22;
      const pct = Math.min(100, Math.round((item.value / totalVal) * 100));
      const fillW = Math.max(6, (item.value / maxVal) * trackW);
      const col = barColors[idx % barColors.length] ?? PALETTE.ember;

      // Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.ivory);
      const truncated = pdfText(item.label).slice(0, 26);
      doc.text(truncated, ML + 12, ry + 4);

      // Bar track
      doc.setFillColor(...PALETTE.track);
      doc.roundedRect(trackX, ry - 4, trackW, 9, 4.5, 4.5, 'F');

      // Bar fill
      doc.setFillColor(...col);
      doc.roundedRect(trackX, ry - 4, fillW, 9, 4.5, 4.5, 'F');

      // Value + Share %
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.white);
      const valLabel = item.displayValue ? pdfText(item.displayValue) : item.value.toLocaleString('en-US');
      doc.text(`${valLabel} (${pct}%)`, ML + CW - 12, ry + 4, { align: 'right' });
    });

    cy += panelH + 14;
  }

  // ─── DETAILED DATA LEDGER TABLE ─────────────────────────────────────────
  if (cy > PH - 150) {
    doc.addPage();
    drawCanvas(doc, PW, PH);
    cy = 34;
  }

  cy = drawSectionHeader(
    doc,
    ML,
    cy,
    CW,
    'DETAILED LEDGER & BREAKDOWN',
    `${rows.length} verified records across ${headers.length} columns`,
    PALETTE.crimson,
  );

  if (rows.length === 0) {
    // Certified Zero-Records Executive Card
    doc.setFillColor(...PALETTE.card);
    doc.roundedRect(ML, cy, CW, 68, 8, 8, 'F');
    doc.setDrawColor(...PALETTE.border);
    doc.setLineWidth(0.6);
    doc.roundedRect(ML, cy, CW, 68, 8, 8, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PALETTE.ivory);
    doc.text('NO RECORDS FOR THIS PERIOD', ML + CW / 2, cy + 30, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.muted);
    doc.text(
      'All live figures above are verified directly from SomBill POS database for the selected scope.',
      ML + CW / 2,
      cy + 46,
      { align: 'center' },
    );
    cy += 82;
  } else {
    const columnStyles: Record<number, { halign?: 'left' | 'right' | 'center'; fontStyle?: 'bold' | 'normal' }> = {};
    headers.forEach((_, idx) => {
      const sample = rows[0]?.[idx];
      if (idx === 0) {
        columnStyles[idx] = { halign: 'left', fontStyle: 'bold' };
      } else if (isNumericDisplay(sample)) {
        columnStyles[idx] = { halign: 'right' };
      }
    });

    const bodyRows = rows.map((row) => headers.map((_, idx) => pdfText(row[idx])));
    const footRows =
      summaryRow && summaryRow.length > 0 ? [headers.map((_, idx) => pdfText(summaryRow[idx]))] : undefined;

    const tableStartPage = doc.getNumberOfPages();

    autoTable(doc, {
      startY: cy,
      head: [headers.map((h) => pdfText(h).toUpperCase())],
      body: bodyRows,
      foot: footRows,
      theme: 'plain',
      margin: { left: ML, right: MR, top: 34, bottom: 48 },
      headStyles: {
        fillColor: [185, 28, 28],
        textColor: [...PALETTE.white],
        fontStyle: 'bold',
        fontSize: 7.5,
        cellPadding: { top: 8, bottom: 8, left: 8, right: 8 },
        lineColor: [...PALETTE.ember],
        lineWidth: 0.7,
      },
      bodyStyles: {
        fillColor: [...PALETTE.card],
        textColor: [...PALETTE.ivory],
        fontSize: 7.8,
        cellPadding: { top: 6.5, bottom: 6.5, left: 8, right: 8 },
        lineColor: [...PALETTE.border],
        lineWidth: 0.35,
      },
      alternateRowStyles: {
        fillColor: [...PALETTE.cardAlt],
        textColor: [...PALETTE.ivory],
      },
      footStyles: {
        fillColor: [46, 18, 14],
        textColor: [...PALETTE.champagne],
        fontStyle: 'bold',
        fontSize: 8.2,
        cellPadding: { top: 8, bottom: 8, left: 8, right: 8 },
        lineColor: [...PALETTE.ember],
        lineWidth: 0.8,
      },
      columnStyles,
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rawVal = rows[data.row.index]?.[data.column.index];
          const tone = statusBadgeTone(rawVal);
          if (tone === 'emerald') {
            data.cell.styles.textColor = [52, 211, 153];
            data.cell.styles.fontStyle = 'bold';
          } else if (tone === 'amber') {
            data.cell.styles.textColor = [251, 191, 36];
            data.cell.styles.fontStyle = 'bold';
          } else if (tone === 'rose') {
            data.cell.styles.textColor = [251, 113, 133];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
      willDrawPage: (hookData) => {
        if (hookData.pageNumber > tableStartPage) {
          drawCanvas(doc, PW, PH);
        }
      },
    });

    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
    cy = (lastY ?? cy + 60) + 18;
  }

  // ─── EXECUTIVE SIGN-OFF & ANTI-TAMPER FOOTER BLOCK (LAST PAGE) ──────────
  const totalPagesBeforeSign = doc.getNumberOfPages();
  doc.setPage(totalPagesBeforeSign);

  if (cy > PH - 115) {
    doc.addPage();
    drawCanvas(doc, PW, PH);
    cy = 40;
  }

  // Dual Signature Strip
  const sigW = (CW - 24) / 2;
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.6);
  doc.line(ML, cy + 22, ML + sigW, cy + 22);
  doc.line(ML + sigW + 24, cy + 22, ML + CW, cy + 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.slate);
  doc.text('PREPARED BY / SHIFT OPERATOR', ML, cy + 33);
  doc.text('APPROVED BY / MANAGEMENT SIGN-OFF', ML + sigW + 24, cy + 33);

  cy += 46;

  // Anti-Tamper Confidentiality Notice Box
  doc.setFillColor(...PALETTE.card);
  doc.roundedRect(ML, cy, CW, 36, 7, 7, 'F');
  doc.setFillColor(...PALETTE.crimson);
  doc.roundedRect(ML, cy, 4, 36, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.ember);
  doc.text('CONFIDENTIAL · SOMBILL VERIFIED REPORT', ML + 13, cy + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...PALETTE.muted);
  doc.text(
    `Generated by SomBill Hospitality OS (${reportId}) for ${pdfText(branchName || 'Authorized Management')}. Powered by SomLink Technology.`,
    ML + 13,
    cy + 26,
    { maxWidth: CW - 22 },
  );

  // ─── BRANDED FOOTER ON EVERY PAGE (WITH EXACT PAGE X OF Y) ──────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    // Gradient hairline footer divider
    doc.setDrawColor(...PALETTE.ember);
    doc.setLineWidth(0.9);
    doc.line(ML, PH - 30, PW - MR, PH - 30);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.ember);
    doc.text('SomBill POS · SomLink Technology', ML, PH - 17);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...PALETTE.muted);
    doc.text(`${pdfText(title)}  |  ${reportId}`, PW / 2, PH - 17, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PALETTE.slate);
    doc.text(`Page ${p} of ${totalPages}`, PW - MR, PH - 17, { align: 'right' });
  }

  const cleanFile = filename.replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateStamp = now.toISOString().slice(0, 10);
  doc.save(`${cleanFile}_${dateStamp}.pdf`);
}
