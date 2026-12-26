import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Eye,
  Flame,
  PlusCircle,
  Printer,
  Receipt,
  Wallet,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { supabase, friendlyError } from '@sombill/api-client/supabase';
import { fetchTables, fetchTableStatus } from '@sombill/api-client/queries';
import { formatDateTime, formatMoney, ORDER_STATUS_LABEL, ORDER_TYPE_LABEL, PAYMENT_STATUS_LABEL } from '@sombill/shared-utils/format';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import type { Order, OrderStatus, OrderType, PaymentStatus } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, type Column } from '@sombill/shared-ui/ui/DataTable';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { OrderStatusBadge, PaymentStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { useCart } from '@sombill/shared-hooks/cart';
import { fetchActiveOrders, fetchItemsFor, itemsByOrder } from '@sombill/api-client/orderData';
import { fetchOrderBundle, printDocument } from '../services/data';
import { BillDetail } from '../components/BillDetail';
import { printCashierKitchenTicket } from './NewSalePage';

type ExtendedOrder = Order & { merged_table_numbers?: number[] };

export default function ActiveOrdersPage() {
  const r = useRestaurant();
  const { session } = useAuth();
  const { t } = useDashboardLang();
  const navigate = useNavigate();
  const toast = useToast();
  const cart = useCart();
  const staff = useStaffDirectory(r.id);
  const [search, setSearch] = useState('');
  const [prep, setPrep] = useState<'' | OrderStatus>('');
  const [pay, setPay] = useState<'' | PaymentStatus>('');
  const [type, setType] = useState<'' | OrderType>('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'waiter' | 'qr'>('all');
  const [viewId, setViewId] = useState<string | null>(null);
  const [moveOrder, setMoveOrder] = useState<Order | null>(null);
  const [targetTableId, setTargetTableId] = useState<string>('');
  const [moving, setMoving] = useState(false);
  const q = useQuery(async () => {
    const [orders, tables, tableStatuses] = await Promise.all([
      fetchActiveOrders(r.id) as Promise<ExtendedOrder[]>,
      fetchTables(r.id),
      fetchTableStatus(r.id),
    ]);
    const items = itemsByOrder(await fetchItemsFor(orders.map((o) => o.id)));
    return {
      orders,
      items,
      tables: new Map(tables.map((t) => [t.id, t.table_number])),
      availableTables: tableStatuses.filter((t) => t.status === 'available'),
    };
  }, [r.id]);

  const confirmMoveTable = async () => {
    if (!moveOrder || !targetTableId) return;
    setMoving(true);
    const { error } = await supabase
      .from('orders')
      .update({ table_id: targetTableId, order_type: 'dine_in' })
      .eq('id', moveOrder.id);
    setMoving(false);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    const newNo = q.data?.tables.get(targetTableId);
    toast.success(`Order #${moveOrder.order_number} moved to Table ${newNo ?? ''}.`);
    setMoveOrder(null);
    setTargetTableId('');
    void q.reload();
  };
  useRealtime(['orders', 'order_items', 'payments'], r.id, () => void q.reload(), { debounceMs: 250 });
  const view = useQuery(() => (viewId ? fetchOrderBundle(viewId) : Promise.resolve(null)), [viewId]);

  const sourceOf = (o: Order): 'Waiter' | 'Cashier' | 'QR Online' => {
    if (o.waiter_id) return 'Waiter';
    if (o.notes?.toLowerCase().includes('qr self-order')) return 'QR Online';
    return o.cashier_id ? 'Cashier' : 'QR Online';
  };

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase().replace(/^#/, '');
    return (q.data?.orders ?? [])
      .filter(
        (o) =>
          (!prep || o.status === prep) &&
          (!pay || o.payment_status === pay) &&
          (!type || o.order_type === type) &&
          (sourceFilter === 'all' ||
            (sourceFilter === 'waiter' && Boolean(o.waiter_id)) ||
            (sourceFilter === 'qr' && sourceOf(o) === 'QR Online')),
      )
      .filter(
        (o) =>
          !t ||
          String(o.order_number) === t ||
          String(q.data!.tables.get(o.table_id ?? '') ?? '') === t ||
          (q.data!.items.get(o.id) ?? []).some((i) => i.product_name.toLowerCase().includes(t)) ||
          staff.nameOf(o.waiter_id).toLowerCase().includes(t),
      );
  }, [q.data, search, prep, pay, type, sourceFilter, staff]);

  const close = async (o: Order) => {
    const { error } = await supabase.rpc('close_paid_order', { p_order: o.id });
    if (error) toast.error(friendlyError(error));
    else {
      toast.success(`Order #${o.order_number} closed.`);
      void q.reload();
      setViewId(null);
    }
  };
  const addItems = (o: Order) => {
    cart.startExistingOrder(o.id, o.table_id);
    navigate('/cashier/new-sale');
  };

  const columns: Column<ExtendedOrder>[] = [
    {
      key: 'no',
      header: 'Order',
      cell: (o) => (
        <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#dc2626]/10 to-[#f97316]/15 px-2.5 py-1 font-mono text-xs font-extrabold text-orange-700 ring-1 ring-orange-500/20 [[data-sb-theme='obsidian']_&]:from-red-500/20 [[data-sb-theme='obsidian']_&]:to-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
          #{o.order_number}
        </span>
      ),
    },
    {
      key: 'table',
      header: 'Table',
      cell: (o) => {
        if (!o.table_id) {
          return (
            <span className="text-xs font-medium text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
          );
        }
        const base = q.data?.tables.get(o.table_id);
        const merged = o.merged_table_numbers ?? [];
        const label = merged.length > 0 ? `T${base} + ${merged.join(', ')}` : `Table ${base}`;
        return (
          <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200">
            {label}
          </span>
        );
      },
    },
    {
      key: 'source',
      header: 'Source',
      cell: (o) => {
        const src = sourceOf(o);
        return <Badge tone={src === 'Waiter' ? 'blue' : src === 'QR Online' ? 'orange' : 'gray'}>{src}</Badge>;
      },
    },
    {
      key: 'waiter',
      header: 'Waiter',
      cell: (o) =>
        o.waiter_id ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-[10px] font-extrabold text-sky-700 [[data-sb-theme='obsidian']_&]:text-sky-300">
              {staff.nameOf(o.waiter_id).slice(0, 1).toUpperCase()}
            </span>
            {staff.nameOf(o.waiter_id)}
          </span>
        ) : (
          <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
        ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (o) => (
        <span className="text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
          {ORDER_TYPE_LABEL[o.order_type]}
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Products',
      cell: (o) => {
        const its = (q.data?.items.get(o.id) ?? []).filter((i) => !i.is_voided);
        const qtySum = its.reduce((s, i) => s + Number(i.quantity || 0), 0);
        const txt = its.map((i) => `${Number(i.quantity)}× ${i.product_name}`).join(', ');
        return (
          <div className="flex items-center gap-2">
            {qtySum > 0 && (
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-slate-600 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-300">
                {qtySum}
              </span>
            )}
            <span
              className="block max-w-[14rem] truncate text-[13px] font-medium text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200"
              title={txt}
            >
              {txt || '—'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'sub',
      header: 'Subtotal',
      align: 'right',
      cell: (o) => (
        <span className="text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
          {formatMoney(o.subtotal, r.currency)}
        </span>
      ),
    },
    {
      key: 'tax',
      header: 'Tax',
      align: 'right',
      cell: (o) => (
        <span className="text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
          {formatMoney(o.tax_amount, r.currency)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (o) => (
        <span className="inline-flex items-center rounded-lg bg-slate-900/[0.04] px-2 py-0.5 font-mono text-[13px] font-extrabold text-slate-900 [[data-sb-theme='obsidian']_&]:bg-white/[0.08] [[data-sb-theme='obsidian']_&]:text-white">
          {formatMoney(o.total, r.currency)}
        </span>
      ),
    },
    { key: 'pay', header: 'Payment', cell: (o) => <PaymentStatusBadge s={o.payment_status} /> },
    { key: 'prep', header: 'Preparation', cell: (o) => <OrderStatusBadge s={o.status} /> },
    {
      key: 'time',
      header: 'Created',
      cell: (o) => (
        <span className="whitespace-nowrap font-mono text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
          {formatDateTime(o.created_at, r.timezone)}
        </span>
      ),
    },
    {
      key: 'act',
      header: '',
      align: 'right',
      cell: (o) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <IconAction label={`View order ${o.order_number}`} onClick={() => setViewId(o.id)}>
            <Eye className="h-5 w-5" />
          </IconAction>
          <IconAction
            label={`Move table for order ${o.order_number}`}
            onClick={() => {
              setMoveOrder(o);
              setTargetTableId('');
            }}
          >
            <ArrowRightLeft className="h-5 w-5" />
          </IconAction>
          {o.payment_status !== 'paid' && (
            <IconAction
              label={`Take payment for ${o.order_number}`}
              onClick={() => navigate(`/cashier/payments?order=${o.id}`)}
            >
              <CreditCard className="h-5 w-5" />
            </IconAction>
          )}
        </div>
      ),
    },
  ];

  const vb = view.data;
  const allOpen = q.data?.orders ?? [];
  const unpaidCount = allOpen.filter((o) => o.payment_status !== 'paid').length;
  const readyCount = allOpen.filter((o) => o.status === 'ready').length;
  const queueValue = allOpen.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const queueSlsh =
    r.currency === 'USD' ? `≈ ${Math.round(queueValue * 11800).toLocaleString('en-US')} SLSH` : undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Point of Sale · Live Queue"
        title="Active Orders"
        description="All open orders from waiters and the counter, updated live."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              filename="active-orders"
              title="Active Orders"
              subtitle="Live cashier order queue"
              branchName={r.name}
              disabled={q.loading && !q.data}
              headers={['Order #', 'Table', 'Type', 'Subtotal', 'Tax', 'Total', 'Status', 'Payment']}
              rows={() =>
                rows.map((o) => [
                  `#${o.order_number}`,
                  o.table_id ? String(q.data?.tables.get(o.table_id) ?? '') : '—',
                  ORDER_TYPE_LABEL[o.order_type],
                  formatMoney(o.subtotal, r.currency),
                  formatMoney(o.tax_amount, r.currency),
                  formatMoney(o.total, r.currency),
                  ORDER_STATUS_LABEL[o.status],
                  PAYMENT_STATUS_LABEL[o.payment_status],
                ])
              }
              kpis={[
                { label: 'Open Orders', value: String(allOpen.length) },
                { label: 'Queue Value', value: formatMoney(queueValue, r.currency) },
              ]}
            />
            <Button icon={<PlusCircle className="h-4 w-4" />} onClick={() => navigate('/cashier/new-sale')}>
              New sale
            </Button>
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          loading={q.loading && !q.data}
          label="Open orders"
          value={allOpen.length}
          icon={<Flame className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Unpaid / partial"
          value={unpaidCount}
          tone="red"
          icon={<AlertCircle className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Ready to serve"
          value={readyCount}
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Open queue value"
          value={formatMoney(queueValue, r.currency)}
          sub={queueSlsh}
          tone="orange"
          icon={<Wallet className="h-5 w-5" />}
        />
      </div>
      <Card bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/80 px-4 pt-3 pb-3 [[data-sb-theme='obsidian']_&]:border-white/10">
          {(
            [
              ['all', 'All Open', '', 'all'],
              ['dine_in', 'Dine-in', 'dine_in', 'all'],
              ['takeaway', 'Takeaway', 'takeaway', 'all'],
              ['delivery', 'Delivery', 'delivery', 'all'],
              ['waiter', 'Waiter Orders', '', 'waiter'],
              ['qr', 'QR Self-Orders', '', 'qr'],
            ] as const
          ).map(([id, label, oType, src]) => {
            const active = type === oType && sourceFilter === src;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setType(oType as '' | OrderType);
                  setSourceFilter(src);
                }}
                className={`h-9 rounded-full border px-3.5 text-xs font-bold transition ${
                  active
                    ? 'border-orange-500 bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-sm shadow-orange-500/25'
                    : "border-slate-300/90 bg-white text-[#1e293b] hover:border-orange-400 hover:bg-orange-50/60 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.05] [[data-sb-theme='obsidian']_&]:text-slate-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-4 md:grid-cols-4">
          <SearchInput value={search} onChange={setSearch} placeholder="Order #, table, waiter or item" />
          <select
            className="input h-11"
            aria-label="Preparation status"
            value={prep}
            onChange={(e) => setPrep(e.target.value as OrderStatus | '')}
          >
            <option value="">{t('All preparation statuses')}</option>
            {(['new', 'accepted', 'preparing', 'ready', 'served'] as OrderStatus[]).map((s) => (
              <option key={s} value={s}>
                {t(ORDER_STATUS_LABEL[s])}
              </option>
            ))}
          </select>
          <select
            className="input h-11"
            aria-label="Payment status"
            value={pay}
            onChange={(e) => setPay(e.target.value as PaymentStatus | '')}
          >
            <option value="">{t('All payment statuses')}</option>
            <option value="unpaid">{t('Unpaid')}</option>
            <option value="partial">{t('Partially paid')}</option>
            <option value="paid">{t('Paid')}</option>
          </select>
          <select
            className="input h-11"
            aria-label="Order type"
            value={type}
            onChange={(e) => setType(e.target.value as OrderType | '')}
          >
            <option value="">{t('All order types')}</option>
            {(['dine_in', 'takeaway', 'delivery'] as OrderType[]).map((s) => (
              <option key={s} value={s}>
                {t(ORDER_TYPE_LABEL[s])}
              </option>
            ))}
          </select>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(o) => o.id}
          loading={q.loading && !q.data}
          error={q.error}
          onRetry={q.reload}
          onRowClick={(o) => setViewId(o.id)}
          empty={<EmptyState title="No active orders" message="New waiter orders appear here instantly." />}
        />
      </Card>
      <Modal
        open={!!viewId}
        onClose={() => setViewId(null)}
        size="lg"
        title={vb ? `Order #${vb.order.order_number}` : 'Order'}
        description={
          vb
            ? `${formatDateTime(vb.order.created_at, r.timezone)}${vb.order.bill_acknowledged_by && vb.order.bill_acknowledged_by !== session?.user.id ? ` · being processed by ${staff.nameOf(vb.order.bill_acknowledged_by)}` : ''}`
            : undefined
        }
        footer={
          vb ? (
            <>
              <Button
                variant="secondary"
                icon={<Printer className="h-4 w-4" />}
                onClick={() =>
                  printCashierKitchenTicket({
                    restaurantName: r.name,
                    orderNumber: vb.order.order_number,
                    tableLabel: vb.table ? `Table ${vb.table.table_number}` : ORDER_TYPE_LABEL[vb.order.order_type],
                    orderNotes: vb.order.notes,
                    items: vb.items
                      .filter((i) => !i.is_voided)
                      .map((i) => ({ name: i.product_name, quantity: Number(i.quantity), notes: i.notes })),
                  })
                }
              >
                Kitchen ticket
              </Button>
              <Button
                variant="secondary"
                icon={<Printer className="h-4 w-4" />}
                onClick={() => void printDocument(`/cashier-print/bill/${vb.order.id}`)}
              >
                Print order
              </Button>
              <Button
                variant="secondary"
                icon={<Receipt className="h-4 w-4" />}
                onClick={() => navigate(`/cashier/bills?order=${vb.order.id}`)}
              >
                Full bill
              </Button>
              {vb.order.status !== 'completed' && vb.order.payment_status !== 'paid' && (
                <Button
                  variant="secondary"
                  icon={<PlusCircle className="h-4 w-4" />}
                  onClick={() => addItems(vb.order)}
                >
                  Add items
                </Button>
              )}
              {vb.order.payment_status === 'paid' && ['ready', 'served'].includes(vb.order.status) && (
                <Button variant="navy" icon={<CheckCheck className="h-4 w-4" />} onClick={() => void close(vb.order)}>
                  Close order
                </Button>
              )}
              {vb.order.payment_status !== 'paid' && (
                <Button
                  variant="orange"
                  icon={<CreditCard className="h-4 w-4" />}
                  onClick={() => navigate(`/cashier/payments?order=${vb.order.id}`)}
                >
                  Take payment
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {view.loading && !vb ? (
          <Skeleton className="h-48 w-full" />
        ) : vb ? (
          <BillDetail bundle={vb} waiterName={vb.order.waiter_id ? staff.nameOf(vb.order.waiter_id) : '—'} />
        ) : (
          <EmptyState title="Order not found" />
        )}
      </Modal>
      <Modal
        open={Boolean(moveOrder)}
        onClose={() => setMoveOrder(null)}
        title={moveOrder ? `Move Order #${moveOrder.order_number} to Another Table` : 'Move Table'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoveOrder(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={moving}
              disabled={!targetTableId}
              icon={<ArrowRightLeft className="h-4 w-4" />}
              onClick={() => void confirmMoveTable()}
            >
              Confirm Table Move
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Select an available table to transfer Order #{moveOrder?.order_number}:
          </p>
          {!(q.data?.availableTables.length ?? 0) ? (
            <EmptyState title="No free tables" message="All other tables currently have active orders." />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {(q.data?.availableTables ?? []).map((t) => {
                const selected = targetTableId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTargetTableId(t.id)}
                    className={`rounded-xl border px-3 py-2.5 text-center text-sm font-bold transition ${
                      selected
                        ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                        : 'border-slate-200 hover:border-brand-orange/50'
                    }`}
                  >
                    Table {t.table_number}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-navy"
    >
      {children}
    </button>
  );
}
