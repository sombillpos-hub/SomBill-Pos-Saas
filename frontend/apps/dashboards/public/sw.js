/**
 * SomBill Lightweight PWA Service Worker.
 * - Uses Network-First (cache: 'no-store') for HTML navigations so fresh deploys NEVER serve stale HTML.
 * - Never intercepts content-hashed /assets/* JS/CSS bundles (immutable browser HTTP cache handles them cleanly
 *   and prevents stale SW cache from ever serving HTML or deleted chunks).
 * - Never intercepts API mutations (/api/), Supabase realtime websockets, or Vite HMR sockets.
 */
const CACHE_NAME = 'sombill-shell-v15';
const SAFE_MEDIA_DESTINATIONS = new Set(['font', 'image']);
const READ_CATALOG_PATHS = ['/rest/v1/categories', '/rest/v1/products', '/rest/v1/restaurant_tables'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/branding/sombill-logo.jpg']).catch(() => undefined)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Network-first with 4s fallback to cache for read-only POS catalog/tables on slow 1G/2G connections.
  if (READ_CATALOG_PATHS.some((p) => url.pathname.endsWith(p))) {
    event.respondWith(
      Promise.race([
        fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return res;
        }),
        new Promise((resolve, reject) => {
          setTimeout(() => {
            void caches.match(request).then((cached) => (cached ? resolve(cached) : reject(new Error('timeout'))));
          }, 4000);
        }),
      ]).catch(() => caches.match(request).then((cached) => cached || fetch(request))),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  // Never intercept local dev servers, unhashed Vite module paths, or content-hashed JS/CSS chunks under /assets/.
  if (
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/packages/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/assets/')
  ) {
    return;
  }
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/health') || url.pathname.includes('__hmr')) return;

  // Navigation requests: Network-first with cache: 'no-store' so fresh deployments & auth guards ALWAYS run live.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((res) => {
          if (res.ok && url.pathname === '/login') {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match('/login').then((cached) => cached || caches.match(request))),
    );
    return;
  }

  // Fonts & images only: Stale-while-revalidate (never cache JS/CSS chunks in SW to avoid version mismatch).
  if (SAFE_MEDIA_DESTINATIONS.has(request.destination)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((res) => {
            const ct = res.headers.get('content-type') || '';
            if (res.ok && !ct.includes('text/html')) {
              const copy = res.clone();
              void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
  }
});
