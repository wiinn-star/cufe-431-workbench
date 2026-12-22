const CACHE_NAME = 'cufe-431-workbench-v5';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/main.css',
  './assets/icon.svg',
  './assets/cufe-emblem.webp',
  './js/app.js',
  './js/db.js',
  './js/sync.js',
  './js/utils.js',
  './js/icons.js',
  './js/data/themes.js',
  './js/data/syllabus.js',
  './js/data/plan.js',
  './js/views/overview.js',
  './js/views/plan.js',
  './js/views/today.js',
  './js/views/focus.js',
  './js/views/progress.js',
  './js/views/mistakes.js',
  './js/views/stats.js',
  './js/views/more.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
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

// Network-First for app files: always fetch latest updates when online, seamlessly fallback to cache offline
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
