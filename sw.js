'use strict';

const CACHE_NAME = 'rawinvestments-launcher-v4';
const APP_SHELL = [
  './',
  './index.html',
  './config.js',
  './manifest.json?v=4',
  './icons/icon-192.png?v=4',
  './icons/icon-512.png?v=4',
  './icons/icon-maskable-192.png?v=4',
  './icons/icon-maskable-512.png?v=4',
  './icons/apple-touch-icon.png?v=4'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Nigdy nie cache'uj zapytań cross-origin (script.google.com, API NBP, Yahoo, GUS).
  if (url.origin !== self.location.origin) return;

  const isConfig = url.pathname.endsWith('/config.js') || url.pathname === '/config.js';
  const isManifest = url.pathname.endsWith('/manifest.json') || url.pathname === '/manifest.json';
  const isNavigation = request.mode === 'navigate';

  if (isNavigation || isConfig || isManifest) {
    // Strategia network-first z fallbackiem do cache dla strony startowej, konfiguracji i manifestu.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (isNavigation) return caches.match('./index.html');
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // Strategia cache-first dla ikon i pozostałych zasobów statycznych.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
