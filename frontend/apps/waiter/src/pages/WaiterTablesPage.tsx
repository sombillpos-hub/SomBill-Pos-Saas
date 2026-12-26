import { useEffect, useMemo, useRef, useState } from 'react';
import { revealIfStacked } from '@sombill/shared-hooks/useMediaQuery';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Eye, History, LayoutGrid, PlusCircle, Receipt, RefreshCw, Sparkles, Users } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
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

const WAITER_STATUSES: TableStatus[] = ['available', 'occupied', 'bill_requested', 'payment_pending'];

const TABLE_ACCENT: Record<
  TableStatus,
  {
    stroke: string;
    tableFill: string;
    chairFill: string;
    centerText: string;
    footerBg: string;
    footerText: string;
    dot: string;
    borderGlow: string;
  }
> = {
  available: {
    stroke: '#10b981',
    tableFill: '#ecfdf5',
    chairFill: '#a7f3d0',
    centerText: '#047857',
    footerBg: 'bg-emerald-50/90 text-emerald-700 border-t border-emerald-200/70',
    footerText: 'text-emerald-700',
    dot: 'bg-emerald-500',
    borderGlow: 'border-emerald-200/80 hover:border-emerald-400',
  },
  occupied: {
    stroke: '#dc2626',
    tableFill: '#fef2f2',
    chairFill: '#fca5a5',
    centerText: '#b91c1c',
    footerBg: 'bg-red-50/90 text-red-700 border-t border-red-200/70',
    footerText: 'text-red-700',
    dot: 'bg-red-500',
    borderGlow: 'border-red-200/80 hover:border-red-400',
  },
  bill_requested: {
    stroke: '#f59e0b',
    tableFill: '#fffbeb',
    chairFill: '#fde68a',
    centerText: '#b45309',
    footerBg: 'bg-amber-50/95 text-amber-800 border-t border-amber-300/70',
    footerText: 'text-amber-800',
    dot: 'bg-amber-500',
    borderGlow: 'border-amber-300/90 hover:border-amber-500',
  },
  payment_pending: {
    stroke: '#e11d48',
    tableFill: '#fff1f2',
    chairFill: '#fecdd3',
    centerText: '#be123c',
    footerBg: 'bg-rose-50/90 text-rose-700 border-t border-rose-200/70',
    footerText: 'text-rose-700',
    dot: 'bg-rose-500',
    borderGlow: 'border-rose-200/80 hover:border-rose-400',
  },
  cleaning: {
    stroke: '#0284c7',
    tableFill: '#f0f9ff',
    chairFill: '#bae6fd',
    centerText: '#0369a1',
    footerBg: 'bg-sky-50/90 text-sky-700 border-t border-sky-200/70',
    footerText: 'text-sky-700',
    dot: 'bg-sky-500',
    borderGlow: 'border-sky-200/80 hover:border-sky-400',
  },
};

function TableFloorGraphic({
  status,
  centerLabel,
}: {
  status: TableStatus;
  centerLabel: string;
}) {
  const acc = TABLE_ACCENT[status];
  return (
    <svg viewBox="0 0 100 100" className="mx-auto h-[82px] w-[82px] transition-transform duration-300 group-hover:scale-105" aria-hidden>
      {/* Top chair */}
      <path d="M36 14 C36 7, 64 7, 64 14 L60 24 L40 24 Z" fill={acc.chairFill} stroke={acc.stroke} strokeWidth="1.6" strokeLinejoin="round" />
      {/* Bottom chair */}
      <path d="M36 86 C36 93, 64 93, 64 86 L60 76 L40 76 Z" fill={acc.chairFill} stroke={acc.stroke} strokeWidth="1.6" strokeLinejoin="round" />
      {/* Left chair */}
      <path d="M14 36 C7 36, 7 64, 14 64 L24 60 L24 40 Z" fill={acc.chairFill} stroke={acc.stroke} strokeWidth="1.6" strokeLinejoin="round" />
      {/* Right chair */}
      <path d="M86 36 C93 36, 93 64, 86 64 L76 60 L76 40 Z" fill={acc.chairFill} stroke={acc.stroke} strokeWidth="1.6" strokeLinejoin="round" />

      {/* Outer tabletop ring */}
      <circle cx="50" cy="50" r="24" fill={acc.tableFill} stroke={acc.stroke} strokeWidth="2.4" />
      {/* Inner recessed ring */}
      <circle cx="50" cy="50" r="18" fill="none" stroke={acc.stroke} strokeWidth="0.9" strokeOpacity="0.35" />

      {/* Center label (FREE or #Order) */}
      <text
        x="50"
        y="53.5"
        textAnchor="middle"
        fill={acc.centerText}
        fontSize={centerLabel.length > 4 ? '10.5' : '11.5'}
        fontWeight="800"
        fontFamily="JetBrains Mono Variable, monospace"
      >
        {centerLabel}
      </text>
    </svg>
  );
}

export default function WaiterTablesPage() {
  const r = useRestaurant();
  const { session, role } = useAuth();
  const uid = session?.user.id;
  const navigate = useNavigate();
  const cart = useCart();
  const toast = useToast();
  const staff = useStaffDirectory(r.id);
  const [section, setSection] = useState('');
  const [scope, setScope] = useState<'all' | 'mine'>('all');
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
  }, [r.id], { cacheKey: `waiter:tables:${r.id}`, staleMs: 8_000 });
  useRealtime(['orders', 'payments', 'restaurant_tables'], r.id, () => void q.reload());
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const sections = useMemo(() => [...new Set((q.data?.tables ?? []).map((t) => t.section))].sort(), [q.data]);
  const tables = (q.data?.tables ?? [])
    .filter((t) => !section || t.section === section)
    .filter((t) => scope === 'all' || t.waiter_id === uid);
  const seatedLongest = useMemo(
    () =>
      [...(q.data?.tables ?? [])]
        .filter((t) => t.order_id && t.order_started_at)
        .sort((a, b) => new Date(a.order_started_at!).getTime() - new Date(b.order_started_at!).getTime())
        .slice(0, 5),
    [q.data?.tables],
  );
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
  const { t: tr } = useDashboardLang();
  const totalSeats = allTables.reduce((s, t) => s + Number(t.capacity || 0), 0);
  const occupiedCount = allTables.filter((t) => t.status !== 'available' && t.status !== 'cleaning').length;

  return (
    <div>
      <PageHeader
        eyebrow="Floor · Live Seating"
        title="Tables"
        description="Live floor plan. Status comes from open orders and payments."
        actions={
          <Button
            variant="secondary"
            loading={q.loading}
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={async () => {
              await q.reload();
              toast.success('Tables refreshed.');
            }}
          >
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3" data-sb="status-pills">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                scope === 'all'
                  ? 'bg-[#160906] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              All tables
            </button>
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition',
                scope === 'mine'
                  ? 'bg-[#160906] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              My tables
            </button>
          </div>
          {sections.length > 0 && (
            <select
              className="input h-9 w-auto text-xs font-bold"
              aria-label="Section"
              value={section}
              onChange={(e) => setSection(e.target.value)}
            >
              <option value="">{tr('All sections')}</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
          {WAITER_STATUSES.map((s) => (
            <span key={s} data-sb="status-pill" data-state={s} className="inline-flex items-center gap-1.5">
              <span className={cn('h-2 w-2 rounded-full', TABLE_ACCENT[s].dot)} aria-hidden />
              <span>{TABLE_STATUS_LABEL[s]}</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">{counts[s] ?? 0}</span>
            </span>
          ))}
        </div>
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
              const centerLabel = t.order_id ? `#${t.order_number}` : t.status === 'cleaning' ? 'CLEAN' : 'FREE';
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
                  style={{ padding: 0 }}
                  className={cn(
                    'group relative flex min-h-[205px] flex-col justify-between overflow-hidden rounded-[20px] border text-left transition-all',
                    acc.borderGlow,
                    selectedId === t.id && 'ring-2 ring-brand-orange ring-offset-2',
                  )}
                >
                  {/* Top Row: T1 + Section on left, Seats on right */}
                  <div className="flex w-full items-center justify-between gap-2 px-3.5 pt-3">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <span
                        data-sb="table-no"
                        className="font-mono text-base font-extrabold tracking-tight text-slate-900"
                      >
                        T{t.table_number}
                      </span>
                      <span className="truncate text-[11px] font-medium text-slate-400">{t.section}</span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold text-slate-500">
                      <Users className="h-3 w-3" aria-hidden />
                      {t.capacity}
                    </span>
                  </div>

                  {/* Center: Top-Down Table & Chairs SVG */}
                  <div className="my-1.5 flex w-full items-center justify-center px-2">
                    <TableFloorGraphic status={t.status} centerLabel={centerLabel} />
                  </div>

                  {/* Sub-row: Duration + Price + Waiter Pill */}
                  <div className="flex w-full items-center justify-between gap-1.5 px-3.5 pb-2 text-[11px]">
                    {t.order_id ? (
                      <>
                        <div className="min-w-0">
                          <span
                            data-sb="table-timer"
                            className="inline-flex items-center gap-1 font-mono font-semibold text-slate-600"
                          >
                            <Clock className="h-3 w-3 text-slate-400" aria-hidden />
                            {formatDuration(t.order_started_at)}
                          </span>
                          <span
                            data-sb="table-total"
                            className="ml-1.5 font-mono font-extrabold text-slate-900 tabular-nums"
                          >
                            {formatMoney(t.balance, r.currency)}
                          </span>
                        </div>
                        {mine ? (
                          <span className="shrink-0 rounded-md bg-gradient-to-r from-[#dc2626] to-[#f97316] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs">
                            You
                          </span>
                        ) : (
                          <span className="truncate text-[11px] font-medium text-slate-400">
                            {staff.nameOf(t.waiter_id)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-700">
                        {t.status === 'cleaning' ? 'Needs table reset' : 'Ready for guests'}
                      </span>
                    )}
                  </div>

                  {/* Bottom Full-Width Tinted Status Footer */}
                  <div
                    data-sb="table-footer"
                    data-state={t.status}
                    className={cn(
                      'flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em]',
                      acc.footerBg,
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', acc.dot)} aria-hidden />
                    <span>{TABLE_STATUS_LABEL[t.status]}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div ref={panelRef} className="scroll-mt-20 space-y-4 xl:sticky xl:top-20 xl:h-fit">
            <Card title={selected ? `Table ${selected.table_number}` : 'Select a table'}>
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

            {seatedLongest.length > 0 && (
              <Card
                title="Seated the longest"
                action={<span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Time seated</span>}
              >
                <ul className="divide-y divide-slate-100">
                  {seatedLongest.map((t) => {
                    const isMine = t.waiter_id === uid;
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(t.id)}
                          className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-xs transition hover:bg-orange-50/40"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="font-mono font-extrabold text-slate-900">T{t.table_number}</span>
                            <span className="font-mono text-slate-500">#{t.order_number}</span>
                            {isMine && (
                              <span className="rounded bg-gradient-to-r from-[#dc2626] to-[#f97316] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                You
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 font-mono font-bold text-red-600 tabular-nums">
                            {formatDuration(t.order_started_at)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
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
