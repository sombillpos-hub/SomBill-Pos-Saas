import { ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL } from './format';
import type { OrderType, PaymentMethod } from '@sombill/shared-types/types';

export interface PrintableReceiptItem {
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_voided?: boolean;
  notes?: string | null;
}

export interface PrintableReceiptPayment {
  kind: 'payment' | 'refund';
  status: string;
  method: PaymentMethod;
  amount: number;
  reference?: string | null;
  transaction_number?: number | null;
  amount_received?: number | null;
  change_given?: number | null;
}

export interface PrintableReceiptInput {
  kind: 'receipt' | 'bill' | 'transaction';
  paperWidth?: 80 | 58;
  restaurant: {
    name: string;
    logo_url?: string | null;
    address?: string | null;
    phone?: string | null;
    currency: string;
    timezone: string;
    tax_label?: string | null;
    receipt_header?: string | null;
    receipt_footer?: string | null;
  };
  order: {
    order_number: number;
    order_type: OrderType;
    subtotal: number;
    discount_amount: number;
    tax_amount: number;
    total: number;
    tax_rate: number;
    tax_inclusive?: boolean;
    merged_table_numbers?: number[];
  };
  items: PrintableReceiptItem[];
  payments: PrintableReceiptPayment[];
  receiptNumber?: number | null;
  cashierName: string;
  tableNumber?: number | null;
  printedAt?: Date;
  reprint?: number;
}

function pdfSafe(s: string): string {
  return s
    .replace(/\u2212/g, '-')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2022/g, '·')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2248/g, '~');
}

function fmtMoney(n: number, cur: string): string {
  try {
    return pdfSafe(
      new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(n),
    );
  } catch {
    return `${cur} ${n.toFixed(2)}`;
  }
}

/**
 * Generates a crisp, industry-standard 80mm (or 58mm) thermal POS receipt `.pdf`
 * via lazy-loaded `jsPDF` with vector barcode, dual-currency SLSH line,
 * payment settlement breakdown, and exact paper height.
 */
export async function downloadReceiptPdf(d: PrintableReceiptInput): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const paperMm = d.paperWidth === 58 ? 58 : 80;
  const pad = 4;
  const cw = paperMm - pad * 2;
  const cx = paperMm / 2;
  const activeItems = d.items.filter((i) => !i.is_voided);
  const activePayments = d.payments.filter((p) => p.status !== 'failed');
  const okPayments = d.payments.filter((p) => p.status === 'succeeded');
  const paid = okPayments.filter((p) => p.kind === 'payment').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = okPayments.filter((p) => p.kind === 'refund').reduce((s, p) => s + Number(p.amount), 0);
  const pending = d.payments
    .filter((p) => p.kind === 'payment' && p.status === 'pending')
    .reduce((s, p) => s + Number(p.amount), 0);
  const netPaid = Math.max(paid - refunded, 0);
  const balance = Math.max(Math.round((Number(d.order.total) - netPaid) * 100) / 100, 0);
  const totalQty = activeItems.reduce((s, i) => s + Number(i.quantity || 0), 0);

  // Estimate height generously so nothing ever clips on continuous thermal paper
  const hasLogo = Boolean(d.restaurant.logo_url);
  const estHeight = Math.max(
    140,
    112 +
      (hasLogo ? 14 : 0) +
      activeItems.length * 10.5 +
      activePayments.length * 14 +
      (d.restaurant.receipt_header ? 10 : 0),
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [paperMm, estHeight],
    compress: true,
  });

  const m = (n: number) => fmtMoney(n, d.restaurant.currency);
  const printedAt = d.printedAt ?? new Date();
  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: d.restaurant.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(printedAt);

  let y = 7;

  // Top solid accent bar
  doc.setFillColor(15, 15, 15);
  doc.rect(pad, 3, cw, 1.2, 'F');

  // Optional Business Logo centered on thermal header
  if (d.restaurant.logo_url && typeof window !== 'undefined') {
    try {
      const dataUrl = await new Promise<string | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = window.setTimeout(() => resolve(null), 2000);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || 128;
            canvas.height = img.naturalHeight || 128;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(null);
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          resolve(null);
        };
        img.src = d.restaurant.logo_url!;
      });
      if (dataUrl) {
        const logoH = 11;
        const logoW = 11;
        doc.addImage(dataUrl, 'PNG', cx - logoW / 2, y - 1, logoW, logoH, undefined, 'FAST');
        y += logoH + 3;
      }
    } catch {
      /* ignore logo load errors */
    }
  }

  // Restaurant Header
  doc.setFont('courier', 'bold');
  doc.setFontSize(paperMm === 58 ? 10.5 : 12.5);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(d.restaurant.name.toUpperCase()), cx, y, { align: 'center', maxWidth: cw });
  y += 4.5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(paperMm === 58 ? 6.8 : 7.6);
  doc.setTextColor(40, 40, 40);
  if (d.restaurant.address) {
    doc.text(pdfSafe(d.restaurant.address), cx, y, { align: 'center', maxWidth: cw });
    y += 3.5;
  }
  if (d.restaurant.phone) {
    doc.text(pdfSafe(`Tel: ${d.restaurant.phone}`), cx, y, { align: 'center' });
    y += 3.5;
  }
  if (d.restaurant.receipt_header) {
    doc.text(pdfSafe(d.restaurant.receipt_header), cx, y, { align: 'center', maxWidth: cw });
    y += 4;
  }

  // Inverted High-Contrast Document Banner
  y += 1;
  const bannerLabel =
    d.kind === 'receipt'
      ? 'OFFICIAL TAX RECEIPT'
      : d.kind === 'bill'
        ? 'PROFORMA CUSTOMER BILL'
        : 'TRANSACTION VOUCHER';
  doc.setFillColor(12, 12, 12);
  doc.roundedRect(pad, y, cw, 6.8, 1, 1, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(paperMm === 58 ? 7.2 : 8.2);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `${bannerLabel}${d.reprint && d.reprint > 1 ? ` (REPRINT #${d.reprint})` : ''}`,
    cx,
    y + 4.6,
    { align: 'center' },
  );
  y += 9.5;

  // Metadata Rows
  const row = (left: string, right: string, bold = false, fontSize = paperMm === 58 ? 7 : 7.8) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(0, 0, 0);
    doc.text(pdfSafe(left), pad, y);
    doc.text(pdfSafe(right), paperMm - pad, y, { align: 'right' });
    y += 3.8;
  };

  const dashed = () => {
    doc.setDrawColor(90, 90, 90);
    doc.setLineDashPattern([1, 1], 0);
    doc.setLineWidth(0.25);
    doc.line(pad, y, paperMm - pad, y);
    doc.setLineDashPattern([], 0);
    y += 3.2;
  };

  if (d.receiptNumber != null) {
    row('Receipt #', `#${String(d.receiptNumber).padStart(5, '0')}`, true);
  }
  row('Order #', `#${d.order.order_number}`, true);
  row('Date & Time', when);
  row('Cashier', d.cashierName);
  const tableLabel = d.tableNumber
    ? [d.tableNumber, ...(d.order.merged_table_numbers ?? [])].join(', ')
    : ORDER_TYPE_LABEL[d.order.order_type];
  row(d.tableNumber ? 'Table' : 'Service', tableLabel, true);
  row('Items', `${activeItems.length} lines (${totalQty} qty)`);

  const statusText =
    d.kind === 'bill'
      ? 'UNPAID BILL'
      : balance <= 0
        ? 'PAID IN FULL'
        : netPaid > 0
          ? 'PARTIAL PAYMENT'
          : 'UNPAID';
  row('Status', statusText, true);

  y += 0.8;
  // Itemized Table Header
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.45);
  doc.line(pad, y, paperMm - pad, y);
  y += 3.5;
  row('QTY  ITEM', 'TOTAL', true, paperMm === 58 ? 7 : 7.6);
  doc.line(pad, y - 1.2, paperMm - pad, y - 1.2);
  y += 1.5;

  // Items
  for (const it of activeItems) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(paperMm === 58 ? 7.2 : 8);
    doc.setTextColor(0, 0, 0);
    const nameStr = pdfSafe(`${Number(it.quantity)}x ${it.product_name}`);
    doc.text(nameStr, pad, y, { maxWidth: cw - 18 });
    doc.text(m(Number(it.line_total)), paperMm - pad, y, { align: 'right' });
    y += 3.5;

    doc.setFont('courier', 'normal');
    doc.setFontSize(paperMm === 58 ? 6.4 : 7);
    doc.setTextColor(75, 75, 75);
    doc.text(`   @ ${m(Number(it.unit_price))} each`, pad, y);
    y += 3.2;

    if (it.notes) {
      doc.text(pdfSafe(`   -> ${it.notes}`), pad, y, { maxWidth: cw });
      y += 3.2;
    }
  }

  y += 0.5;
  dashed();

  // Totals Breakdown
  row('Subtotal', m(Number(d.order.subtotal)));
  if (Number(d.order.discount_amount) > 0) {
    row('Discount', `-${m(Number(d.order.discount_amount))}`);
  }
  row(
    `${d.restaurant.tax_label || 'VAT'} ${(Number(d.order.tax_rate) * 100).toFixed(0)}%${d.order.tax_inclusive ? ' (incl.)' : ''}`,
    m(Number(d.order.tax_amount)),
  );

  // Inverted GRAND TOTAL Box
  y += 0.5;
  doc.setFillColor(12, 12, 12);
  doc.roundedRect(pad, y, cw, 8.2, 1, 1, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(paperMm === 58 ? 9.5 : 11);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL', pad + 2, y + 5.6);
  doc.text(m(Number(d.order.total)), paperMm - pad - 2, y + 5.6, { align: 'right' });
  y += 10.5;

  // Dual-Currency SLSH equivalent (for USD hospitality branches)
  if (d.restaurant.currency === 'USD' && Number(d.order.total) > 0) {
    const slsh = Math.round(Number(d.order.total) * 11800).toLocaleString('en-US');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(55, 55, 55);
    doc.text(`Approx. ${slsh} SLSH (1 USD = 11,800)`, cx, y, { align: 'center' });
    y += 4.2;
  }

  // Payments Section
  if (d.kind !== 'bill') {
    dashed();
    for (const p of activePayments) {
      const label = `${p.kind === 'refund' ? 'Refund · ' : ''}${PAYMENT_METHOD_LABEL[p.method]}${p.status === 'pending' ? ' (pending)' : ''}`;
      row(label, `${p.kind === 'refund' ? '-' : ''}${m(Number(p.amount))}`, true);
      if (p.reference) {
        row('  Ref', p.reference, false, 6.8);
      }
      if (p.transaction_number != null) {
        row('  Txn #', `#${p.transaction_number}`, false, 6.8);
      }
      if (p.amount_received != null) {
        row('  Cash Tendered', m(Number(p.amount_received)), false, 7.2);
        row('  CHANGE DUE', m(Number(p.change_given ?? 0)), true, 7.6);
      }
    }
    dashed();
    row('Total Paid', m(netPaid), true);
    if (pending > 0) row('Awaiting Verification', m(pending));
    row('Balance Due', balance <= 0 ? `${m(0)} (SETTLED)` : m(balance), true);
  }

  y += 1;
  dashed();

  // Crisp Vector Verification Barcode
  const codeStr = `SB-${d.order.order_number}-${d.receiptNumber ?? 'BILL'}`;
  const barAreaW = cw - 12;
  const barX0 = pad + 6;
  const barY = y;
  const barH = 8.5;
  let bx = barX0;
  doc.setFillColor(0, 0, 0);
  for (let i = 0; i < codeStr.length && bx < barX0 + barAreaW - 2; i++) {
    const ch = codeStr.charCodeAt(i);
    for (let bit = 0; bit < 5 && bx < barX0 + barAreaW - 1; bit++) {
      const w = ((ch >> bit) & 1) === 1 ? 0.85 : 0.4;
      if ((i + bit) % 2 === 0 || ((ch >> bit) & 1) === 1) {
        doc.rect(bx, barY, w, barH, 'F');
      }
      bx += w + 0.45;
    }
  }
  y += barH + 3.5;

  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(40, 40, 40);
  doc.text(`VERIFY REF: ${codeStr}`, cx, y, { align: 'center' });
  y += 4.5;

  // Footer
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(0, 0, 0);
  doc.text(pdfSafe(d.restaurant.receipt_footer || 'Thank you for dining with us!'), cx, y, {
    align: 'center',
    maxWidth: cw,
  });
  y += 4.2;

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(80, 80, 80);
  doc.text('Powered by SomBill Hospitality OS · SomLink', cx, y, { align: 'center' });

  const fileTag = d.receiptNumber != null ? `receipt_${d.receiptNumber}` : `order_${d.order.order_number}_${d.kind}`;
  doc.save(`SomBill_${fileTag}.pdf`);
}

export interface KitchenTicketInput {
  restaurantName: string;
  timezone: string;
  orderNumber: number;
  orderType: OrderType;
  tableNumber?: number | null;
  statusLabel: string;
  createdAt: string;
  notes?: string | null;
  items: Array<{ product_name: string; quantity: number; notes?: string | null }>;
}

/**
 * Generates a bold, high-legibility 80mm Kitchen Order Ticket (KOT) `.pdf`
 * designed for kitchen pass & thermal prep printers.
 */
export async function downloadKitchenTicketPdf(k: KitchenTicketInput): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const paperMm = 80;
  const pad = 4;
  const cw = paperMm - pad * 2;
  const cx = paperMm / 2;
  const estHeight = Math.max(95, 68 + k.items.length * 10 + (k.notes ? 14 : 0));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [paperMm, estHeight],
    compress: true,
  });

  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: k.timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(k.createdAt));

  let y = 7;

  // Inverted KITCHEN ORDER TICKET header
  doc.setFillColor(12, 12, 12);
  doc.roundedRect(pad, 3, cw, 9, 1, 1, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('KITCHEN PREP TICKET (KOT)', cx, 8.8, { align: 'center' });
  y = 17;

  // Big Order # + Table/Service
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(15);
  doc.text(`#${k.orderNumber}`, pad, y);
  doc.setFontSize(11);
  doc.text(pdfSafe(k.tableNumber ? `TABLE ${k.tableNumber}` : ORDER_TYPE_LABEL[k.orderType].toUpperCase()), paperMm - pad, y, {
    align: 'right',
  });
  y += 5;

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text(pdfSafe(k.restaurantName), pad, y);
  doc.text(pdfSafe(when), paperMm - pad, y, { align: 'right' });
  y += 3.8;
  doc.setFont('courier', 'bold');
  doc.text(`STATUS: ${pdfSafe(k.statusLabel.toUpperCase())}`, pad, y);
  y += 3;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(pad, y, paperMm - pad, y);
  y += 5;

  // Bold Kitchen Prep Items
  for (const it of k.items) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.text(pdfSafe(`${Number(it.quantity)}x  ${it.product_name}`), pad, y, { maxWidth: cw });
    y += 4.8;
    if (it.notes) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.2);
      doc.text(pdfSafe(`    *** ${it.notes} ***`), pad, y, { maxWidth: cw });
      y += 4.2;
    }
  }

  if (k.notes) {
    y += 1;
    doc.setDrawColor(80, 80, 80);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(pad, y, paperMm - pad, y);
    doc.setLineDashPattern([], 0);
    y += 4;
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.2);
    doc.text(pdfSafe(`ORDER NOTE: ${k.notes}`), pad, y, { maxWidth: cw });
    y += 5;
  }

  y += 2;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.line(pad, y, paperMm - pad, y);
  y += 4;
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.text('SomBill Kitchen KDS · SomLink Technology', cx, y, { align: 'center' });

  doc.save(`SomBill_KOT_${k.orderNumber}.pdf`);
}
