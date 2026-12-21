import { Bell, Flame, History, LayoutDashboard, Settings, Trash2, UserCircle, UtensilsCrossed } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime, useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
import { fetchActiveOrders } from '@sombill/api-client/orderData';
import '@fontsource-variable/inter';
import { PosShell } from '@sombill/shared-ui/pos/PosShell';
import { PosStatusBar } from '@sombill/shared-ui/shell/PosStatusBar';
import type { PosNavItem } from '@sombill/shared-types/navItem';

const KITCHEN_NAV: PosNavItem[] = [
  { to: '/kitchen', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview', end: true },
  { to: '/kitchen/live', label: 'Live Orders', icon: Flame, group: 'Kitchen' },
  { to: '/kitchen/history', label: 'Order History', icon: History, group: 'Kitchen' },
  { to: '/kitchen/menu', label: 'Menu Availability', icon: UtensilsCrossed, group: 'Menu' },
  { to: '/kitchen/recycle-bin', label: 'Recycle Bin', icon: Trash2, group: 'Account' },
  { to: '/kitchen/notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { to: '/kitchen/settings', label: 'Settings', icon: Settings, group: 'Account' },
  { to: '/kitchen/profile', label: 'My Profile', icon: UserCircle, group: 'Account' },
];

export function KitchenLayout() {
  const r = useRestaurant();
  const { profile } = useAuth();
  const health = useRealtimeHealth();
  const navigate = useNavigate();

  const queue = useQuery(async () => {
    const orders = await fetchActiveOrders(r.id);
    return orders.filter((o) => o.status === 'new').length;
  }, [r.id]);

  useRealtime(['orders'], r.id, () => void queue.reload(), { debounceMs: 300 });
  const newCount = queue.data ?? 0;

  return (
    <PosShell
      themed
      skin="ember"
      appTone="kitchen"
      nav={KITCHEN_NAV}
      navLabel="Kitchen navigation"
      appLabel="Kitchen Display"
      homePath="/kitchen"
      storageKey="sombill.kitchen.sidebar.collapsed"
      badge={(to) => (to === '/kitchen/live' ? newCount : 0)}
      accountItems={[
        {
          label: 'Live Orders',
          description: 'Active kitchen tickets & prep queue',
          icon: Flame,
          onClick: () => navigate('/kitchen/live'),
        },
        {
          label: 'Menu Availability',
          description: 'Toggle 86d items in real time',
          icon: UtensilsCrossed,
          onClick: () => navigate('/kitchen/menu'),
        },
        {
          label: 'My Profile',
          description: 'Account, PIN & security settings',
          icon: UserCircle,
          onClick: () => navigate('/kitchen/profile'),
        },
      ]}
      statusBar={
        <PosStatusBar
          left={
            <span className="inline-flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
                Station: <b>{profile?.full_name?.split(' ')[0] || 'Kitchen'}</b>
              </span>
              <span>
                Queue: <b>{newCount} new</b>
              </span>
              <span>{r.name}</span>
              <span className="hidden sm:inline">SomBill POS</span>
              <span className="hidden md:inline">
                Live updates: <b className="text-emerald-400">{health}</b>
              </span>
            </span>
          }
          right={
            <span>
              {r.currency} · ≈ SLSH
            </span>
          }
        />
      }
    />
  );
}
