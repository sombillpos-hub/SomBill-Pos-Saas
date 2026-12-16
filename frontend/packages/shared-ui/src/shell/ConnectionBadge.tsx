import { useEffect, useState } from 'react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useRealtimeHealth } from '@sombill/shared-hooks/useRealtime';
import { useNetworkProfile } from '@sombill/shared-hooks/useNetworkProfile';
import { useOfflineQueue } from '@sombill/shared-hooks/useOfflineQueue';
import { offlineQueue, type OfflineSyncSnapshot } from '@sombill/api-client/offlineQueue';

const LABEL = { live: 'Live sync', connecting: 'Connecting…', syncing: 'Syncing…', offline: 'Offline' } as const;

/**
 * Real connection & sync indicator: combines browser online status, realtime channel health,
 * 2G/3G adaptive Lite Mode activation, and both the REST + POS RPC offline queues.
 * Automatically flushes queued POS orders/payments when connectivity returns.
 */
export function ConnectionBadge() {
  const { restaurant } = useAuth();
  const health = useRealtimeHealth();
  const net = useNetworkProfile();
  const [queue, setQueue] = useState<OfflineSyncSnapshot>(() => offlineQueue.getSnapshot());
  const posQueue = useOfflineQueue(restaurant?.id);

  useEffect(() => offlineQueue.subscribe(setQueue), []);

  const totalPending = queue.pendingCount + posQueue.items.length;
  const isSyncing = queue.syncing || posQueue.syncing;
  const state: keyof typeof LABEL = !net.online ? 'offline' : isSyncing ? 'syncing' : health;

  const text =
    state === 'syncing' && totalPending > 0
      ? `Syncing (${totalPending})`
      : state === 'offline' && totalPending > 0
        ? `Offline · ${totalPending} queued`
        : totalPending > 0
          ? `${totalPending} pending · Sync`
          : LABEL[state];

  const canClickSync = net.online && posQueue.items.length > 0 && !posQueue.syncing;

  return (
    <span
      className={canClickSync ? 'sb-conn cursor-pointer' : 'sb-conn'}
      data-state={state}
      role="status"
      aria-label={`Connection: ${text}`}
      onClick={canClickSync ? () => void posQueue.syncNow() : undefined}
      title={
        canClickSync
          ? `${posQueue.items.length} offline order(s) waiting — click to sync now`
          : net.liteMode
            ? `Low-bandwidth Lite Mode active (${net.effectiveType})`
            : queue.failedCount > 0
              ? `${queue.failedCount} sync issue(s) need attention`
              : undefined
      }
    >
      <i aria-hidden />
      {text}
    </span>
  );
}
