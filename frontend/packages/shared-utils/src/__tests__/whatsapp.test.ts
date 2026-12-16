import { describe, expect, it } from 'vitest';
import {
  formatWhatsAppCreditStatement,
  formatWhatsAppReceipt,
  formatWhatsAppZReport,
  normalizeWhatsAppPhone,
} from '../whatsapp';

describe('whatsapp helpers', () => {
  it('normalizes Somali local and international numbers', () => {
    expect(normalizeWhatsAppPhone('+252 63 8486667')).toBe('252638486667');
    expect(normalizeWhatsAppPhone('063-848-6667')).toBe('252638486667');
    expect(normalizeWhatsAppPhone('00252615000111')).toBe('252615000111');
    expect(normalizeWhatsAppPhone('')).toBe('');
  });

  it('formats receipt, Z-Report, and customer credit statements cleanly', () => {
    const receipt = formatWhatsAppReceipt({
      restaurantName: 'SomBill POS',
      currency: 'USD',
      timezone: 'Africa/Mogadishu',
      orderNumber: 42,
      createdAt: '2026-12-16T10:00:00Z',
      tableLabel: 'Table 5',
      items: [{ name: 'Beef Suqaar', quantity: 2, lineTotal: 10 }],
      subtotal: 10,
      taxAmount: 0.5,
      total: 10.5,
      amountPaid: 10.5,
      balanceDue: 0,
      paymentMethods: ['zaad'],
    });
    expect(receipt).toContain('*SomBill POS*');
    expect(receipt).toContain('2x Beef Suqaar');
    expect(receipt).toContain('*GRAND TOTAL: $10.50*');

    const z = formatWhatsAppZReport({
      restaurantName: 'SomBill POS',
      currency: 'USD',
      timezone: 'Africa/Mogadishu',
      cashierName: 'Amina',
      openedAt: '2026-12-16T08:00:00Z',
      openingCash: 50,
      cashSales: 120,
      mobileSales: 80,
      cardSales: 0,
      refunds: 5,
      expectedCash: 165,
      countedCash: 165,
      variance: 0,
    });
    expect(z).toContain('SHIFT Z-REPORT');
    expect(z).toContain('*Total Net Sales: $195.00*');

    const stmt = formatWhatsAppCreditStatement({
      restaurantName: 'SomBill POS',
      currency: 'USD',
      timezone: 'Africa/Mogadishu',
      customerName: 'Mohamed Ali',
      totalPurchases: 120,
      outstandingBalance: 35,
      unpaidOrders: [{ orderNumber: 12, createdAt: '2026-12-15T12:00:00Z', total: 35, balance: 35 }],
    });
    expect(stmt).toContain('*Outstanding Balance (Deyn): $35.00*');
    expect(stmt).toContain('#12');
  });
});
