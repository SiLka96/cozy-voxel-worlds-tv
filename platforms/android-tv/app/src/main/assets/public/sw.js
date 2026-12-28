/**
 * Cozy Voxel Worlds TV — Offline Service Worker (cozy-voxel-v1.1)
 * Caches static public/ shell assets and always bypasses /api/* requests.
 */
'use strict';

var CACHE_NAME = 'cozy-voxel-v1.2';
var PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './fonts/inter-cyrillic.woff2',
  './fonts/inter-latin.woff2',
  './shared.js',
  './billing.js',
  './i18n.js',
  './qr.js',
  './voxel-engine.js',
  './audio-engine.js',
  './tv.js',
  './remote.html',
  './remote.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './privacy.html',
  './terms.html',
  './about.html',
  './install.html',
  './portal.css',
  './portal.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        PRECACHE_ASSETS.map(function (asset) {
          return cache.add(asset).catch(function () {
            // Skip missing optional assets gracefully during parallel builds
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (_err) {
    return;
  }

  // Never cache local server API or SSE endpoints
  if (
    url.pathname.indexOf('/api/') !== -1 ||
    (req.headers && (req.headers.get('accept') || '').indexOf('text/event-stream') !== -1)
  ) {
    return;
  }

  // Only handle same-origin http(s) requests
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(req).then(function (cached) {
      var networkFetch = fetch(req).then(function (response) {
        if (response && response.status === 200 && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return response;
      }).catch(function () {
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });

      return cached || networkFetch;
    })
  );
});
