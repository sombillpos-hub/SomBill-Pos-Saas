import { useState } from 'react';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { ORDER_TYPE_LABEL, PAYMENT_METHOD_LABEL } from '@sombill/shared-utils/format';
import { totals, type ReceiptData } from '../features/receiptModel';

const fmt = (n: number, cur: string) => {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(
      n,
    );
  } catch {
    return `${cur} ${n.toFixed(2)}`;
  }
};

/** Deterministic crisp SVG barcode for thermal receipt verification (prints sharp at 203/300 DPI). */
function ReceiptBarcode({ code }: { code: string }) {
  const bars: Array<{ x: number; w: number }> = [];
  let x = 2;
  for (let i = 0; i < code.length; i++) {
    const ch = code.charCodeAt(i);
    for (let b = 0; b < 5; b++) {
      const bit = (ch >> b) & 1;
      const w = bit ? 2.4 : 1.1;
      if (bit || (i + b) % 2 === 0) {
        bars.push({ x, w });
      }
      x += w + 1.3;
    }
  }
  const totalW = Math.max(x + 2, 120);
  return (
    <svg
      viewBox={`0 0 ${totalW} 32`}
      className="mx-auto h-8 w-full max-w-[56mm]"
      role="img"
      aria-label={`Verification barcode ${code}`}
    >
      {bars.map((bar, idx) => (
        <rect key={idx} x={bar.x} y={0} width={bar.w} height={32} fill="#000" />
      ))}
    </svg>
  );
}

/**
 * Industry-standard 80mm (72mm printable) or 58mm (52mm printable) thermal POS receipt.
 * Used for both on-screen live preview and continuous thermal paper printing.
 */
export function ReceiptView({
  d,
  paperWidth = 80,
  bilingual,
}: {
  d: ReceiptData;
  paperWidth?: 80 | 58;
  bilingual?: boolean;
}) {
  const { lang } = useDashboardLang();
  const isAr = bilingual ?? lang === 'ar';
  const [logoOk, setLogoOk] = useState(true);
  const m = (n: number) => fmt(n, d.restaurant.currency);
  const t = totals(d);
  const activeItems = d.items.filter((i) => !i.is_voided);
  const totalQty = activeItems.reduce((s, i) => s + Number(i.quantity || 0), 0);
  const netPaid = Math.max(t.paid - t.refunded, 0);
  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: d.restaurant.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d.printedAt);

  const verifyCode = `SB-${d.order.order_number}-${d.receiptNumber ?? 'BILL'}`;
  const slshRate = (() => {
    try {
      const raw = d.restaurant.id ? localStorage.getItem(`sombill.owner.pulse.v1.${d.restaurant.id}`) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as { slshRate?: number };
        if (typeof parsed.slshRate === 'number' && parsed.slshRate > 0) return parsed.slshRate;
      }
    } catch {
      /* ignore */
    }
    return 11800;
  })();
  const slshApprox =
    d.restaurant.currency === 'USD' && Number(d.order.total) > 0
      ? Math.round(Number(d.order.total) * slshRate).toLocaleString('en-US')
      : null;
  const logoSrc = d.restaurant.logo_url || '/branding/sombill-logo.png';

  const statusLabel =
    d.kind === 'bill'
      ? isAr
        ? 'فاتورة أولية · غير مدفوعة'
        : 'PROFORMA · UNPAID'
      : t.balance <= 0
        ? isAr
          ? 'مدفوع بالكامل · PAID'
          : 'PAID IN FULL'
        : netPaid > 0
          ? isAr
            ? 'دفع جزئي · PARTIAL'
            : 'PARTIAL PAYMENT'
          : isAr
            ? 'غير مدفوع · UNPAID'
            : 'UNPAID';

  const L = (en: string, ar: string) => (isAr ? `${ar} · ${en}` : en);

  const Row = ({ l, r, b, muted }: { l: string; r: string; b?: boolean; muted?: boolean }) => (
    <div className={`flex justify-between gap-2 ${b ? 'font-bold' : ''} ${muted ? 'text-neutral-700' : ''}`}>
      <span className="min-w-0 break-words">{l}</span>
      <span className="shrink-0 tabular-nums">{r}</span>
    </div>
  );

  return (
    <div
      className={`receipt relative mx-auto bg-white px-[3.5mm] py-[4mm] font-mono leading-[1.38] text-black ${
        paperWidth === 58 ? 'w-[52mm] text-[10px]' : 'w-[72mm] text-[11.5px]'
      }`}
      data-testid="receipt"
    >
      {/* Top solid thermal register stripe */}
      <div className="mb-2.5 h-[3px] w-full bg-black" />

      {/* Brand & Branch Header */}
      <div className="text-center">
        {logoOk && (
          <img
            src={logoSrc}
            alt={d.restaurant.name}
            className="mx-auto mb-1.5 h-11 max-w-[44mm] object-contain grayscale contrast-125"
            onError={() => setLogoOk(false)}
          />
        )}
        <p className="text-[15px] font-black tracking-tight uppercase">{d.restaurant.name}</p>
        {d.restaurant.address && <p className="mt-0.5 text-[10.5px] font-medium">{d.restaurant.address}</p>}
        {d.restaurant.phone && <p className="text-[10.5px] font-medium">Tel: {d.restaurant.phone}</p>}
        {d.restaurant.receipt_header && (
          <p className="mt-1.5 border-t border-dotted border-black pt-1 text-[10px] italic">
            {d.restaurant.receipt_header}
          </p>
        )}
      </div>

      {/* High-contrast Document Classification Ribbon */}
      <div className="my-2.5 rounded-[2px] bg-black px-2 py-1.5 text-center text-white">
        <p className="text-[10.5px] font-black tracking-[0.14em] uppercase">
          {d.kind === 'receipt'
            ? L('OFFICIAL TAX RECEIPT', 'فاتورة ضريبية رسمية')
            : d.kind === 'bill'
              ? L('PROFORMA CUSTOMER BILL', 'فاتورة طلب أولية')
              : L('TRANSACTION VOUCHER', 'إيصال معاملة')}
        </p>
        {d.kind === 'bill' && (
          <p className="mt-0.5 text-[8.5px] font-semibold tracking-wider text-neutral-300 uppercase">
            {isAr ? 'ليست فاتورة ضريبية · تُقدم للكاشير' : 'Not a tax receipt · Present to cashier'}
          </p>
        )}
        {d.reprint && d.reprint > 1 && (
          <p className="mt-0.5 text-[9px] font-extrabold tracking-widest text-neutral-200 uppercase">
            {isAr ? `*** نسخة معاد طباعتها #${d.reprint} ***` : `*** REPRINT COPY #${d.reprint} ***`}
          </p>
        )}
      </div>

      {/* Structured Receipt Metadata Box */}
      <div className="space-y-0.5 rounded-[2px] border border-black/80 px-2 py-1.5 text-[10.5px]">
        {d.receiptNumber !== null && <Row l={L('Receipt #', 'الإيصال')} r={`#${String(d.receiptNumber).padStart(5, '0')}`} b />}
        <Row l={L('Order #', 'الطلب')} r={`#${d.order.order_number}`} b />
        <Row l={L('Date & Time', 'التاريخ')} r={when} />
        <Row l={L('Cashier', 'الكاشير')} r={d.cashierName} />
        <Row
          l={
            d.tableNumber
              ? ((d.order as { merged_table_numbers?: number[] }).merged_table_numbers?.length ?? 0) > 0
                ? L('Tables', 'الطاولات')
                : L('Table', 'الطاولة')
              : L('Service', 'الخدمة')
          }
          r={
            d.tableNumber
              ? [
                  d.tableNumber,
                  ...((d.order as { merged_table_numbers?: number[] }).merged_table_numbers ?? []),
                ].join(', ')
              : ORDER_TYPE_LABEL[d.order.order_type]
          }
          b
        />
        <Row l={L('Items', 'الأصناف')} r={`${activeItems.length} · ${totalQty} qty`} />
        <div className="mt-1 flex items-center justify-between border-t border-dotted border-black/60 pt-1">
          <span className="text-[10px] font-bold uppercase">{L('Status', 'الحالة')}</span>
          <span className="rounded-[2px] border border-black px-1.5 py-0.5 text-[9.5px] font-black tracking-wider uppercase">
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Itemized Table Header */}
      <div className="my-2 flex justify-between border-y-[1.5px] border-black py-1 text-[10px] font-black uppercase tracking-wider">
        <span>{L('QTY · ITEM', 'الكمية · الصنف')}</span>
        <span>{L('AMOUNT', 'المبلغ')}</span>
      </div>

      {/* Line Items */}
      <div className="space-y-1.5">
        {activeItems.map((it, i) => {
          const itemNote = (it as { notes?: string | null }).notes;
          return (
            <div key={i} className="border-b border-dotted border-black/40 pb-1 last:border-b-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-words font-bold">
                  <span className="mr-1 inline-block rounded-[2px] bg-black px-1 text-[9.5px] font-black text-white">
                    {Number(it.quantity)}×
                  </span>
                  {it.product_name}
                </p>
                <span className="shrink-0 font-bold tabular-nums">{m(Number(it.line_total))}</span>
              </div>
              <p className="pl-5 text-[9.5px] text-neutral-700 tabular-nums">
                @ {m(Number(it.unit_price))} each
              </p>
              {itemNote && <p className="pl-5 text-[9.5px] italic">↳ {itemNote}</p>}
            </div>
          );
        })}
      </div>

      {/* Financial Summary */}
      <hr className="my-2 border-dashed border-black" />
      <div className="space-y-0.5 text-[11px]">
        <Row l={L('Subtotal', 'المجموع الفرعي')} r={m(Number(d.order.subtotal))} />
        {Number(d.order.discount_amount) > 0 && <Row l={L('Discount', 'الخصم')} r={`−${m(Number(d.order.discount_amount))}`} />}
        <Row
          l={`${d.restaurant.tax_label} ${(Number(d.order.tax_rate) * 100).toFixed(0)}%${d.order.tax_inclusive ? ' (incl.)' : ''}`}
          r={m(Number(d.order.tax_amount))}
        />
      </div>

      {/* High-Contrast GRAND TOTAL Bar */}
      <div className="my-2 rounded-[2px] bg-black px-2 py-2 text-[14.5px] text-white">
        <Row l={L('GRAND TOTAL', 'الإجمالي')} r={m(Number(d.order.total))} b />
      </div>

      {/* Dual-Currency SLSH Reference */}
      {slshApprox && (
        <p className="mb-2 text-center text-[10px] font-bold tracking-wide text-neutral-800">
          ≈ {slshApprox} SLSH <span className="font-normal">(1 USD = {slshRate.toLocaleString('en-US')})</span>
        </p>
      )}

      {/* Settlement & Payment Details */}
      {d.kind !== 'bill' && (
        <div className="space-y-1 text-[10.5px]">
          <p className="border-b border-dotted border-black pb-0.5 text-[9.5px] font-black uppercase tracking-wider">
            Payment Settlement
          </p>
          {d.payments
            .filter((p) => p.status !== 'failed')
            .map((p, i) => (
              <div key={i} className="mb-1">
                <Row
                  l={`${p.kind === 'refund' ? 'Refund · ' : ''}${PAYMENT_METHOD_LABEL[p.method]}${p.status === 'pending' ? ' (unverified)' : ''}`}
                  r={`${p.kind === 'refund' ? '−' : ''}${m(Number(p.amount))}`}
                  b
                />
                {p.reference && <p className="pl-2 text-[9.5px]">Ref: {p.reference}</p>}
                {p.transaction_number != null && <p className="pl-2 text-[9.5px]">Txn #: #{p.transaction_number}</p>}
                {p.amount_received != null && (
                  <div className="mt-0.5 pl-2">
                    <Row l="Cash tendered" r={m(Number(p.amount_received))} muted />
                    <Row l="CHANGE DUE" r={m(Number(p.change_given ?? 0))} b />
                  </div>
                )}
              </div>
            ))}
          <hr className="my-1.5 border-dotted border-black" />
          <Row l={L('Total paid', 'المدفوع')} r={m(netPaid)} b />
          {t.pending > 0 && <Row l={L('Awaiting verification', 'بانتظار التأكيد')} r={m(t.pending)} />}
          <Row l={L('Balance due', 'المتبقي')} r={t.balance <= 0 ? `${m(0)} (SETTLED)` : m(t.balance)} b />
        </div>
      )}

      {/* Verification Barcode & Official Footer */}
      <hr className="my-2.5 border-dashed border-black" />
      <div className="text-center">
        <ReceiptBarcode code={verifyCode} />
        <p className="mt-1 text-[9px] font-bold tracking-[0.14em] uppercase">REF: {verifyCode}</p>
        <p className="mt-2 text-[11px] font-extrabold">
          {d.restaurant.receipt_footer || (isAr ? 'شكراً لزيارتكم · Thank you for dining with us!' : 'Thank you for dining with us!')}
        </p>
        <p className="mt-1 text-[9px] tracking-wide text-neutral-700">
          Powered by SomBill Hospitality OS · SomLink
        </p>
      </div>

      {/* Decorative serrated tear-off edge for screen preview */}
      <div
        aria-hidden
        className="no-print mt-3 h-2 w-full opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 4px 8px, transparent 3.5px, #000 3.6px, #000 4px, transparent 4.1px)',
          backgroundSize: '8px 8px',
        }}
      />
    </div>
  );
}
