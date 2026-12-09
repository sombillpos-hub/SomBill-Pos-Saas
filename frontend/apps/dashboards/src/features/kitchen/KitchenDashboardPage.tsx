import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { fetchActiveOrders, fetchItemsFor, itemsByOrder } from '@sombill/api-client/orderData';
import { fetchOrdersInRange, fetchTables } from '@sombill/api-client/queries';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { presetRange, rangeToIso } from '@sombill/shared-utils/dates';
import { formatDuration } from '@sombill/shared-utils/format';
import { playNotificationChime } from '@sombill/shared-utils/sound';
import type { Order } from '@sombill/shared-types/types';
import { Card, DashboardHero, EmptyState, ErrorState, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';

export default function KitchenDashboardPage() {
  const r = useRestaurant();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const q = useQuery(async () => {
    const today = presetRange('today', r.timezone);
    const { fromIso, toIso } = rangeToIso(today, r.timezone);
    const [active, todayOrders, tables] = await Promise.all([
      fetchActiveOrders(r.id),
      fetchOrdersInRange(r.id, fromIso, toIso),
      fetchTables(r.id),
    ]);
    const items = await fetchItemsFor(active.map((o) => o.id));
    return {
      active: active.filter((o) => o.status !== 'cancelled' && o.status !== 'completed'),
      servedToday: todayOrders.filter((o) => o.status === 'served' || o.status === 'completed').length,
      items: itemsByOrder(items),
      tables: new Map(tables.map((t) => [t.id, t.table_number])),
    };
  }, [r.id, r.timezone]);

  useRealtime(['orders', 'order_items'], r.id, () => void q.reload(), { debounceMs: 250 });

  const acceptTicket = async (o: Order) => {
    setBusyId(o.id);
    try {
      unwrap(await supabase.from('orders').update({ status: 'accepted' }).eq('id', o.id).select('id').single());
      playNotificationChime('alert');
      toast.success(`Order #${o.order_number} accepted.`);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const active = q.data?.active ?? [];
  const newTickets = active.filter((o) => o.status === 'new');
  const cookingTickets = active.filter((o) => o.status === 'accepted' || o.status === 'preparing');
  const readyTickets = active.filter((o) => o.status === 'ready');
  const oldest = newTickets[0] ?? cookingTickets[0] ?? null;
  const firstName = (profile?.full_name || 'kitchen').split(' ')[0];
  const loading = q.loading && !q.data;

  return (
    <div className="space-y-6">
      <DashboardHero
        eyebrow={`${r.name} · Kitchen Line`}
        title={`Hello, ${firstName}`}
        description="Accept new tickets, track cooking, and tell waiters the moment food is ready for pickup."
        actions={
          <>
            <Button
              size="sm"
              variant="primary"
              icon={<Flame className="h-4 w-4" />}
              onClick={() => navigate('/kitchen/live')}
            >
              Live Orders
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<UtensilsCrossed className="h-4 w-4" />}
              onClick={() => navigate('/kitchen/menu')}
            >
              Menu Availability
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<History className="h-4 w-4" />}
              onClick={() => navigate('/kitchen/history')}
            >
              Order History
            </Button>
          </>
        }
        aside={
          <div className="min-w-[260px] space-y-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange-300/80">Oldest Ticket</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-amber-300">
                {oldest ? formatDuration(oldest.created_at) : '0m'}
              </p>
              <p className="mt-0.5 truncate text-xs text-white/65">
                {oldest
                  ? `Order #${oldest.order_number} · ${oldest.table_id ? `Table ${q.data?.tables.get(oldest.table_id) ?? '—'}` : 'Takeaway'}`
                  : 'All clear — no waiting tickets'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                <p className="font-mono text-base font-extrabold text-white">{newTickets.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/55">New</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                <p className="font-mono text-base font-extrabold text-orange-300">{cookingTickets.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/55">Cooking</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                <p className="font-mono text-base font-extrabold text-emerald-300">{readyTickets.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-white/55">Ready</p>
              </div>
            </div>
          </div>
        }
      />

      {q.error && !q.data ? (
        <Card>
          <ErrorState message={q.error} onRetry={q.reload} />
        </Card>
      ) : (
        <>
          {/* SomBill AI Kitchen Pulse */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-md">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-bold text-brand-navy">SomBill AI Kitchen Pulse</p>
                  <p className="text-xs text-slate-500">Live kitchen telemetry · new tickets, cooking &amp; pickup</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> LIVE SYNC
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200/70 bg-red-50/60 p-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {newTickets.length} ticket{newTickets.length === 1 ? '' : 's'} waiting to be accepted
                    </p>
                    <p className="text-xs text-slate-600">
                      {oldest
                        ? `Oldest is #${oldest.order_number} · waiting ${formatDuration(oldest.created_at)}`
                        : 'Queue is completely caught up'}
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => navigate('/kitchen/live')}>
                  Open queue <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/60 p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <ChefHat className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {readyTickets.length > 0
                      ? `${readyTickets.length} order${readyTickets.length === 1 ? '' : 's'} ready for pickup`
                      : 'Pickup counter is clear'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {readyTickets.length} ready for pickup · {cookingTickets.length} preparing
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              loading={loading}
              featured={newTickets.length > 0}
              label="New / Queued"
              value={newTickets.length}
              icon={<Clock className="h-5 w-5" />}
            />
            <StatCard
              loading={loading}
              tone="orange"
              label="Preparing"
              value={cookingTickets.length}
              icon={<Flame className="h-5 w-5" />}
            />
            <StatCard
              loading={loading}
              tone="green"
              label="Ready for pickup"
              value={readyTickets.length}
              icon={<ChefHat className="h-5 w-5" />}
            />
            <StatCard
              loading={loading}
              tone="green"
              label="Served today"
              value={q.data?.servedToday ?? 0}
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card
              className="xl:col-span-8"
              title="Next up"
              action={
                <button
                  type="button"
                  onClick={() => navigate('/kitchen/live')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-red hover:underline"
                >
                  Live Orders <ArrowRight className="h-3.5 w-3.5" />
                </button>
              }
            >
              {!newTickets.length ? (
                <EmptyState
                  title="No new tickets waiting"
                  message="New orders from Waiter POS, Cashier, and QR tables appear here instantly."
                  icon={<Flame className="h-6 w-6" />}
                />
              ) : (
                <div className="space-y-2.5">
                  {newTickets.slice(0, 6).map((o) => {
                    const lines = (q.data?.items.get(o.id) ?? []).filter((i) => !i.is_voided);
                    const tableNum = o.table_id ? q.data?.tables.get(o.table_id) : null;
                    return (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#faf7f2]/70 p-3.5 transition hover:border-orange-300 hover:bg-white"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#160906] font-mono text-xs font-extrabold text-white">
                            #{o.order_number}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
                              <span>{tableNum ? `Table ${tableNum}` : 'Takeaway'}</span>
                              {o.notes?.toLowerCase().includes('qr') && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  QR
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {lines.map((i) => `${i.quantity}× ${i.product_name}`).join(' · ') || 'No items'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-red-600">
                            <Clock className="h-3.5 w-3.5" /> {formatDuration(o.created_at)}
                          </span>
                          <Button
                            size="sm"
                            loading={busyId === o.id}
                            onClick={() => void acceptTicket(o)}
                          >
                            Accept
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  {newTickets.length > 6 && (
                    <p className="pt-1 text-center text-xs font-medium text-slate-500">
                      + {newTickets.length - 6} more new tickets in the queue
                    </p>
                  )}
                </div>
              )}
            </Card>

            <Card className="xl:col-span-4" title="Ready for pickup">
              {!readyTickets.length ? (
                <EmptyState
                  title="Nothing waiting for pickup"
                  message="Mark a ticket Ready and the waiter is notified."
                  icon={<ChefHat className="h-6 w-6" />}
                />
              ) : (
                <div className="space-y-2.5">
                  {readyTickets.map((o) => {
                    const tableNum = o.table_id ? q.data?.tables.get(o.table_id) : null;
                    return (
                      <div
                        key={o.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-emerald-950">
                            #{o.order_number} · {tableNum ? `Table ${tableNum}` : 'Takeaway'}
                          </p>
                          <p className="text-xs text-emerald-700">Waiting waiter pickup · {formatDuration(o.created_at)}</p>
                        </div>
                        <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          READY
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
