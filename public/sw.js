// using Workbox library
importScripts(
  'https://storage.googleapis.com/workbox-cdn/releases/7.4.1/workbox-sw.js'
);

const CACHE_NAMES = {
  pages: 'app-pages-v2',
  assets: 'app-assets-v2',
  images: 'app-images-v2',
};

const VALID_CACHES = new Set(Object.values(CACHE_NAMES));

// Take control immediately so returning users get deploy-safe caching on next visit
self.addEventListener('install', () => {
  self.skipWaiting();
});

workbox.core.clientsClaim();

// Remove legacy caches (e.g. old 'html-cache') on activation
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !VALID_CACHES.has(key) && !key.startsWith('workbox-'))
          .map((key) => caches.delete(key))
      )
    )
  );
});

const isSameOrigin = (url) => url.origin === self.location.origin;

// Strip query params (e.g. Web Share Target ?url=...&text=...) when caching document shell
const stripSearchCacheKeyPlugin = {
  cacheKeyWillBeUsed: async ({ request }) => {
    const reqUrl = new URL(request.url);
    return `${reqUrl.origin}${reqUrl.pathname}`;
  },
};

// HTML pages: NetworkFirst prevents stale index.html pointing to old Vite-hashed assets
workbox.routing.registerRoute(
  ({ request, url }) =>
    isSameOrigin(url) &&
    request.destination === 'document' &&
    !url.searchParams.has('nocache'),
  new workbox.strategies.NetworkFirst({
    cacheName: CACHE_NAMES.pages,
    networkTimeoutSeconds: 3,
    plugins: [stripSearchCacheKeyPlugin],
  })
);

// Scripts & Stylesheets: NetworkFirst with offline fallback
workbox.routing.registerRoute(
  ({ request, url }) =>
    isSameOrigin(url) &&
    (request.destination === 'script' || request.destination === 'style'),
  new workbox.strategies.NetworkFirst({
    cacheName: CACHE_NAMES.assets,
    networkTimeoutSeconds: 3,
  })
);

// Same-origin images (icons/screenshots): CacheFirst with bounded expiration
workbox.routing.registerRoute(
  ({ request, url }) => isSameOrigin(url) && request.destination === 'image',
  new workbox.strategies.CacheFirst({
    cacheName: CACHE_NAMES.images,
    plugins: [
      new workbox.expiration.ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 30 * 24 * 60 * 60,
      }),
    ],
  })
);
