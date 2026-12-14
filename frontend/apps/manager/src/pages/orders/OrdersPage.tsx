import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { fetchAll, supabase, unwrap } from '@sombill/api-client/supabase';
import { presetRange, rangeToIso, type DateRange } from '@sombill/shared-utils/dates';
import { fetchTables } from '@sombill/api-client/queries';
import { orderBalance } from '@sombill/shared-utils/reports';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LABEL,
  ORDER_TYPE_LABEL,
  PAYMENT_STATUS_LABEL,
} from '@sombill/shared-utils/format';
import type { Customer, Order, OrderStatus, PaymentStatus } from '@sombill/shared-types/types';
import { Card, PageHeader, EmptyState } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, Pagination, type Column, type SortState } from '@sombill/shared-ui/ui/DataTable';
import { DateRangeFilter, SearchInput, Tabs } from '@sombill/shared-ui/ui/Filters';
import { OrderStatusBadge, PaymentStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';
import { useToast } from '@sombill/shared-ui/ui/Toast';

const PAGE = 25;
type StatusTab = 'all' | OrderStatus;
const STATUS_TABS: StatusTab[] = ['all', 'new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'];

export default function OrdersPage() {
  const r = useRestaurant();
  const tz = r.timezone;
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [range, setRange] = useState<DateRange>(() => presetRange('today', tz));
  const status = (params.get('status') as StatusTab) || 'all';
  const [payment, setPayment] = useState<'' | PaymentStatus>('');
  const [tableId, setTableId] = useState('');
  const [waiterId, setWaiterId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState>({ key: 'created_at', dir: 'desc' });
  const staff = useStaffDirectory(r.id);
  const tables = useQuery(() => fetchTables(r.id), [r.id], { cacheKey: `mgr:tables:${r.id}`, staleMs: 30_000 });
  const tableNo = (id: string | null) => (id ? (tables.data?.find((t) => t.id === id)?.table_number ?? '—') : '—');

  const resetPage =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  // Builds the filtered query (shared by list, counts and CSV export).
  const buildQuery = async (select: string, withStatus: boolean, count = false) => {
    const { fromIso, toIso } = rangeToIso(range, tz);
    let q = supabase
      .from('orders')
      .select(select, count ? { count: 'exact' } : undefined)
      .eq('restaurant_id', r.id)
      .gte('created_at', fromIso)
      .lt('created_at', toIso);
    if (withStatus && status !== 'all') q = q.eq('status', status);
    if (payment) q = q.eq('payment_status', payment);
    if (tableId) q = q.eq('table_id', tableId);
    if (waiterId) q = q.eq('waiter_id', waiterId);
    const term = search.trim().replace(/^#/, '');
    if (term) {
      if (/^\d+$/.test(term)) q = q.eq('order_number', Number(term));
      else {
        const custs = unwrap(
          await supabase
            .from('customers')
            .select('id')
            .eq('restaurant_id', r.id)
            .or(`name.ilike.%${term.replace(/[%,()]/g, '')}%,phone.ilike.%${term.replace(/[%,()]/g, '')}%`)
            .limit(200),
        ) as Pick<Customer, 'id'>[];
        q = q.in('customer_id', custs.length ? custs.map((c) => c.id) : ['00000000-0000-0000-0000-000000000000']);
      }
    }
    return { q }; // wrapped: a bare builder is thenable and would execute when returned from async
  };

  const list = useQuery(async () => {
    const { q } = await buildQuery('*', true, true);
    const res = await q.order(sort.key, { ascending: sort.dir === 'asc' }).range((page - 1) * PAGE, page * PAGE - 1);
    const rows = unwrap(res) as unknown as Order[];
    const ids = [...new Set(rows.map((o) => o.customer_id).filter(Boolean))] as string[];
    const customers = ids.length
      ? (unwrap(await supabase.from('customers').select('id,name').in('id', ids)) as Pick<Customer, 'id' | 'name'>[])
      : [];
    return { rows, total: res.count ?? rows.length, customers: new Map(customers.map((c) => [c.id, c.name])) };
  }, [r.id, range.from, range.to, status, payment, tableId, waiterId, search, page, sort.key, sort.dir]);

  const counts = useQuery(async () => {
    const rows = await fetchAll<{ status: OrderStatus }>(async (a, b) => {
      const { q } = await buildQuery('status', false);
      return q.order('id').range(a, b) as unknown as { data: { status: OrderStatus }[] | null; error: null };
    });
    const c: Record<string, number> = { all: rows.length };
    for (const row of rows) c[row.status] = (c[row.status] ?? 0) + 1;
    return c;
  }, [r.id, range.from, range.to, payment, tableId, waiterId, search]);

  useRealtime(['orders', 'payments'], r.id, () => {
    void list.reload();
    void counts.reload();
  });

  const exportHeaders = [
    'Order #',
    'Created',
    'Type',
    'Table',
    'Waiter',
    'Cashier',
    'Status',
    'Payment status',
    'Subtotal',
    'Discount',
    'Tax',
    'Total',
    'Paid',
    'Refunded',
    'Balance',
    'Cancel reason',
  ];

  const loadExportRows = async () => {
    try {
      const rows = await fetchAll<Order>(async (a, b) => {
        const { q } = await buildQuery('*', true);
        return q.order('created_at', { ascending: false }).order('id').range(a, b) as unknown as {
          data: Order[] | null;
          error: null;
        };
      });
      return rows.map((o) => [
        o.order_number,
        formatDateTime(o.created_at, tz),
        ORDER_TYPE_LABEL[o.order_type],
        tableNo(o.table_id),
        staff.nameOf(o.waiter_id),
        staff.nameOf(o.cashier_id),
        ORDER_STATUS_LABEL[o.status],
        PAYMENT_STATUS_LABEL[o.payment_status],
        o.subtotal,
        o.discount_amount,
        o.tax_amount,
        o.total,
        o.amount_paid,
        o.amount_refunded,
        orderBalance(o),
        o.cancel_reason,
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      return [];
    }
  };

  const money = (n: number) => formatMoney(n, r.currency);
  const nextStatusOf = (s: OrderStatus): OrderStatus | null => {
    if (s === 'pending') return 'accepted';
    if (s === 'accepted') return 'preparing';
    if (s === 'preparing') return 'ready';
    if (s === 'ready') return 'served';
    return null;
  };
  const advanceStatus = async (o: Order) => {
    const next = nextStatusOf(o.status);
    if (!next) return;
    try {
      unwrap(await supabase.from('orders').update({ status: next }).eq('id', o.id).select('id').single());
      toast.success(`Order #${o.order_number} → ${ORDER_STATUS_LABEL[next]}`);
      void list.reload();
      void counts.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const columns: Column<Order>[] = useMemo(
    () => [
      {
        key: 'order_number',
        header: 'Order',
        sortable: true,
        cell: (o) => (
          <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#dc2626]/10 to-[#f97316]/15 px-2.5 py-1 font-mono text-xs font-extrabold text-orange-700 ring-1 ring-orange-500/20 [[data-sb-theme='obsidian']_&]:from-red-500/20 [[data-sb-theme='obsidian']_&]:to-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
            #{o.order_number}
          </span>
        ),
      },
      {
        key: 'created_at',
        header: 'Time',
        sortable: true,
        cell: (o) => (
          <span className="whitespace-nowrap font-mono text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
            {formatDateTime(o.created_at, tz)}
          </span>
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
        key: 'table',
        header: 'Table',
        cell: (o) =>
          o.table_id ? (
            <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200">
              Table {tableNo(o.table_id)}
            </span>
          ) : (
            <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
          ),
      },
      {
        key: 'customer',
        header: 'Customer',
        cell: (o) =>
          o.customer_id ? (
            <span className="font-medium text-slate-800 [[data-sb-theme='obsidian']_&]:text-slate-200">
              {list.data?.customers.get(o.customer_id) ?? '—'}
            </span>
          ) : (
            <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
          ),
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
      { key: 'status', header: 'Status', cell: (o) => <OrderStatusBadge s={o.status} /> },
      { key: 'payment', header: 'Payment', cell: (o) => <PaymentStatusBadge s={o.payment_status} /> },
      {
        key: 'total',
        header: 'Total',
        sortable: true,
        align: 'right',
        cell: (o) => (
          <span className="inline-flex items-center rounded-lg bg-slate-900/[0.04] px-2 py-0.5 font-mono text-[13px] font-extrabold text-slate-900 [[data-sb-theme='obsidian']_&]:bg-white/[0.08] [[data-sb-theme='obsidian']_&]:text-white">
            {money(o.total)}
          </span>
        ),
      },
      {
        key: 'balance',
        header: 'Balance',
        align: 'right',
        cell: (o) => {
          const bal = orderBalance(o);
          return (
            <span
              className={`font-mono text-xs font-bold ${
                bal > 0
                  ? 'text-red-600 [[data-sb-theme="obsidian"]_&]:text-red-400'
                  : 'text-emerald-600 [[data-sb-theme="obsidian"]_&]:text-emerald-400'
              }`}
            >
              {money(bal)}
            </span>
          );
        },
      },
      {
        key: 'quick',
        header: 'Kitchen',
        align: 'right',
        cell: (o) => {
          const next = nextStatusOf(o.status);
          if (!next) return <span className="text-xs text-slate-400">—</span>;
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void advanceStatus(o);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-orange-600 transition hover:bg-orange-500 hover:text-white cursor-pointer"
            >
              → {ORDER_STATUS_LABEL[next]}
            </button>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tz, list.data, staff.nameOf, tables.data],
  );

  const waiters = (staff.data ?? []).filter((s) => s.role === 'waiter' || s.role === 'manager');

  return (
    <div>
      <PageHeader
        eyebrow="Operations · Live Orders"
        title="Orders"
        description="Every order from Waiter and Cashier POS, updated live."
        actions={
          <ExportMenu
            filename={`orders_${range.from}_${range.to}`}
            title="Orders Report"
            subtitle={`${range.from} to ${range.to}`}
            branchName={r.name}
            headers={exportHeaders}
            rows={loadExportRows}
          />
        }
      />
      <Card bodyClassName="p-0">
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <SearchInput
              value={search}
              onChange={resetPage(setSearch)}
              placeholder="Order # or customer name / phone"
              className="xl:w-80"
            />
            <DateRangeFilter value={range} onChange={resetPage(setRange)} timeZone={tz} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              className="input"
              aria-label="Payment status"
              value={payment}
              onChange={(e) => resetPage(setPayment)(e.target.value as PaymentStatus | '')}
            >
              <option value="">All payment statuses</option>
              {(Object.keys(PAYMENT_STATUS_LABEL) as PaymentStatus[]).map((k) => (
                <option key={k} value={k}>
                  {PAYMENT_STATUS_LABEL[k]}
                </option>
              ))}
            </select>
            <select
              className="input"
              aria-label="Table"
              value={tableId}
              onChange={(e) => resetPage(setTableId)(e.target.value)}
            >
              <option value="">All tables</option>
              {(tables.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  Table {t.table_number}
                  {t.name ? ` · ${t.name}` : ''}
                  {t.archived_at ? ' (archived)' : ''}
                </option>
              ))}
            </select>
            <select
              className="input"
              aria-label="Waiter"
              value={waiterId}
              onChange={(e) => resetPage(setWaiterId)(e.target.value)}
            >
              <option value="">All waiters</option>
              {waiters.map((w) => (
                <option key={w.user_id} value={w.user_id}>
                  {w.profile?.full_name || w.profile?.email}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="px-4 pt-2">
          <Tabs
            value={status}
            onChange={(v) => {
              setParams(v === 'all' ? {} : { status: v });
              setPage(1);
            }}
            tabs={STATUS_TABS.map((s) => ({
              id: s,
              label: s === 'all' ? 'All' : ORDER_STATUS_LABEL[s],
              count: counts.data?.[s] ?? 0,
            }))}
          />
        </div>
        <DataTable
          columns={columns}
          rows={list.data?.rows ?? []}
          rowKey={(o) => o.id}
          loading={list.loading && !list.data}
          error={list.error}
          onRetry={list.reload}
          sort={sort}
          onSort={(s) => {
            setSort(s);
            setPage(1);
          }}
          onRowClick={(o) => navigate(`/orders/${o.id}`)}
          empty={
            <EmptyState
              title="No orders match these filters"
              message="Try a different date range or clear the filters."
            />
          }
        />
        <Pagination page={page} pageSize={PAGE} total={list.data?.total ?? 0} onPage={setPage} />
      </Card>
    </div>
  );
}
