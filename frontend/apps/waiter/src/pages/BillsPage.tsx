import { useEffect, useRef, useState } from 'react';
import { revealIfStacked } from '@sombill/shared-hooks/useMediaQuery';
import { useSearchParams } from 'react-router-dom';
import { BellRing, CheckCircle2, FileText, MessageCircle, Printer, Receipt, Undo2 } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { fetchTables } from '@sombill/api-client/queries';
import { formatDateTime, formatMoney, PAYMENT_METHOD_LABEL } from '@sombill/shared-utils/format';
import { downloadReceiptPdf } from '@sombill/shared-utils/receiptPdf';
import { printDocument } from '@sombill/shared-utils/print';
import { formatWhatsAppReceipt, openWhatsApp } from '@sombill/shared-utils/whatsapp';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { orderBalance } from '@sombill/shared-utils/reports';
import { cn } from '@sombill/shared-utils/cn';
import type { Order, OrderItem, Payment } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard, type Tone } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { fetchActiveOrders } from '@sombill/api-client/orderData';
import {
  BILL_STATE_LABEL,
  billState,
  canActOnOrder,
  canCancelBill,
  canRequestBill,
  type BillState,
} from '@sombill/shared-utils/posRules';

const TONE: Record<BillState, Tone> = {
  not_requested: 'gray',
  requested: 'purple',
  processing: 'blue',
  partially_paid: 'orange',
  paid: 'green',
  closed: 'green',
  cancelled: 'red',
};

export default function BillsPage() {
  const r = useRestaurant();
  const { session, role } = useAuth();
  const uid = session?.user.id;
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('order');
  const [confirm, setConfirm] = useState<'request' | 'cancel' | null>(null);
  const billRef = useRef<HTMLDivElement>(null);
  const money = (n: number) => formatMoney(n, r.currency);

  const list = useQuery(async () => {
    const [active, tables] = await Promise.all([fetchActiveOrders(r.id), fetchTables(r.id)]);
    let orders = active.filter((o) => canActOnOrder(o, uid, role, r.settings));
    if (selectedId && !orders.some((o) => o.id === selectedId)) {
      const extra = unwrap(
        await supabase.from('orders').select('*').eq('id', selectedId).maybeSingle(),
      ) as Order | null;
      if (extra) orders = [extra, ...orders];
    }
    return { orders, tables: new Map(tables.map((t) => [t.id, t.table_number])) };
  }, [r.id, uid, selectedId]);
  const detail = useQuery(async () => {
    if (!selectedId) return null;
    const [o, items, payments] = await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('id', selectedId)
        .maybeSingle()
        .then((x) => unwrap(x) as Order | null),
      supabase
        .from('order_items')
        .select('*')
        .eq('order_id', selectedId)
        .order('created_at')
        .then((x) => unwrap(x) as OrderItem[]),
      supabase
        .from('payments')
        .select('*')
        .eq('order_id', selectedId)
        .order('created_at')
        .then((x) => unwrap(x) as Payment[]),
    ]);
    return o ? { o, items, payments } : null;
  }, [selectedId]);
  useRealtime(['orders', 'payments', 'order_items'], r.id, () => {
    void list.reload();
    void detail.reload();
  });
  useEffect(() => {
    if (!selectedId && list.data?.orders[0]) setParams({ order: list.data.orders[0].id }, { replace: true });
  }, [list.data, selectedId, setParams]);

  const o = detail.data?.o ?? null;
  const run = async (kind: 'request' | 'cancel') => {
    if (!o) return;
    const { error } = await supabase.rpc(kind === 'request' ? 'request_bill' : 'cancel_bill_request', {
      p_order: o.id,
    });
    if (error) throw new Error(friendlyError(error));
    toast.success(
      kind === 'request'
        ? `Bill requested for order #${o.order_number}. The cashier has been notified.`
        : 'Bill request cancelled.',
    );
    setConfirm(null);
    await Promise.all([detail.reload(), list.reload()]);
  };

  const openOrders = list.data?.orders ?? [];
  const requestedCount = openOrders.filter((x) => billState(x) === 'requested').length;
  const openUnpaidCount = openOrders.filter((x) => x.payment_status !== 'paid').length;
  const openBalanceTotal = openOrders.reduce((s, x) => s + orderBalance(x), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Service · Table Checkouts"
        title="Bills"
        description="Request bills and follow the cashier’s progress. Payments are recorded only by the cashier."
        actions={
          <ExportMenu
            filename="waiter-bills"
            title="Waiter Open Bills"
            subtitle="Active table checkouts"
            branchName={r.name}
            disabled={!openOrders.length}
            headers={['Order #', 'Table', 'Total', 'Balance', 'Bill State']}
            rows={() =>
              openOrders.map((x) => [
                `#${x.order_number}`,
                x.table_id ? `Table ${list.data?.tables.get(x.table_id) ?? ''}` : 'Takeaway',
                formatMoney(x.total, r.currency),
                formatMoney(orderBalance(x), r.currency),
                BILL_STATE_LABEL[billState(x)],
              ])
            }
          />
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          loading={list.loading && !list.data}
          label="Open unpaid bills"
          value={openUnpaidCount}
          tone="red"
          icon={<Receipt className="h-5 w-5" />}
        />
        <StatCard
          loading={list.loading && !list.data}
          label="Bill requested"
          value={requestedCount}
          tone="orange"
          icon={<BellRing className="h-5 w-5" />}
        />
        <StatCard
          loading={list.loading && !list.data}
          label="Total due on floor"
          value={formatMoney(openBalanceTotal, r.currency)}
          sub={
            r.currency === 'USD'
              ? `≈ ${Math.round(openBalanceTotal * 11800).toLocaleString('en-US')} SLSH`
              : `${openOrders.length} active check${openOrders.length === 1 ? '' : 's'}`
          }
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>
      {list.error ? (
        <div className="card">
          <ErrorState message={list.error} onRetry={list.reload} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <Card title="Open bills" bodyClassName="p-0" className="h-fit overflow-hidden">
            {list.loading && !list.data ? (
              <div className="p-4">
                <Skeleton className="h-32 w-full" />
              </div>
            ) : !list.data?.orders.length ? (
              <EmptyState title="No open orders" message="Bills appear here for orders you are serving." />
            ) : (
              <ul className="max-h-[68vh] divide-y divide-slate-100 overflow-y-auto [[data-sb-theme='obsidian']_&]:divide-white/10">
                {list.data.orders.map((x) => {
                  const active = x.id === selectedId;
                  const state = billState(x);
                  const bal = orderBalance(x);
                  return (
                    <li key={x.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setParams({ order: x.id });
                          revealIfStacked(billRef.current, '(max-width: 1023px)');
                        }}
                        aria-current={active}
                        className={cn(
                          'group relative flex min-h-[72px] w-full items-center justify-between gap-3 border-l-4 px-4 py-3.5 text-left transition-all',
                          active
                            ? "border-l-orange-500 bg-orange-50/85 [[data-sb-theme='obsidian']_&]:bg-orange-500/15"
                            : "border-l-transparent hover:bg-slate-50/90 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.04]",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <b
                              className={cn(
                                'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-extrabold tabular-nums',
                                active
                                  ? 'bg-orange-500 text-white shadow-sm'
                                  : "bg-slate-100 text-slate-900 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-white",
                              )}
                            >
                              #{x.order_number}
                            </b>
                            <span className="text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                              {x.table_id ? `Table ${list.data!.tables.get(x.table_id)}` : 'Takeaway'}
                            </span>
                          </span>
                          <span className="mt-1.5 block">
                            <Badge tone={TONE[state]}>{BILL_STATE_LABEL[state]}</Badge>
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-base font-extrabold tabular-nums text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                            {money(x.total)}
                          </span>
                          {bal > 0 && bal < Number(x.total) && (
                            <span className="block text-[11px] font-semibold tabular-nums text-orange-600 [[data-sb-theme='obsidian']_&]:text-orange-400">
                              due {money(bal)}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <div ref={billRef} className="scroll-mt-20">
            <Card
              title={
                o
                  ? `Bill · Order #${o.order_number}${o.table_id ? ` · Table ${list.data?.tables.get(o.table_id) ?? ''}` : ''}`
                  : 'Bill'
              }
            >
              {detail.loading && !detail.data ? (
                <Skeleton className="h-64 w-full" />
              ) : !o ? (
                <EmptyState title="Select a bill" message="Select an order on the left to view its bill and actions." />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={TONE[billState(o)]}>{BILL_STATE_LABEL[billState(o)]}</Badge>
                      {o.bill_requested_at && (
                        <span className="text-xs font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                          Requested {formatDateTime(o.bill_requested_at, r.timezone)}
                        </span>
                      )}
                      {o.bill_acknowledged_at && (
                        <span className="text-xs font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                          · Cashier started {formatDateTime(o.bill_acknowledged_at, r.timezone)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      {detail.data!.items.filter((i) => !i.is_voided).length} item
                      {detail.data!.items.filter((i) => !i.is_voided).length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200/80 [[data-sb-theme='obsidian']_&]:border-white/10">
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-200/80 bg-slate-50/90 text-xs uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:text-slate-400">
                            <th className="px-4 py-2.5 text-left font-bold">Item</th>
                            <th className="px-3 py-2.5 text-right font-bold">Qty</th>
                            <th className="px-3 py-2.5 text-right font-bold">Unit</th>
                            <th className="px-4 py-2.5 text-right font-bold">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/10">
                          {detail
                            .data!.items.filter((i) => !i.is_voided)
                            .map((i) => (
                              <tr
                                key={i.id}
                                className="transition-colors hover:bg-slate-50/70 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.03]"
                              >
                                <td className="px-4 py-3 font-medium text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-100">
                                  {i.product_name}
                                </td>
                                <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                                  {Number(i.quantity)}
                                </td>
                                <td className="px-3 py-3 text-right tabular-nums text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                                  {money(i.unit_price)}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                                  {money(i.line_total)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <dl
                    className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-sm [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03]"
                    aria-label="Bill totals"
                  >
                    <div className="flex justify-between">
                      <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Subtotal</dt>
                      <dd className="font-medium tabular-nums text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                        {money(o.subtotal)}
                      </dd>
                    </div>
                    {o.discount_amount > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                          Discount (authorised)
                        </dt>
                        <dd className="font-medium tabular-nums text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                          −{money(o.discount_amount)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <dt className="text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                        {r.tax_label} {(o.tax_rate * 100).toFixed(0)}%{o.tax_inclusive ? ' (included)' : ''}
                      </dt>
                      <dd className="font-medium tabular-nums text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
                        {money(o.tax_amount)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-slate-200/80 pt-2.5 text-base font-bold text-brand-navy [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:text-white">
                      <dt>Grand total</dt>
                      <dd className="tabular-nums">{money(o.total)}</dd>
                    </div>
                    {detail
                      .data!.payments.filter((p) => p.status === 'succeeded')
                      .map((p) => (
                        <div
                          key={p.id}
                          className={cn(
                            'flex justify-between font-medium',
                            p.kind === 'refund'
                              ? 'text-brand-red'
                              : "text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-400",
                          )}
                        >
                          <dt>
                            {p.kind === 'refund' ? 'Refund' : 'Paid'} · {PAYMENT_METHOD_LABEL[p.method]}
                          </dt>
                          <dd className="tabular-nums">
                            {p.kind === 'refund' ? '+' : '−'}
                            {money(p.amount)}
                          </dd>
                        </div>
                      ))}
                    <div className="flex items-center justify-between rounded-xl border border-orange-200/80 bg-orange-50/70 px-3.5 py-2.5 text-base font-extrabold text-slate-900 [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-orange-500/15 [[data-sb-theme='obsidian']_&]:text-white">
                      <dt>Remaining balance</dt>
                      <dd className="tabular-nums" data-testid="balance">
                        {money(orderBalance(o))}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {canRequestBill(o, uid, role, r.settings) && (
                      <Button
                        variant="orange"
                        className="h-12"
                        icon={<BellRing className="h-5 w-5" />}
                        onClick={() => setConfirm('request')}
                      >
                        Request bill
                      </Button>
                    )}
                    {canCancelBill(o, uid, role, r.settings) && (
                      <Button
                        className="h-12"
                        variant="secondary"
                        icon={<Undo2 className="h-5 w-5" />}
                        onClick={() => setConfirm('cancel')}
                      >
                        Cancel bill request
                      </Button>
                    )}
                    {(o.payment_status === 'paid' || o.status === 'completed') && (
                      <>
                        <Button
                          className="h-12"
                          variant="orange"
                          icon={<Printer className="h-5 w-5" />}
                          onClick={async () => {
                            try {
                              await printDocument(`/waiter-print/receipt/${o.id}`);
                            } catch (e) {
                              toast.error(friendlyError(e));
                            }
                          }}
                        >
                          Print receipt
                        </Button>
                        <Button
                          className="h-12"
                          variant="secondary"
                          icon={<FileText className="h-5 w-5" />}
                          onClick={async () => {
                            try {
                              await downloadReceiptPdf({
                                kind: 'receipt',
                                restaurant: r,
                                order: o,
                                items: detail.data!.items,
                                payments: detail.data!.payments,
                                receiptNumber: null,
                                cashierName: 'Waiter POS',
                                tableNumber: o.table_id ? (list.data?.tables.get(o.table_id) ?? null) : null,
                              });
                              toast.success('80mm Receipt PDF downloaded.');
                            } catch (e) {
                              toast.error(friendlyError(e));
                            }
                          }}
                        >
                          Save 80mm PDF
                        </Button>
                        <Button
                          className="h-12"
                          variant="secondary"
                          icon={<MessageCircle className="h-5 w-5 text-emerald-600" />}
                          onClick={() => {
                            const tbl = o.table_id ? (list.data?.tables.get(o.table_id) ?? null) : null;
                            const text = formatWhatsAppReceipt({
                              restaurantName: r.name,
                              currency: r.currency,
                              timezone: r.timezone,
                              orderNumber: o.order_number,
                              createdAt: o.created_at,
                              tableLabel: tbl ? `Table ${tbl}` : null,
                              items: detail.data!.items
                                .filter((i) => !i.is_voided)
                                .map((i) => ({
                                  name: i.product_name,
                                  quantity: Number(i.quantity),
                                  lineTotal: Number(i.line_total),
                                })),
                              subtotal: Number(o.subtotal),
                              taxAmount: Number(o.tax_amount),
                              discountAmount: Number(o.discount_amount ?? 0),
                              total: Number(o.total),
                              amountPaid: Number(o.amount_paid),
                              balanceDue: orderBalance(o),
                              paymentMethods: detail.data!.payments
                                .filter((p) => p.kind === 'payment' && p.status === 'succeeded')
                                .map((p) => p.method),
                              footer: r.receipt_footer,
                            });
                            openWhatsApp(null, text);
                          }}
                        >
                          WhatsApp
                        </Button>
                      </>
                    )}
                  </div>
                  <p className="rounded-xl border border-slate-200/70 bg-slate-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02] [[data-sb-theme='obsidian']_&]:text-slate-400">
                    {o.payment_status === 'paid'
                      ? 'Receipt available — payment completed by the cashier.'
                      : 'The receipt becomes available once the cashier records full payment.'}
                  </p>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm !== null}
        danger={confirm === 'cancel'}
        title={confirm === 'request' ? 'Request the bill?' : 'Cancel the bill request?'}
        message={
          confirm === 'request'
            ? 'The cashier will be notified. Items can’t be added while the bill is requested.'
            : 'Use this if the guests want to order more. Not possible once the cashier has started.'
        }
        confirmLabel={confirm === 'request' ? 'Request bill' : 'Cancel request'}
        onConfirm={() => run(confirm!)}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
