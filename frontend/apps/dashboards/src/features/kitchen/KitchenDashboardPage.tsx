import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  History,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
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
import { useSbSkin } from '@sombill/shared-ui/skin/SbSkin';
import { EmberTicketRail } from './EmberTicketRail';
import { readKdsSla } from './kdsSla';

export default function KitchenDashboardPage() {
  const r = useRestaurant();
  const { profile } = useAuth();
  const { lang, t } = useDashboardLang();
  const navigate = useNavigate();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const skin = useSbSkin();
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
  const railTickets = [...newTickets, ...cookingTickets]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, 4)
    .map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      where: o.table_id ? `Table ${q.data?.tables.get(o.table_id) ?? '—'}` : 'Takeaway',
      status: o.status,
      minutes: Math.max(0, Math.floor((Date.now() - new Date(o.created_at).getTime()) / 60000)),
      items: (q.data?.items.get(o.id) ?? []).reduce((s, it) => s + it.quantity, 0),
    }));

  return (
    <div className="space-y-6">
      <DashboardHero
        eyebrow={`${r.name} · ${t('Kitchen')}`}
        title={lang === 'ar' ? `مرحباً، ${firstName}` : lang === 'so' ? `Salaan, ${firstName}` : `Hello, ${firstName}`}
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
          skin === 'ember' ? (
            <EmberTicketRail
              tickets={railTickets}
              counts={{ new: newTickets.length, cooking: cookingTickets.length, ready: readyTickets.length }}
              sla={readKdsSla(r.id)}
            />
          ) : (
            <div className="min-w-[260px] space-y-3 rounded-2xl border border-orange-500/20 bg-white/85 p-4 backdrop-blur-md [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.05]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300/80">
                  {t('Oldest Ticket')}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-orange-600 [[data-sb-theme='obsidian']_&]:text-amber-300">
                  {oldest ? formatDuration(oldest.created_at) : '0m'}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/65">
                  {oldest
                    ? `Order #${oldest.order_number} · ${oldest.table_id ? `Table ${q.data?.tables.get(oldest.table_id) ?? '—'}` : 'Takeaway'}`
                    : 'All clear — no waiting tickets'}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-2.5 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                  <p className="font-mono text-base font-extrabold text-brand-navy [[data-sb-theme='obsidian']_&]:text-white">
                    {newTickets.length}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/55">
                    {t('New')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-2.5 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                  <p className="font-mono text-base font-extrabold text-orange-600 [[data-sb-theme='obsidian']_&]:text-orange-300">
                    {cookingTickets.length}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/55">
                    {t('Cooking')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/95 px-2.5 py-2 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-black/25">
                  <p className="font-mono text-base font-extrabold text-emerald-600 [[data-sb-theme='obsidian']_&]:text-emerald-300">
                    {readyTickets.length}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-white/55">
                    {t('Ready')}
                  </p>
                </div>
              </div>
            </div>
          )
        }
      />

      {q.error && !q.data ? (
        <Card>
          <ErrorState message={q.error} onRetry={q.reload} />
        </Card>
      ) : (
        <>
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
                  {t('Live Orders')} <ArrowRight className="h-3.5 w-3.5" />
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
                        className="sb-3d-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5"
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
