import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart3,
  Boxes,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Clock,
  HandCoins,
  LayoutGrid,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { supabase, unwrap } from '@sombill/api-client/supabase';
import { addDays, presetRange, rangeToIso, todayInZone, type DateRange } from '@sombill/shared-utils/dates';
import {
  fetchAudit,
  fetchInventory,
  fetchItemsForOrdersInRange,
  fetchOrdersInRange,
  fetchPaymentsInRange,
  fetchTableStatus,
} from '@sombill/api-client/queries';
import {
  byPaymentMethod,
  inventoryValuation,
  orderBalance,
  popularProducts,
  salesSeries,
  summarize,
} from '@sombill/shared-utils/reports';
import { formatDateTime, formatMoney, formatQty, PAYMENT_METHOD_LABEL } from '@sombill/shared-utils/format';
import type { SalesSummary } from '@sombill/shared-types/types';
import { Card, DashboardHero, ErrorState, StatCard, Badge, EmptyState } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { DateRangeFilter, Tabs } from '@sombill/shared-ui/ui/Filters';
import { BarChart, ShareBars } from '@sombill/manager/components/BarChart';
import { OrderStatusBadge, PaymentStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';

type ChartMode = 'daily' | 'weekly' | 'monthly';

export default function DashboardPage() {
  const r = useRestaurant();
  const navigate = useNavigate();
  const tz = r.timezone;
  const money = (n: number) => formatMoney(n, r.currency);
  const slsh = (usd: number) => `≈ ${Math.round(usd * 11800).toLocaleString('en-US')} SLSH`;
  const [range, setRange] = useState<DateRange>(() => presetRange('today', tz));
  const [chartMode, setChartMode] = useState<ChartMode>('daily');
  const staff = useStaffDirectory(r.id);

  const main = useQuery(async () => {
    const { fromIso, toIso } = rangeToIso(range, tz);
    const [summary, orders, payments, items, tables, inventory, activity] = await Promise.all([
      supabase
        .rpc('sales_summary', { p_restaurant: r.id, p_from: fromIso, p_to: toIso })
        .then((x) => unwrap<SalesSummary>(x)),
      fetchOrdersInRange(r.id, fromIso, toIso),
      fetchPaymentsInRange(r.id, fromIso, toIso),
      fetchItemsForOrdersInRange(r.id, fromIso, toIso),
      fetchTableStatus(r.id),
      fetchInventory(r.id),
      fetchAudit(r.id, { limit: 12 }),
    ]);
    return { summary, orders, payments, items, tables, inventory, activity };
  }, [r.id, range.from, range.to, tz], { cacheKey: `mgr:dash:${r.id}:${range.from}:${range.to}:${tz}`, staleMs: 15_000 });

  const chartRange = useMemo<DateRange>(() => {
    const today = todayInZone(tz);
    if (chartMode === 'daily') return range.from === range.to ? { from: addDays(today, -13), to: today } : range;
    if (chartMode === 'weekly') return { from: addDays(today, -7 * 12 + 1), to: today };
    return { from: `${addDays(today, -334).slice(0, 7)}-01`, to: today };
  }, [chartMode, range, tz]);

  const chart = useQuery(async () => {
    const { fromIso, toIso } = rangeToIso(chartRange, tz);
    const [orders, payments] = await Promise.all([
      fetchOrdersInRange(r.id, fromIso, toIso),
      fetchPaymentsInRange(r.id, fromIso, toIso),
    ]);
    return salesSeries(
      orders,
      payments,
      chartRange,
      tz,
      chartMode === 'daily' ? 'day' : chartMode === 'weekly' ? 'week' : 'month',
    );
  }, [r.id, chartRange.from, chartRange.to, chartMode, tz], {
    cacheKey: `mgr:chart:${r.id}:${chartRange.from}:${chartRange.to}:${chartMode}`,
    staleMs: 20_000,
  });

  useRealtime(['orders', 'payments', 'order_items', 'restaurant_tables', 'inventory_items'], r.id, () => {
    void main.reload();
    void chart.reload();
  });

  const d = main.data;
  const local = useMemo(() => (d ? summarize(d.orders, d.payments) : null), [d]);
  const methods = useMemo(() => (d ? byPaymentMethod(d.payments) : []), [d]);
  const popular = useMemo(() => (d ? popularProducts(d.items, 6) : []), [d]);
  const inv = useMemo(() => (d ? inventoryValuation(d.inventory) : null), [d]);
  const occupied = d?.tables.filter((t) => t.status !== 'available' && t.status !== 'cleaning').length ?? 0;
  const available = d?.tables.filter((t) => t.status === 'available').length ?? 0;
  const s = d?.summary;
  const loading = main.loading && !d;

  const chartData = (chart.data ?? []).map((p) => ({
    label: chartMode === 'monthly' ? p.key : p.key.slice(5),
    values: [p.sales, p.collected],
  }));

  const totalTables = occupied + available;
  const occupancyPct = totalTables > 0 ? Math.round((occupied / totalTables) * 100) : 0;
  const collectionPct = s && s.gross_sales > 0 ? Math.min(100, Math.round((s.collected / s.gross_sales) * 100)) : 0;

  return (
    <div className="space-y-6">
      <DashboardHero
        eyebrow={
          <>
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> {r.name} · Live Operations
          </>
        }
        title="Business Control Center"
        description="Real-time revenue, floor occupancy, stock health, and staff activity directly from recorded orders and payments."
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              icon={<ClipboardList className="h-4 w-4" />}
              onClick={() => navigate('/manager/orders')}
            >
              Orders
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<UtensilsCrossed className="h-4 w-4" />}
              onClick={() => navigate('/manager/menu')}
            >
              Menu
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<Boxes className="h-4 w-4" />}
              onClick={() => navigate('/manager/inventory')}
            >
              Inventory
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<BarChart3 className="h-4 w-4" />}
              onClick={() => navigate('/manager/reports')}
            >
              Reports
            </Button>
          </>
        }
        aside={
          <div className="space-y-3 rounded-2xl border border-orange-500/20 bg-white/85 p-4 backdrop-blur-md [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
            <div className="flex items-center gap-3.5">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden>
                  <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(234,88,12,0.16)" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="url(#sbCollectGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.round((collectionPct / 100) * 163.36)} 163.36`}
                    className="transition-all duration-700"
                  />
                  <defs>
                    <linearGradient id="sbCollectGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#ef4444" />
                      <stop offset="55%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute font-mono text-sm font-extrabold tabular-nums text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                  {collectionPct}%
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300/80">
                  Collected
                </p>
                <p className="mt-0.5 truncate font-mono text-xl font-extrabold tabular-nums text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                  {money(s?.collected ?? 0)}
                </p>
                <p className="truncate text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/60">
                  of {money(s?.gross_sales ?? 0)} billed
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-3 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                <p className="text-[10px] font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/60">Floor occupancy</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                  {occupied}/{totalTables}{' '}
                  <span className="text-[11px] text-orange-600 [[data-sb-theme='obsidian']_&]:text-orange-300">
                    {occupancyPct}%
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-3 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                <p className="text-[10px] font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/60">Low stock</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-amber-600 [[data-sb-theme='obsidian']_&]:text-amber-300">
                  {inv?.lowStock.length ?? 0} item{(inv?.lowStock.length ?? 0) === 1 ? '' : 's'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-3 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                <p className="text-[10px] font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/60">Total orders</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                  {s?.total_orders ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-3 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                <p className="text-[10px] font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/60">Avg. ticket</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                  {money(s?.avg_order_value ?? 0)}
                </p>
              </div>
            </div>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Performance overview</h2>
          {s && s.pending_orders > 0 && <Badge tone="orange">{s.pending_orders} active</Badge>}
        </div>
        <DateRangeFilter value={range} onChange={setRange} timeZone={tz} />
      </div>

      {main.error && !d ? (
        <div className="card">
          <ErrorState message={main.error} onRetry={main.reload} />
        </div>
      ) : (
        <>
          <section aria-label="Money" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              loading={loading}
              featured
              tone="orange"
              icon={<TrendingUp className="h-5 w-5" />}
              label="Gross sales"
              value={money(s?.gross_sales ?? 0)}
              sub={`${slsh(s?.gross_sales ?? 0)} · excl. cancelled`}
            />
            <StatCard
              loading={loading}
              tone="green"
              icon={<Wallet className="h-5 w-5" />}
              label="Payments collected"
              value={money(s?.collected ?? 0)}
              sub={`Net: ${money(s?.net_collected ?? 0)} · ${slsh(s?.collected ?? 0)}`}
            />
            <StatCard
              loading={loading}
              tone="red"
              icon={<HandCoins className="h-5 w-5" />}
              label="Outstanding balances"
              value={money(s?.outstanding ?? 0)}
              sub={`${slsh(s?.outstanding ?? 0)} unpaid`}
            />
            <StatCard
              loading={loading}
              tone="orange"
              icon={<CircleDollarSign className="h-5 w-5" />}
              label="Refunds"
              value={money(s?.refunds ?? 0)}
              sub="Recorded separately from sales"
            />
          </section>

          <section aria-label="Orders" className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              loading={loading}
              icon={<ShoppingBag className="h-5 w-5" />}
              label="Total orders"
              value={s?.total_orders ?? 0}
            />
            <StatCard
              loading={loading}
              tone="green"
              icon={<CheckCircle2 className="h-5 w-5" />}
              label="Completed"
              value={s?.completed_orders ?? 0}
            />
            <StatCard
              loading={loading}
              tone="orange"
              icon={<Clock className="h-5 w-5" />}
              label="Pending"
              value={s?.pending_orders ?? 0}
            />
            <StatCard
              loading={loading}
              tone="red"
              icon={<Ban className="h-5 w-5" />}
              label="Cancelled"
              value={s?.cancelled_orders ?? 0}
            />
            <StatCard
              loading={loading}
              icon={<ReceiptText className="h-5 w-5" />}
              label="Avg order value"
              value={money(s?.avg_order_value ?? 0)}
            />
            <StatCard
              loading={loading}
              tone="navy"
              icon={<LayoutGrid className="h-5 w-5" />}
              label="Tables in use"
              value={`${occupied} / ${occupied + available}`}
              sub={`${available} available now`}
            />
          </section>

          {d && d.tables.length > 0 && (
            <Card
              title="Tables in use — Live floor"
              action={
                <span className="font-mono text-xs font-bold text-slate-500">
                  {occupied} / {d.tables.length} occupied
                </span>
              }
            >
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8">
                {d.tables.slice(0, 14).map((t) => {
                  const isBill = t.status === 'bill_requested' || t.status === 'payment_pending';
                  const isBusy = t.status !== 'available' && t.status !== 'cleaning' && !isBill;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => navigate('/manager/tables')}
                      className={`group flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                        isBusy
                          ? 'border-orange-500/40 bg-gradient-to-br from-[#ef4444] to-[#f97316] text-white shadow-sm'
                          : isBill
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-slate-200/80 bg-[#faf7f2] text-slate-600 hover:border-orange-300'
                      }`}
                    >
                      <span className="text-[11px] font-bold opacity-80">{t.table_number}</span>
                      <span className="mt-1.5 truncate text-xs font-extrabold">
                        {isBill ? 'Bill' : isBusy ? `${t.capacity} seats` : 'Free'}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => navigate('/manager/tables')}
                  className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-transparent p-2.5 text-xs font-semibold text-slate-500 transition hover:border-brand-orange hover:text-brand-orange"
                >
                  + Manage
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[#ef4444] to-[#f97316]" /> Seated
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Bill requested
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-slate-300" /> Free
                </span>
              </div>
            </Card>
          )}

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title="Sales trend"
              bodyClassName="p-5"
              action={
                <Tabs
                  value={chartMode}
                  onChange={setChartMode}
                  tabs={[
                    { id: 'daily', label: 'Daily' },
                    { id: 'weekly', label: 'Weekly' },
                    { id: 'monthly', label: 'Monthly' },
                  ]}
                />
              }
            >
              {chart.error ? (
                <ErrorState message={chart.error} onRetry={chart.reload} />
              ) : (
                <BarChart
                  data={chartData}
                  format={(n) => formatMoney(n, r.currency).replace(/\.00$/, '')}
                  series={[
                    { name: 'Gross sales', color: '#dc2626' },
                    { name: 'Collected (net)', color: '#f97316' },
                  ]}
                />
              )}
            </Card>
            <Card title="Sales by payment method">
              <ShareBars
                format={money}
                rows={methods.map((m) => ({
                  label: PAYMENT_METHOD_LABEL[m.method],
                  value: m.net,
                  sub: `${m.payments} payments`,
                }))}
              />
            </Card>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card
              title="Recent orders"
              className="xl:col-span-2"
              bodyClassName="p-0"
              action={
                <Link
                  to="/orders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-red hover:underline"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            >
              {!d?.orders.length ? (
                <EmptyState title="No orders in this period" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse">
                    <thead className="border-b-2 border-orange-200/70 bg-gradient-to-r from-[#fff8f3] via-[#faf6f0] to-[#fff8f3] [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-none [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                      <tr>
                        <th className="th py-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Order</th>
                        <th className="th py-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Table</th>
                        <th className="th py-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Status</th>
                        <th className="th py-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Payment</th>
                        <th className="th py-3 text-right text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Total</th>
                        <th className="th py-3 text-right text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100/90 [[data-sb-theme='obsidian']_&]:divide-white/[0.07]">
                      {d.orders.slice(0, 8).map((o, idx) => {
                        const tableNum = d.tables.find((t) => t.id === o.table_id)?.table_number;
                        const bal = orderBalance(o);
                        return (
                          <tr
                            key={o.id}
                            className={`cursor-pointer border-l-[3px] border-l-transparent transition-all hover:border-l-orange-500 hover:bg-orange-50/50 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/10 ${
                              idx % 2 === 1 ? "bg-slate-50/35 [[data-sb-theme='obsidian']_&]:bg-white/[0.015]" : ''
                            }`}
                            onClick={() => navigate(`/orders/${o.id}`)}
                          >
                            <td className="td">
                              <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#dc2626]/10 to-[#f97316]/15 px-2 py-0.5 font-mono text-xs font-extrabold text-orange-700 ring-1 ring-orange-500/20 [[data-sb-theme='obsidian']_&]:from-red-500/20 [[data-sb-theme='obsidian']_&]:to-orange-500/20 [[data-sb-theme='obsidian']_&]:text-orange-300">
                                #{o.order_number}
                              </span>
                              <div className="mt-0.5 font-mono text-[11px] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                                {formatDateTime(o.created_at, tz)}
                              </div>
                            </td>
                            <td className="td">
                              {tableNum ? (
                                <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200">
                                  Table {tableNum}
                                </span>
                              ) : (
                                <span className="text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">—</span>
                              )}
                            </td>
                            <td className="td">
                              <OrderStatusBadge s={o.status} />
                            </td>
                            <td className="td">
                              <PaymentStatusBadge s={o.payment_status} />
                            </td>
                            <td className="td text-right font-mono font-extrabold tabular-nums text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                              {money(o.total)}
                            </td>
                            <td
                              className={`td text-right font-mono text-xs font-bold tabular-nums ${
                                bal > 0
                                  ? 'text-red-600 [[data-sb-theme="obsidian"]_&]:text-red-400'
                                  : 'text-emerald-600 [[data-sb-theme="obsidian"]_&]:text-emerald-400'
                              }`}
                            >
                              {money(bal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Top sellers today">
              {!popular.length ? (
                <EmptyState title="No items sold yet" message="Top-performing dishes will appear here as orders are placed." />
              ) : (
                <ol className="space-y-3.5">
                  {popular.map((p, i) => {
                    const maxRev = Math.max(1, popular[0]?.revenue ?? 1);
                    const pct = Math.max(8, Math.round((p.revenue / maxRev) * 100));
                    return (
                      <li key={p.name + i} className="group space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-red-500 to-orange-500 text-[11px] font-extrabold text-white shadow-sm">
                              {i + 1}
                            </span>
                            <span className="truncate font-semibold text-brand-navy">{p.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-brand-navy">
                            {money(p.revenue)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-orange-100/70">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fbbf24] transition-all duration-700 group-hover:brightness-110"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-14 text-right text-[11px] font-medium tabular-nums text-slate-500">
                            {formatQty(p.quantity)} sold
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Card>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card title="Recent transactions" bodyClassName="p-0">
              {!d?.payments.length ? (
                <EmptyState title="No payments in this period" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.payments.slice(0, 8).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{PAYMENT_METHOD_LABEL[p.method]}</p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(p.created_at, tz)} · {staff.nameOf(p.cashier_id)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-semibold tabular-nums ${p.kind === 'refund' ? 'text-brand-red' : 'text-emerald-700'}`}
                      >
                        {p.kind === 'refund' ? '−' : '+'}
                        {money(p.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card
              title="Low-stock alerts"
              bodyClassName="p-0"
              action={
                <Link
                  to="/inventory"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-red hover:underline"
                >
                  Inventory <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            >
              {!inv?.lowStock.length ? (
                <EmptyState title="Stock levels healthy" message="No items are at or below their minimum." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {inv.lowStock.slice(0, 8).map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-brand-orange" />
                        <span className="truncate">{i.name}</span>
                      </span>
                      <Badge tone={i.quantity <= 0 ? 'red' : 'orange'}>
                        {formatQty(i.quantity)} / {formatQty(i.min_stock)} {i.unit}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Business activity" bodyClassName="p-0">
              {!d?.activity.length ? (
                <EmptyState title="No recent activity" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {d.activity.map((a) => (
                    <li key={a.id} className="px-5 py-3">
                      <p className="text-sm">
                        <b>{staff.nameOf(a.actor_id)}</b>{' '}
                        <span className="text-slate-600">{describeAudit(a.action, a.entity_type)}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(a.created_at, tz)}
                        {a.reason ? ` · “${a.reason}”` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          {local && local.discounts > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              Discounts given in this period: {money(local.discounts)} · Tax included in sales:{' '}
              {money(local.taxCollected)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function describeAudit(action: string, entity: string): string {
  const noun: Record<string, string> = {
    products: 'a product',
    categories: 'a category',
    restaurant_tables: 'a table',
    customers: 'a customer',
    orders: 'an order',
    order_items: 'an order item',
    payments: 'a payment',
    inventory_items: 'an inventory item',
    suppliers: 'a supplier',
    purchase_orders: 'a purchase order',
    expenses: 'an expense',
    restaurant_members: 'a staff member',
    restaurants: 'restaurant settings',
    product_recipe_items: 'a recipe',
  };
  const verb: Record<string, string> = {
    create: 'created',
    update: 'updated',
    delete: 'removed',
    archive: 'archived',
    restore: 'restored',
    price_change: 'changed the price of',
    status_change: 'changed the status of',
    cancel: 'cancelled',
    refund: 'refunded',
    staff_create: 'added',
    staff_role_change: 'changed the role of',
    staff_suspended: 'suspended',
    staff_active: 'reactivated',
    staff_password_reset: 'sent a password reset to',
  };
  return `${verb[action] ?? action} ${noun[entity] ?? entity}`;
}
