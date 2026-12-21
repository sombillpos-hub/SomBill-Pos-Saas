import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Flame, PlusCircle, Wallet } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase, unwrap } from '@sombill/api-client/supabase';
import { presetRange, rangeToIso, type DateRange } from '@sombill/shared-utils/dates';
import { fetchTables } from '@sombill/api-client/queries';
import { formatDate, formatMoney, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@sombill/shared-utils/format';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import type { Customer, Order, OrderStatus } from '@sombill/shared-types/types';
import { Card, EmptyState, PageHeader, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, Pagination, type Column } from '@sombill/shared-ui/ui/DataTable';
import { DateRangeFilter, SearchInput, Tabs } from '@sombill/shared-ui/ui/Filters';
import { OrderStatusBadge, PaymentStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';
import { Button } from '@sombill/shared-ui/ui/Button';
import { fetchItemsFor, fetchOrdersBetween, itemsByOrder } from '@sombill/api-client/orderData';

type Filter = 'active' | 'pending' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
const FILTERS: Array<[Filter, string, OrderStatus[]]> = [
  ['active', 'Active', ['new', 'pending', 'accepted', 'preparing', 'ready', 'served']],
  ['pending', 'Pending', ['new', 'pending', 'accepted']],
  ['preparing', 'Preparing', ['preparing']],
  ['ready', 'Ready', ['ready']],
  ['served', 'Served', ['served']],
  ['completed', 'Completed', ['completed']],
  ['cancelled', 'Cancelled', ['cancelled']],
];
const PAGE = 20;

export default function MyOrdersPage() {
  const r = useRestaurant();
  const { session } = useAuth();
  const uid = session?.user.id;
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('active');
  const [range, setRange] = useState<DateRange>(() => presetRange('today', r.timezone));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const q = useQuery(async () => {
    const { fromIso, toIso } = rangeToIso(range, r.timezone);
    const [orders, tables] = await Promise.all([
      fetchOrdersBetween(r.id, fromIso, toIso, uid, true),
      fetchTables(r.id),
    ]);
    const items = itemsByOrder(await fetchItemsFor(orders.map((o) => o.id)));
    const custIds = [...new Set(orders.map((o) => o.customer_id).filter(Boolean))] as string[];
    const customers = custIds.length
      ? (unwrap(await supabase.from('customers').select('id,name').in('id', custIds)) as Pick<
          Customer,
          'id' | 'name'
        >[])
      : [];
    return {
      orders,
      items,
      tables: new Map(tables.map((t) => [t.id, t.table_number])),
      customers: new Map(customers.map((c) => [c.id, c.name])),
    };
  }, [r.id, uid, range.from, range.to]);
  useRealtime(['orders', 'order_items', 'payments'], r.id, () => void q.reload());

  const statuses = FILTERS.find((f) => f[0] === filter)![2];
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase().replace(/^#/, '');
    return (q.data?.orders ?? [])
      .filter((o) => statuses.includes(o.status))
      .filter((o) => {
        if (!t) return true;
        const table = o.table_id ? String(q.data!.tables.get(o.table_id) ?? '') : '';
        const cust = o.customer_id ? (q.data!.customers.get(o.customer_id)?.toLowerCase() ?? '') : '';
        const items = (q.data!.items.get(o.id) ?? []).map((i) => i.product_name.toLowerCase()).join(' ');
        return (
          String(o.order_number) === t || table === t || `table ${table}` === t || cust.includes(t) || items.includes(t)
        );
      });
  }, [q.data, statuses, search]);
  const count = (f: Filter) =>
    (q.data?.orders ?? []).filter((o) => FILTERS.find((x) => x[0] === f)![2].includes(o.status)).length;
  const time = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone: r.timezone, hour: '2-digit', minute: '2-digit' }).format(
      new Date(iso),
    );

  const columns: Column<Order>[] = [
    {
      key: 'no',
      header: 'Order',
      cell: (o) => (
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#dc2626]/10 to-[#f97316]/15 px-2.5 py-1 font-mono text-xs font-extrabold text-orange-700 ring-1 ring-orange-500/20 [[data-sb-theme='obsidian']_&]:from-red-500/20 [[data-sb-theme='obsidian']_&]:to-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
            #{o.order_number}
          </span>
          {o.waiter_id === null && (
            <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-orange-700 [[data-sb-theme='obsidian']_&]:bg-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
              QR
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'table',
      header: 'Table',
      cell: (o) =>
        o.table_id ? (
          <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200">
            Table {q.data?.tables.get(o.table_id) ?? '—'}
          </span>
        ) : (
          <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
        ),
    },
    {
      key: 'cust',
      header: 'Customer',
      cell: (o) =>
        o.customer_id ? (
          <span className="font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
            {q.data?.customers.get(o.customer_id) ?? '—'}
          </span>
        ) : (
          <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
        ),
    },
    {
      key: 'date',
      header: 'Date',
      cell: (o) => (
        <span className="whitespace-nowrap font-mono text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
          {formatDate(o.created_at, r.timezone)}
        </span>
      ),
    },
    {
      key: 'time',
      header: 'Time',
      cell: (o) => (
        <span className="whitespace-nowrap font-mono text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
          {time(o.created_at)}
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Items',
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
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (o) => (
        <span className="inline-flex items-center rounded-lg bg-slate-900/[0.04] px-2 py-0.5 font-mono text-[13px] font-extrabold text-slate-900 [[data-sb-theme='obsidian']_&]:bg-white/[0.08] [[data-sb-theme='obsidian']_&]:text-white">
          {formatMoney(o.total, r.currency)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge s={o.status} /> },
    { key: 'pay', header: 'Payment', cell: (o) => <PaymentStatusBadge s={o.payment_status} /> },
  ];

  const allMine = q.data?.orders ?? [];
  const activeCount = allMine.filter((o) =>
    ['new', 'pending', 'accepted', 'preparing', 'ready', 'served'].includes(o.status),
  ).length;
  const readyCount = allMine.filter((o) => o.status === 'ready').length;
  const unpaidCount = allMine.filter((o) => o.status !== 'cancelled' && o.payment_status !== 'paid').length;
  const totalValue = allMine
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  return (
    <div>
      <PageHeader
        eyebrow="Floor · Service Tickets"
        title="My Orders"
        description="Orders you opened. Updates arrive live from the kitchen and cashier."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              filename={`my-orders-${range.from}`}
              title="Waiter Orders"
              subtitle={`${range.from} to ${range.to}`}
              branchName={r.name}
              disabled={q.loading && !q.data}
              headers={['Order #', 'Table', 'Items', 'Total', 'Status', 'Payment']}
              rows={() =>
                rows.map((o) => [
                  `#${o.order_number}`,
                  o.table_id ? `Table ${q.data?.tables.get(o.table_id) ?? ''}` : 'Takeaway',
                  (q.data?.items.get(o.id) ?? [])
                    .filter((i) => !i.is_voided)
                    .map((i) => `${Number(i.quantity)}x ${i.product_name}`)
                    .join('; '),
                  formatMoney(o.total, r.currency),
                  ORDER_STATUS_LABEL[o.status],
                  PAYMENT_STATUS_LABEL[o.payment_status],
                ])
              }
            />
            <Button icon={<PlusCircle className="h-4 w-4" />} onClick={() => navigate('/waiter/new-order')}>
              New order
            </Button>
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          loading={q.loading && !q.data}
          label="Active orders"
          value={activeCount}
          icon={<Flame className="h-5 w-5" />}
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
          label="Unpaid / partial"
          value={unpaidCount}
          tone="red"
          icon={<AlertCircle className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Order value"
          value={formatMoney(totalValue, r.currency)}
          sub={
            r.currency === 'USD'
              ? `≈ ${Math.round(totalValue * 11800).toLocaleString('en-US')} SLSH`
              : `${allMine.length} orders in range`
          }
          tone="orange"
          icon={<Wallet className="h-5 w-5" />}
        />
      </div>
      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between [[data-sb-theme='obsidian']_&]:border-white/10">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Order #, table, customer or item"
            className="xl:w-80"
          />
          <DateRangeFilter
            value={range}
            onChange={(v) => {
              setRange(v);
              setPage(1);
            }}
            timeZone={r.timezone}
          />
        </div>
        <div className="px-4 pt-2">
          <Tabs
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
            tabs={FILTERS.map(([id, label]) => ({ id, label, count: count(id) }))}
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows.slice((page - 1) * PAGE, page * PAGE)}
          rowKey={(o) => o.id}
          loading={q.loading && !q.data}
          error={q.error}
          onRetry={q.reload}
          onRowClick={(o) => navigate(`/waiter/orders/${o.id}`)}
          empty={<EmptyState title="No orders here" message="Try another filter or date range." />}
        />
        <Pagination page={page} pageSize={PAGE} total={rows.length} onPage={setPage} />
      </Card>
    </div>
  );
}
