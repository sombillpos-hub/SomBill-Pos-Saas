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
  Clock,
  CreditCard,
  Flame,
  MapPin,
  MessageSquareReply,
  QrCode,
  Radio,
  Receipt,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { supabase, unwrap, friendlyError } from '@sombill/api-client/supabase';
import { formatDateTime } from '@sombill/shared-utils/format';
import { cn } from '@sombill/shared-utils/cn';
import type { AppNotification, AppRole } from '@sombill/shared-types/types';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@sombill/shared-ui/ui/Feedback';
import { SearchInput } from '@sombill/shared-ui/ui/Filters';
import { Button } from '@sombill/shared-ui/ui/Button';
import { ConfirmDialog } from '@sombill/shared-ui/ui/ConfirmDialog';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Textarea } from '@sombill/shared-ui/ui/Field';
import { TeamPingModal } from '@sombill/shared-ui/shell/TeamNotificationBell';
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

const REPLY_ROLES: Array<{ role: AppRole; label: string }> = [
  { role: 'waiter', label: 'Waiters' },
  { role: 'cashier', label: 'Cashiers' },
  { role: 'kitchen', label: 'Kitchen' },
  { role: 'manager', label: 'Managers' },
];

const QUICK_REPLIES = ['Received ✓', 'On it now', 'Handled & closed', 'Please check table'];

function notifOrigin(n: AppNotification): { label: string; defaultRoles: AppRole[] } {
  if (n.body) {
    const match = n.body.match(/^From\s+([^:(\n]+(?:\([^)]+\))?):/i);
    if (match?.[1]) {
      return { label: match[1].trim(), defaultRoles: ['manager', 'waiter', 'cashier', 'kitchen'] };
    }
  }
  switch (n.type) {
    case 'qr_order':
      return { label: 'Customer QR', defaultRoles: ['waiter', 'kitchen'] };
    case 'waiter_call':
      return { label: 'Dining Floor', defaultRoles: ['waiter'] };
    case 'order_ready':
    case 'order_preparing':
    case 'order_accepted':
    case 'order_cancelled':
      return { label: 'Kitchen Pass', defaultRoles: ['kitchen', 'waiter'] };
    case 'payment_completed':
    case 'bill_acknowledged':
      return { label: 'Cashier Desk', defaultRoles: ['cashier'] };
    default:
      return { label: 'Team / Management', defaultRoles: ['manager', 'waiter', 'cashier', 'kitchen'] };
  }
}

function formatDayHeading(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone,
    })
      .format(new Date(iso))
      .toUpperCase();
  } catch {
    return iso.slice(0, 10);
  }
}

function formatTimeOnly(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

function formatDateOnly(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default function NotificationsPage() {
  const r = useRestaurant();
  const { session, profile, role } = useAuth();
  const uid = session?.user.id ?? '';
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [tab, setTab] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [pingOpen, setPingOpen] = useState(false);
  const [selected, setSelected] = useState<AppNotification | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyRoles, setReplyRoles] = useState<AppRole[]>(['manager', 'waiter', 'cashier', 'kitchen']);
  const [replyBusy, setReplyBusy] = useState(false);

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

  const navigateToOrder = (n: AppNotification) => {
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

  const openDetail = async (n: AppNotification) => {
    setSelected(n);
    setReplyText('');
    setReplyRoles(notifOrigin(n).defaultRoles);
    if (!n.read_at) await markRead([n.id]);
  };

  const openOrderDirect = async (n: AppNotification) => {
    if (!n.read_at) await markRead([n.id]);
    navigateToOrder(n);
  };

  const toggleReplyRole = (targetRole: AppRole) =>
    setReplyRoles((prev) => (prev.includes(targetRole) ? prev.filter((x) => x !== targetRole) : [...prev, targetRole]));

  const sendReply = async () => {
    if (!selected) return;
    const clean = replyText.trim();
    if (clean.length < 2) {
      toast.error('Enter a reply message (2+ characters).');
      return;
    }
    if (!replyRoles.length) {
      toast.error('Select at least one recipient role.');
      return;
    }
    setReplyBusy(true);
    try {
      const senderName = profile?.full_name || profile?.email || 'Staff';
      const senderRole = role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Team';
      const replyTitle = selected.title.startsWith('Re:') ? selected.title : `Re: ${selected.title}`;
      const count = unwrap(
        await supabase.rpc('send_team_notification', {
          p_restaurant: r.id,
          p_roles: replyRoles,
          p_title: replyTitle.slice(0, 120),
          p_body: `From ${senderName} (${senderRole}): ${clean}`,
          p_type: 'team_alert',
        }),
      ) as number;
      toast.success(`Reply sent to ${count ?? 0} team member${count === 1 ? '' : 's'}.`);
      setReplyText('');
      setSelected(null);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setReplyBusy(false);
    }
  };

  const deleteOne = async (id: string) => {
    try {
      unwrap(await supabase.from('notifications').delete().eq('id', id).select('id'));
      toast.success('Notification removed.');
      setSelected(null);
      await q.reload();
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const groupedList = useMemo(() => {
    const groups: Array<{ day: string; items: AppNotification[] }> = [];
    const byDay = new Map<string, AppNotification[]>();
    for (const n of list) {
      const day = formatDayHeading(n.created_at, r.timezone);
      const arr = byDay.get(day);
      if (arr) arr.push(n);
      else {
        const next = [n];
        byDay.set(day, next);
        groups.push({ day, items: next });
      }
    }
    return groups;
  }, [list, r.timezone]);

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
            <Button variant="primary" icon={<Radio className="h-4 w-4" />} onClick={() => setPingOpen(true)}>
              New Team Alert
            </Button>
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
                      : "border border-slate-300/90 bg-white text-[#1e293b] shadow-xs hover:border-orange-400 hover:bg-orange-50/60 hover:text-[#0f172a] [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200 [[data-sb-theme='obsidian']_&]:hover:text-white",
                  )}
                >
                  <span>{p.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold',
                      active
                        ? 'bg-white/25 text-white'
                        : "bg-slate-200/80 text-[#0f172a] [[data-sb-theme='obsidian']_&]:bg-white/15 [[data-sb-theme='obsidian']_&]:text-white",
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
            <div className="space-y-6" aria-label="Notifications">
              {groupedList.map((group) => (
                <section key={group.day} className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-1.5 [[data-sb-theme='obsidian']_&]:border-white/10">
                    <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 [[data-sb-theme='obsidian']_&]:text-slate-400">
                      {group.day}
                    </h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-500 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-slate-300">
                      {group.items.length}
                    </span>
                  </div>
                  <ul className="space-y-2.5">
                    {group.items.map((n) => {
                      const v = notifVisual(n.type);
                      const origin = notifOrigin(n);
                      const Icon = v.icon;
                      const isUnread = !n.read_at;
                      return (
                        <li key={n.id}>
                          <div
                            className={cn(
                              'group relative flex items-start gap-4 rounded-2xl border px-4 py-3.5 shadow-sm transition-all sm:items-center sm:px-5',
                              isUnread
                                ? "border-orange-300/90 border-l-4 border-l-orange-500 bg-orange-50/60 hover:border-orange-400 hover:bg-orange-50/90 hover:shadow-md [[data-sb-theme='obsidian']_&]:border-orange-500/40 [[data-sb-theme='obsidian']_&]:border-l-orange-500 [[data-sb-theme='obsidian']_&]:bg-orange-500/12 [[data-sb-theme='obsidian']_&]:hover:bg-orange-500/20"
                                : "border-slate-200/95 bg-white hover:border-slate-300 hover:bg-slate-50/70 hover:shadow-md [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.04] [[data-sb-theme='obsidian']_&]:hover:border-white/25 [[data-sb-theme='obsidian']_&]:hover:bg-white/[0.07]",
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
                              onClick={() => void openDetail(n)}
                              className="min-w-0 flex-1 text-left"
                              aria-label={`${isUnread ? 'Unread: ' : ''}${n.title}`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                {isUnread && (
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.75)]"
                                    aria-hidden
                                  />
                                )}
                                <span
                                  className={cn(
                                    "truncate text-[15px] tracking-tight text-[#0f172a] [[data-sb-theme='obsidian']_&]:text-white",
                                    isUnread ? 'font-extrabold' : 'font-bold',
                                  )}
                                >
                                  {n.title}
                                </span>
                                <Badge tone={v.badgeTone}>{v.tag}</Badge>
                                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-300">
                                  <MapPin className="h-2.5 w-2.5" aria-hidden />
                                  {origin.label}
                                </span>
                                {isUnread && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-700 [[data-sb-theme='obsidian']_&]:text-orange-300">
                                    New
                                  </span>
                                )}
                              </div>
                              {n.body && (
                                <p className="mt-1 line-clamp-2 text-[13px] font-medium leading-relaxed text-[#334155] [[data-sb-theme='obsidian']_&]:text-slate-200">
                                  {n.body}
                                </p>
                              )}
                            </button>

                            <div className="flex shrink-0 items-center gap-2.5">
                              <time dateTime={n.created_at} className="hidden text-right sm:block">
                                <span className="block font-mono text-xs font-extrabold text-[#0f172a] [[data-sb-theme='obsidian']_&]:text-white">
                                  {formatTimeOnly(n.created_at, r.timezone)}
                                </span>
                                <span className="block font-mono text-[10px] font-medium text-slate-400">
                                  {formatDateOnly(n.created_at, r.timezone)}
                                </span>
                              </time>
                              <button
                                type="button"
                                onClick={() => void openDetail(n)}
                                title="Read & reply"
                                aria-label="Read and reply"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:border-orange-500 hover:bg-orange-50 hover:text-orange-600 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200"
                              >
                                <MessageSquareReply className="h-4 w-4" />
                              </button>
                              {isUnread && (
                                <button
                                  type="button"
                                  onClick={() => void markRead([n.id])}
                                  title="Mark as read"
                                  aria-label="Mark as read"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-[#334155] shadow-xs transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                              )}
                              {n.order_id && (
                                <button
                                  type="button"
                                  onClick={() => void openOrderDirect(n)}
                                  title="Open order"
                                  aria-label="Open order"
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white text-[#334155] shadow-xs transition hover:border-orange-500 hover:bg-orange-50 hover:text-orange-600 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200"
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
                </section>
              ))}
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

      <TeamPingModal open={pingOpen} onClose={() => setPingOpen(false)} restaurantId={r.id} />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title ?? 'Notification'}
        description={
          selected
            ? `${notifOrigin(selected).label} · ${formatDateTime(selected.created_at, r.timezone)}`
            : undefined
        }
        size="md"
      >
        {selected && (
          <div className="space-y-5">
            {/* Metadata pills */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={notifVisual(selected.type).badgeTone}>{notifVisual(selected.type).tag}</Badge>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200">
                <MapPin className="h-3.5 w-3.5 text-brand-orange" />
                From: {notifOrigin(selected).label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/5 [[data-sb-theme='obsidian']_&]:text-slate-200">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {formatDateTime(selected.created_at, r.timezone)}
              </span>
            </div>

            {/* Full unabridged message body */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-4 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.04]">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-200">
                {selected.body || selected.title}
              </p>
            </div>

            {selected.order_id && (
              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ArrowUpRight className="h-4 w-4" />}
                  onClick={() => {
                    const target = selected;
                    setSelected(null);
                    navigateToOrder(target);
                  }}
                >
                  Open Linked Order / Bill
                </Button>
              </div>
            )}

            {/* Reply Composer */}
            <div className="space-y-3 border-t border-slate-200/80 pt-4 [[data-sb-theme='obsidian']_&]:border-white/10">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 [[data-sb-theme='obsidian']_&]:text-slate-400">
                  Reply to team
                </p>
                <span className="text-[11px] text-slate-400">Instant live alert</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REPLY_ROLES.map((item) => {
                  const active = replyRoles.includes(item.role);
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => toggleReplyRole(item.role)}
                      className={cn(
                        'rounded-xl border px-3 py-1.5 text-xs font-bold transition',
                        active
                          ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                          : 'border-slate-200 bg-white text-slate-600 [[data-sb-theme=\'obsidian\']_&]:border-white/15 [[data-sb-theme=\'obsidian\']_&]:bg-white/5 [[data-sb-theme=\'obsidian\']_&]:text-slate-300',
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => setReplyText(qr)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-brand-orange hover:text-brand-orange [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200"
                  >
                    {qr}
                  </button>
                ))}
              </div>

              <Textarea
                label="Reply message"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                rows={3}
                maxLength={280}
                placeholder="Type your reply to the sender or team..."
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => void deleteOne(selected.id)}
                >
                  Delete
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
                    Close
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Send className="h-4 w-4" />}
                    loading={replyBusy}
                    onClick={() => void sendReply()}
                  >
                    Send Reply
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
