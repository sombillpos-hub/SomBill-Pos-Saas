export type NetworkTier = 'offline' | '1g-2g' | '3g' | '4g-5g';

type NetConnection = {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
  downlink?: number;
  addEventListener?: (type: string, fn: () => void) => void;
  removeEventListener?: (type: string, fn: () => void) => void;
};

function getConn(): NetConnection | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { connection?: NetConnection }).connection;
}

export function getNetworkTier(): NetworkTier {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  const c = getConn();
  if (!c) return '4g-5g';
  if (c.saveData || c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return '1g-2g';
  if (c.effectiveType === '3g') return '3g';
  return '4g-5g';
}

export function isSlowNetwork(): boolean {
  const tier = getNetworkTier();
  return tier === '1g-2g' || tier === 'offline';
}

export function getAdaptiveDebounce(defaultMs = 400): number {
  const tier = getNetworkTier();
  if (tier === '1g-2g') return Math.max(defaultMs, 1400);
  if (tier === '3g') return Math.max(defaultMs, 750);
  return defaultMs;
}

export function getAdaptiveTimeoutMs(): number {
  const tier = getNetworkTier();
  if (tier === '1g-2g') return 35_000;
  if (tier === '3g') return 22_000;
  return 15_000;
}

let netInit = false;

/**
 * Keeps `<html data-sb-net="offline|slow|normal">` in sync with the device's live connection
 * (Offline / 1G / 2G / 3G / 4G / 5G+) so heavy GPU blurs & burst animations pause on slow links.
 */
export function initAdaptiveNetwork(): void {
  if (netInit || typeof document === 'undefined') return;
  netInit = true;
  const apply = () => {
    const tier = getNetworkTier();
    document.documentElement.setAttribute(
      'data-sb-net',
      tier === 'offline' ? 'offline' : tier === '1g-2g' ? 'slow' : 'normal',
    );
  };
  apply();
  const c = getConn();
  c?.addEventListener?.('change', apply);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', apply);
    window.addEventListener('offline', apply);
  }
}
