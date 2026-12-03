import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useOfflineQueue } from '@sombill/shared-hooks/useOfflineQueue';

/**
 * Slides in under the topbar while offline or while queued IndexedDB orders are waiting to sync.
 */
export function OfflineBanner() {
  const { restaurant } = useAuth();
  const { items, syncing, syncNow } = useOfflineQueue(restaurant?.id);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  if (online && items.length === 0) return null;

  return (
    <div className="sb-offline-banner no-print justify-between" role="alert">
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
        {!online ? (
          <span>
            You are offline. New orders are saved to this device ({items.length} queued) and auto-sync when Wi-Fi
            returns.
          </span>
        ) : (
          <span>
            {items.length} offline order{items.length === 1 ? '' : 's'} queued on this device — ready to sync.
          </span>
        )}
      </div>
      {online && items.length > 0 && (
        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1 text-xs font-bold text-white transition hover:bg-white/30 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Syncing…' : 'Sync now'}
        </button>
      )}
    </div>
  );
}
