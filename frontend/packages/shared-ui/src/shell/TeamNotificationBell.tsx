import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Popover } from 'radix-ui';
import { Bell, CheckCheck, Radio, Send, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { friendlyError, supabase, unwrap } from '@sombill/api-client/supabase';
import { formatDateTime } from '@sombill/shared-utils/format';
import { isSoundMuted, playNotificationChime, setSoundMuted, soundKindForType } from '@sombill/shared-utils/sound';
import { cn } from '@sombill/shared-utils/cn';
import type { AppNotification, AppRole } from '@sombill/shared-types/types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Field';
import { useToast } from '../ui/Toast';

const TARGET_ROLES: Array<{ role: AppRole; label: string }> = [
  { role: 'waiter', label: 'Waiters' },
  { role: 'cashier', label: 'Cashiers' },
  { role: 'kitchen', label: 'Kitchen' },
  { role: 'manager', label: 'Managers' },
];

const QUICK_PINGS = [
  { title: 'Table needs assistance', roles: ['waiter'] as AppRole[] },
  { title: 'Verify mobile money transfer', roles: ['cashier'] as AppRole[] },
  { title: 'Kitchen rush — prioritize pass', roles: ['kitchen', 'waiter'] as AppRole[] },
  { title: 'Manager attention requested at counter', roles: ['manager'] as AppRole[] },
];

export function TeamPingModal({
  open,
  onClose,
  restaurantId,
}: {
  open: boolean;
  onClose: () => void;
  restaurantId: string;
}) {
  const toast = useToast();
  const [roles, setRoles] = useState<AppRole[]>(['waiter', 'cashier']);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const toggleRole = (role: AppRole) =>
    setRoles((prev) => (prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]));

  const send = async () => {
    const clean = title.trim();
    if (clean.length < 2) {
      toast.error('Enter a short alert title (2+ characters).');
      return;
    }
    if (!roles.length) {
      toast.error('Select at least one recipient role.');
      return;
    }
    setBusy(true);
    try {
      const count = unwrap(
        await supabase.rpc('send_team_notification', {
          p_restaurant: restaurantId,
          p_roles: roles,
          p_title: clean,
          p_body: body.trim() || null,
          p_type: 'team_alert',
        }),
      ) as number;
      toast.success(`Live alert sent to ${count ?? 0} team member${count === 1 ? '' : 's'}.`);
      setTitle('');
      setBody('');
      onClose();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Send live team alert" size="md">
      <div className="space-y-4">
        <div>
          <p className="label">Quick presets</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PINGS.map((q) => (
              <button
                key={q.title}
                type="button"
                onClick={() => {
                  setTitle(q.title);
                  setRoles(q.roles);
                }}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-brand-orange hover:text-brand-orange [[data-sb-theme='obsidian']_&]:border-white/15 [[data-sb-theme='obsidian']_&]:bg-white/[0.06] [[data-sb-theme='obsidian']_&]:text-slate-200"
              >
                {q.title}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="label">Notify roles</p>
          <div className="flex flex-wrap gap-2">
            {TARGET_ROLES.map((item) => {
              const active = roles.includes(item.role);
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => toggleRole(item.role)}
                  className={cn(
                    'rounded-xl border px-3.5 py-2 text-xs font-bold transition',
                    active
                      ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                      : 'border-slate-200 bg-white text-slate-600 [[data-sb-theme=\'obsidian\']_&]:border-white/15 [[data-sb-theme=\'obsidian\']_&]:bg-white/[0.04] [[data-sb-theme=\'obsidian\']_&]:text-slate-300',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label="Alert title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Table 4 needs bill & card machine"
          maxLength={120}
          required
        />
        <Textarea
          label="Details (optional)"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Extra context for your team..."
          maxLength={400}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={<Send className="h-4 w-4" />} loading={busy} onClick={() => void send()}>
            Send live alert
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Real-time notification bell & team alert sender for Manager & Super Admin HQ topbars.
 * Subscribes to `notifications` for the signed-in user and pops a live toast on new arrivals.
 */
export function TeamNotificationBell({
  restaurantId,
  homePath = '/manager',
  timeZone = 'Africa/Mogadishu',
}: {
  restaurantId?: string;
  homePath?: string;
  timeZone?: string;
}) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const toast = useToast();
  const navigate = useNavigate();
  const [pingOpen, setPingOpen] = useState(false);
  const [seenId, setSeenId] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => isSoundMuted());

  const q = useQuery(async () => {
    if (!uid) return [] as AppNotification[];
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(12);
    if (error) return [] as AppNotification[];
    return (data ?? []) as AppNotification[];
  }, [uid]);

  useEffect(() => {
    const first = q.data?.[0];
    if (!first) return;
    if (seenId === null) {
      setSeenId(first.id);
      return;
    }
    if (first.id !== seenId) {
      setSeenId(first.id);
      if (!first.read_at) {
        playNotificationChime(soundKindForType(first.type));
        toast.info(first.title);
      }
    }
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => void q.reload(), [q]);
  useRealtime(['notifications'], uid ? (restaurantId ?? uid) : undefined, reload, {
    filter: uid ? `user_id=eq.${uid}` : undefined,
    debounceMs: 250,
  });

  const rows = q.data ?? [];
  const unread = rows.filter((n) => !n.read_at);

  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    try {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids);
      await q.reload();
    } catch {
      /* ignore */
    }
  };

  const openNotif = async (n: AppNotification) => {
    if (!n.read_at) await markRead([n.id]);
    if (n.order_id && homePath === '/manager') {
      navigate(`/manager/orders/${n.order_id}`);
    }
  };

  return (
    <>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            type="button"
            className="sb-icon-btn sb-alerts-btn"
            aria-label={unread.length ? `Team notifications, ${unread.length} unread` : 'Team notifications'}
            title="Live team notifications"
          >
            {unread.length > 0 && <span className="sb-bell-ping" aria-hidden />}
            <Bell className="h-[16px] w-[16px] shrink-0" aria-hidden />
            <span className="hidden text-[12.5px] font-bold tracking-tight sm:inline">Alerts</span>
            {unread.length > 0 && <span className="sb-bell-badge">{unread.length > 9 ? '9+' : unread.length}</span>}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="sb-popover w-80" align="end" sideOffset={10}>
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <h3 className="!m-0">Live notifications</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    setSoundMuted(next);
                  }}
                  className="inline-flex items-center rounded-md p-1 text-slate-500 hover:bg-slate-100 [[data-sb-theme='obsidian']_&]:hover:bg-white/10"
                  title={muted ? 'Unmute notification chime' : 'Mute notification chime'}
                  aria-label={muted ? 'Unmute notification chime' : 'Mute notification chime'}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
                {unread.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void markRead(unread.map((n) => n.id))}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-brand-orange hover:bg-orange-50 [[data-sb-theme='obsidian']_&]:hover:bg-white/10"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Read all
                  </button>
                )}
                {restaurantId && (
                  <button
                    type="button"
                    onClick={() => setPingOpen(true)}
                    className="inline-flex items-center gap-1 rounded-md bg-brand-orange/15 px-2 py-1 text-[11px] font-bold text-brand-orange hover:bg-brand-orange/25"
                  >
                    <Radio className="h-3 w-3" /> Ping
                  </button>
                )}
              </div>
            </div>
            {rows.length === 0 ? (
              <p className="sb-pop-empty">No live notifications yet.</p>
            ) : (
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {rows.slice(0, 8).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void openNotif(n)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-100/80 [[data-sb-theme=\'obsidian\']_&]:hover:bg-white/10',
                      !n.read_at && 'bg-orange-50/70 [[data-sb-theme=\'obsidian\']_&]:bg-orange-500/15',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                        n.read_at ? 'bg-slate-300 [[data-sb-theme=\'obsidian\']_&]:bg-slate-600' : 'bg-brand-orange',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold">{n.title}</span>
                      {n.body && <span className="block truncate text-[11px] opacity-75">{n.body}</span>}
                      <span className="block text-[10px] opacity-55">{formatDateTime(n.created_at, timeZone)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {restaurantId && (
        <TeamPingModal open={pingOpen} onClose={() => setPingOpen(false)} restaurantId={restaurantId} />
      )}
    </>
  );
}
