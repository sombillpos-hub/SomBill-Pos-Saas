import { useEffect, useState } from 'react';
import { Check, CheckCircle2, ChefHat, Clock, Flame, Printer, Volume2, VolumeX } from 'lucide-react';
import { useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { fetchActiveOrders, fetchItemsFor, itemsByOrder } from '@sombill/api-client/orderData';
import { fetchProducts, fetchTables } from '@sombill/api-client/queries';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { formatDuration, ORDER_STATUS_LABEL } from '@sombill/shared-utils/format';
import { downloadKitchenTicketPdf } from '@sombill/shared-utils/receiptPdf';
import { isSoundMuted, playNotificationChime, setSoundMuted } from '@sombill/shared-utils/sound';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import type { Order, OrderStatus, OrderType, PreparationStation } from '@sombill/shared-types/types';
import { ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { readKdsSla } from './kdsSla';

const LANES: Array<{
  status: OrderStatus;
  label: string;
  dot: string;
  next?: OrderStatus;
  nextLabel?: string;
  emptyText: string;
}> = [
  { status: 'new', label: 'NEW', dot: 'bg-sky-500', next: 'accepted', nextLabel: 'Accept', emptyText: 'No new tickets' },
  {
    status: 'accepted',
    label: 'ACCEPTED',
    dot: 'bg-indigo-500',
    next: 'preparing',
    nextLabel: 'Start Cooking',
    emptyText: 'Accepted tickets appear here',
  },
  {
    status: 'preparing',
    label: 'PREPARING',
    dot: 'bg-orange-500',
    next: 'ready',
    nextLabel: 'Mark Ready',
    emptyText: 'Nothing on the stove',
  },
  { status: 'ready', label: 'READY', dot: 'bg-emerald-500', emptyText: 'Nothing ready for pickup' },
];

type TypeFilter = 'all' | OrderType | 'qr';
type StationFilter = 'all' | Exclude<PreparationStation, 'none'>;

const STATION_OPTIONS: Array<{ id: StationFilter; label: string }> = [
  { id: 'all', label: 'All Stations' },
  { id: 'kitchen', label: 'Kitchen_Station' },
  { id: 'grill', label: 'Grill' },
  { id: 'bar', label: 'Bar' },
  { id: 'bakery', label: 'Bakery' },
];

export default function KitchenLiveOrdersPage() {
  const r = useRestaurant();
  const { lang, t } = useDashboardLang();
  const sla = readKdsSla(r.id);
  const toast = useToast();
  const [filter, setFilter] = useState<TypeFilter>('all');
  const [stationFilter, setStationFilter] = useState<StationFilter>(() => {
    try {
      const saved = localStorage.getItem(`sombill.kds.station.${r.id}`);
      if (saved === 'kitchen' || saved === 'grill' || saved === 'bar' || saved === 'bakery') return saved;
    } catch {
      /* ignore */
    }
    return 'all';
  });
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seenCount, setSeenCount] = useState<number | null>(null);
  const [, tick] = useState(0);

  const changeStation = (next: StationFilter) => {
    setStationFilter(next);
    try {
      localStorage.setItem(`sombill.kds.station.${r.id}`, next);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const q = useQuery(async () => {
    const [orders, tables, products] = await Promise.all([
      fetchActiveOrders(r.id),
      fetchTables(r.id),
      fetchProducts(r.id),
    ]);
    const items = await fetchItemsFor(orders.map((o) => o.id));
    return {
      orders: orders.filter((o) => o.status !== 'cancelled' && o.status !== 'completed'),
      items: itemsByOrder(items),
      tables: new Map(tables.map((t) => [t.id, t.table_number])),
      stations: new Map(products.map((p) => [p.id, p.preparation_station])),
    };
  }, [r.id]);

  useRealtime(['orders', 'order_items', 'restaurant_tables'], r.id, () => void q.reload(), { debounceMs: 250 });

  useEffect(() => {
    const newCount = (q.data?.orders ?? []).filter((o) => o.status === 'new').length;
    if (seenCount === null) {
      setSeenCount(newCount);
      return;
    }
    if (newCount > seenCount) {
      playNotificationChime('alert');
      toast.info('New kitchen ticket arrived!');
    }
    setSeenCount(newCount);
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const advance = async (o: Order, next: OrderStatus) => {
    setBusyId(o.id);
    try {
      unwrap(await supabase.from('orders').update({ status: next }).eq('id', o.id).select('id').single());
      if (next === 'ready') playNotificationChime('ready');
      toast.success(`Order #${o.order_number} → ${ORDER_STATUS_LABEL[next]}`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const allOrders = q.data?.orders ?? [];
  const stationItemsFor = (o: Order) => {
    const raw = (q.data?.items.get(o.id) ?? []).filter((i) => !i.is_voided);
    if (stationFilter === 'all') return raw;
    return raw.filter((i) => {
      const st = i.product_id ? q.data?.stations.get(i.product_id) : undefined;
      return st === stationFilter;
    });
  };
  const filtered = allOrders.filter((o) => {
    if (filter === 'qr' && !o.notes?.toLowerCase().includes('qr')) return false;
    if (filter !== 'all' && filter !== 'qr' && o.order_type !== filter) return false;
    if (stationFilter !== 'all' && stationItemsFor(o).length === 0) return false;
    return true;
  });

  const byLane = (s: OrderStatus) => filtered.filter((o) => o.status === s);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kitchen · Live Tickets"
        title="Live Orders"
        description="Every new ticket appears here instantly. Accept, cook and mark ready — waiters see each step live."
        icon={<Flame className="h-6 w-6" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex flex-wrap rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-md"
              role="group"
              aria-label="Kitchen station filter"
            >
              {STATION_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => changeStation(st.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    stationFilter === st.id
                      ? 'bg-amber-500 text-white shadow'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {t(st.label)}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-md">
              {(
                [
                  ['all', 'All'],
                  ['dine_in', 'Dine-in'],
                  ['qr', 'QR'],
                  ['takeaway', 'Takeaway'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    filter === id
                      ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="secondary"
              icon={muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setSoundMuted(next);
              }}
            >
              {muted ? t('Muted') : t('Sound on')}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          loading={q.loading && !q.data}
          label="New / Queued"
          value={byLane('new').length}
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="orange"
          label="Preparing"
          value={byLane('accepted').length + byLane('preparing').length}
          icon={<Flame className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          label="Ready for pickup"
          value={byLane('ready').length}
          icon={<ChefHat className="h-5 w-5" />}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          label="Served"
          value={filtered.filter((o) => o.status === 'served').length}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      {q.error ? (
        <div className="card">
          <ErrorState message={q.error} onRetry={q.reload} />
        </div>
      ) : q.loading && !q.data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {LANES.map((lane) => {
            const list = byLane(lane.status);
            return (
              <section key={lane.status} className="card flex min-h-[420px] flex-col p-3.5">
                <header className="mb-3 flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wider text-slate-700">
                    <span className={`h-2 w-2 rounded-full ${lane.dot}`} />
                    {t(lane.label)}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                    {list.length}
                  </span>
                </header>

                <div className="flex-1 space-y-3">
                  {!list.length ? (
                    <div className="flex h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 text-center text-xs text-slate-400">
                      <p>{t(lane.emptyText)}</p>
                    </div>
                  ) : (
                    list.map((o) => {
                      const lines = stationItemsFor(o);
                      const tableNum = o.table_id ? q.data?.tables.get(o.table_id) : null;
                      const mins = Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000);
                      const isLate = mins >= sla.urgentMinutes && o.status !== 'ready';
                      const isWarn = !isLate && mins >= sla.warnMinutes && o.status !== 'ready';
                      const isQr = Boolean(o.notes?.toLowerCase().includes('qr'));
                      return (
                        <article
                          key={o.id}
                          className={`sb-3d-surface overflow-hidden rounded-2xl ${
                            isLate ? 'ring-2 ring-red-500/60' : isWarn ? 'ring-2 ring-amber-400/60' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between bg-[#160906] px-3.5 py-2.5 text-white">
                            <span className="font-mono text-sm font-extrabold">
                              #{o.order_number}{' '}
                              <span className="font-sans text-xs font-medium text-white/75">
                                {tableNum ? `Table ${tableNum}` : 'Takeaway'}
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                                isLate
                                  ? 'bg-red-500/30 text-red-200'
                                  : isWarn
                                    ? 'bg-amber-500/30 text-amber-200'
                                    : 'bg-white/10 text-orange-200'
                              }`}
                            >
                              <Clock className="h-3 w-3" /> {formatDuration(o.created_at)}
                            </span>
                          </div>

                          <div className="space-y-2.5 p-3.5">
                            {isQr && (
                              <div className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                                QR Self-Order · {tableNum ? `Table #${tableNum}` : 'Guest'}
                              </div>
                            )}
                            <ul className="space-y-1.5 text-sm">
                              {lines.map((i) => (
                                <li key={i.id} className="flex items-start gap-2">
                                  <span className="mt-0.5 inline-flex h-5 min-w-[24px] items-center justify-center rounded bg-red-600 px-1 font-mono text-[11px] font-extrabold text-white">
                                    {i.quantity}x
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-slate-900 [[data-sb-theme='obsidian']_&]:text-white">{i.product_name}</p>
                                    {i.notes && <p className="text-xs italic text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">Note: {i.notes}</p>}
                                  </div>
                                </li>
                              ))}
                            </ul>
                            {o.notes && !isQr && (
                              <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-300">{o.notes}</p>
                            )}
                            <div className="flex items-center gap-2 pt-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                className="flex-1"
                                icon={<Printer className="h-3.5 w-3.5" />}
                                  onClick={() =>
                                  void downloadKitchenTicketPdf({
                                    restaurantName:
                                      stationFilter === 'all'
                                        ? r.name
                                        : `${r.name} · ${stationFilter.toUpperCase()}`,
                                    timezone: r.timezone,
                                    orderNumber: o.order_number,
                                    orderType: o.order_type,
                                    tableNumber: tableNum,
                                    statusLabel: ORDER_STATUS_LABEL[o.status],
                                    createdAt: o.created_at,
                                    notes: !isQr ? o.notes : null,
                                    items: lines.map((li) => ({
                                      product_name: li.product_name,
                                      quantity: li.quantity,
                                      notes: li.notes,
                                    })),
                                  })
                                }
                              >
                                {t('Print KOT')}
                              </Button>
                              {lane.next && (
                                <Button
                                  size="sm"
                                  className="flex-1"
                                  loading={busyId === o.id}
                                  icon={<Check className="h-3.5 w-3.5" />}
                                  onClick={() => void advance(o, lane.next!)}
                                >
                                  {t(lane.nextLabel!)}
                                </Button>
                              )}
                            </div>
                            {lang === 'ar' && stationFilter !== 'all' && (
                              <p className="text-[10px] font-semibold text-orange-400">
                                قسم: {t(STATION_OPTIONS.find((s) => s.id === stationFilter)?.label ?? 'All Stations')}
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
