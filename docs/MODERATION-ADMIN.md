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
- Client-local block and mute lists keyed by pairwise HMAC keys (below),
  not ephemeral playerIds. In co-op quick chat:
  `/block Name`, `/unblock Name`, `/mute Name`, `/unmute Name`,
  `/report Name`. Names are not unique: an ambiguous name (two warriors
  share it) or your own name is refused outright, never applied to the
  first match.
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

Mutation and audit commit atomically: a moderation action, its audit
entry and any idempotency record are written in one store persist, so a
crash or failed write cannot leave an applied-but-unaudited action (or
an audit entry for one that never applied). Hide/restore also touch the
leaderboard file, so they first write a durable pending intent in the
moderation store, then update the leaderboard, then complete the intent
(audit + idempotency) in one persist; a crash in either window is
reconciled roll-forward on the next server/CLI start under the instance
lock, and unreconciled intents fail online/admin mutations closed.
Not-found reports/scores persist nothing at all.

Actions accept an optional `idempotencyKey` (8–128 chars; CLI:
`ELAH_IDEMPOTENCY_KEY`). Retrying with the same key and the same action
replays the stored result (`idempotentReplay: true`) without re-applying
or re-auditing; the same key with a different action is a 409. Records
are keyed by the key's SHA-256, capped at 500 and expire after 7 days.
The dev UI reuses one key per action until it succeeds.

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
to run without the explicit opt-in. It also takes the same instance lock
as the server: while a server process owns the data directory the CLI
refuses (use the loopback HTTP admin API instead), so CLI writes cannot
race or diverge from the server's in-memory stores.

## Client block/mute keys: privacy bounds

On room join/resume the server sends each player `peer_block_keys`: for
every other warrior, a key `HMAC-SHA256(secret, recipientSession,
targetSession)`. The client stores blocked/muted keys (localStorage,
cap 200 each, oldest evicted) and hides chat whose sender's current key
is listed. Bounds, honestly:

- **Pairwise:** the same warrior has a different key for every blocker,
  so a stored key cannot be correlated across devices/users or reversed
  to a guest session id. Your own key is never delivered to you.
- **Stable only for the session pair:** the key survives rooms and
  reconnects while both guest sessions live (30-day cookie), so a block
  still applies when the same guest rejoins under a new playerId/name.
  A new guest session (cookie cleared/expired) or a rotated server
  secret produces a new key and the block no longer matches — this is
  guest continuity, not account identity or a ban.
- **Local effect only:** blocking hides that warrior's chat on this
  device. It does not stop them joining, playing or being seen, and the
  server does not learn who you blocked (keys are computed server-side
  but the lists never leave the device).
- **Migration:** pre-key lists stored ephemeral playerIds, which cannot
  be mapped to keys; they are pruned on upgrade and those warriors must
  be re-blocked.

## Before any public launch

Delight still must decide hosting/accounts/privacy/retention, who
moderates, appeal handling, age policy, language coverage for the filter,
report response times, and whether guest identity is sufficient. A human
moderation rota and published rules are required; tooling alone is not a
moderation policy.
