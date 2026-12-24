# ELAH moderation/admin — local/dev only

Public online remains hidden and disabled by default. These tools prepare
for a future invite/public launch; they do not enable it.

## What is built

- Persistent player reports in `ELAH_DATA_DIR/moderation.json` (atomic
  writes, backup fallback, fail-closed on corruption). Reporter/target
  guest sessions are stored only as SHA-256 hashes.
- Name filter: reserved staff/system names and profanity/hate terms,
  including common separator and leetspeak variants.
- Chat filter using the same blocked-term check, plus repeat/rate limits.
- Server-enforced mute and block by warrior name and/or hashed guest
  session, with optional expiry minutes. Blocked warriors cannot create
  or join rooms or submit scores; muted warriors cannot chat.
- Client-local block and mute lists. In co-op quick chat:
  `/block Name`, `/unblock Name`, `/mute Name`, `/unmute Name`,
  `/report Name`.
- Leaderboard review: flag/unflag for investigation and hide/restore
  without deleting the underlying score record.

## HTTP admin API (loopback only)

Disabled unless both are set in the server environment:

```text
ELAH_MODERATION_ADMIN=1
ELAH_ADMIN_TOKEN=<at least 32 characters, environment only>
```

Even then, requests must come from loopback and carry
`X-ELAH-Admin: <token>`. Otherwise the routes return 404.

- `GET /api/admin/moderation`
- `POST /api/admin/moderation/action` with `X-ELAH-Client: 1`, same-origin
  `Origin`, and one action:
  `resolve_report`, `dismiss_report`, `mute`, `unmute`, `block`,
  `unblock`, `hide_score`, `restore_score`, `flag_score`, `unflag_score`.

Failed admin auth is rate-limited (10/min/IP; the endpoint still 404s for
the first attempts) and authorized use is capped at 120/min/IP. Every
successful mutation (API or CLI) appends a bounded audit entry
(action/actor/time/detail, cap 1000) returned as `audit` in the snapshot;
tokens are never stored.

Never put the admin token in the repo, chat, client code, or a URL.

## Local dev UI

With the same loopback/token environment **plus `ELAH_DEV_SOURCE=1`**
(dev pages are served only from the explicit dev-source tree, never from
the public bundle), open `moderation-dev.html` on the local server. It lists reports/actions/leaderboard scores and can resolve or
dismiss reports, mute/unmute/block/unblock a warrior, and hide/restore or
flag/unflag scores. The page and script are served only when
`ELAH_MODERATION_ADMIN=1`, excluded from public/mobile bundles, and the token
is kept only in tab session storage (never a URL). The HTTP admin API
itself does not need dev-source; only the dev UI page does.

## Local CLI

```bash
ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js list
ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js resolve <reportId> "reviewed"
ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js mute "Warrior Name" 1440 "chat abuse"
ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js block "Warrior Name" 0 "repeated griefing"
ELAH_MODERATION_ADMIN=1 node scripts/moderation_admin.js hide-score <scoreId> "implausible after review"
```

`ELAH_DATA_DIR` may select a non-default data directory. The CLI refuses
to run without the explicit opt-in.

## Before any public launch

Delight still must decide hosting/accounts/privacy/retention, who
moderates, appeal handling, age policy, language coverage for the filter,
report response times, and whether guest identity is sufficient. A human
moderation rota and published rules are required; tooling alone is not a
moderation policy.
