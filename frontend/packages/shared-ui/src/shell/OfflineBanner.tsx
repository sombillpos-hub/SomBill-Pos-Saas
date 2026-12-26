import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { useAuth } from '@sombill/shared-hooks/AuthContext';
import { useOfflineQueue } from '@sombill/shared-hooks/useOfflineQueue';
import { useDashboardLang } from '@sombill/shared-hooks/useDashboardLang';
import { removeOfflineOrder } from '@sombill/shared-utils/offlineQueue';

/**
 * Slides in under the topbar while offline or while queued IndexedDB orders are waiting to sync.
 * Includes a collapsible Offline Queue inspector so staff can verify or retry queued orders.
 */
export function OfflineBanner() {
  const { restaurant } = useAuth();
  const { items, syncing, syncNow } = useOfflineQueue(restaurant?.id);
  const { lang } = useDashboardLang();
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [expanded, setExpanded] = useState(false);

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

  const offlineMsg =
    lang === 'ar'
      ? `أنت غير متصل بالإنترنت. يتم حفظ الطلبات الجديدة محلياً (${items.length} في الانتظار) وستتم مزامنتها تلقائياً عند عودة الاتصال.`
      : lang === 'so'
        ? `Internet-ku wuu maqan yahay. Dalabaadka cusub waxaa lagu kaydiyay qalabkan (${items.length} sugaya) waxayna si toos ah u sync-garoobayaan marka Wi-Fi soo noqdo.`
        : `You are offline. New orders are saved to this device (${items.length} queued) and auto-sync when Wi-Fi returns.`;

  const queuedMsg =
    lang === 'ar'
      ? `${items.length} طلب محفوظ محلياً — جاهز للمزامنة.`
      : lang === 'so'
        ? `${items.length} dalab oo offline ah ayaa ku kaydsan qalabkan — diyaar u ah sync.`
        : `${items.length} offline order${items.length === 1 ? '' : 's'} queued on this device — ready to sync.`;

  const syncLabel =
    lang === 'ar'
      ? syncing
        ? 'جارٍ المزامنة…'
        : 'مزامنة الآن'
      : lang === 'so'
        ? syncing
          ? 'Sync socdaa…'
          : 'Sync Hadda'
        : syncing
          ? 'Syncing…'
          : 'Sync now';

  const queueLabel =
    lang === 'ar' ? `عرض القائمة (${items.length})` : lang === 'so' ? `Eeg Liiska (${items.length})` : `Queue (${items.length})`;

  return (
    <div className="no-print space-y-2">
      <div className="sb-offline-banner justify-between" role="alert">
        <div className="flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
          <span>{!online ? offlineMsg : queuedMsg}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-white/25"
            >
              {queueLabel}
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
          {online && items.length > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void syncNow()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1 text-xs font-bold text-white transition hover:bg-white/30 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncLabel}
            </button>
          )}
        </div>
      </div>

      {expanded && items.length > 0 && (
        <div className="mx-4 rounded-xl border border-amber-500/30 bg-amber-950/80 p-3 text-xs text-amber-100 shadow-lg">
          <div className="mb-2 flex items-center justify-between font-bold text-amber-200">
            <span>
              {lang === 'ar'
                ? 'الطلبات المحفوظة محلياً (IndexedDB)'
                : lang === 'so'
                  ? 'Dalabaadka ku kaydsan qalabka (Offline Queue)'
                  : 'Queued Offline Operations (IndexedDB)'}
            </span>
          </div>
          <ul className="divide-y divide-white/10">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {item.label || item.rpcName}
                  </p>
                  <p className="text-[11px] text-amber-200/80">
                    {new Date(item.createdAt).toLocaleTimeString()} · {item.itemCount} item{item.itemCount === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  title="Discard queued item"
                  onClick={() => void removeOfflineOrder(item.id)}
                  className="rounded-md p-1 text-red-300 hover:bg-red-500/20 hover:text-red-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
