// Offline support: serve the app from cache, refresh the cache in the background.
// Every GitHub Pages project on this account shares one origin, and so one set of caches:
// only ever delete our own old versions, never another app's.
const PREFIX = 'chess-friends-';
const CACHE = PREFIX + 'v2';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './css/friends.css',
  './js/app.js',
  './js/engine.js',
  './js/pieces.js',
  './js/levels.js',
  './js/ai.js',
  './js/ai-worker.js',
  './js/brain.js',
  './js/challenges.js',
  './js/stickers.js',
  './js/store.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.indexOf(PREFIX) === 0 && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true });
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached);
      event.waitUntil(fresh.catch(() => {}));
      return cached || fresh;
    }),
  );
});
