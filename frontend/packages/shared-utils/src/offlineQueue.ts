export type OfflineOrderRpc = 'submit_waiter_order' | 'submit_pos_order' | 'add_order_items' | 'record_payments';

export interface OfflineQueuedOrder {
  id: string;
  restaurantId: string;
  rpcName: OfflineOrderRpc;
  payload: Record<string, unknown>;
  label: string;
  itemCount: number;
  createdAt: string;
}

const DB_NAME = 'sombill_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'order_queue';
const LS_FALLBACK_KEY = 'sombill.offline.order_queue';

const listeners = new Set<() => void>();
function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function subscribeOfflineQueue(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isNetworkFailure(msg: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|err_internet|offline|fetch failed|timeout/i.test(
    msg,
  );
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLs(): OfflineQueuedOrder[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueuedOrder[]) : [];
  } catch {
    return [];
  }
}

function writeLs(items: OfflineQueuedOrder[]): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

export async function enqueueOfflineOrder(entry: OfflineQueuedOrder): Promise<void> {
  const db = await openDb();
  if (!db) {
    const items = readLs().filter((x) => x.id !== entry.id);
    items.push(entry);
    writeLs(items);
    notifyListeners();
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
  notifyListeners();
}

export async function listOfflineOrders(restaurantId?: string): Promise<OfflineQueuedOrder[]> {
  const db = await openDb();
  let items: OfflineQueuedOrder[];
  if (!db) {
    items = readLs();
  } else {
    items = await new Promise<OfflineQueuedOrder[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          db.close();
          resolve((req.result as OfflineQueuedOrder[]) ?? []);
        };
        req.onerror = () => {
          db.close();
          resolve(readLs());
        };
      } catch {
        resolve(readLs());
      }
    });
  }
  return items
    .filter((x) => !restaurantId || x.restaurantId === restaurantId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeOfflineOrder(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    writeLs(readLs().filter((x) => x.id !== id));
    notifyListeners();
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
  notifyListeners();
}
