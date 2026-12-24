# Security/privacy audit refresh — 2026-12-23

Scope: default configuration. Guardrails verified holding: public online
hidden + fail-closed server-side (`ELAH_ONLINE=1` + ≥32-char secret +
healthy store, else API/WS 503), realism/dev/moderation excluded from
public web+mobile bundles, strict locking in normal play, beta
diagnostics genuinely local-only (copy/download, no network), no secrets
in tree, zero runtime npm dependencies. Server/moderation/multiplayer/
PWA/unit tests 40/40 at audit base `3405cdc`. `npm audit` registry was
unreachable in the audit environment — CVE status unverified.

## Fixed this round

1. **Static-host headers**: CSP/X-Frame-Options/nosniff/Referrer-Policy/
   Permissions-Policy/COOP/CORP mirrored into `vercel.json`; CSP `<meta>`
   (importmap SHA-256 hash, no `frame-ancestors` — meta cannot) added to
   `index.html`/`credits.html` for Pages/preview hosts.
2. **Loopback bind**: server binds `127.0.0.1` by default; `ELAH_HOST`
   opt-in (Dockerfile sets `0.0.0.0` inside the container). Dev flags no
   longer expose realism/dev/online to the LAN by accident.
3. **Docker image**: `.dockerignore` now excludes realism/dev/moderation
   trees and files; Dockerfile no longer copies realism HTML/CSS.
   Provenance-gated files cannot be pulled from the image.
4. **Save import**: v1→v2 migration (which derives `done` from
   `unlocked`) runs only for pre-v2 saves; `_v:2` imports go through
   `normalizeSave` alone, so a crafted `{"_v":2,"unlocked":37}` cannot
   manufacture strict-locking progress.
5. **Toast sinks**: gamepad ID and import/export error messages render
   via `toastText` (textContent), not innerHTML.

## Remaining / delight decisions

- QA/dev query gates ship in the public bundle (`?bot` strict-locking
  bypass, `?online=1` UI unhide — server still refuses, `?realism=1`
  dead link, `window.__elah` console hooks). Client-side only, no server
  trust granted, but beta integrity argues for build-time stripping in
  public builds. **Delight decision**: strip, localhost-restrict, or
  consciously accept as QA surface.
- Bundle allowlists are directory-level with duplicated denylists
  (build_web/build_mobile/server drift risk); shared exclusion module +
  extension allowlist + mobile final-scan parity recommended.
- Service worker precache misses statically-imported vendor addons
  (install-then-offline before second load can break boot); cache is
  version-keyed, not content-keyed.
- Moderation/admin: token in sessionStorage (loopback dev page), no
  admin rate-limit/audit log, report cap eviction, name-based mute/block
  limits of guest identity. Public online prerequisites unchanged:
  hosting, accounts vs guests, moderation staffing/appeals, published
  privacy policy, realism provenance.
- Reset clears save keys only (backup/quarantine/settings/MP lists
  remain — shared-device privacy note).
- Vendored three.js r160 has no update mechanism; Actions pinned by
  major tag, not SHA (permissions minimal).

## Addendum 2026-12-23 (static-surface parity batch)

- `index.html` (static hosting has no server headers): added
  `<meta name="referrer" content="no-referrer">` matching server.js,
  and CSP `frame-src 'none'` (no iframes exist).
  Note: `frame-ancestors`/HSTS cannot be set via meta — hosting-level
  headers remain the real fix where the host supports them.
- Beta triage redaction/robustness hardened (see
  `docs/BETA-FEEDBACK-TRIAGE.md` Tool section): secrets/invite codes
  stripped before any shared log, paste-bomb cap + bounded regexes.
- Guardrails re-verified by test: multiplayer/leaderboard entry
  points still `hidden`, strict locking and realism dev-only
  untouched (no `js/game.js` changes in this batch).

## Addendum 2026-12-24 (shared bundle exclusions + mobile scan parity)

- The duplicated build_web/build_mobile denylists are now one module,
  `scripts/bundle_exclusions.js` (realism/dev provenance gate, narrator
  script, server/secret/hidden final-scan rules; `.p12`,
  `google-services.json`, `local.properties`, `package-lock.json` added,
  secret-extension check case-insensitive, backslash paths normalised).
- Mobile (`www/`) now runs the same full-tree final scan as web —
  previously only 8 named files were checked — and both builders assert
  QA-strip absence at build time, not only in `build_web --check`.
  `--include-realism-dev` remains web-local; even it cannot ship the
  narrator script or secrets. Dockerfile/.dockerignore admit the new
  module (tested, so the image build cannot silently break).
- `credits.html` static parity: referrer meta + CSP `frame-src 'none'`.
- Remaining from the list above: extension allowlist (still
  directory-level + denylist), moderation admin rate-limit/audit log,
  reset leaving settings/MP lists, three.js/Actions pinning — all
  unchanged; public online still hidden/fail-closed, realism dev-only.

## Addendum 2026-12-24 (admin rate-limit/audit, 36-chapter leaderboard)

- Moderation admin: failed-auth rate limit (10/min/IP) + authorized-use
  bucket (120/min/IP); persistent bounded audit trail for every
  successful admin mutation via HTTP API and local CLI (snapshot
  `audit`, cap 1000, no tokens stored). Closes the "no admin
  rate-limit/audit log" remaining item above. Report-cap eviction and
  name-based mute/block guest-identity limits remain as noted.
- Leaderboard/run-token level range extended 12 → 36 to match the
  campaign, with per-chapter plausibility ceilings; room (co-op/PvP)
  levels unchanged. Public online remains hidden/fail-closed.

## Addendum 2026-12-24 (store/moderation integrity batch)

- Report-cap eviction (the remaining item above) closed: the 1000-report
  cap evicts resolved/dismissed reports before open ones, and one open
  report per reporter→target→reason dedupes, so a single guest flooding
  reports cannot push other players' open reports out of the queue.
  Action-history trimming likewise drops expired sanctions and inert
  unmute/unblock records before anything that enforces or cancels an
  active mute/block. Score flags are capped (1000, oldest first).
- Leaderboard retention is per chapter (top 100 × 36) instead of one
  global top-500, which would have evicted low-kill chapters (Stephen)
  entirely. Duplicate score ids are idempotent; persist failures roll
  in-memory state back to exactly what disk holds (scores and nonces).
- Both JSON stores bound file size on load (8 MiB, backup fallback,
  fail-closed), validate/bound records on load, clamp snapshot/list
  limits (`slice(-0)` previously dumped the whole moderation store),
  fsync the directory and keep `.bak` at 0600.
- Anti-spoofing: zero-width/bidi-control characters are stripped from
  chat, moderation notes and report/action fields; duplicate cookies
  are first-wins so a planted second session cookie cannot override
  the real one; rate-limiter misconfiguration (NaN window/limit) can
  no longer wedge or disable a bucket, and expired buckets prune
  periodically.
- Imported-save integrity: `done` keys are filtered before the 64-key
  cap (junk keys could evict real chapter progress), group rows dedupe
  by name keeping best score/wave before the 50-row cap, daily-best
  keys must be calendar-shaped dates, junk analytics types drop.
- Public online remains hidden/fail-closed; realism dev-only; strict
  locking untouched. Remaining: guest-identity limits of name-based
  mute/block, three.js/Actions pinning, reset leaving settings/MP lists.
