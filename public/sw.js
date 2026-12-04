/**
 * TATAP Staff & Student PWA Service Worker (F-33, 12 §4.4).
 *
 * STRICT PRIVACY BOUNDARY:
 * - Caches ONLY immutable static assets under /build/assets/, /icons/, and /brand/
 * - NEVER caches /api/*, /portal/*, /kiosk/*, /verify/*, CSRF/session cookies,
 *   Inertia JSON payloads, student data, photos, captures, or QR payloads.
 */
const CACHE_NAME = 'tatap-shell-v3';
const ALLOWED_PREFIXES = ['/build/assets/', '/icons/', '/brand/'];
const PRECACHE_ASSETS = [
  '/icons/tatap-icon.svg',
  '/icons/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/apple-touch-icon.png',
  '/brand/tatap-icon-dark.svg',
  '/brand/tatap-lockup-light.svg',
  '/brand/tatap-mark-mono.svg',
  '/brand/tatap-school-placeholder.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache Inertia XHR/JSON, API, portal, kiosk, verify, or authenticated HTML.
  if (
    request.headers.get('X-Inertia') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/portal') ||
    url.pathname.startsWith('/kiosk') ||
    url.pathname.startsWith('/verify')
  ) {
    return;
  }

  const isStaticAsset = ALLOWED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  if (!isStaticAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
