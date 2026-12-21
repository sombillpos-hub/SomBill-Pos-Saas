import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ChefHat, Clock, Flame, LogOut, Radio, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime, useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
import { fetchActiveOrders, fetchItemsFor, itemsByOrder } from '@sombill/api-client/orderData';
import { fetchTables, fetchProducts } from '@sombill/api-client/queries';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { formatDuration, ORDER_STATUS_LABEL, ORDER_TYPE_LABEL } from '@sombill/shared-utils/format';
import { isSoundMuted, playNotificationChime, setSoundMuted } from '@sombill/shared-utils/sound';
import { cn } from '@sombill/shared-utils/cn';
import type { Order, OrderStatus, PreparationStation } from '@sombill/shared-types/types';
import { EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { AmbientBackdrop } from '@sombill/shared-ui/shell/AmbientBackdrop';
import { TeamPingModal } from '@sombill/shared-ui/shell/TeamNotificationBell';
import { useToast } from '@sombill/shared-ui/ui/Toast';

const KDS_LANES: Array<{
  status: OrderStatus;
  title: string;
  next?: OrderStatus;
  nextLabel?: string;
  accent: string;
}> = [
  { status: 'new', title: 'New Tickets', next: 'accepted', nextLabel: 'Accept Ticket', accent: 'border-t-sky-500' },
  {
    status: 'accepted',
    title: 'Accepted',
    next: 'preparing',
    nextLabel: 'Start Cooking',
    accent: 'border-t-indigo-500',
  },
  {
    status: 'preparing',
    title: 'Preparing',
    next: 'ready',
    nextLabel: 'Mark Ready',
    accent: 'border-t-brand-orange',
  },
  { status: 'ready', title: 'Ready at Pass', accent: 'border-t-emerald-500' },
];

const STATIONS: Array<{ id: 'all' | PreparationStation; label: string }> = [
  { id: 'all', label: 'All Stations' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'grill', label: 'Grill' },
  { id: 'bar', label: 'Bar & Drinks' },
  { id: 'bakery', label: 'Bakery' },
];

export default function KitchenDisplayPage() {
  const r = useRestaurant();
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const health = useRealtimeHealth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pingOpen, setPingOpen] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [station, setStation] = useState<'all' | PreparationStation>('all');
  const [seenCount, setSeenCount] = useState<number | null>(null);
  const [, tick] = useState(0);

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

  const stationItemsFor = (orderId: string) => {
    const raw = (q.data?.items.get(orderId) ?? []).filter((i) => !i.is_voided);
    if (station === 'all') return raw;
    return raw.filter((i) => (q.data?.stations.get(i.product_id) ?? 'kitchen') === station);
  };

  const orders = (q.data?.orders ?? []).filter((o) => station === 'all' || stationItemsFor(o.id).length > 0);
  const lane = (s: OrderStatus) => orders.filter((o) => o.status === s);
  const lateCount = orders.filter((o) => Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000) >= 15).length;

  return (
    <div className="sb-app-root min-h-screen bg-[#0c0407] text-slate-100" data-sb-theme="obsidian">
      <AmbientBackdrop />
      <div className="sb-page-enter relative z-10 mx-auto max-w-[1600px] p-4 sm:p-6">
        <PageHeader
          eyebrow={
            <span className="inline-flex items-center gap-2">
              <ChefHat className="h-3.5 w-3.5" aria-hidden />
              {r.name} · Kitchen Display System (KDS)
            </span>
          }
          title={`Kitchen Pass · ${profile?.full_name?.split(' ')[0] ?? 'Chef'}`}
          description="Live bump screen synced with Waiter POS, Cashier POS, and QR Table Orders."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-bold text-emerald-300">
                <span className={cn('h-2 w-2 rounded-full', health === 'live' ? 'bg-emerald-400' : 'bg-amber-400')} />
                {health === 'live' ? 'Live Sync' : health}
              </span>
              <Button
                variant="secondary"
                size="sm"
                icon={muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  setSoundMuted(next);
                }}
              >
                {muted ? 'Muted' : 'Chime On'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Radio className="h-4 w-4" />}
                onClick={() => setPingOpen(true)}
              >
                Ping Team
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={q.loading}
                icon={<RefreshCw className="h-4 w-4" />}
                onClick={async () => {
                  await q.reload();
                  toast.success('Kitchen orders refreshed.');
                }}
              >
                Refresh
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<LogOut className="h-4 w-4" />}
                onClick={async () => {
                  await signOut();
                  navigate('/login', { replace: true });
                }}
              >
                Sign out
              </Button>
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kitchen station filter">
            {STATIONS.map((st) => {
              const active = station === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStation(st.id)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-xs font-bold transition',
                    active
                      ? 'border-orange-400 bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow'
                      : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-orange-400/50',
                  )}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
          {lateCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/50 bg-red-500/20 px-3 py-1 font-mono text-xs font-extrabold text-red-200">
              <Flame className="h-3.5 w-3.5 text-red-400" />
              {lateCount} Late Ticket{lateCount === 1 ? '' : 's'} (15m+)
            </span>
          )}
        </div>

        <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard
            loading={q.loading && !q.data}
            label="New tickets"
            value={lane('new').length}
            tone="red"
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            loading={q.loading && !q.data}
            label="Accepted"
            value={lane('accepted').length}
            icon={<ChefHat className="h-5 w-5" />}
          />
          <StatCard
            loading={q.loading && !q.data}
            label="Preparing"
            value={lane('preparing').length}
            tone="orange"
            icon={<Flame className="h-5 w-5" />}
          />
          <StatCard
            loading={q.loading && !q.data}
            label="Ready at pass"
            value={lane('ready').length}
            tone="green"
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
        </div>

        {q.error ? (
          <div className="card p-6">
            <ErrorState message={q.error} onRetry={q.reload} />
          </div>
        ) : q.loading && !q.data ? (
          <Skeleton className="h-96 w-full" />
        ) : !orders.length ? (
          <div className="card p-10">
            <EmptyState title="Kitchen is clear" message="New waiter, counter, and QR table orders appear here live." />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {KDS_LANES.map((col) => {
              const list = lane(col.status);
              return (
                <section key={col.status} className="space-y-3" aria-label={col.title}>
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">{col.title}</h2>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                      {list.length}
                    </span>
                  </div>
                  {list.map((o) => {
                    const mins = Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000);
                    const isLate = mins >= 15;
                    const timerTone = isLate ? 'text-red-400' : mins >= 10 ? 'text-amber-300' : 'text-slate-400';
                    const items = stationItemsFor(o.id);
                    return (
                      <article
                        key={o.id}
                        className={cn(
                          'card border-t-4 p-4',
                          col.accent,
                          isLate && 'ring-2 ring-red-500/60 shadow-[0_0_24px_rgba(220,38,38,0.28)]',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-lg font-black text-white">#{o.order_number}</p>
                            <p className="text-xs text-slate-400">
                              {o.table_id ? `Table ${q.data?.tables.get(o.table_id) ?? '—'}` : ORDER_TYPE_LABEL[o.order_type]}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className={cn('font-mono text-xs font-bold', timerTone)}>
                              {formatDuration(o.created_at)}
                            </span>
                            {isLate && (
                              <span className="mt-1 block rounded-full bg-red-500/25 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-red-200">
                                LATE
                              </span>
                            )}
                          </div>
                        </div>
                        <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
                          {items.map((it) => (
                            <li key={it.id}>
                              <span className="font-mono font-bold text-amber-300">{Number(it.quantity)}×</span>{' '}
                              <span className="font-semibold text-white">{it.product_name}</span>
                              {it.notes && <p className="pl-5 text-xs text-orange-300">↳ {it.notes}</p>}
                            </li>
                          ))}
                        </ul>
                        {o.notes && (
                          <p className="mt-3 rounded-lg bg-orange-500/15 px-3 py-2 text-xs text-orange-200">{o.notes}</p>
                        )}
                        {col.next && col.nextLabel && (
                          <Button
                            className="mt-4 h-11 w-full"
                            variant={col.status === 'preparing' ? 'orange' : 'primary'}
                            loading={busyId === o.id}
                            onClick={() => void advance(o, col.next!)}
                          >
                            {col.nextLabel}
                          </Button>
                        )}
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </div>
      <TeamPingModal open={pingOpen} onClose={() => setPingOpen(false)} restaurantId={r.id} />
    </div>
  );
}
