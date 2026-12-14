const CACHE_NAME = 'angcol-app-shell-v1';
const APP_URL = new URL('./', self.registration.scope).href;
const OFFLINE_URL = new URL('offline.html', self.registration.scope).href;
const API_PATH = new URL('api/', self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([APP_URL, OFFLINE_URL]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith('angcol-app-shell-') && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !url.href.startsWith(self.registration.scope) ||
    url.pathname.startsWith(API_PATH)
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const appRootPath = new URL(APP_URL).pathname;
      const indexPath = new URL('index.html', self.registration.scope).pathname;
      const cacheKey = url.pathname === appRootPath || url.pathname === indexPath ? APP_URL : request;
      let response;
      try {
        response = await fetch(request);
      } catch (error) {
        const cachedResponse = await cache.match(request, { ignoreSearch: true }) ||
          await cache.match(APP_URL) ||
          await cache.match(OFFLINE_URL);
        if (cachedResponse) return cachedResponse;
        throw error;
      }

      if (response.ok) {
        try {
          await cache.put(cacheKey, response.clone());
        } catch (error) {
          console.warn('[PWA] Could not cache app page:', request.url, error);
        }
      }
      return response;
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok) {
        try {
          await cache.put(request, response.clone());
        } catch (error) {
          console.warn('[PWA] Could not cache app asset:', request.url, error);
        }
      }
      return response;
    } catch (error) {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) return cachedResponse;
      throw error;
    }
  })());
});
