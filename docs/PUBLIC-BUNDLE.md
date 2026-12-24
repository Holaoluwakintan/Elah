# Public bundle serving contract

The shipped web artifact is `dist-web/`, built by `scripts/build_web.js`
from an allowlist with the QA gates stripped by `scripts/strip_qa.js`:
`?bot`, `?qaSpeed`, `?qaRender`, `?botMenu`, direct `?l=N` level jump,
`window.__elah`, `?online=1`, `?realism=1` and `?dev=1` are all inert.
Strict level locking and hidden public online therefore hold in the
artifact itself, not just by convention. Source keeps those gates for
local browser tests (`--dev-qa` builds retain them; local only).

## Who serves what

| Surface | Serves | Notes |
|---|---|---|
| `node server.js` | `dist-web/` | Verifies `build-manifest.json` (`qaStripped`, no realism/dev paths, bounded manifest) and every file's size/SHA-256 at startup, then serves only from the in-memory verified snapshot — post-start tamper/delete/symlink-swap/extra files cannot change responses; restart adopts a new build. Missing/unverified bundle → static 503 and `/healthz` 503. **Never falls back to source.** |
| `ELAH_DEV_SOURCE=1 node server.js` / `--dev-source` | repo source | Explicit local-dev opt-in; QA/online/realism/dev gates live. Dev pages (realism, dev-arena, character-compare, moderation-dev) additionally need their own flags (`ELAH_REALISM_DEV` / `ELAH_DEV_ARENA` / `ELAH_MODERATION_ADMIN`) and are never served in public mode. |
| `ELAH_STATIC_DIR=<dir>` | that bundle dir | Operator-explicit; same verification as `dist-web/`. |
| Dockerfile | `dist-web/` built in a build stage | Final image contains only the bundle + `server.js`/`server/`/`package.json`; source, realism and dev trees never enter it. `.dockerignore` admits only the builder scripts from `scripts/`. Bundle/server are root-owned read-only to the runtime user; only `/data` is writable. |
| Procfile | builds, then `node server.js` | Bundle built at boot so a source checkout cannot serve unstripped files. |
| Vercel / GitHub Pages | `dist-web/` | Build command + output directory pinned in `vercel.json` and `.github/workflows/deploy.yml`. |

## Service worker

Cache name `elah-<content-hash>-2.0.0` (`sw.js`): the hash is stamped
by the bundle builders from precached contents after QA stripping
(`scripts/sw_cache.js`), so no manual bump is needed whenever the
shipped bundle changes without a `package.json` version bump. v6 marks
the QA-stripped bundle becoming the only served artifact; v7 adds the
post-processing chain to the optional precache (install-then-offline
Medium/High) plus aria/credits shell tweaks. Bundle exclusions live in
one shared module, `scripts/bundle_exclusions.js`, used by both the web
and mobile builders, each of which full-tree scans its finished bundle
and asserts QA-strip absence at build time. Install
precaches with `cache: 'reload'` so a stale HTTP-cached (pre-strip)
`game.js` cannot be precached under the new cache name; the existing
update contract is unchanged (no install-time `skipWaiting`; the player
accepts the in-game update prompt, or all tabs close).

## Verification

- `node scripts/build_web.js && node scripts/build_web.js --check` —
  allowlist, hashes, QA-pattern absence; builders also `node --check`
  every stripped file (a multi-line `window.__elah` removal once left
  orphaned methods and the bundle did not parse — regression-tested in
  `tests/strip_qa.test.mjs`).
- `npm run test:public-bundle` — builds `dist-web/`, serves it via
  `server.js` in default public mode, loads
  `/?bot&l=36&qaSpeed=4&botMenu&online=1` in Chromium and asserts menu
  (no level jump), `window.__elah` undefined, multiplayer/leaderboard
  hidden, strict-locking card (LOCKED + BACK only), zero console
  errors/exceptions/failed requests.
- `node --test tests/server_security.test.mjs` — stripped-bundle serving,
  dev-source opt-in, fail-closed missing/unstripped/forged bundles.

Coordination note: visual/game-presentation work does not need to touch
any of this; if a new QA/dev gate is added to `js/game.js` or
`js/features.js`, extend `scripts/strip_qa.js` FORBIDDEN + transforms in
the same change, or the public smoke will (correctly) start failing.
