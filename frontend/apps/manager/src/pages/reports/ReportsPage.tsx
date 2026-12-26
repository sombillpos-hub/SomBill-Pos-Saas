import { useMemo, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Boxes,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  CreditCard,
  FileBarChart2,
  Layers,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { fetchAll, friendlyError, supabase } from '@sombill/api-client/supabase';
import { presetRange, rangeToIso, type DateRange } from '@sombill/shared-utils/dates';
import {
  byPaymentMethod,
  cashierPerformance,
  categoryPerformance,
  expenseByCategory,
  inventoryValuation,
  productPerformance,
  profitEstimate,
  salesSeries,
  summarize,
  tablePerformance,
  waiterPerformance,
} from '@sombill/shared-utils/reports';
import {
  fetchAudit,
  fetchCategories,
  fetchExpensesInRange,
  fetchInventory,
  fetchItemsForOrdersInRange,
  fetchOrdersInRange,
  fetchPaymentsInRange,
  fetchProducts,
  fetchTables,
} from '@sombill/api-client/queries';
import { type CsvValue } from '@sombill/shared-utils/csv';
import { type ExportKpi } from '@sombill/shared-utils/export';
import { ExportMenu } from '@sombill/shared-ui/ui/ExportMenu';
import {
  formatDateTime,
  formatMoney,
  formatQty,
  MOVEMENT_LABEL,
  PAYMENT_METHOD_LABEL,
} from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import type { CashierShift, StockMovement } from '@sombill/shared-types/types';
import { Card, ErrorState, PageHeader, StatCard, TableSkeleton, EmptyState } from '@sombill/shared-ui/ui/Feedback';
import { DateRangeFilter } from '@sombill/shared-ui/ui/Filters';
import { BarChart, ShareBars } from '@sombill/manager/components/BarChart';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Textarea } from '@sombill/shared-ui/ui/Field';
import { useToast } from '@sombill/shared-ui/ui/Toast';

const REPORTS = [
  ['daily', 'Daily sales', 'Sales & Revenue', Calendar],
  ['weekly', 'Weekly sales', 'Sales & Revenue', CalendarDays],
  ['monthly', 'Monthly sales', 'Sales & Revenue', CalendarRange],
  ['custom', 'Custom date range', 'Sales & Revenue', BarChart3],
  ['products', 'Product performance', 'Menu & Team', Package],
  ['categories', 'Category performance', 'Menu & Team', Layers],
  ['cashiers', 'Cashier performance', 'Menu & Team', UserCheck],
  ['waiters', 'Waiter performance', 'Menu & Team', Users],
  ['tables', 'Table performance', 'Menu & Team', Utensils],
  ['methods', 'Payment methods', 'Finance & Audit', CreditCard],
  ['refunds', 'Refunds', 'Finance & Audit', RotateCcw],
  ['expenses', 'Expenses', 'Finance & Audit', Receipt],
  ['profit', 'Profit estimate', 'Finance & Audit', TrendingUp],
  ['audit', 'Branch audit log', 'Finance & Audit', ShieldCheck],
  ['inventory', 'Inventory', 'Operations & Stock', Boxes],
  ['movements', 'Stock movements', 'Operations & Stock', Activity],
  ['shifts', 'Cashier shifts & variance', 'Operations & Stock', Clock],
] as const;
type ReportId = (typeof REPORTS)[number][0];
const REPORT_GROUPS = ['Sales & Revenue', 'Menu & Team', 'Finance & Audit', 'Operations & Stock'] as const;

interface Built {
  cards: Array<{ label: string; value: ReactNode; sub?: string; tone?: 'navy' | 'red' | 'orange' | 'green' }>;
  chart?: ReactNode;
  extra?: ReactNode;
  headers: string[];
  rows: CsvValue[][];
  align?: Array<'left' | 'right'>;
  note?: string;
}

export default function ReportsPage() {
  const r = useRestaurant();
  const { t } = useDashboardLang();
  const tz = r.timezone;
  const staff = useStaffDirectory(r.id);
  const toast = useToast();
  const [report, setReport] = useState<ReportId>('daily');
  const [range, setRange] = useState<DateRange>(() => presetRange('last7', tz));
  const [zReportOpen, setZReportOpen] = useState(false);
  const [inspectShift, setInspectShift] = useState<CashierShift | null>(null);
  const [verifyNote, setVerifyNote] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const money = (n: number) => formatMoney(n, r.currency);

  const pick = (id: ReportId) => {
    setReport(id);
    if (id === 'daily') setRange(presetRange('last7', tz));
    if (id === 'weekly' || id === 'monthly') setRange(presetRange('last30', tz));
  };

  const q = useQuery(async () => {
    const { fromIso, toIso } = rangeToIso(range, tz);
    const [orders, payments, items, expenses, products, categories, inventory, tables, movements, shifts, audit] =
      await Promise.all([
        fetchOrdersInRange(r.id, fromIso, toIso),
        fetchPaymentsInRange(r.id, fromIso, toIso),
        fetchItemsForOrdersInRange(r.id, fromIso, toIso),
        fetchExpensesInRange(r.id, range.from, range.to),
        fetchProducts(r.id),
        fetchCategories(r.id),
        fetchInventory(r.id),
        fetchTables(r.id),
        fetchAll<StockMovement>((a, b) =>
          supabase
            .from('stock_movements')
            .select('*')
            .eq('restaurant_id', r.id)
            .gte('created_at', fromIso)
            .lt('created_at', toIso)
            .order('created_at', { ascending: false })
            .range(a, b),
        ),
        fetchAll<CashierShift>((a, b) =>
          supabase
            .from('cashier_shifts')
            .select('*')
            .eq('restaurant_id', r.id)
            .gte('opened_at', fromIso)
            .lt('opened_at', toIso)
            .order('opened_at', { ascending: false })
            .range(a, b),
        ),
        fetchAudit(r.id, { limit: 200 }),
      ]);
    return { orders, payments, items, expenses, products, categories, inventory, tables, movements, shifts, audit };
  }, [r.id, range.from, range.to, tz]);
  useRealtime(['orders', 'payments', 'inventory_items', 'refunds', 'cashier_shifts'], r.id, () => void q.reload());

  const built = useMemo<Built | null>(() => {
    const d = q.data;
    if (!d) return null;
    const s = summarize(d.orders, d.payments);
    const salesCards: Built['cards'] = [
      { label: 'Gross sales', value: money(s.grossSales), sub: `${s.totalOrders - s.cancelledOrders} orders` },
      { label: 'Collected', value: money(s.collected), tone: 'green', sub: 'Successful payments' },
      { label: 'Refunds', value: money(s.refunds), tone: 'orange' },
      { label: 'Outstanding', value: money(s.outstanding), tone: 'red', sub: 'Unpaid balances' },
    ];
    const itemName = (id: string) => d.inventory.find((i) => i.id === id);
    switch (report) {
      case 'daily':
      case 'weekly':
      case 'monthly':
      case 'custom': {
        const bucket = report === 'weekly' ? 'week' : report === 'monthly' ? 'month' : 'day';
        const series = salesSeries(d.orders, d.payments, range, tz, bucket);
        return {
          cards: [
            ...salesCards,
            { label: 'Average order', value: money(s.avgOrderValue) },
            { label: 'Cancelled orders', value: s.cancelledOrders, tone: 'red' },
            { label: `${r.tax_label} in sales`, value: money(s.taxCollected) },
            { label: 'Discounts', value: money(s.discounts) },
          ],
          chart: (
            <BarChart
              data={series.map((p) => ({
                label: bucket === 'month' ? p.key : p.key.slice(5),
                values: [p.sales, p.collected],
              }))}
              format={money}
              series={[
                { name: 'Gross sales', color: '#dc2626' },
                { name: 'Collected (net)', color: '#f97316' },
              ]}
            />
          ),
          headers: [
            bucket === 'week' ? 'Week starting' : bucket === 'month' ? 'Month' : 'Date',
            'Orders',
            'Gross sales',
            'Collected (net of refunds)',
          ],
          rows: series.map((p) => [p.key, p.orders, p.sales.toFixed(2), p.collected.toFixed(2)]),
          align: ['left', 'right', 'right', 'right'],
        };
      }
      case 'products': {
        const perf = productPerformance(d.items, d.products, d.categories);
        return {
          cards: [
            { label: 'Products sold', value: perf.length },
            { label: 'Units sold', value: formatQty(perf.reduce((a, p) => a + p.quantity, 0)) },
            { label: 'Item revenue', value: money(perf.reduce((a, p) => a + p.revenue, 0)), tone: 'green' },
          ],
          chart: <ShareBars format={money} rows={perf.slice(0, 8).map((p) => ({ label: p.name, value: p.revenue }))} />,
          headers: ['Product', 'Category', 'Qty sold', 'Revenue', 'Cost', 'Gross profit', 'Margin %'],
          rows: perf.map((p) => [
            p.name,
            p.category,
            p.quantity,
            p.revenue.toFixed(2),
            p.cost?.toFixed(2) ?? 'n/a',
            p.profit?.toFixed(2) ?? 'n/a',
            p.margin ?? 'n/a',
          ]),
          align: ['left', 'left', 'right', 'right', 'right', 'right', 'right'],
          note: 'Item revenue is before order-level discounts and tax. Cost uses the product cost price captured at the time of sale; "n/a" means cost was missing.',
        };
      }
      case 'categories': {
        const perf = categoryPerformance(productPerformance(d.items, d.products, d.categories));
        return {
          cards: [{ label: 'Categories with sales', value: perf.length }],
          chart: <ShareBars format={money} rows={perf.map((c) => ({ label: c.category, value: c.revenue }))} />,
          headers: ['Category', 'Qty sold', 'Revenue', 'Share %'],
          rows: perf.map((c) => [c.category, c.quantity, c.revenue.toFixed(2), c.share]),
          align: ['left', 'right', 'right', 'right'],
        };
      }
      case 'cashiers': {
        const perf = cashierPerformance(d.payments);
        return {
          cards: [
            { label: 'Cashiers active', value: perf.length },
            { label: 'Collected', value: money(s.collected), tone: 'green' },
          ],
          chart: (
            <ShareBars format={money} rows={perf.map((c) => ({ label: staff.nameOf(c.user_id), value: c.net }))} />
          ),
          headers: ['Cashier', 'Payments', 'Collected', 'Refunds', 'Net'],
          rows: perf.map((c) => [
            staff.nameOf(c.user_id),
            c.payments,
            c.collected.toFixed(2),
            c.refunds.toFixed(2),
            c.net.toFixed(2),
          ]),
          align: ['left', 'right', 'right', 'right', 'right'],
        };
      }
      case 'waiters': {
        const perf = waiterPerformance(d.orders);
        return {
          cards: [
            { label: 'Waiters active', value: perf.length },
            { label: 'Gross sales', value: money(s.grossSales) },
          ],
          chart: (
            <ShareBars format={money} rows={perf.map((w) => ({ label: staff.nameOf(w.user_id), value: w.sales }))} />
          ),
          headers: ['Waiter', 'Orders', 'Sales', 'Average order', 'Cancelled'],
          rows: perf.map((w) => [staff.nameOf(w.user_id), w.orders, w.sales.toFixed(2), w.avg.toFixed(2), w.cancelled]),
          align: ['left', 'right', 'right', 'right', 'right'],
        };
      }
      case 'tables': {
        const perf = tablePerformance(d.orders);
        const label = (id: string) => {
          const t = d.tables.find((x) => x.id === id);
          return t ? `Table ${t.table_number}${t.name ? ` · ${t.name}` : ''}` : '—';
        };
        return {
          cards: [
            { label: 'Tables used', value: perf.length },
            { label: 'Dine-in sales', value: money(perf.reduce((a, t) => a + t.sales, 0)) },
          ],
          chart: (
            <ShareBars
              format={money}
              rows={perf.slice(0, 10).map((t) => ({ label: label(t.table_id), value: t.sales }))}
            />
          ),
          headers: ['Table', 'Orders', 'Sales', 'Average order', 'Guests'],
          rows: perf.map((t) => [label(t.table_id), t.orders, t.sales.toFixed(2), t.avg.toFixed(2), t.guests]),
          align: ['left', 'right', 'right', 'right', 'right'],
        };
      }
      case 'methods': {
        const m = byPaymentMethod(d.payments);
        return {
          cards: salesCards.slice(1, 3),
          chart: (
            <ShareBars format={money} rows={m.map((x) => ({ label: PAYMENT_METHOD_LABEL[x.method], value: x.net }))} />
          ),
          headers: ['Method', 'Payments', 'Collected', 'Refunds', 'Net'],
          rows: m.map((x) => [
            PAYMENT_METHOD_LABEL[x.method],
            x.payments,
            x.collected.toFixed(2),
            x.refunds.toFixed(2),
            x.net.toFixed(2),
          ]),
          align: ['left', 'right', 'right', 'right', 'right'],
        };
      }
      case 'refunds': {
        const refunds = d.payments.filter((p) => p.kind === 'refund' && p.status === 'succeeded');
        const orderNo = (id: string) => d.orders.find((o) => o.id === id)?.order_number ?? '(earlier order)';
        return {
          cards: [
            { label: 'Refunds', value: refunds.length, tone: 'orange' },
            { label: 'Refunded amount', value: money(s.refunds), tone: 'red' },
          ],
          headers: ['Date', 'Order #', 'Method', 'Amount', 'Reason', 'By'],
          rows: refunds.map((p) => [
            formatDateTime(p.created_at, tz),
            orderNo(p.order_id),
            PAYMENT_METHOD_LABEL[p.method],
            p.amount.toFixed(2),
            p.notes,
            staff.nameOf(p.cashier_id),
          ]),
          align: ['left', 'left', 'left', 'right', 'left', 'left'],
        };
      }
      case 'expenses': {
        const cats = expenseByCategory(d.expenses);
        const approved = d.expenses.filter((e) => e.status === 'approved');
        return {
          cards: [
            { label: 'Approved expenses', value: money(cats.reduce((a, c) => a + c.amount, 0)), tone: 'red' },
            {
              label: 'Pending approval',
              value: money(d.expenses.filter((e) => e.status === 'pending').reduce((a, e) => a + e.amount, 0)),
              tone: 'orange',
            },
          ],
          chart: <ShareBars format={money} rows={cats.map((c) => ({ label: c.category, value: c.amount }))} />,
          headers: ['Date', 'Category', 'Description', 'Method', 'Reference', 'Amount'],
          rows: approved.map((e) => [
            e.expense_date,
            e.category,
            e.description,
            PAYMENT_METHOD_LABEL[e.payment_method],
            e.reference_number,
            e.amount.toFixed(2),
          ]),
          align: ['left', 'left', 'left', 'left', 'left', 'right'],
          note: 'Only approved, non-archived expenses are included.',
        };
      }
      case 'inventory': {
        const v = inventoryValuation(d.inventory);
        const active = d.inventory.filter((i) => !i.archived_at);
        return {
          cards: [
            { label: 'Valuation (current)', value: money(v.value) },
            { label: 'Low stock', value: v.lowStock.length, tone: 'orange' },
            { label: 'Out of stock', value: v.outOfStock, tone: 'red' },
          ],
          headers: ['Item', 'Category', 'On hand', 'Unit', 'Minimum', 'Unit cost', 'Value', 'Status'],
          rows: active.map((i) => [
            i.name,
            i.category,
            i.quantity,
            i.unit,
            i.min_stock,
            i.unit_cost.toFixed(4),
            (Math.max(i.quantity, 0) * i.unit_cost).toFixed(2),
            i.quantity <= 0 ? 'Out of stock' : i.min_stock > 0 && i.quantity <= i.min_stock ? 'Low' : 'OK',
          ]),
          align: ['left', 'left', 'right', 'left', 'right', 'right', 'right', 'left'],
          note: 'Inventory figures are a live snapshot and are not affected by the date filter.',
        };
      }
      case 'movements': {
        const byType = new Map<string, number>();
        for (const m of d.movements) byType.set(m.movement_type, (byType.get(m.movement_type) ?? 0) + 1);
        return {
          cards: [
            { label: 'Movements', value: d.movements.length },
            ...[...byType.entries()]
              .slice(0, 3)
              .map(([t, n]) => ({ label: MOVEMENT_LABEL[t as keyof typeof MOVEMENT_LABEL], value: n })),
          ],
          headers: ['Date', 'Item', 'Type', 'Change', 'Balance after', 'Unit cost', 'Reason', 'By'],
          rows: d.movements.map((m) => [
            formatDateTime(m.created_at, tz),
            itemName(m.inventory_item_id)?.name,
            MOVEMENT_LABEL[m.movement_type],
            m.quantity_change,
            m.quantity_after,
            m.unit_cost,
            m.reason,
            staff.nameOf(m.created_by),
          ]),
          align: ['left', 'left', 'left', 'right', 'right', 'right', 'left', 'left'],
        };
      }
      case 'shifts': {
        const closed = d.shifts.filter((sh) => sh.status === 'closed');
        const verifiedCount = closed.filter((sh) => Boolean(sh.manager_verified_at)).length;
        const openCount = d.shifts.length - closed.length;
        const totalVariance = closed.reduce((sum, sh) => sum + Number(sh.cash_difference ?? 0), 0);
        const totalCounted = closed.reduce((sum, sh) => sum + Number(sh.counted_cash ?? 0), 0);
        return {
          cards: [
            { label: 'Total shifts', value: d.shifts.length, sub: `${openCount} currently open` },
            { label: 'Verified by Manager', value: `${verifiedCount}/${closed.length}`, tone: 'green', sub: `${closed.length - verifiedCount} awaiting review` },
            { label: 'Cash counted', value: money(totalCounted), tone: 'navy' },
            {
              label: 'Net cash variance',
              value: money(totalVariance),
              tone: totalVariance < -0.01 ? 'red' : 'green',
              sub: totalVariance < -0.01 ? 'Shortage detected' : 'Balanced / overage',
            },
          ],
          extra: d.shifts.length > 0 && (
            <Card title="Cashier Shifts & Handover Sign-Off" bodyClassName="p-0">
              <ul className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/10">
                {d.shifts.map((sh) => {
                  const diff = sh.cash_difference !== null ? Number(sh.cash_difference) : null;
                  return (
                    <li key={sh.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">
                            {staff.nameOf(sh.cashier_id)}
                          </span>
                          {sh.shift_label && (
                            <span className="rounded-md bg-orange-500/15 px-2 py-0.5 text-[11px] font-bold text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
                              {sh.shift_label}
                            </span>
                          )}
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-bold',
                              sh.status === 'open'
                                ? 'bg-sky-500/15 text-sky-700 [[data-sb-theme="obsidian"]_&]:text-sky-300'
                                : sh.manager_verified_at
                                  ? 'bg-emerald-500/15 text-emerald-700 [[data-sb-theme="obsidian"]_&]:text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-700 [[data-sb-theme="obsidian"]_&]:text-amber-300',
                            )}
                          >
                            {sh.status === 'open'
                              ? 'Open Shift'
                              : sh.manager_verified_at
                                ? 'Verified'
                                : 'Pending Review'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                          {formatDateTime(sh.opened_at, tz)}
                          {sh.closed_at ? ` → ${formatDateTime(sh.closed_at, tz)}` : ' → Active now'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {sh.status === 'closed' && (
                          <div className="text-right text-xs tabular-nums">
                            <p className="font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200">
                              Counted {money(sh.counted_cash ?? 0)} / Exp {money(sh.expected_cash ?? 0)}
                            </p>
                            <p className={cn('font-bold', diff === 0 ? 'text-emerald-600' : 'text-red-600')}>
                              {diff !== null ? `${diff > 0 ? '+' : ''}${money(diff)}` : '—'}
                            </p>
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant={sh.status === 'closed' && !sh.manager_verified_at ? 'orange' : 'secondary'}
                          onClick={() => {
                            setInspectShift(sh);
                            setVerifyNote(sh.manager_note ?? '');
                          }}
                        >
                          {sh.status === 'closed' && !sh.manager_verified_at ? 'Review & Verify' : 'Inspect'}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ),
          headers: ['Cashier', 'Session', 'Status', 'Opened', 'Closed', 'Opening', 'Expected', 'Counted', 'Variance', 'Review', 'Notes'],
          rows: d.shifts.map((sh) => [
            staff.nameOf(sh.cashier_id),
            sh.shift_label ?? 'Standard',
            sh.status === 'open' ? 'Open' : 'Closed',
            formatDateTime(sh.opened_at, tz),
            sh.closed_at ? formatDateTime(sh.closed_at, tz) : '—',
            Number(sh.opening_cash).toFixed(2),
            sh.expected_cash !== null ? Number(sh.expected_cash).toFixed(2) : '—',
            sh.counted_cash !== null ? Number(sh.counted_cash).toFixed(2) : '—',
            sh.cash_difference !== null ? Number(sh.cash_difference).toFixed(2) : '—',
            sh.status === 'open' ? 'Open' : sh.manager_verified_at ? 'Verified' : 'Pending',
            sh.closing_notes ?? sh.opening_notes ?? '',
          ]),
          align: ['left', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right', 'left', 'left'],
          note: 'Tracks every Cashier register shift (Morning, Evening, Night), expected drawer cash, physical count, variance, and Manager sign-off.',
        };
      }
      case 'audit': {
        const edits = d.audit.filter((a) => /update|edit/i.test(a.action)).length;
        const deletes = d.audit.filter((a) => /delete|void|cancel|archive|refund/i.test(a.action)).length;
        return {
          cards: [
            { label: 'Audit events', value: d.audit.length, sub: 'Latest 200 branch actions' },
            { label: 'Edits & updates', value: edits, tone: 'orange' },
            { label: 'Voids, refunds & deletes', value: deletes, tone: 'red' },
          ],
          headers: ['Time', 'Staff / Actor', 'Action', 'Record Type', 'Reason / Note'],
          rows: d.audit.map((a) => [
            formatDateTime(a.created_at, tz),
            a.actor_id ? staff.nameOf(a.actor_id) : 'System',
            a.action,
            a.entity_type,
            a.reason ?? '',
          ]),
          align: ['left', 'left', 'left', 'left', 'left'],
          note: 'Immutable branch audit trail showing who created, edited, voided, refunded, or deleted transactions.',
        };
      }
      case 'profit': {
        const p = profitEstimate(d.orders, d.items, s.refunds, d.expenses);
        return {
          cards: [
            { label: 'Net sales (excl. tax)', value: money(p.netSalesExTax) },
            {
              label: 'Cost of goods',
              value: money(p.costOfGoods),
              tone: 'orange',
              sub: `Cost known for ${p.costCoveragePct}% of item revenue`,
            },
            {
              label: 'Gross profit (estimate)',
              value: p.grossProfit === null ? 'Not available' : money(p.grossProfit),
              tone: 'green',
            },
            {
              label: 'Net profit (estimate)',
              value: p.netProfit === null ? 'Not available' : money(p.netProfit),
              tone: p.netProfit !== null && p.netProfit < 0 ? 'red' : 'navy',
            },
          ],
          headers: ['Line', 'Amount'],
          rows: [
            ['Net sales excl. tax', p.netSalesExTax.toFixed(2)],
            ['− Refunds', p.refunds.toFixed(2)],
            ['− Cost of goods sold (known costs)', p.costOfGoods.toFixed(2)],
            ['= Gross profit', p.grossProfit?.toFixed(2) ?? 'n/a'],
            ['− Approved expenses', p.expenses.toFixed(2)],
            ['= Net profit', p.netProfit?.toFixed(2) ?? 'n/a'],
          ],
          align: ['left', 'right'],
          note:
            p.grossProfit === null
              ? 'ESTIMATE UNAVAILABLE: no sold items have a cost price. Add cost prices to products to enable profit estimates.'
              : `ESTIMATE. ${p.complete ? 'All sold items had cost prices.' : `Only ${p.costCoveragePct}% of item revenue has a known cost, so cost of goods is understated and profit overstated.`} Supplier payments are not included.`,
        };
      }
    }
  }, [q.data, report, range, staff.nameOf]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeReportMeta = REPORTS.find(([id]) => id === report);
  const title = activeReportMeta?.[1] ?? '';
  const ActiveIcon = activeReportMeta?.[3] ?? FileBarChart2;

  const pdfKpis: ExportKpi[] = (built?.cards ?? [])
    .filter((c) => typeof c.value === 'string' || typeof c.value === 'number')
    .map((c) => ({
      label: c.label,
      value: String(c.value),
      sub: c.sub,
      tone:
        c.tone === 'green'
          ? 'emerald'
          : c.tone === 'red'
            ? 'crimson'
            : c.tone === 'orange'
              ? 'ember'
              : undefined,
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance & Insights · Analytics"
        title="Reports & Analytics"
        description="All figures are calculated from recorded orders, payments, expenses and stock movements."
        icon={<FileBarChart2 className="h-6 w-6" />}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Printer className="h-4 w-4" />}
              onClick={() => setZReportOpen(true)}
              disabled={!q.data}
            >
              Executive Z-Report
            </Button>
            <ExportMenu
              label="Export (PDF / Excel)"
              filename={`${report}_report_${range.from}_${range.to}`}
              title={activeReportMeta?.[1] ?? 'Business Report'}
              subtitle={`${range.from} to ${range.to} (${tz})`}
              branchName={r.name}
              headers={built?.headers ?? []}
              rows={built?.rows ?? []}
              kpis={pdfKpis}
              note={built?.note}
              roleBadge="MANAGER ANALYTICS"
              disabled={!built}
            />
          </>
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[265px_minmax(0,1fr)]">
        <nav
          className="no-print card h-fit space-y-5 p-3.5"
          aria-label="Reports"
        >
          {REPORT_GROUPS.map((group) => {
            const items = REPORTS.filter((x) => x[2] === group);
            return (
              <div key={group}>
                <p className="mb-2 px-2.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-500">
                  {t(group)}
                </p>
                <div className="space-y-1.5">
                  {items.map(([id, label, , Icon]) => {
                    const active = report === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pick(id)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition-all',
                          active
                            ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-md shadow-orange-500/20'
                            : "text-slate-700 hover:bg-slate-100/90 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:hover:text-white",
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active ? 'text-white' : 'text-slate-400 [[data-sb-theme="obsidian"]_&]:text-slate-500',
                          )}
                        />
                        <span className="truncate">{t(label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-md shadow-orange-500/20">
                <ActiveIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                  {title}
                </h2>
                <p className="text-xs font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                  {r.name} · {range.from} to {range.to} ({tz})
                </p>
              </div>
            </div>
            <div className="no-print">
              <DateRangeFilter value={range} onChange={setRange} timeZone={tz} />
            </div>
          </div>

          {q.error ? (
            <div className="card">
              <ErrorState message={q.error} onRetry={q.reload} />
            </div>
          ) : !built ? (
            <div className="card">
              <TableSkeleton />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {built.cards.map((c, idx) => (
                  <StatCard
                    key={c.label}
                    featured={idx === 0}
                    icon={<ActiveIcon className="h-5 w-5" />}
                    label={c.label}
                    value={c.value}
                    sub={c.sub}
                    tone={c.tone ?? (idx === 0 ? 'orange' : 'navy')}
                  />
                ))}
              </div>
              {built.note && (
                <p
                  className={cn(
                    'rounded-2xl border px-4 py-3 text-xs font-medium leading-relaxed',
                    built.note.startsWith('ESTIMATE')
                      ? "border-amber-200 bg-amber-50 text-amber-900 [[data-sb-theme='obsidian']_&]:border-amber-500/30 [[data-sb-theme='obsidian']_&]:bg-amber-500/10 [[data-sb-theme='obsidian']_&]:text-amber-200"
                      : "border-slate-200/80 bg-slate-50/90 text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.03] [[data-sb-theme='obsidian']_&]:text-slate-300",
                  )}
                >
                  {built.note}
                </p>
              )}
              {built.chart && <Card title="Chart">{built.chart}</Card>}
              {built.extra}
              <Card title="Details" bodyClassName="p-0">
                {!built.rows.length ? (
                  <EmptyState title="No records for this period" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-collapse">
                      <thead className="border-b-2 border-orange-200/70 bg-gradient-to-r from-[#fff8f3] via-[#faf6f0] to-[#fff8f3] [[data-sb-theme='obsidian']_&]:border-orange-500/25 [[data-sb-theme='obsidian']_&]:bg-none [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                        <tr>
                          {built.headers.map((h, i) => (
                            <th
                              key={h}
                              className={`th py-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400 ${built.align?.[i] === 'right' ? 'text-right' : ''}`}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/90 [[data-sb-theme='obsidian']_&]:divide-white/[0.07]">
                        {built.rows.slice(0, 500).map((row, i) => (
                          <tr
                            key={i}
                            className={`border-l-[3px] border-l-transparent transition-all hover:border-l-orange-500 hover:bg-orange-50/40 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.04] ${
                              i % 2 === 1 ? "bg-slate-50/35 [[data-sb-theme='obsidian']_&]:bg-white/[0.015]" : ''
                            }`}
                          >
                            {row.map((c, j) => (
                              <td
                                key={j}
                                className={`td ${
                                  j === 0
                                    ? "font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white"
                                    : "text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200"
                                } ${built.align?.[j] === 'right' ? 'text-right font-mono font-bold tabular-nums' : ''}`}
                              >
                                {c === null || c === undefined || c === '' ? '—' : String(c)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {built.rows.length > 500 && (
                      <p className="p-3 text-center text-xs text-slate-500">
                        Showing first 500 of {built.rows.length} rows. Export CSV for the full report.
                      </p>
                    )}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </div>
      {inspectShift && (
        <Modal
          open
          onClose={() => setInspectShift(null)}
          title={`${staff.nameOf(inspectShift.cashier_id)} · ${inspectShift.shift_label ?? 'Cashier Shift'}`}
          size="md"
        >
          {(() => {
            const sh = inspectShift;
            const sum = sh.summary;
            const diff = sh.cash_difference !== null ? Number(sh.cash_difference) : null;
            const verify = async () => {
              setVerifyBusy(true);
              const { error } = await supabase.rpc('verify_cashier_shift', {
                p_shift: sh.id,
                p_note: verifyNote.trim() || null,
              });
              setVerifyBusy(false);
              if (error) {
                toast.error(friendlyError(error));
                return;
              }
              toast.success('Shift verified & signed off.');
              setInspectShift(null);
              void q.reload();
            };
            return (
              <div className="space-y-4 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                  <p className="font-bold">
                    Opened: {formatDateTime(sh.opened_at, tz)}
                    {sh.closed_at ? ` · Closed: ${formatDateTime(sh.closed_at, tz)}` : ' · Still Open'}
                  </p>
                  <div className="my-2.5 border-t border-dashed border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/15" />
                  <dl className="space-y-1">
                    <div className="flex justify-between">
                      <dt>Opening float</dt>
                      <dd className="font-semibold">{money(sh.opening_cash)}</dd>
                    </div>
                    {sum && (
                      <>
                        <div className="flex justify-between">
                          <dt>Cash sales</dt>
                          <dd>{money(sum.cash_sales)}</dd>
                        </div>
                        <div className="flex justify-between text-red-600 [[data-sb-theme='obsidian']_&]:text-red-400">
                          <dt>Cash refunds</dt>
                          <dd>−{money(sum.cash_refunds)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>Pay in / Pay out &amp; drops</dt>
                          <dd>+{money(sum.pay_in)} / −{money(sum.pay_out)}</dd>
                        </div>
                      </>
                    )}
                    <div className="my-2 border-t border-dashed border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/15" />
                    <div className="flex justify-between font-bold">
                      <dt>Expected cash</dt>
                      <dd>{sh.expected_cash !== null ? money(sh.expected_cash) : '—'}</dd>
                    </div>
                    <div className="flex justify-between font-bold">
                      <dt>Counted cash</dt>
                      <dd>{sh.counted_cash !== null ? money(sh.counted_cash) : '—'}</dd>
                    </div>
                    {diff !== null && (
                      <div className={cn('flex justify-between font-extrabold', diff === 0 ? 'text-emerald-600' : 'text-red-600')}>
                        <dt>Variance</dt>
                        <dd>{diff > 0 ? '+' : ''}{money(diff)}</dd>
                      </div>
                    )}
                  </dl>
                  {(sh.closing_notes || sh.opening_notes) && (
                    <p className="mt-3 rounded-lg bg-white/80 p-2 text-[11px] text-slate-600 [[data-sb-theme='obsidian']_&]:bg-black/30 [[data-sb-theme='obsidian']_&]:text-slate-300">
                      Note: {sh.closing_notes ?? sh.opening_notes}
                    </p>
                  )}
                </div>

                {sh.status === 'closed' && (
                  sh.manager_verified_at ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 [[data-sb-theme='obsidian']_&]:border-emerald-500/30 [[data-sb-theme='obsidian']_&]:bg-emerald-500/10 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Verified on {formatDateTime(sh.manager_verified_at, tz)}
                        {sh.manager_note ? ` — "${sh.manager_note}"` : ''}
                      </span>
                    </div>
                  ) : (
                    <>
                      <Textarea
                        label="Manager verification note (optional)"
                        value={verifyNote}
                        maxLength={300}
                        onChange={(e) => setVerifyNote(e.target.value)}
                      />
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => setInspectShift(null)}>
                          Close
                        </Button>
                        <Button
                          variant="orange"
                          icon={<CheckCircle2 className="h-4 w-4" />}
                          loading={verifyBusy}
                          onClick={() => void verify()}
                        >
                          Verify &amp; Sign Off
                        </Button>
                      </div>
                    </>
                  )
                )}
              </div>
            );
          })()}
        </Modal>
      )}
      {zReportOpen && q.data && (
        <Modal open onClose={() => setZReportOpen(false)} title="End-of-Day Executive Z-Report" size="md">
          {(() => {
            const s = summarize(q.data.orders, q.data.payments);
            const p = profitEstimate(q.data.orders, q.data.items, s.refunds, q.data.expenses);
            const methods = byPaymentMethod(q.data.payments);
            const slsh = (v: number) =>
              r.currency === 'USD' ? `${Math.round(v * 11800).toLocaleString('en-US')} SLSH` : null;
            return (
              <div className="space-y-4 font-mono text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
                  <p className="text-sm font-extrabold uppercase">{r.name}</p>
                  <p className="text-[11px] text-slate-500">
                    Period: {range.from} → {range.to} ({tz})
                  </p>
                  <div className="my-3 border-t border-dashed border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/15" />
                  <dl className="space-y-1.5">
                    <div className="flex justify-between">
                      <dt>Gross Sales ({s.totalOrders - s.cancelledOrders} orders)</dt>
                      <dd className="font-bold">{money(s.grossSales)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{r.tax_label || 'Tax / VAT'}</dt>
                      <dd>{money(s.taxCollected)}</dd>
                    </div>
                    <div className="flex justify-between text-red-600 [[data-sb-theme='obsidian']_&]:text-red-400">
                      <dt>Refunds</dt>
                      <dd>−{money(s.refunds)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Approved Expenses</dt>
                      <dd>−{money(p.expenses)}</dd>
                    </div>
                    <div className="my-2 border-t border-dashed border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/15" />
                    <div className="flex justify-between text-sm font-extrabold">
                      <dt>Collected Revenue</dt>
                      <dd className="text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-400">
                        {money(s.collected)}
                        {slsh(s.collected) ? ` (${slsh(s.collected)})` : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold">
                      <dt>Estimated Net Profit</dt>
                      <dd>{p.netProfit !== null ? money(p.netProfit) : money(s.collected - p.expenses)}</dd>
                    </div>
                  </dl>
                  <div className="my-3 border-t border-dashed border-slate-300 [[data-sb-theme='obsidian']_&]:border-white/15" />
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Payment Method Split
                  </p>
                  <dl className="space-y-1">
                    {methods.map((m) => (
                      <div key={m.method} className="flex justify-between">
                        <dt>
                          {PAYMENT_METHOD_LABEL[m.method]} ({m.payments})
                        </dt>
                        <dd className="font-semibold">{money(m.net)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setZReportOpen(false)}>
                    Close
                  </Button>
                  <ExportMenu
                    label="Export Z-Report"
                    filename={`executive_z_report_${range.from}_${range.to}`}
                    title="End-of-Day Executive Z-Report"
                    subtitle={`${range.from} to ${range.to} (${tz})`}
                    branchName={r.name}
                    roleBadge="MANAGER ANALYTICS"
                    kpis={[
                      {
                        label: 'Gross Sales',
                        value: money(s.grossSales),
                        sub: `${s.totalOrders - s.cancelledOrders} orders`,
                        tone: 'ember',
                      },
                      {
                        label: 'Collected Revenue',
                        value: money(s.collected),
                        sub: slsh(s.collected) ?? 'Net collected',
                        tone: 'emerald',
                      },
                      {
                        label: 'Refunds',
                        value: `-${money(s.refunds)}`,
                        tone: 'crimson',
                      },
                      {
                        label: 'Est. Net Profit',
                        value: p.netProfit !== null ? money(p.netProfit) : money(s.collected - p.expenses),
                        sub: `Expenses: -${money(p.expenses)}`,
                        tone: 'gold',
                      },
                    ]}
                    headers={['Payment Method', 'Transactions', 'Net Collected']}
                    rows={methods.map((m) => [PAYMENT_METHOD_LABEL[m.method], m.payments, money(m.net)])}
                    summaryRow={[
                      'Total Collected Revenue',
                      methods.reduce((acc, m) => acc + m.payments, 0),
                      money(s.collected),
                    ]}
                    note={`Tax / VAT (${r.tax_label || 'VAT'}): ${money(s.taxCollected)} | Approved Expenses: ${money(p.expenses)} | Discounts: ${money(s.discounts)}`}
                  />
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}
