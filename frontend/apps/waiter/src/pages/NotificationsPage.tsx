import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChefHat,
  CreditCard,
  Flame,
  QrCode,
  Receipt,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { formatDateTime } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import type { AppNotification } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { fetchNotifications } from '@sombill/api-client/orderData';

type CategoryFilter = 'all' | 'unread' | 'kitchen' | 'payments' | 'floor';

const KITCHEN_TYPES = new Set(['order_ready', 'order_accepted', 'order_preparing', 'order_cancelled']);
const PAYMENT_TYPES = new Set(['payment_completed', 'bill_acknowledged']);
const FLOOR_TYPES = new Set(['qr_order', 'waiter_call', 'table_status']);

function notifVisual(type: string): {
  icon: typeof Bell;
  tone: 'red' | 'orange' | 'green' | 'navy';
  tag: string;
  badgeTone: 'red' | 'orange' | 'green' | 'blue' | 'purple' | 'gray';
} {
  switch (type) {
    case 'qr_order':
      return { icon: QrCode, tone: 'red', tag: 'QR Order', badgeTone: 'red' };
    case 'waiter_call':
      return { icon: BellRing, tone: 'orange', tag: 'Table Call', badgeTone: 'orange' };
    case 'order_ready':
      return { icon: ChefHat, tone: 'green', tag: 'Ready at Pass', badgeTone: 'green' };
    case 'order_preparing':
      return { icon: Flame, tone: 'orange', tag: 'Cooking', badgeTone: 'orange' };
    case 'order_accepted':
      return { icon: Sparkles, tone: 'navy', tag: 'Accepted', badgeTone: 'purple' };
    case 'order_cancelled':
      return { icon: AlertTriangle, tone: 'red', tag: 'Cancelled', badgeTone: 'red' };
    case 'payment_completed':
      return { icon: CreditCard, tone: 'green', tag: 'Paid', badgeTone: 'green' };
    case 'bill_acknowledged':
      return { icon: Receipt, tone: 'navy', tag: 'Bill Update', badgeTone: 'blue' };
    default:
      return { icon: Bell, tone: 'navy', tag: 'Live Alert', badgeTone: 'gray' };
  }
}

export default function NotificationsPage() {
  const r = useRestaurant();
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [tab, setTab] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const q = useQuery(() => fetchNotifications(uid), [uid]);
  useRealtime(['notifications'], r.id, () => void q.reload(), { filter: `user_id=eq.${uid}`, debounceMs: 200 });

  const all = useMemo(() => q.data ?? [], [q.data]);
  const unread = useMemo(() => all.filter((n) => !n.read_at).length, [all]);
  const readCount = all.length - unread;
  const kitchenCount = useMemo(() => all.filter((n) => KITCHEN_TYPES.has(n.type)).length, [all]);
  const paymentFloorCount = useMemo(
    () => all.filter((n) => PAYMENT_TYPES.has(n.type) || FLOOR_TYPES.has(n.type)).length,
    [all],
  );

  const list = useMemo(() => {
    const term = search.trim().toLowerCase();
    return all.filter((n) => {
      if (tab === 'unread' && n.read_at) return false;
      if (tab === 'kitchen' && !KITCHEN_TYPES.has(n.type)) return false;
      if (tab === 'payments' && !PAYMENT_TYPES.has(n.type)) return false;
      if (tab === 'floor' && !FLOOR_TYPES.has(n.type)) return false;
      if (term) {
        const hay = `${n.title} ${n.body ?? ''} ${n.type}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [all, tab, search]);

  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    try {
      unwrap(
        await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids).select('id'),
      );
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const open = async (n: AppNotification) => {
    if (!n.read_at) await markRead([n.id]);
    if (!n.order_id) return;
    if (location.pathname.startsWith('/kitchen')) {
      navigate('/kitchen/live');
    } else if (location.pathname.startsWith('/cashier')) {
      navigate(
        n.type === 'payment_completed' || n.type === 'bill_acknowledged'
          ? '/cashier/bills'
          : '/cashier/active-orders',
      );
    } else if (location.pathname.startsWith('/manager')) {
      navigate(`/manager/orders/${n.order_id}`);
    } else {
      navigate(
        n.type === 'payment_completed' || n.type === 'bill_acknowledged'
          ? `/waiter/bills?order=${n.order_id}`
          : `/waiter/orders/${n.order_id}`,
      );
    }
  };

  const clearRead = async () => {
    unwrap(await supabase.from('notifications').delete().eq('user_id', uid).not('read_at', 'is', null).select('id'));
    toast.success('Read notifications cleared.');
    setConfirmClear(false);
    await q.reload();
  };

  const filterPills: Array<{ id: CategoryFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: all.length },
    { id: 'unread', label: 'Unread', count: unread },
    { id: 'kitchen', label: 'Kitchen', count: kitchenCount },
    { id: 'payments', label: 'Payments', count: all.filter((n) => PAYMENT_TYPES.has(n.type)).length },
    { id: 'floor', label: 'Floor & QR', count: all.filter((n) => FLOOR_TYPES.has(n.type)).length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account · Live Command Feed"
        title="Notifications"
        description="Real-time kitchen ready pings, table calls, QR orders, and payment confirmations."
        icon={<BellRing className="h-6 w-6" />}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<CheckCheck className="h-4 w-4" />}
              disabled={!unread}
              onClick={() => void markRead(all.filter((n) => !n.read_at).map((n) => n.id))}
            >
              Mark all read
            </Button>
            <Button
              variant="secondary"
              icon={<Trash2 className="h-4 w-4" />}
              disabled={!readCount}
              onClick={() => setConfirmClear(true)}
            >
              Clear read
            </Button>
          </>
        }
      />

      {/* 3D KPI Summary Strip */}
      <section aria-label="Notification metrics" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          featured
          loading={q.loading && !q.data}
          tone="orange"
          icon={<BellRing className="h-5 w-5" />}
          label="Unread alerts"
          value={unread}
          sub={unread > 0 ? 'Requires your attention' : 'All caught up'}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="navy"
          icon={<Bell className="h-5 w-5" />}
          label="Total feed"
          value={all.length}
          sub={`${readCount} already reviewed`}
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="green"
          icon={<ChefHat className="h-5 w-5" />}
          label="Kitchen & orders"
          value={kitchenCount}
          sub="Ready, cooking & accepted"
        />
        <StatCard
          loading={q.loading && !q.data}
          tone="red"
          icon={<CreditCard className="h-5 w-5" />}
          label="Payments & floor"
          value={paymentFloorCount}
          sub="Bills, QR orders & calls"
        />
      </section>

      {/* 3D Filter Dock + Spatial Notification Cards */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 [[data-sb-theme='obsidian']_&]:border-white/10">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Notification filters">
            {filterPills.map((p) => {
              const active = tab === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(p.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all',
                    active
                      ? 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-md shadow-orange-500/25'
                      : "border border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50/50 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300 [[data-sb-theme='obsidian']_&]:hover:text-white",
                  )}
                >
                  <span>{p.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold',
                      active
                        ? 'bg-white/20 text-white'
                        : "bg-slate-100 text-slate-700 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-200",
                    )}
                  >
                    {p.count}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="w-full sm:w-64">
            <SearchInput value={search} onChange={setSearch} placeholder="Search alerts..." />
          </div>
        </div>

        <div className="pt-4">
          {q.error ? (
            <ErrorState message={q.error} onRetry={q.reload} />
          ) : q.loading && !q.data ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-2xl" />
              ))}
            </div>
          ) : !list.length ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title={tab === 'unread' ? 'You’re all caught up' : 'No notifications match this filter'}
              message="Live alerts from Kitchen, Cashiers, Waiters, and QR tables appear here instantaneously."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.02]">
              <ul
                className="divide-y divide-slate-100 [[data-sb-theme='obsidian']_&]:divide-white/10"
                aria-label="Notifications"
              >
                {list.map((n) => {
                  const v = notifVisual(n.type);
                  const Icon = v.icon;
                  const isUnread = !n.read_at;
                  return (
                    <li key={n.id}>
                      <div
                        className={cn(
                          'group relative flex items-start gap-4 border-l-4 px-4 py-4 transition-all sm:items-center sm:px-5',
                          isUnread
                            ? "border-l-orange-500 bg-orange-50/45 hover:bg-orange-50/75 [[data-sb-theme='obsidian']_&]:bg-orange-500/10 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/15"
                            : "border-l-transparent bg-transparent hover:bg-slate-50/90 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.04]",
                        )}
                      >
                        <div
                          data-tone={v.tone}
                          className="sb-icon-cube-3d mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105 sm:mt-0"
                          aria-hidden
                        >
                          <Icon className="h-5 w-5" />
                        </div>

                        <button
                          type="button"
                          onClick={() => void open(n)}
                          className="min-w-0 flex-1 text-left"
                          aria-label={`${isUnread ? 'Unread: ' : ''}${n.title}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              {isUnread && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.75)]"
                                  aria-hidden
                                />
                              )}
                              <span
                                className={cn(
                                  "truncate text-[15px] tracking-tight text-slate-900 [[data-sb-theme='obsidian']_&]:text-white",
                                  isUnread ? 'font-extrabold' : 'font-semibold',
                                )}
                              >
                                {n.title}
                              </span>
                              <Badge tone={v.badgeTone}>{v.tag}</Badge>
                              {isUnread && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
                                  New
                                </span>
                              )}
                            </div>
                            <time
                              dateTime={n.created_at}
                              className="shrink-0 font-mono text-[11px] font-medium text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400"
                            >
                              {formatDateTime(n.created_at, r.timezone)}
                            </time>
                          </div>
                          {n.body && (
                            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600 [[data-sb-theme='obsidian']_&]:text-slate-300">
                              {n.body}
                            </p>
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {isUnread && (
                            <button
                              type="button"
                              onClick={() => void markRead([n.id])}
                              title="Mark as read"
                              aria-label="Mark as read"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          )}
                          {n.order_id && (
                            <button
                              type="button"
                              onClick={() => void open(n)}
                              title="Open order"
                              aria-label="Open order"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-orange-400 hover:bg-orange-50 hover:text-orange-600 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-300"
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmClear}
        title="Clear read notifications?"
        message="Read notifications will be removed. Unread ones are kept."
        confirmLabel="Clear"
        onConfirm={clearRead}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );
}
