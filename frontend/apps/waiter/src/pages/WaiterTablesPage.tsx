import { useEffect, useMemo, useRef, useState } from 'react';
import { revealIfStacked } from '@sombill/shared-hooks/useMediaQuery';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, History, LayoutGrid, PlusCircle, Receipt, RefreshCw, Sparkles, Users } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { useStaffDirectory } from '@sombill/shared-hooks/useStaffDirectory';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { fetchTableStatus } from '@sombill/api-client/queries';
import { formatDateTime, formatDuration, formatMoney, TABLE_STATUS_LABEL } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import type { Order, TableStatus, TableStatusRow } from '@sombill/shared-types/types';
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { OrderStatusBadge, PaymentStatusBadge, TableStatusBadge } from '@sombill/shared-ui/ui/StatusBadges';
import { Button } from '@sombill/shared-ui/ui/Button';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { useCart } from '@sombill/shared-hooks/cart';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { canActOnOrder, canAddItems } from '@sombill/shared-utils/posRules';

const STYLE: Record<TableStatus, string> = {
  available: 'border-emerald-300 bg-emerald-50 hover:border-emerald-500',
  occupied: 'border-orange-300 bg-orange-50 hover:border-orange-500',
  bill_requested: 'border-violet-300 bg-violet-50 hover:border-violet-500',
  payment_pending: 'border-red-300 bg-red-50 hover:border-red-500',
  cleaning: 'border-sky-300 bg-sky-50',
};
const WAITER_STATUSES: TableStatus[] = ['available', 'occupied', 'bill_requested', 'payment_pending'];

const TABLE_ACCENT: Record<TableStatus, { bar: string; badge: string; pill: string; dot: string }> = {
  available: {
    bar: 'from-emerald-400 to-emerald-600',
    badge: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  occupied: {
    bar: 'from-red-500 to-orange-500',
    badge: 'bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white border-transparent shadow-sm',
    pill: 'bg-red-50 text-red-700 border-red-200/80 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
    dot: 'bg-red-500',
  },
  bill_requested: {
    bar: 'from-amber-400 to-orange-500',
    badge: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white border-transparent shadow-sm',
    pill: 'bg-amber-50 text-amber-800 border-amber-300/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  payment_pending: {
    bar: 'from-rose-500 to-red-600',
    badge: 'bg-gradient-to-br from-rose-500 to-red-600 text-white border-transparent shadow-sm',
    pill: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
  cleaning: {
    bar: 'from-sky-400 to-cyan-500',
    badge: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
    pill: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    dot: 'bg-sky-500',
  },
};

export default function WaiterTablesPage() {
  const r = useRestaurant();
  const { session, role } = useAuth();
  const uid = session?.user.id;
  const navigate = useNavigate();
  const cart = useCart();
  const toast = useToast();
  const staff = useStaffDirectory(r.id);
  const [section, setSection] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<TableStatusRow | null>(null);
  const [cleaningBusy, setCleaningBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [, tick] = useState(0);

  const q = useQuery(async () => {
    const tables = await fetchTableStatus(r.id);
    const ids = tables.map((t) => t.order_id).filter(Boolean) as string[];
    const orders = ids.length ? (unwrap(await supabase.from('orders').select('*').in('id', ids)) as Order[]) : [];
    return { tables, orders: new Map(orders.map((o) => [o.id, o])) };
  }, [r.id]);
  useRealtime(['orders', 'payments', 'restaurant_tables'], r.id, () => void q.reload());
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const sections = useMemo(() => [...new Set((q.data?.tables ?? []).map((t) => t.section))].sort(), [q.data]);
  const tables = (q.data?.tables ?? []).filter((t) => !section || t.section === section);
  const selected = q.data?.tables.find((t) => t.id === selectedId) ?? null;
  const selOrder = selected?.order_id ? (q.data?.orders.get(selected.order_id) ?? null) : null;
  const counts = (q.data?.tables ?? []).reduce<Record<string, number>>(
    (m, t) => ({ ...m, [t.status]: (m[t.status] ?? 0) + 1 }),
    {},
  );

  const startOrder = (t: TableStatusRow) => {
    if (t.status !== 'available' && !r.settings.tables.allow_multiple_orders) return;
    if (cart.existingOrderId) cart.clear();
    cart.setTable(t.id);
    navigate('/waiter/new-order');
  };
  const addItems = (o: Order) => {
    cart.startExistingOrder(o.id, o.table_id);
    navigate('/waiter/new-order');
  };
  const toggleCleaning = async (t: TableStatusRow) => {
    setCleaningBusy(true);
    try {
      unwrap(
        await supabase
          .from('restaurant_tables')
          .update({ needs_cleaning: !t.needs_cleaning })
          .eq('id', t.id)
          .select('id')
          .single(),
      );
      toast.success(t.needs_cleaning ? `Table ${t.table_number} marked available.` : `Table ${t.table_number} flagged for cleaning.`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setCleaningBusy(false);
    }
  };
  const allTables = q.data?.tables ?? [];
  const totalSeats = allTables.reduce((s, t) => s + Number(t.capacity || 0), 0);
  const occupiedCount = allTables.filter((t) => t.status !== 'available' && t.status !== 'cleaning').length;

  return (
    <div>
      <PageHeader
        eyebrow="Floor · Live Seating"
        title="Tables"
        description="Live floor plan. Status comes from open orders and payments."
        actions={
          <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void q.reload()}>
            Refresh
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          loading={q.loading && !q.data}
          label="Available"
          value={counts.available ?? 0}
          tone="green"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Occupied"
          value={occupiedCount}
          tone="orange"
          icon={<LayoutGrid className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          label="Needs cleaning"
          value={counts.cleaning ?? 0}
          tone="red"
          icon={<Sparkles className="h-5 w-5" />}
        />
        <StatCard
          featured
          loading={q.loading && !q.data}
          label="Total seats"
          value={totalSeats}
          sub={`${allTables.length} active tables`}
          icon={<Users className="h-5 w-5" />}
        />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2" data-sb="status-pills">
        {WAITER_STATUSES.map((s) => (
          <span
            key={s}
            data-sb="status-pill"
            data-state={s}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold',
              STYLE[s],
            )}
          >
            {TABLE_STATUS_LABEL[s]} <span className="tabular-nums">{counts[s] ?? 0}</span>
          </span>
        ))}
        {sections.length > 1 && (
          <select
            className="input ml-auto h-10 w-auto"
            aria-label="Section"
            value={section}
            onChange={(e) => setSection(e.target.value)}
          >
            <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {q.error ? (
        <div className="card">
          <ErrorState message={q.error} onRetry={q.reload} />
        </div>
      ) : q.loading && !q.data ? (
        <Skeleton className="h-80 w-full" />
      ) : !tables.length ? (
        <div className="card">
          <EmptyState title="No tables configured" message="Ask your manager to add tables in the Manager dashboard." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div
            className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4"
            role="list"
            aria-label="Tables"
          >
            {tables.map((t) => {
              const mine = t.waiter_id === uid;
              const acc = TABLE_ACCENT[t.status];
              return (
                <button
                  key={t.id}
                  type="button"
                  role="listitem"
                  data-sb="table-card"
                  data-state={t.status}
                  data-shape={t.shape}
                  data-mine={mine || undefined}
                  onClick={() => {
                    setSelectedId(t.id);
                    revealIfStacked(panelRef.current);
                  }}
                  aria-pressed={selectedId === t.id}
                  aria-label={`Table ${t.table_number}, ${TABLE_STATUS_LABEL[t.status]}`}
                  className={cn(
                    'group relative flex min-h-[148px] flex-col justify-between overflow-hidden rounded-[20px] text-left',
                    selectedId === t.id && 'ring-2 ring-brand-orange ring-offset-2',
                  )}
                >
                  {/* Top 3D laser status bar */}
                  <span
                    className={cn('pointer-events-none absolute inset-x-0 top-0 h-[3.5px] bg-gradient-to-r', acc.bar)}
                    aria-hidden
                  />

                  {/* Top Row: Table Badge + Section & Seats */}
                  <div className="flex w-full items-center justify-between gap-2 pt-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        data-sb="table-no"
                        className={cn(
                          'inline-flex h-8 min-w-[34px] items-center justify-center rounded-xl border px-2 font-mono text-sm font-extrabold transition-transform duration-300 group-hover:scale-105',
                          acc.badge,
                        )}
                      >
                        T{t.table_number}
                      </span>
                      <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t.section}
                      </span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100/90 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      <Users className="h-3 w-3" aria-hidden />
                      {t.capacity}
                    </span>
                  </div>

                  {/* Middle: Clean Balance / Ready Status */}
                  {t.order_id ? (
                    <div className="my-2.5 min-w-0">
                      <p
                        data-sb="table-total"
                        className="font-mono text-lg font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white"
                      >
                        {formatMoney(t.balance, r.currency)}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <span data-sb="table-timer" className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          #{t.order_number}
                        </span>
                        {' · '}
                        {formatDuration(t.order_started_at)}
                        {' · '}
                        <span className={mine ? 'font-bold text-brand-orange' : undefined}>
                          {mine ? 'You' : staff.nameOf(t.waiter_id)}
                        </span>
                      </p>
                    </div>
                  ) : (
                    <div className="my-2.5">
                      <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                        {t.status === 'cleaning' ? 'Needs table reset' : 'Ready for guests'}
                      </p>
                    </div>
                  )}

                  {/* Bottom: Uniform Status Pill */}
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider',
                        acc.pill,
                      )}
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', acc.dot)} aria-hidden />
                      {TABLE_STATUS_LABEL[t.status]}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div ref={panelRef} className="scroll-mt-20">
            <Card
              title={selected ? `Table ${selected.table_number}` : 'Select a table'}
              className="h-fit xl:sticky xl:top-20"
            >
              {!selected ? (
                <EmptyState
                  icon={<LayoutGrid className="h-6 w-6" />}
                  title="Select a table"
                  message="Tap any table on the floor to view order details, request a bill, or start a new ticket."
                />
              ) : (
                <div className="space-y-4">
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <dt className="text-slate-500">Name</dt>
                    <dd>{selected.name ?? '—'}</dd>
                    <dt className="text-slate-500">Section</dt>
                    <dd>{selected.section}</dd>
                    <dt className="text-slate-500">Seats</dt>
                    <dd>{selected.capacity}</dd>
                    <dt className="text-slate-500">Status</dt>
                    <dd>
                      <TableStatusBadge s={selected.status} />
                    </dd>
                    {selected.order_id && (
                      <>
                        <dt className="text-slate-500">Waiter</dt>
                        <dd>{selected.waiter_id === uid ? 'You' : staff.nameOf(selected.waiter_id)}</dd>
                        <dt className="text-slate-500">Order</dt>
                        <dd>#{selected.order_number}</dd>
                        <dt className="text-slate-500">Amount</dt>
                        <dd className="font-semibold">{formatMoney(selected.order_total ?? 0, r.currency)}</dd>
                        <dt className="text-slate-500">Balance</dt>
                        <dd className="font-semibold text-brand-red">{formatMoney(selected.balance, r.currency)}</dd>
                        <dt className="text-slate-500">Occupied for</dt>
                        <dd>{formatDuration(selected.order_started_at)}</dd>
                      </>
                    )}
                  </dl>
                  {selOrder && (
                    <div className="flex gap-2">
                      <OrderStatusBadge s={selOrder.status} />
                      <PaymentStatusBadge s={selOrder.payment_status} />
                    </div>
                  )}
                  <div className="grid gap-2">
                    {(selected.status === 'available' || r.settings.tables.allow_multiple_orders) && (
                      <Button
                        className="h-12"
                        icon={<PlusCircle className="h-5 w-5" />}
                        onClick={() => startOrder(selected)}
                      >
                        Start new order
                      </Button>
                    )}
                    {selOrder && canAddItems(selOrder, uid, role, r.settings) && (
                      <Button
                        className="h-12"
                        icon={<PlusCircle className="h-5 w-5" />}
                        onClick={() => addItems(selOrder)}
                      >
                        Add items to #{selOrder.order_number}
                      </Button>
                    )}
                    {selOrder && (
                      <Button
                        variant="secondary"
                        className="h-12"
                        icon={<Eye className="h-5 w-5" />}
                        onClick={() => navigate(`/waiter/orders/${selOrder.id}`)}
                      >
                        View order
                      </Button>
                    )}
                    {selOrder && canActOnOrder(selOrder, uid, role, r.settings) && (
                      <Button
                        variant="secondary"
                        className="h-12"
                        icon={<Receipt className="h-5 w-5" />}
                        onClick={() => navigate(`/waiter/bills?order=${selOrder.id}`)}
                      >
                        Bill
                      </Button>
                    )}
                    {r.settings.tables.cleaning_enabled && !selected.order_id && (
                      <Button
                        variant="secondary"
                        className="h-12"
                        icon={<Sparkles className="h-5 w-5" />}
                        loading={cleaningBusy}
                        onClick={() => void toggleCleaning(selected)}
                      >
                        {selected.needs_cleaning ? 'Mark clean & available' : 'Flag for cleaning'}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      className="h-12"
                      icon={<History className="h-5 w-5" />}
                      onClick={() => setHistoryFor(selected)}
                    >
                      Table history
                    </Button>
                  </div>
                  {selOrder && !canActOnOrder(selOrder, uid, role, r.settings) && (
                    <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                      This table is served by {staff.nameOf(selected.waiter_id)}. You can view it but not change it.
                    </p>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
      {historyFor && <TableHistoryModal table={historyFor} onClose={() => setHistoryFor(null)} />}
    </div>
  );
}

function TableHistoryModal({ table, onClose }: { table: TableStatusRow; onClose: () => void }) {
  const r = useRestaurant();
  const navigate = useNavigate();
  const staff = useStaffDirectory(r.id);
  const q = useQuery(
    async () =>
      unwrap(
        await supabase
          .from('orders')
          .select('*')
          .eq('table_id', table.id)
          .order('created_at', { ascending: false })
          .limit(20),
      ) as Order[],
    [table.id],
  );
  return (
    <Modal open onClose={onClose} size="lg" title={`Table ${table.table_number} – recent orders`}>
      {q.loading ? (
        <Skeleton className="h-40 w-full" />
      ) : !q.data?.length ? (
        <EmptyState title="No orders yet for this table" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {q.data.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:bg-slate-50"
                onClick={() => navigate(`/waiter/orders/${o.id}`)}
              >
                <span className="min-w-0">
                  <b>#{o.order_number}</b>{' '}
                  <span className="text-sm text-slate-500">
                    {formatDateTime(o.created_at, r.timezone)} · {staff.nameOf(o.waiter_id)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <OrderStatusBadge s={o.status} />
                  <span className="font-semibold tabular-nums">{formatMoney(o.total, r.currency)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
