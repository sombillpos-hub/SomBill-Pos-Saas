import { Link } from 'react-router-dom';
import { Popover } from 'radix-ui';
import { AlertTriangle, Bell, HandCoins, PackageMinus, Receipt, RotateCcw } from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useQuery } from '@sombill/shared-hooks/useQuery';
import { useRealtime } from '@sombill/shared-hooks/useRealtime';
import { fetchInventory, fetchTableStatus } from '@sombill/api-client/queries';
import { supabase } from '@sombill/api-client/supabase';

/**
 * Bell with a live count of tables & inventory items that need the manager's attention:
 * - Tables asking for bill or payment pending
 * - Low/out-of-stock ingredients & items expiring within 14 days
 */
export function AttentionBell() {
  const { restaurant } = useAuth();
  const rid = restaurant?.id;
  const q = useQuery(async () => {
    if (!rid) return { tables: [], inventory: [], refunds: [] as Array<{ id: string; order_id: string; amount: number }> };
    const [tables, inventory, refRes] = await Promise.all([
      fetchTableStatus(rid),
      fetchInventory(rid),
      supabase.from('refunds').select('id, order_id, amount').eq('restaurant_id', rid).eq('status', 'pending'),
    ]);
    return {
      tables,
      inventory,
      refunds: (refRes.data ?? []) as Array<{ id: string; order_id: string; amount: number }>,
    };
  }, [rid]);
  useRealtime(['restaurant_tables', 'orders', 'payments', 'inventory_items', 'refunds'], rid, () => void q.reload());

  const billRequests = (q.data?.tables ?? []).filter((t) => t.status === 'bill_requested');
  const paymentPending = (q.data?.tables ?? []).filter((t) => t.status === 'payment_pending');
  const pendingRefunds = q.data?.refunds ?? [];
  const activeInv = (q.data?.inventory ?? []).filter((i) => !i.archived_at);
  const lowStock = activeInv.filter((i) => i.quantity <= 0 || (i.min_stock > 0 && i.quantity <= i.min_stock));
  const twoWeeksMs = Date.now() + 14 * 86_400_000;
  const expiringSoon = activeInv.filter(
    (i) => i.expiry_date && new Date(i.expiry_date).getTime() <= twoWeeksMs,
  );
  const count = billRequests.length + paymentPending.length + pendingRefunds.length + lowStock.length + expiringSoon.length;

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="sb-icon-btn sb-alerts-btn"
          aria-label={count ? `Notifications, ${count} need attention` : 'Notifications'}
        >
          {count > 0 && <span className="sb-bell-ping" aria-hidden />}
          <Bell className="h-[16px] w-[16px] shrink-0" aria-hidden />
          <span className="hidden text-[12.5px] font-bold tracking-tight sm:inline">Alerts</span>
          {count > 0 && <span className="sb-bell-badge">{count > 9 ? '9+' : count}</span>}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="sb-popover" align="end" sideOffset={10}>
          <h3>Needs attention</h3>
          {count === 0 && <p className="sb-pop-empty">All clear. No tables or stock alerts.</p>}
          {billRequests.map((t) => (
            <Link key={t.id} to="/manager/tables">
              <span className="sb-pop-icon">
                <Receipt className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <p>Table {t.table_number} asked for the bill</p>
                <p className="sb-pop-sub">Open Tables &amp; Floor Plans</p>
              </span>
            </Link>
          ))}
          {paymentPending.map((t) => (
            <Link key={t.id} to="/manager/tables">
              <span className="sb-pop-icon">
                <HandCoins className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <p>Table {t.table_number}: payment pending</p>
                <p className="sb-pop-sub">Open Tables &amp; Floor Plans</p>
              </span>
            </Link>
          ))}
          {pendingRefunds.slice(0, 3).map((rf) => (
            <Link key={`ref-${rf.id}`} to={`/manager/orders/${rf.order_id}`}>
              <span className="sb-pop-icon">
                <RotateCcw className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <p>Refund awaiting manager approval</p>
                <p className="sb-pop-sub">Review order &amp; approve/reject</p>
              </span>
            </Link>
          ))}
          {lowStock.slice(0, 4).map((i) => (
            <Link key={`low-${i.id}`} to="/manager/inventory">
              <span className="sb-pop-icon">
                <PackageMinus className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <p>
                  {i.quantity <= 0 ? 'Out of stock' : 'Low stock'}: {i.name} ({i.quantity} {i.unit})
                </p>
                <p className="sb-pop-sub">Open Inventory</p>
              </span>
            </Link>
          ))}
          {expiringSoon.slice(0, 3).map((i) => (
            <Link key={`exp-${i.id}`} to="/manager/inventory">
              <span className="sb-pop-icon">
                <AlertTriangle className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <p>
                  Expiring {i.expiry_date}: {i.name}
                </p>
                <p className="sb-pop-sub">Review expiry batch</p>
              </span>
            </Link>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
