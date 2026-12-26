// ELAH WARRIOR Service Worker — offline shell + safe updates (Phase 9).
// PRECACHE lists the critical single-player shell. net.js (multiplayer,
// hidden by default) and realism.js are lazy/runtime-cached only.
//
// Update contract: a new worker does NOT skipWaiting on install. It waits
// until the player accepts the in-game update prompt (js/pwa.js posts
// SKIP_WAITING) or every tab is closed, so a battle is never swapped
// mid-run and players are never trapped on a stale build either.
// CACHE embeds the app version plus a content hash stamped by the bundle
// builders (scripts/sw_cache.js) over the whole bundle + SW logic after
// QA stripping. Any shell change therefore creates a fresh cache; no manual
// vN bump can be forgotten. The unstamped token only appears in dev source.
const CACHE_BASE = 'elah-__ELAH_CACHE_HASH__-2.0.0';
// Scope suffix: sibling ELAH deployments under different paths on one
// origin must not share or delete each other's offline cache. The old
// lossy sanitisation collided (/a-b/ vs /a/b/, / vs /root/) and its
// suffix match let /elah/ delete /foo/elah/. Encode every code point
// fixed-width (injective) and match the whole scope segment exactly.
const CACHE_SCOPE = (() => { try { const p = new URL(self.registration.scope).pathname; return 's' + [...p].map(ch => ch.codePointAt(0).toString(16).padStart(6, '0')).join(''); } catch (e) { return 's00002f'; } })();
const ownScopeCache = k => { const m = /^elah-.+-(s[0-9a-f]+)$/.exec(k); return !!m && m[1] === CACHE_SCOPE; }; // any version segment (§59): a version bump must still clean its own scope
const CACHE = CACHE_BASE + '-' + CACHE_SCOPE;
const SCOPE_PATH = (() => { try { return new URL(self.registration.scope).pathname; } catch (e) { return '/'; } })(); // §91 anchored scope checks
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
  './manifest.webmanifest',
  // Boot-critical: game.js awaits the hero GLB with no fallback, and the
  // Medium/High post chain is dynamic-imported at boot. Optional failure
  // here meant install-then-offline reached an error screen / silent
  // post-off, so these are critical: install fails and the old worker
  // keeps serving instead of activating a half-broken offline build.
  './assets/hero2.glb',
  './vendor/addons/postprocessing/EffectComposer.js',
  './vendor/addons/postprocessing/RenderPass.js',
  './vendor/addons/postprocessing/ShaderPass.js',
  './vendor/addons/postprocessing/UnrealBloomPass.js',
  './vendor/addons/postprocessing/Pass.js',
  './vendor/addons/postprocessing/MaskPass.js',
  './vendor/addons/shaders/CopyShader.js',
  './vendor/addons/shaders/LuminosityHighPassShader.js'
];
// Best-effort only: icons/credits. A failed optional fetch must not block
// the whole update; runtime caching fills gaps on first online play.
const PRECACHE_OPTIONAL = [
  './assets/icon-192.png',
  './assets/icon-512.png',
  './icon.svg',
  './credits.html'
];
Object.freeze(PRECACHE); Object.freeze(PRECACHE_OPTIONAL); // §86 literal lists are the stamped/verified contract
// §98 install/heal/repopulate fetched whatever the server served at
// that moment into this build's cache: a deploy flipping mid-install
// (or between the page's update check and a heal) mixed two builds
// into one cache, served cache-first until the next accepted update.
// The builder manifest now carries cacheHash (this build's stamp);
// precache bytes are SHA-256-verified against it, and a manifest from
// another build verifies nothing here.
const CACHE_HASH = (CACHE_BASE.match(/elah-([a-f0-9]{12})-/) || [])[1] || null;
async function fetchManifestHashes() {
  try {
    const res = await fetch(new Request('build-manifest.json', { cache: 'no-cache' })); // fetched, never precached
    if (!res || !res.ok) return null;
    const text = await res.text();
    if (text.length > 1024 * 1024) return null;
    const manifest = JSON.parse(text);
    if (!manifest || !Array.isArray(manifest.files)) return null;
    if (CACHE_HASH && manifest.cacheHash !== CACHE_HASH) return null; // another build's manifest
    const map = new Map();
    for (const f of manifest.files) {
      if (f && typeof f.path === 'string' && typeof f.sha256 === 'string' && /^[a-f0-9]{64}$/.test(f.sha256))
        map.set(f.path, { sha256: f.sha256, bytes: f.bytes });
    }
    return map;
  } catch (err) { return null; }
}
async function sha256Hex(buf) {
  const digest = await self.crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function verifiedAdd(cache, path, hashes) {
  const res = await fetch(new Request(path, { cache: 'no-cache' }));
  if (!res || !res.ok) throw new Error('precache fetch failed: ' + path);
  const buf = await res.arrayBuffer();
  const want = hashes.get(path.slice(2));
  if (!want && !CACHE_HASH) { // unstamped dev source, partial manifest
    await cache.put(path, new Response(buf, { status: 200, headers: res.headers }));
    return;
  }
  if (!want || (Number.isFinite(want.bytes) && buf.byteLength !== want.bytes) ||
      await sha256Hex(buf) !== want.sha256)
    throw new Error('precache bytes do not match this build: ' + path);
  await cache.put(path, new Response(buf, { status: 200, headers: res.headers }));
}
async function addPrecache(cache, paths, hashes, required) {
  if (hashes && self.crypto && self.crypto.subtle) {
    // §105 bound concurrency: 33 unbounded verified fetches buffered the
    // whole precache at once and competed with gameplay/music on update.
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, paths.length) }, async () => {
      while (next < paths.length) { const path = paths[next++]; await verifiedAdd(cache, path, hashes).catch(err => { if (required) throw err; }); }
    }));
  } else if (CACHE_HASH && required) {
    // Stamped build but no verifiable manifest: installing unverified
    // bytes risks the mixed shell; fail install, old worker serves.
    // (Heal/repopulate handle their own no-manifest refusal.)
    throw new Error('build manifest unavailable for verified precache');
  } else if (required) {
    await cache.addAll(paths.map(path => new Request(path, { cache: 'no-cache' })));
  } else {
    let nextOpt = 0; await Promise.all(Array.from({ length: Math.min(4, paths.length) }, async () => { while (nextOpt < paths.length) await cache.add(new Request(paths[nextOpt++], { cache: 'no-cache' })).catch(() => {}); })); /* §105 same bound, optional path */
  }
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // §91 cache:'no-cache' revalidates (ETag/304 for unchanged files)
    // instead of 'reload' re-downloading the whole shell on every
    // install/update; stale pre-strip JS still cannot be precached
    // because revalidation reaches the server. Runtime entries (music)
    // are copied from the old own-scope cache so an update does not
    // wipe them and force metered re-downloads.
    const runtimeHashes = await fetchManifestHashes();
    await addPrecache(cache, PRECACHE, runtimeHashes, true);
    await addPrecache(cache, PRECACHE_OPTIONAL, runtimeHashes, false);
    // §93 runtime entries are copied only when their bytes still match
    // the new build: the builder manifest (build-manifest.json, sorted
    // paths + SHA-256) is fetched revalidated, and each old entry is
    // hashed against it. A changed music/asset file at the same URL
    // used to be carried into every new cache forever (cache hits
    // never revalidate); now it is left behind and fetched fresh on
    // demand, while unchanged music keeps its offline copy with no
    // metered re-download. No manifest / no SubtleCrypto / unknown
    // path means no copy: never carry unverified bytes forward.
    if (runtimeHashes && self.crypto && self.crypto.subtle) {
      for (const k of await caches.keys()) {
        if (k === CACHE || !ownScopeCache(k)) continue;
        const old = await caches.open(k);
        for (const req of await old.keys()) {
          const url = new URL(req.url);
          if (isPinned(url)) continue;
          if (await cache.match(req, { ignoreSearch: true })) continue;
          const rel = url.pathname.startsWith(SCOPE_PATH) ? url.pathname.slice(SCOPE_PATH.length) : null;
          const want = rel && runtimeHashes.get(rel);
          if (!want) continue; // removed/unknown file: do not carry forward
          const hit = await old.match(req, { ignoreSearch: true });
          if (!hit) continue;
          try {
            const buf = await (hit.clone ? hit.clone() : hit).arrayBuffer();
            if (Number.isFinite(want.bytes) && buf.byteLength !== want.bytes) continue;
            const hex = await sha256Hex(buf);
            if (hex === want.sha256) await cache.put(req, hit).catch(() => {});
          } catch (err) { /* unverifiable entry stays behind */ }
        }
      }
    }
  })());
  // No skipWaiting here: see the update contract above. First install
  // still activates immediately because there is no previous worker.
});
async function repopulatePrecache() {
  const cache = await caches.open(CACHE);
  const pinned = [...PRECACHE, ...PRECACHE_OPTIONAL];
  // Erase-all purges runtime entries but must not strand the active
  // worker with an empty shell: precache only happens on install, so
  // deleting CACHE would break offline play until the SW script changed.
  for (const req of await cache.keys()) {
    if (!isPinned(new URL(req.url))) await cache.delete(req); // §91 anchored
  }
  // §68 add only missing entries: re-downloading the whole shell on
  // metered data usually timed out mid-repopulate.
  const missing = [];
  for (const path of PRECACHE) if (!(await cache.match(path, { ignoreSearch: true }))) missing.push(path);
  const hashes = await fetchManifestHashes();
  if (CACHE_HASH && !hashes && missing.length) throw new Error('build manifest unavailable for verified repopulate'); // §98 never refill from another build
  if (missing.length) await addPrecache(cache, missing, hashes, true);
  const missingOpt = [];
  for (const path of PRECACHE_OPTIONAL) if (!(await cache.match(path, { ignoreSearch: true }))) missingOpt.push(path);
  await addPrecache(cache, missingOpt, hashes, false);
}
// §68 precache self-heal: browser storage eviction can drop pinned
// entries; a pinned miss was network-only forever and offline boot
// stranded on the loading screen. The page asks for a heal only when
// no update is waiting/installing (same stamped bundle), and only
// missing entries are re-added, so builds never mix.
async function healPrecache() {
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const path of [...PRECACHE, ...PRECACHE_OPTIONAL]) {
    if (!(await cache.match(path, { ignoreSearch: true }))) missing.push(path);
  }
  if (!missing.length) return 0;
  const hashes = await fetchManifestHashes();
  if (CACHE_HASH && !hashes) return 0; // §98 another build is live: heal would mix it into this cache
  await addPrecache(cache, missing, hashes, false);
  return missing.length;
}
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'ELAH_HEAL_PRECACHE') {
    const done = healPrecache().catch(() => {});
    if (typeof e.waitUntil === 'function') e.waitUntil(done);
  }
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'ELAH_REPRECACHE') {
    const done = repopulatePrecache()
      .then(() => e.ports && e.ports[0] && e.ports[0].postMessage({ ok: true }))
      .catch(err => e.ports && e.ports[0] && e.ports[0].postMessage({ ok: false, error: String(err && err.message || err) }));
    if (typeof e.waitUntil === 'function') e.waitUntil(done);
  }
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // Only our own caches: on a shared origin (project pages, a path on
    // someone else's domain) other apps' caches are not ours to delete.
    await Promise.all(keys.filter(k => k !== CACHE && ownScopeCache(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  const pinned = [...PRECACHE, ...PRECACHE_OPTIONAL];
  const runtime = keys.filter(req => !isPinned(new URL(req.url))); // §91 anchored
  for (const req of runtime.slice(0, Math.max(0, runtime.length - MAX_RUNTIME_ENTRIES))) await cache.delete(req);
}
// Cache keys are canonical (query/hash stripped): a cache-busted shell or
// media URL must hit the precached/runtime copy offline instead of missing
// on an exact-URL match while also being refused runtime-put as "pinned".
const canonical = url => { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; };
const isPinned = url => [...PRECACHE, ...PRECACHE_OPTIONAL]
  .some(path => url.pathname === SCOPE_PATH + path.slice(2)); // §91 exact scope path, not suffix
// Media elements range-request recorded music; a 206 must never be cached
// and a cached full 200 must be sliced into a proper 206 (Safari seeking).
async function rangeResponse(cached, rangeHeader) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader || '');
  if (!m || (!m[1] && !m[2]) || !cached || typeof cached.blob !== 'function') return null;
  const blob = await cached.blob(); // §94 blob slice, not a full-track arrayBuffer copy per range request
  const size = blob.size;
  let start = m[1] ? parseInt(m[1], 10) : Math.max(0, size - parseInt(m[2], 10));
  let end = m[1] && m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const headers = new Headers(cached.headers || {});
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(end - start + 1));
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}
const runtimeFetchInFlight = new Map(); // §88 one background full-file fetch per canonical URL
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // Never cache API/online responses or the health probe: a cached
  // /healthz would report a dead/stale server as healthy (and the
  // runtime cache would serve it offline as if it were live).
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') ||
      url.pathname.startsWith(SCOPE_PATH + 'api/') ||
      url.pathname === '/healthz' || url.pathname === SCOPE_PATH + 'healthz') return; // §91 anchored: /api/ scope keeps offline shell
  if (/elah-repair-probe/.test(url.href)) return; // §90 repair probe must reach network, never this cache
  if (e.request.mode === 'navigate') {
    // Shell navigation is cache-first: the update contract (no swap
    // until the player accepts the prompt) forbids network-first HTML,
    // which mixed a new index.html with this worker's old assets and
    // overwrote the content-hashed precache. Network only on cache
    // miss (first visit / non-shell page like credits.html), and the
    // network response is never written into the versioned cache.
    const shell = url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + 'index.html' ||
      url.pathname === SCOPE_PATH.replace(/\/$/, ''); // §91 subpath pages are not the shell
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(shell ? './index.html' : canonical(url), { ignoreSearch: true });
      if (hit) return hit;
      try { return await fetch(e.request); }
      catch (err) { return Response.error(); } // §68 never resolve respondWith to undefined
    })());
    return;
  }
  const pinned = isPinned(url);
  const key = canonical(url);
  const rangeHeader = e.request.headers && typeof e.request.headers.get === 'function'
    ? e.request.headers.get('range')
    : (e.request.headers && e.request.headers.has && e.request.headers.has('range') ? 'bytes=0-' : null);
  // §96 claim the in-flight slot synchronously: concurrent range
  // misses all pass the cache check before any background fetch exists,
  // so each downloaded its range in the foreground (+61% metered waste
  // reproduced). Later misses await this flight and slice from cache.
  let ownFlight = null;
  const flightEligible = rangeHeader && !pinned && /\/(audio|assets)\//.test(url.pathname) &&
    !(self.navigator && self.navigator.connection && (self.navigator.connection.saveData || /^(?:slow-)?2g$/.test(self.navigator.connection.effectiveType || '')));
  if (flightEligible && !runtimeFetchInFlight.has(key)) {
    let resolveFlight;
    const promise = new Promise(r => { resolveFlight = r; });
    ownFlight = { promise, resolve: resolveFlight };
    runtimeFetchInFlight.set(key, promise);
  }
  const finishFlight = () => { if (ownFlight) { if (runtimeFetchInFlight.get(key) === ownFlight.promise) runtimeFetchInFlight.delete(key); ownFlight.resolve(); ownFlight = null; } };
  e.respondWith((async () => {
    // Match only this worker's cache: a waiting update's precache (or
    // another app's cache on a shared origin) must never mix assets
    // into the running build.
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key, { ignoreSearch: true });
    if (rangeHeader) {
      if (cached) {
        finishFlight();
        const sliced = await rangeResponse(cached.clone ? cached.clone() : cached, rangeHeader);
        if (sliced) return sliced;
        return cached;
      }
      // §96 a background full-file fetch for this track is already in
      // flight: await it and slice from cache instead of downloading
      // the same bytes again in the foreground (+61% metered waste
      // reproduced with three sequential partial ranges).
      const inFlight = ownFlight ? null : runtimeFetchInFlight.get(key);
      if (inFlight) {
        // §98 a stalled background download must not stall playback:
        // wait briefly, then serve the foreground range directly.
        try { await Promise.race([inFlight, new Promise(r => setTimeout(r, 4000))]); } catch (err) {}
        const filled = await cache.match(key, { ignoreSearch: true });
        if (filled) {
          const sliced = await rangeResponse(filled.clone ? filled.clone() : filled, rangeHeader);
          if (sliced) return sliced;
          return filled;
        }
      }
      // Range miss: serve the network range now. §90 a bytes=0- 206
      // already carries the whole track: cache that body as 200 instead
      // of downloading it again in the background (metered data). Only a
      // genuinely partial range still needs the shared background fetch.
      let fg;
      try { fg = await fetch(e.request); } catch (err) { finishFlight(); throw err; }
      if (!pinned && /\/(audio|assets)\//.test(url.pathname) && typeof e.waitUntil === 'function') {
        const cr = fg.headers && fg.headers.get ? fg.headers.get('content-range') : null;
        const m = cr && /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr.trim());
        if (fg.status === 200 || (m && +m[1] === 0 && +m[2] === +m[3] - 1)) {
          const body = fg.clone ? fg.clone() : fg;
          e.waitUntil((async () => { try { const blob = await body.blob(); await cache.put(key, new Response(blob, { status: 200, headers: { 'Content-Type': (fg.headers.get && fg.headers.get('content-type')) || 'application/octet-stream' } })); await trimRuntimeCache(cache); } catch (err) {} finally { finishFlight(); } })());
        } else if (!(self.navigator && self.navigator.connection && (self.navigator.connection.saveData || /^(?:slow-)?2g$/.test(self.navigator.connection.effectiveType || '')))) { // §94 no background full-track download on Save-Data/2g
          const bg = fetch(key).then(async res => {
            if (res && res.status === 200) { await cache.put(key, res.clone()); await trimRuntimeCache(cache); }
          }).catch(() => {}).finally(() => finishFlight());
          e.waitUntil(bg); // §88/§96 concurrent range misses share one full download; waiters slice from cache
        }
      } else finishFlight();
      return fg;
    }
    // Pinned precache hit: serve cache only. Fetching anyway wasted
    // metered data on every load (hero GLB/game.js/three) and the
    // response was deliberately discarded (§49).
    if (cached) return cached; // §88 versioned cache is content-keyed: revalidating a hit only burns metered data and the response was discarded
    const runtimeCacheable = !pinned && /\/(audio|assets)\//.test(url.pathname) && !/\.(?:js|html|json)$/i.test(url.pathname); // pinned miss stays network-only: never mix next-deploy shell into this cache
    const net = fetch(e.request).then(async res => {
      // Runtime-cache media/assets only: lazy JS (net.js) must never
      // mix a next-deploy module into this worker's versioned cache.
      if (runtimeCacheable && res.status === 200) {
        try { await cache.put(key, res.clone()); await trimRuntimeCache(cache); } catch (err) { /* quota */ }
      }
      return res;
    }).catch(() => cached || Response.error()); // §98 never resolve respondWith to null
    return cached || net;
  })());
});
