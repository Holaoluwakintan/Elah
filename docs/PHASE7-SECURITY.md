# ELAH Phase 7 — server/security foundation

Status: implemented locally 2026-12-22. **Online remains disabled by
default and is not approved for public launch.** `ELAH_ONLINE=1` is a
local-development opt-in only. Phase 8 (multiplayer correctness and
fairness) plus delight's hosting, account and moderation decisions
still gate going public.

## Threat model (what this phase defends against)

- Reading server source, docs, scripts, scores or secrets over HTTP,
  including `../` and encoded traversal and symlink escapes.
- Crashing or hanging the server with oversized bodies/frames, slow
  bodies, message spam, connection/room floods, or malformed input.
- Forging, replaying or transferring leaderboard submissions; submitting
  implausible kills/times; impersonating another guest session's run.
- Stored/reflected XSS through display names, chat, room lists, lobby
  rosters, HUD and leaderboard entries.
- Cross-site request forgery against the cookie session, and
  cross-origin WebSocket hijacking.
- Forged multiplayer events (victory/defeat/spawns/deaths) and
  out-of-range damage/state values relayed to other players.
- Losing or silently resetting leaderboard history on a crash or a
  corrupt file.

Out of scope for Phase 7 (Phase 8 / delight decisions): whether
multiplayer outcomes are *fair* (server-authoritative simulation,
position/cooldown/range validation, reconnect snapshots), real
accounts vs guest identity, hosting/database choice, privacy policy,
chat moderation/block/report tooling, and public launch.

## What was built

### One router, allowlisted static files (`server.js`)
- A single HTTP handler routes `/healthz`, `/api/*`, `OPTIONS` and
  static files. The old double-listener crash class is gone.
- Static serving is an allowlist: named root files (`index.html`,
  `realism.html`, `credits.html`, CSS, `sw.js`, manifest, icon, og
  image) plus `js/`, `assets/`, `audio/`, `vendor/`. Everything else —
  `server.js`, `server/`, `docs/`, `scripts/`, `tests/`, `android/`,
  `package.json`, dotfiles, data files — returns 404. Paths are
  decoded, dot-segments/backslashes/NUL rejected, and the real path
  (symlinks resolved) must stay inside the allowlist.
- gzip, ETag/304, cache headers and single-Range support from Phase 5
  are preserved. Static methods are GET/HEAD only.

### Headers, CORS, origin policy
- Every response carries CSP (`default-src 'self'`, `object-src
  'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, …),
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`,
  COOP/CORP `same-origin`, and HSTS on HTTPS. CSP still allows
  `'unsafe-inline'` script/style because the HTML pages have inline
  boot/importmap code; removing that is Phase 9 work.
- No wildcard CORS. Cross-origin API access is only for origins in
  `ELAH_ALLOWED_ORIGINS` (comma-separated, exact match); same-origin
  is always allowed. Allowed origins are echoed with credentials.
- State-changing API calls require an allowed `Origin` **and** the
  `X-ELAH-Client: 1` header (CSRF defence in depth with
  `SameSite=Lax`). WebSocket upgrades require an allowed origin.

### Guest sessions and run tokens (`server/security.js`)
- `POST /api/session` issues a signed guest-session cookie:
  `HttpOnly`, `SameSite=Lax`, `Path=/`, 30 days, `Secure` on HTTPS.
  No token is exposed to JavaScript. This is continuity, not identity:
  a guest can still choose any display name. Whether ranked play needs
  real accounts is delight's Phase 7/8 decision.
- `POST /api/runs` (session required) issues a signed run token bound
  to the guest session and level, with a random nonce and 2-hour
  expiry. The client requests one at level start (`requestRunToken()`)
  and submits it on win; no token, no submission.
- `POST /api/score` validates strictly (exact fields, name/hero/level/
  kills/time types and ranges), verifies the signature in constant
  time, checks session+level binding and expiry, applies plausibility
  rules (per-level kill ceiling and minimum time, server-observed run
  age, claimed time vs run age, kill rate), then consumes the nonce
  exactly once — replays get 409.
- Secrets come only from `ELAH_HMAC_SECRET` (≥32 chars). Missing or
  short secret = API/WebSocket fail closed with 503 while static
  single-player keeps working. The old compromised fallback secret
  stays removed and must be rotated anywhere it was ever used.

### Storage (`server/store.js`)
- Leaderboard + consumed nonces live in `ELAH_DATA_DIR`
  (default `./.elah-data/`, gitignored, outside the static allowlist,
  never web-readable).
- Writes are atomic: temp file in the same directory, fsync, previous
  file kept as `.bak`, rename, directory fsync. A corrupt main file
  falls back to the backup; both corrupt = store fails closed (503)
  instead of silently resetting history.
- The store surface (`listScores` / `addScore` / `consumeNonce`) is
  the swap point for SQLite/Postgres once hosting is chosen. No new
  dependencies were added.

### Rate/size limits and error handling
- JSON bodies capped at 8 KB (declared and actual), content-type
  enforced, 10 s body timeout. Per-IP fixed-window limits on the API
  overall and per route (session/runs/score/leaderboard), with
  `Retry-After` on 429. `ELAH_TRUST_PROXY=1` is required before
  `X-Forwarded-For` is believed.
- Errors are generic JSON; stack traces and internals are never sent.
  Unknown API routes 404, wrong methods 405.
- Server timeouts (`headersTimeout`, `requestTimeout`,
  `keepAliveTimeout`, `maxRequestsPerSocket`) and graceful
  SIGTERM/SIGINT shutdown. `GET /healthz` reports `{ok, online}` only.

### WebSocket (`/ws`)
- Upgrade requires online enabled + secret + allowed origin + guest
  session cookie + version 13 + a well-formed key; per-IP and global
  connection caps and connect rate limit.
- Frame layer enforces RFC 6455 basics: client frames must be masked,
  no RSV/extensions, text only, fragmentation reassembled with a
  16 KB message cap (oversized declared lengths rejected before
  buffering), control frames ≤125 bytes and unfragmented, strict
  UTF-8, ping/pong, close handshake, heartbeat + 90 s idle timeout.
- **No generic relay.** Every client message type is allowlisted with
  a strict schema (exact fields, enums, numeric ranges, vector/dir
  checks) and per-type rate limits; unknown or server-only types
  (`coop_victory`, `server_wave_spawn`, …) are rejected and count as
  strikes toward disconnect. Chat names are stamped from the
  server-side player record. Damage is bounded (no negative/healing
  damage), hits require the right mode/state/room membership, lobby
  changes only in lobby, host-only start/mode/level/sync, single
  start, join-after-start rejected, `leave_room` implemented,
  previous-room cleanup on create/join, unpredictable 8-character
  room codes, private rooms by default (public listing is opt-in),
  room cap.
- Client XSS sinks fixed: chat, player-joined/fallen/spirit toasts,
  room list, lobby roster, multiplayer HUD and leaderboard now render
  user strings with `textContent`/DOM nodes. Server also rejects
  markup/control characters in display names at the boundary.

### Deployment hardening
- `Dockerfile`: Node 22 (matches `engines`), copies only runtime +
  server files, runs as the non-root `node` user, data in `/data`,
  healthcheck against `/healthz`. `.dockerignore` excludes git,
  Android, docs, scripts, tests, env/secret material and data.
- Note: Vercel/GitHub Pages static hosting still cannot run this
  server; online needs a Node host (delight's decision). The client
  stays hidden by default everywhere.

## Evidence

`tests/server_security.test.mjs` (wired into `npm test`, also
`npm run test:server`) — 7 abuse tests, all local/ephemeral:

1. Disabled online and missing/short secret fail closed (503) while
   health/static work.
2. Traversal/source/data/dotfile paths 404; security headers present;
   no wildcard CORS.
3. Honest score accepted once; too-soon, forged signature, other
   session's token, XSS name, implausible kills and bad hero rejected;
   replay 409; leaderboard exposes no session/internal IDs; CSRF
   origin/header guards enforced.
4. Oversized body 413, wrong content type 415, rate limit 429 with
   `Retry-After`.
5. WebSocket origin/session required; forged server-only events
   rejected and not relayed; chat name spoofing rejected/stamped;
   negative damage rejected; join-after-start rejected; leave works.
6. Unmasked and oversized frames close the socket.
7. Store atomic persist, backup fallback, corrupt-both fails closed.

Plus Phase 7 regression checks in `tests/check_project.js`
(single router, allowlist, no wildcard CORS, headers, HttpOnly
session, single-use nonces, no generic relay, client run-token
request, textContent rendering, session + `/ws` client).

## Decisions still needed from delight

1. **Hosting**: where the production Node server + data live, who owns
   the account, and whether the static site and API share an origin
   (recommended) or use `ELAH_ALLOWED_ORIGINS` for a split deployment.
2. **Identity**: guest sessions (current) vs real accounts for ranked
   leaderboard prestige; display-name uniqueness/impersonation policy.
3. **Privacy/moderation**: privacy policy, data retention/deletion,
   name/chat filtering, block/report/mute, and store UGC requirements
   before any public chat/leaderboard.
4. **Database**: keep the atomic JSON store for a single small
   instance, or move to SQLite/Postgres for multi-instance hosting.
5. **Launch scope**: leaderboard and/or multiplayer public, invite-only,
   or still hidden after Phase 8.

## Environment reference

| Variable | Meaning |
|---|---|
| `ELAH_ONLINE=1` | Local-dev opt-in for API/WebSocket. Anything else = off. |
| `ELAH_SINGLE_INSTANCE=1` | Required with online: operator asserts exactly one instance. Rooms are in-memory and stores whole-file JSON; a heartbeat lock on the data dir makes a second process fail online/admin closed. The HTTP API and WebSocket share the same `onlineReady` gate (assertion + lock + secret + healthy stores + verified bundle/dev-source), and stale-lock takeover verifies the moved lock is the observed stale one (restoring a rival's fresh lock) instead of stealing it. Not multi-instance support. |
| `ELAH_HMAC_SECRET` | Required when online; ≥32 chars; environment only. |
| `ELAH_DATA_DIR` | Leaderboard/nonce storage dir (default `./.elah-data`). |
| `ELAH_ALLOWED_ORIGINS` | Comma-separated exact origins allowed cross-origin. |
| `ELAH_TRUST_PROXY=1` | Trust `X-Forwarded-For`/`X-Forwarded-Proto` (only behind a known proxy). |
| `ELAH_DEV_SOURCE=1` | Local-dev only: serve the repo source tree (QA bot/`window.__elah`/`?online=1` gates live) instead of the stripped `dist-web/` bundle. `--dev-source` flag equivalent. Never set in production. |
| `ELAH_STATIC_DIR` | Operator-explicit public bundle directory (default `./dist-web`). Held to the same stripped-bundle manifest/hash verification; unverified = static 503 + `/healthz` 503, never a source fallback. |
| `PORT` | Listen port (default 8791). |
