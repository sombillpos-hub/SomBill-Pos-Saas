import { Bell, Flame, History, LayoutDashboard, Printer, UserCircle, UtensilsCrossed } from 'lucide-react';
import { useAuth, useRestaurant } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime, useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
import { fetchActiveOrders } from '@sombill/api-client/orderData';
import { PosShell } from '@sombill/shared-ui/pos/PosShell';
import { PosStatusBar } from '@sombill/shared-ui/shell/PosStatusBar';
import type { PosNavItem } from '@sombill/shared-types/navItem';

const KITCHEN_NAV: PosNavItem[] = [
  { to: '/kitchen', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview', end: true },
  { to: '/kitchen/live', label: 'Live Orders', icon: Flame, group: 'Kitchen' },
  { to: '/kitchen/history', label: 'Order History', icon: History, group: 'Kitchen' },
  { to: '/kitchen/menu', label: 'Menu Availability', icon: UtensilsCrossed, group: 'Menu' },
  { to: '/kitchen/notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { to: '/kitchen/profile', label: 'My Profile', icon: UserCircle, group: 'Account' },
];

export function KitchenLayout() {
  const r = useRestaurant();
  const { profile } = useAuth();
  const health = useRealtimeHealth();

  const queue = useQuery(async () => {
    const orders = await fetchActiveOrders(r.id);
    return orders.filter((o) => o.status === 'new').length;
  }, [r.id]);

  useRealtime(['orders'], r.id, () => void queue.reload(), { debounceMs: 300 });
  const newCount = queue.data ?? 0;

  return (
    <PosShell
      themed
      nav={KITCHEN_NAV}
      navLabel="Kitchen navigation"
      appLabel="Kitchen Display"
      homePath="/kitchen"
      storageKey="sombill.kitchen.sidebar.collapsed"
      badge={(to) => (to === '/kitchen/live' ? newCount : 0)}
      topbarExtra={
        <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 md:inline-flex">
          <Printer className="h-3.5 w-3.5" aria-hidden />
          <span>Kitchen printer</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
        </span>
      }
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
