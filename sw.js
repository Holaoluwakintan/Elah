// ELAH WARRIOR Service Worker — offline caching (supports root and /Elah/ sub-path)
// PRECACHE must list every runtime module game.js imports (checked in
// tests/check_project.js); realism.js is an optional preview page and is
// runtime-cached on first visit instead of precached.
const CACHE = 'elah-v4';
const MAX_RUNTIME_ENTRIES = 140;
const PRECACHE = [
  './index.html',
  './style.css',
  './js/core/input.js',
  './js/core/level-nav.js',
  './js/core/math.js',
  './js/core/save.js',
  './js/core/text.js',
  './js/core/timers.js',
  './js/data/config.js',
  './js/data/feats.js',
  './js/data/levels.js',
  './js/data/tables.js',
  './js/features.js',
  './js/game.js',
  './js/net.js',
  './vendor/three.module.min.js',
  './manifest.webmanifest'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  const runtime = keys.filter(req => !PRECACHE.some(path => new URL(req.url).pathname.endsWith(path.replace('./', '/'))));
  for (const req of runtime.slice(0, Math.max(0, runtime.length - MAX_RUNTIME_ENTRIES))) await cache.delete(req);
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return; // never cache API/online responses
  e.respondWith(
    caches.match(e.request).then(cached => {
      const net = fetch(e.request).then(res => {
        if (res.status === 200 && !e.request.headers.has('range')) {
          const copy = res.clone();
          caches.open(CACHE).then(async c => { await c.put(e.request, copy); await trimRuntimeCache(c); }).catch(() => {});
        }
        return res;
      }).catch(() => cached || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined));
      return cached || net;
    })
  );
});
