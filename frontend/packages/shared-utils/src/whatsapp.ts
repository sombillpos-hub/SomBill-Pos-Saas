import { formatDateTime, formatMoney, PAYMENT_METHOD_LABEL } from './format';
import type { PaymentMethod } from '@sombill/shared-types/types';

/** Normalizes Somali (+252 / 063 / 061 / 065) or international phone numbers into wa.me digits. */
export function normalizeWhatsAppPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Local Somali numbers like 063xxxxxxx, 061xxxxxxx, 065xxxxxxx -> 25263xxxxxxx
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    digits = `252${digits.slice(1)}`;
  }
  return digits.replace(/\D/g, '');
}

/** Opens WhatsApp Web / App with a pre-filled message. If phone is blank, lets the user pick a contact. */
export function openWhatsApp(phone: string | null | undefined, message: string): void {
  const digits = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  const url = digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Reads the branch's saved WhatsApp support/owner line from local terminal prefs (if configured). */
export function readBranchWhatsAppPhone(restaurantId: string): string {
  try {
    const raw = localStorage.getItem(`sombill.branch_prefs.${restaurantId}`);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { whatsappSupportLine?: string };
    return parsed.whatsappSupportLine?.trim() ?? '';
  } catch {
    return '';
  }
}

export interface WhatsAppReceiptInput {
  restaurantName: string;
  currency: string;
  timezone: string;
  orderNumber: number;
  createdAt: string;
  tableLabel?: string | null;
  receiptNumber?: string | null;
  items: Array<{ name: string; quantity: number; lineTotal: number }>;
  subtotal: number;
  taxAmount: number;
  discountAmount?: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethods?: PaymentMethod[];
  footer?: string | null;
}

export function formatWhatsAppReceipt(d: WhatsAppReceiptInput): string {
  const money = (v: number) => formatMoney(v, d.currency);
  const lines: string[] = [
    `*${d.restaurantName}*`,
    d.receiptNumber ? `Receipt: *${d.receiptNumber}*` : `Order: *#${d.orderNumber}*`,
    `Date: ${formatDateTime(d.createdAt, d.timezone)}`,
  ];
  if (d.tableLabel) lines.push(`Table: ${d.tableLabel}`);
  lines.push('------------------------------');
  for (const it of d.items) {
    lines.push(`${it.quantity}x ${it.name} — ${money(it.lineTotal)}`);
  }
  lines.push('------------------------------');
  lines.push(`Subtotal: ${money(d.subtotal)}`);
  if ((d.discountAmount ?? 0) > 0) lines.push(`Discount: -${money(d.discountAmount ?? 0)}`);
  if (d.taxAmount > 0) lines.push(`Tax: ${money(d.taxAmount)}`);
  lines.push(`*GRAND TOTAL: ${money(d.total)}*`);
  lines.push(`Paid: ${money(d.amountPaid)}`);
  if (d.balanceDue > 0) lines.push(`*Balance Due: ${money(d.balanceDue)}*`);
  if (d.paymentMethods?.length) {
    const labels = [...new Set(d.paymentMethods)].map((m) => PAYMENT_METHOD_LABEL[m] ?? m);
    lines.push(`Payment: ${labels.join(', ')}`);
  }
  lines.push('------------------------------');
  lines.push(d.footer?.trim() || 'Thank you for dining with us! · SomBill POS');
  return lines.join('\n');
}

export interface WhatsAppZReportInput {
  restaurantName: string;
  currency: string;
  timezone: string;
  cashierName: string;
  shiftLabel?: string | null;
  openedAt: string;
  closedAt?: string | null;
  openingCash: number;
  cashSales: number;
  mobileSales: number;
  cardSales: number;
  refunds: number;
  expectedCash: number;
  countedCash?: number | null;
  variance?: number | null;
}

export function formatWhatsAppZReport(d: WhatsAppZReportInput): string {
  const money = (v: number) => formatMoney(v, d.currency);
  const totalSales = d.cashSales + d.mobileSales + d.cardSales;
  const lines: string[] = [
    `*${d.restaurantName} — SHIFT Z-REPORT*`,
    `Cashier: ${d.cashierName}${d.shiftLabel ? ` (${d.shiftLabel})` : ''}`,
    `Opened: ${formatDateTime(d.openedAt, d.timezone)}`,
  ];
  if (d.closedAt) lines.push(`Closed: ${formatDateTime(d.closedAt, d.timezone)}`);
  lines.push('------------------------------');
  lines.push(`Opening Float: ${money(d.openingCash)}`);
  lines.push(`Cash Sales: ${money(d.cashSales)}`);
  lines.push(`Mobile Money (ZAAD/eDahab): ${money(d.mobileSales)}`);
  lines.push(`Card Sales: ${money(d.cardSales)}`);
  if (d.refunds > 0) lines.push(`Refunds: -${money(d.refunds)}`);
  lines.push(`*Total Net Sales: ${money(totalSales - d.refunds)}*`);
  lines.push('------------------------------');
  lines.push(`Expected Cash in Drawer: ${money(d.expectedCash)}`);
  if (d.countedCash != null) lines.push(`Counted Cash: ${money(d.countedCash)}`);
  if (d.variance != null) {
    const sign = d.variance > 0 ? '+' : '';
    lines.push(`*Variance: ${sign}${money(d.variance)}*`);
  }
  lines.push('------------------------------');
  lines.push('Generated live by SomBill POS');
  return lines.join('\n');
}

export interface WhatsAppCreditStatementInput {
  restaurantName: string;
  currency: string;
  timezone: string;
  customerName: string;
  totalPurchases: number;
  outstandingBalance: number;
  unpaidOrders: Array<{ orderNumber: number; createdAt: string; total: number; balance: number }>;
}

export function formatWhatsAppCreditStatement(d: WhatsAppCreditStatementInput): string {
  const money = (v: number) => formatMoney(v, d.currency);
  const lines: string[] = [
    `*${d.restaurantName} — Account Statement*`,
    `Customer: *${d.customerName}*`,
    `Total Purchases: ${money(d.totalPurchases)}`,
    `*Outstanding Balance (Deyn): ${money(d.outstandingBalance)}*`,
  ];
  if (d.unpaidOrders.length > 0) {
    lines.push('------------------------------');
    lines.push('*Unpaid Orders:*');
    for (const o of d.unpaidOrders.slice(0, 15)) {
      lines.push(`• #${o.orderNumber} (${formatDateTime(o.createdAt, d.timezone)}) — Due: ${money(o.balance)}`);
    }
    if (d.unpaidOrders.length > 15) {
      lines.push(`…and ${d.unpaidOrders.length - 15} more unpaid order(s).`);
    }
  }
  lines.push('------------------------------');
  lines.push('Please settle at your convenience via Cash, ZAAD, or eDahab. Thank you! · SomBill POS');
  return lines.join('\n');
}
