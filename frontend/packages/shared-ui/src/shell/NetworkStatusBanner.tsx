import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

/**
 * Live connectivity monitor for Somaliland POS terminals.
 * Alerts staff immediately when internet drops and confirms auto-sync when restored.
 */
export function NetworkStatusBanner() {
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [justRestored, setJustRestored] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: number | undefined;
    const onOffline = () => {
      window.clearTimeout(timer);
      setJustRestored(false);
      setOnline(false);
    };
    const onOnline = () => {
      setOnline(true);
      setJustRestored(true);
      timer = window.setTimeout(() => setJustRestored(false), 4500);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (online && !justRestored) return null;

  if (!online) {
    return (
      <div
        role="alert"
        className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-500/40 bg-red-500/12 px-4 py-2.5 text-xs font-semibold text-red-700 [[data-sb-theme='obsidian']_&]:text-red-200"
      >
        <span className="flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0 text-red-500" aria-hidden />
          Offline Mode — Internet connection lost. Keep this tab open; local drafts are preserved and will sync automatically when reconnected.
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="no-print mb-4 flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-700 [[data-sb-theme='obsidian']_&]:text-emerald-200"
    >
      <Wifi className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
      Connection restored — SomBill POS is synced and live.
    </div>
  );
}
