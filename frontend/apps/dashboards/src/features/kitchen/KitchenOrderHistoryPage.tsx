import { useMemo, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, History, XCircle } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { fetchOrdersInRange, fetchTables } from '@sombill/api-client/queries';
import { presetRange, rangeToIso, type DateRange } from '@sombill/shared-utils/dates';
import { formatDateTime, ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from '@sombill/shared-utils/format';
import { Card, EmptyState, PageHeader, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { DataTable, type Column } from '@sombill/shared-ui/ui/DataTable';
import { DateRangeFilter, SearchInput, Tabs } from '@sombill/shared-ui/ui/Filters';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import { OrderStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';

export default function KitchenOrderHistoryPage() {
  const r = useRestaurant();
  const { t } = useDashboardLang();
  const [range, setRange] = useState<DateRange>(() => presetRange('today', r.timezone));
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'served' | 'cancelled'>('served');

  const q = useQuery(async () => {
    const { fromIso, toIso } = rangeToIso(range, r.timezone);
    const [orders, tables] = await Promise.all([fetchOrdersInRange(r.id, fromIso, toIso), fetchTables(r.id)]);
    return {
      orders,
      tables: new Map(tables.map((t) => [t.id, t.table_number])),
    };
  }, [r.id, range.from, range.to, r.timezone]);

  useRealtime(['orders'], r.id, () => void q.reload());

  const orders = useMemo(() => q.data?.orders ?? [], [q.data?.orders]);
  const served = useMemo(
    () => orders.filter((o) => o.status === 'served' || o.status === 'completed'),
    [orders],
  );
  const ready = useMemo(() => orders.filter((o) => o.status === 'ready'), [orders]);
  const cancelled = useMemo(() => orders.filter((o) => o.status === 'cancelled'), [orders]);
  const queued = useMemo(
    () => orders.filter((o) => o.status === 'new' || o.status === 'accepted' || o.status === 'preparing'),
    [orders],
  );

  const visible = useMemo(() => {
    const base = tab === 'served' ? served : cancelled;
    const term = search.trim().toLowerCase();
    if (!term) return base;
    return base.filter((o) => {
      const tableNum = o.table_id ? String(q.data?.tables.get(o.table_id) ?? '') : '';
      return (
        String(o.order_number).includes(term) ||
        tableNum.toLowerCase().includes(term) ||
        (o.notes ?? '').toLowerCase().includes(term)
      );
    });
  }, [tab, served, cancelled, search, q.data?.tables]);

  const exportHeaders = ['Order #', 'Type', 'Table', 'Status', 'Created'];
  const exportRows = () =>
    visible.map((o) => [
      `#${o.order_number}`,
      ORDER_TYPE_LABEL[o.order_type],
      o.table_id ? `Table ${q.data?.tables.get(o.table_id) ?? ''}` : '—',
      ORDER_STATUS_LABEL[o.status],
      formatDateTime(o.created_at, r.timezone),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kitchen · Completed Tickets"
        title="Order History"
        description="Tickets the kitchen finished or cancelled. The history is kept for every shift."
        icon={<History className="h-6 w-6" />}
        actions={
          <ExportMenu
            size="sm"
            filename={`kitchen-history-${range.from}`}
            title="Kitchen Order History"
            subtitle={`${range.from} to ${range.to} · ${tab === 'served' ? 'Served' : 'Cancelled'}`}
            branchName={r.name}
            headers={exportHeaders}
            rows={exportRows}
            kpis={[
              { label: 'Served', value: String(served.length) },
              { label: 'Ready', value: String(ready.length) },
              { label: 'Cancelled', value: String(cancelled.length) },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          label="Served today"
          value={served.length}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="orange"
          label="Ready (not picked up)"
          value={ready.length}
          icon={<ChefHat className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="red"
          label="Cancelled"
          value={cancelled.length}
          icon={<XCircle className="h-5 w-5" />}
        />
        <StatCard
          featured
          loading={q.loading && !q.data}
          label="Still in queue"
          value={queued.length}
          sub="Waiting in Live Orders"
          icon={<Clock className="h-5 w-5" />}
        />
      </div>

      <Card bodyClassName="p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 [[data-sb-theme='obsidian']_&]:border-white/10">
          <div className="w-full max-w-sm">
            <SearchInput value={search} onChange={setSearch} placeholder="Order #, table or note..." />
          </div>
          <DateRangeFilter value={range} onChange={setRange} timeZone={r.timezone} />
        </div>
        <div className="border-b border-slate-100 px-4 pt-2 [[data-sb-theme='obsidian']_&]:border-white/10">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'served', label: `${t('Served')} (${served.length})` },
              { id: 'cancelled', label: `${t('Cancelled')} (${cancelled.length})` },
            ]}
          />
        </div>
        <DataTable
          columns={
            [
              {
                key: 'no',
                header: 'Order #',
                cell: (o) => (
                  <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#dc2626]/10 to-[#f97316]/15 px-2.5 py-1 font-mono text-xs font-extrabold text-orange-700 ring-1 ring-orange-500/20 [[data-sb-theme='obsidian']_&]:from-red-500/20 [[data-sb-theme='obsidian']_&]:to-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
                    #{o.order_number}
                  </span>
                ),
              },
              {
                key: 'table',
                header: 'Table / Type',
                cell: (o) =>
                  o.table_id ? (
                    <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200">
                      Table {q.data?.tables.get(o.table_id) ?? '—'}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                      {ORDER_TYPE_LABEL[o.order_type]}
                    </span>
                  ),
              },
              {
                key: 'status',
                header: 'Status',
                cell: (o) => <OrderStatusBadge s={o.status} />,
              },
              {
                key: 'time',
                header: 'Time',
                cell: (o) => (
                  <span className="whitespace-nowrap font-mono text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                    {formatDateTime(o.created_at, r.timezone)}
                  </span>
                ),
              },
            ] satisfies Column<(typeof visible)[number]>[]
          }
          rows={visible}
          rowKey={(o) => o.id}
          loading={q.loading && !q.data}
          error={q.error}
          onRetry={q.reload}
          empty={
            <EmptyState
              title="No finished tickets in this period"
              message="Try another filter or date range."
              icon={<History className="h-6 w-6" />}
            />
          }
        />
      </Card>
    </div>
  );
}
