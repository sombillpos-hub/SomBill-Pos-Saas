import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@sombill/api-client/supabase';
import {
  isNetworkFailure,
  listOfflineOrders,
  removeOfflineOrder,
  subscribeOfflineQueue,
  type OfflineQueuedOrder,
} from '@sombill/shared-utils/offlineQueue';
import { useToast } from '@sombill/shared-ui/ui/Toast';

export function useOfflineQueue(restaurantId?: string) {
  const toast = useToast();
  const [items, setItems] = useState<OfflineQueuedOrder[]>([]);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);

  const refresh = useCallback(async () => {
    const list = await listOfflineOrders(restaurantId);
    setItems(list);
    return list;
  }, [restaurantId]);

  const syncNow = useCallback(async () => {
    if (syncingRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const queue = await listOfflineOrders(restaurantId);
    if (!queue.length) return;
    syncingRef.current = true;
    setSyncing(true);
    let synced = 0;
    try {
      for (const item of queue) {
        const res = await supabase.rpc(
          item.rpcName as 'submit_waiter_order',
          item.payload as never,
        );
        if (res.error) {
          if (isNetworkFailure(res.error.message || '')) {
            break;
          }
          // Non-network server rejection (e.g. table taken): drop from retry loop and surface message.
          await removeOfflineOrder(item.id);
          toast.error(`Queued ${item.label} could not sync: ${res.error.message}`);
          continue;
        }
        await removeOfflineOrder(item.id);
        synced++;
      }
      if (synced > 0) {
        toast.success(`Synced ${synced} offline order${synced === 1 ? '' : 's'} to kitchen & cashier.`);
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      await refresh();
    }
  }, [restaurantId, refresh, toast]);

  useEffect(() => {
    void refresh();
    const unsub = subscribeOfflineQueue(() => void refresh());
    const onOnline = () => void syncNow();
    window.addEventListener('online', onOnline);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncNow();
    }
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
    };
  }, [refresh, syncNow]);

  return { items, syncing, syncNow };
}
