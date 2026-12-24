# ELAH Phase 8 — multiplayer correctness and fairness

Status: implemented locally 2026-12-22. **Online remains disabled by
default and is not approved for public launch.** `ELAH_ONLINE=1` +
`?online=1` are local-development only. Delight's hosting, account,
privacy/moderation and launch-scope decisions (Phase 7 doc) still gate
going public, as does real-device/network playtesting.

## Audit findings this phase closed

- Clients claimed damage (`hit_enemy`/`hit_player` with `dmg`), HP and
  positions; the server relayed/bounded them but outcomes were
  client-decided. PvP had no server HP, death or victory at all.
- Host `sync_enemies` snapshots let one client rewrite enemy HP/positions
  for everyone, and its index mapping was wrong after filtering dead
  enemies (filtered list re-indexed), so snapshots hit the wrong actors.
- Co-op was advertised for all 12 campaign levels while the server only
  had level-1 waves (other levels silently spawned David waves), and the
  client also ran the local campaign flow, double-spawning enemies.
- Reconnect was fake: join-after-start was rejected, a reconnect got a
  new playerId, and there was no snapshot. Host migration changed
  `hostId` server-side but never told clients, so host sync just stopped.
- No sequence numbers (duplicate/replayed intents applied twice), no
  range/facing/cooldown checks, teleporting state was relayed, slow
  clients could buffer unboundedly, and peer interpolation was
  frame-rate dependent with a local auto-resurrect the server never agreed.

## What was built

### Server authority (`server/multiplayer.js` + `server.js`)
- Clients send **sequenced intents only** (`state`, `attack`,
  `shoot_projectile`, `spirit`, `hit_enemy`, `hit_boss`, `hit_player`).
  There is no `dmg` or `hp` field in the client protocol; strict schemas
  reject forged fields. Duplicate/old sequences are dropped.
- Damage, ranges and cooldowns come from server tables (`ATTACKS`);
  melee also requires facing. Melee/strong and stone/arrow share
  cooldowns so alternating cannot double DPS. PvP damage is scaled
  server-side; player HP/death/victory are server-decided
  (`player_damaged`/`player_died`/`pvp_victory`).
- Movement: arena bounds (Valley of Elah) plus a refillable movement
  budget (14 u/s, lag-burst cap) — teleports and 25 Hz slack-farming are
  rejected with a `correction` snap-back; peers never see the illegal
  position. Animation names are allowlisted; HP in state is gone.
- Co-op simulation: the server spawns waves/boss, ticks enemy/boss
  movement toward the nearest living connected player at 10 Hz, applies
  enemy attacks on cooldown, and owns wave-clear, boss death,
  `coop_victory`, total-wipe `coop_defeat`, death and timed respawn.
  Wave/boss spawns are generation-guarded (no double-spawn), timers are
  cancelled on finish/empty. Host snapshots (`sync_enemies`) were
  removed from the protocol entirely.
- **Honest co-op scope:** David / Valley of Elah only
  (`COOP_SUPPORTED_LEVELS = {1}`), enforced server-side and in the UI
  (level dropdown offers only David co-op; modal copy says so). Other
  levels need server wave data before they can be advertised.
- Room lifecycle: private-by-default with public opt-in in the UI,
  unpredictable codes, join-after-start rejected for strangers,
  single start, lobby changes only in lobby, previous-room cleanup,
  same-session duplicate-connection rejection.
- **Reconnect/resume:** disconnect holds the slot (HP, position,
  cooldowns, sequence) for a 60 s grace window; the same guest session
  `resume_room`s mid-match with the same playerId and a full
  authoritative snapshot (players, enemies, boss, wave, kills). Host
  migration is explicit (`host_changed`) to a connected player and is
  not stolen back on resume. Grace expiry removes the player and
  re-migrates/closes honestly.
- Anti-grief: per-type rate limits (Phase 7) plus repeated-chat
  rejection, reserved staff/system display names, `report_player`
  (validated, rate-limited, recorded in-room + server log, acked) and
  client-side `/block Name` + `/report Name` chat commands. Blocks are
  stored as pairwise HMAC keys delivered per-recipient in
  `peer_block_keys` (stable for the guest-session pair across rooms,
  different for every blocker; see MODERATION-ADMIN.md privacy bounds),
  and ambiguous/self name targets are refused. Slow clients: droppable
  snapshots are skipped past a 256 KB socket buffer; critical traffic
  closes the socket (slot survives for resume) instead of buffering
  unboundedly.

### Client (`js/net.js`, `js/game.js`)
- Sequenced intents with the sequence persisted per tab session;
  reconnect keeps room/playerId and resumes instead of rejoining.
- Local damage paths are suppressed in multiplayer (`damagePlayer`,
  `hurtEnemy`): server events drive HP, death, respawn, enemy/boss HP
  and victory/defeat. Ranged hits send a timed intent after projectile
  travel; spirit sends one intent and the server applies the area
  damage. Peer projectiles are visual only (0 local damage).
- Match start no longer runs the local campaign flow (no double spawn);
  server spawns, snapshot enemies/boss and player slots are applied
  directly. Enemy/boss actors are puppets interpolated to authoritative
  positions; remote players use frame-rate-independent smoothing with
  capped velocity extrapolation and snap only on large corrections.
  No local auto-resurrect.

## Evidence

- `tests/multiplayer.test.mjs` (in `npm test`; `npm run test:mp`) —
  8 tests: movement-budget teleport/slack-farming, attack
  range/facing/cooldown, enemy tick, co-op scope rejection + server
  waves + forged-damage/teleport/duplicate/rapid-attack rejection +
  server damage numbers, disconnect/resume snapshot/host migration,
  server kill/respawn/total-wipe defeat, PvP server damage/cooldown/
  duplicate/victory, report + reserved names.
- `tests/multiplayer_load.mjs` (`npm run test:mp-load`, local only,
  raised same-IP caps): 16 co-op rooms × 4 = 64 clients set up in
  ~0.66 s, 1,600 sequenced state intents burst, 32-client disconnect
  storm all resumed with playing snapshots in ~0.45 s, heap ~17.7 MB.
  Localhost numbers, not production capacity claims.
- Phase 8 regression checks in `tests/check_project.js` (no client
  dmg/hp claims, no host snapshots, server tables, honest co-op scope,
  resume/host migration, local-damage suppression).
- Browser: single-player smoke zero console errors with multiplayer
  hidden; two-context visible-click co-op (`npm run test:mp-browser`)
  both clients in play with 3 server enemies, guest HP 141 after
  server enemy damage, zero console errors/exceptions.

## Remaining fairness limits (honest)

- Server enemy simulation is simple steering, not the campaign AI: no
  navmesh, shield facing, boss phases/weak points or ally simulation.
  Ranged attacks are server-simulated projectiles with gravity,
  terrain-height actor centres, terrain/cover collision and
  sphere-entry ordering against the six visible Elah boulders, with
  exactly-one impact/rejected events reconciling client visuals.
  Remaining LOS limits: tents/walls outside the Elah arena are not
  server cover, and cover is the six boulders only (small scatter
  rocks do not block).
- Projectiles are gravity-stepped (shared client/server arc, substepped
  swept collision): enemy/boss spheres sit on the Elah terrain height
  (boss body + head), boulder cover tops are terrain-relative, and each
  subsegment resolves sphere-entry vs cover vs terrain vs remaining
  range in earliest-t order, truncated at range. Every accepted shot
  ends in exactly one `projectile_impact` (target/cover/terrain/range/
  expired/cancelled) carrying the projectile id + shooter seq; refused
  shots get a correlated `projectile_rejected`, so optimistic client
  visuals always reconcile. A fresh room slot baselines to the
  client's last-used seq; resume never re-baselines, so replayed
  intents stay duplicates.
- Client position is still client-reported within speed/arena sanity
  (no server physics/collision), so wall-clipping inside the arena is
  possible. Full server physics is a larger project.
- Guest sessions are continuity, not identity: ranked prestige,
  name uniqueness and ban enforcement need delight's account decision.
- Reports are recorded, not actioned automatically; public chat still
  needs moderation policy/tooling and store UGC compliance.
- No production hosting, staging, real-network latency or device
  evidence yet; co-op beyond David needs server wave/boss data per
  level (design + balance decisions for delight).

## Decisions still needed from delight

1. Hosting/database/account ownership and guest-vs-accounts (Phase 7).
2. Launch scope: co-op (David) and/or PvP public, invite-only, or
   still hidden; whether co-op expands level by level.
3. Privacy/moderation policy before any public chat/leaderboard.
4. Balance feel: server damage/cooldown/respawn numbers above are
   starting values for human playtesting, not tuned finals.
