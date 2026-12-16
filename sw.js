const CACHE_NAME = 'fitapp-shell-v1.2.0';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './js/app.js',
  './js/utils.js',
  './js/db.js',
  './js/charts.js',
  './js/off-api.js',
  './js/fitdays-parser.js',
  './js/barcode-scanner.js',
  './js/ui/dashboard.js',
  './js/ui/meal-modal.js',
  './js/ui/pantry.js',
  './js/ui/plan.js',
  './js/ui/history.js',
  './js/ui/biometrics.js',
  './js/ui/profile.js',
  './js/vendor/xlsx.full.min.js',
  './js/vendor/zxing.min.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Let external requests (e.g. Open Food Facts API) go straight to the network
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) {
          // Update cache in background when online
          fetch(request)
            .then((resp) => {
              if (resp && resp.ok) {
                caches.open(CACHE_NAME).then((c) => c.put('./index.html', resp.clone()));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(request).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
