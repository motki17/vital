// Service Worker – ermöglicht Offline-Nutzung (PWA)
const CACHE = 'vital-v26';
const ASSETS = [
  './', './index.html', './css/styles.css', './manifest.webmanifest',
  './js/app.js', './js/db.js', './js/session.js', './js/nutrition.js', './js/nutrients.js',
  './js/reference.js', './js/backup.js', './js/usda.js', './js/off.js', './js/scanner.js', './js/routines.js', './js/activity.js',
  './js/views/food.js', './js/views/body.js', './js/views/cycle.js', './js/views/dashboard.js',
  './js/views/wissen.js', './js/views/settings.js', './data/wissen.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // USDA-API nie cachen
  e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)));
});
