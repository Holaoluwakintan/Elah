// ELAH WARRIOR Service Worker — offline shell + safe updates (Phase 9).
// PRECACHE lists the critical single-player shell. net.js (multiplayer,
// hidden by default) and realism.js are lazy/runtime-cached only.
//
// Update contract: a new worker does NOT skipWaiting on install. It waits
// until the player accepts the in-game update prompt (js/pwa.js posts
// SKIP_WAITING) or every tab is closed, so a battle is never swapped
// mid-run and players are never trapped on a stale build either.
// CACHE embeds the app version plus a content hash stamped by the bundle
// builders (scripts/sw_cache.js) over every precached file after QA
// stripping. Any shell change therefore creates a fresh cache; no manual
// vN bump can be forgotten. The unstamped token only appears in dev source.
const CACHE = 'elah-__ELAH_CACHE_HASH__-2.0.0';
const MAX_RUNTIME_ENTRIES = 140;
// Critical shell: install fails (and the old worker keeps serving) if any
// of these cannot be fetched, rather than activating a half-broken build.
const PRECACHE = [
  './index.html',
  './style.css',
  './js/pwa.js',
  './js/core/growth.js',
  './js/core/growth2.js',
  './js/core/biome-kit.js',
  './js/core/i18n.js',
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
  './vendor/three.module.min.js',
  './vendor/addons/loaders/GLTFLoader.js',
  './vendor/addons/utils/SkeletonUtils.js',
  './vendor/addons/utils/BufferGeometryUtils.js',
  './manifest.webmanifest'
];
// Best-effort: the menu needs the hero model and icons, but a failed
// optional fetch must not block the whole update. Runtime caching fills
// any gap on first online play; level art/music cache as they are used.
// The post-processing chain (dynamic-imported at boot on Medium/High,
// ~27KB total) is here too: install-then-offline before a first online
// play otherwise failed initComposer() and silently ran the whole
// session with post/bloom off. Transitive imports included (Pass,
// MaskPass, CopyShader, LuminosityHighPassShader) — a test walks the
// import graph so this list cannot silently rot.
const PRECACHE_OPTIONAL = [
  './assets/hero2.glb',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './icon.svg',
  './credits.html',
  './vendor/addons/postprocessing/EffectComposer.js',
  './vendor/addons/postprocessing/RenderPass.js',
  './vendor/addons/postprocessing/ShaderPass.js',
  './vendor/addons/postprocessing/UnrealBloomPass.js',
  './vendor/addons/postprocessing/Pass.js',
  './vendor/addons/postprocessing/MaskPass.js',
  './vendor/addons/shaders/CopyShader.js',
  './vendor/addons/shaders/LuminosityHighPassShader.js'
];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache:'reload' bypasses the HTTP cache: static JS is served with
    // max-age + stale-while-revalidate, and precaching a stale (e.g.
    // pre-strip) game.js would defeat the cache-name bump above.
    await cache.addAll(PRECACHE.map(path => new Request(path, { cache: 'reload' })));
    await Promise.all(PRECACHE_OPTIONAL.map(path => cache.add(new Request(path, { cache: 'reload' })).catch(() => {})));
  })());
  // No skipWaiting here: see the update contract above. First install
  // still activates immediately because there is no previous worker.
});
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // Only our own caches: on a shared origin (project pages, a path on
    // someone else's domain) other apps' caches are not ours to delete.
    await Promise.all(keys.filter(k => k !== CACHE && k.startsWith('elah-')).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  const pinned = [...PRECACHE, ...PRECACHE_OPTIONAL];
  const runtime = keys.filter(req => !pinned.some(path => new URL(req.url).pathname.endsWith(path.replace('./', '/'))));
  for (const req of runtime.slice(0, Math.max(0, runtime.length - MAX_RUNTIME_ENTRIES))) await cache.delete(req);
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return; // never cache API/online responses
  if (e.request.mode === 'navigate') {
    // Shell navigation is cache-first: the update contract (no swap
    // until the player accepts the prompt) forbids network-first HTML,
    // which mixed a new index.html with this worker's old assets and
    // overwrote the content-hashed precache. Network only on cache
    // miss (first visit / non-shell page like credits.html), and the
    // network response is never written into the versioned cache.
    const shell = url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(shell ? './index.html' : e.request);
      if (hit) return hit;
      try { return await fetch(e.request); }
      catch (err) { return (await cache.match('./index.html')) && shell ? cache.match('./index.html') : Response.error(); }
    })());
    return;
  }
  // SWR for runtime assets only; precached shell paths are never
  // re-put (old worker must not overwrite its versioned precache).
  const pinned = [...PRECACHE, ...PRECACHE_OPTIONAL].some(path => url.pathname.endsWith(path.replace('./', '/')));
  e.respondWith(
    // Match only this worker's cache: a waiting update's precache (or
    // another app's cache on a shared origin) must never mix assets
    // into the running build.
    caches.open(CACHE).then(c => c.match(e.request)).then(cached => {
      const net = fetch(e.request).then(res => {
        if (!pinned && res.status === 200 && !e.request.headers.has('range')) {
          const copy = res.clone();
          caches.open(CACHE).then(async c => { await c.put(e.request, copy); await trimRuntimeCache(c); }).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
