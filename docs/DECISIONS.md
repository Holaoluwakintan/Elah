# ELAH decision log

## 2026-12-22 — Roadmap approved, Phase 0 started

Delight approved going ahead with the Phase 0–10 roadmap to 10/10.

Locked working decisions (change only by explicit decision recorded here):

1. **Single-player excellence first, online second.** Multiplayer and public leaderboard are off by default in the client (`js/features.js`) and server (`ELAH_ONLINE=1` required for local development only) until Phase 7 security and Phase 8 multiplayer gates pass.
2. **Realism is an optional preview** until Phase 6 decides integration vs preview vs removal. It must not be marketed as a main mode yet.
3. **Feature freeze** until the 12-level campaign is completable (Phase 2 gate). No new heroes/modes/systems before then.
4. **Original baseline preserved.** The uploaded zip `ELAH_MERGED_12_LEVELS_0_4kxx.zip` (SHA-256 `2d7e4845e89c003838f890439c3a54c6c3c7eb2ba72995c9f21eb527f0dd647e`) is the untouched baseline. Working repo baseline commit: `4878739`.
5. **No hardcoded secrets.** The former fallback leaderboard secret is treated as compromised, removed from code, and must be rotated anywhere it was ever used. Server reads `ELAH_HMAC_SECRET` from environment and fails closed without it.
6. **Tests must be honest.** Bots may only click visible UI. A phase is done only with test/playthrough evidence.

Still to decide with delight during the relevant phases:

- Minimum target phone class and FPS/load budgets (Phase 5; provisional targets in `docs/STATUS.md`).
- Web/PWA first vs Android first vs together (Phase 9).
- Production server/database hosting and account ownership (Phase 7).
- Realism final status (Phase 6).

## 2026-12-22 — Strict level locking

Delight decided: **finish a level to open the next, no PLAY PREVIEW.**

Implemented in `a0c0f84`:

- A locked level card only explains the requirement ("Level N unlocks
  when you finish …") with a BACK button; it cannot start the level.
- `isOpen(run)` is true only for the first level or when the previous
  level in `LEVEL_ORDER` is in `SAVE.done`. `SAVE.open` remains in the
  save shape for compatibility but no longer grants access, and the
  legacy migration that opened Abram/Samson early was removed.
- `switchLevel()` refuses locked levels for players (defence in depth
  for every entry path).
- QA direct access is preserved only behind the explicit `?bot` flag:
  `?bot&l=<display>` level jumps and `?bot&dev=…` stage shortcuts are
  dev/QA tools, not player-facing. Without `?bot`, `?l=`/`?dev=` are
  ignored.
- Regression checks in `tests/check_project.js` cover all of the above.

## 2026-12-22 — Implementation conventions (58303da)

Not new design decisions; locked so future work does not regress them:

- Story/flow timers use flow-scoped pause-aware `sleep()`/`until()`/`after()`; direct `setTimeout` is only for cosmetic/audio/UI wiring (budget-checked at ≤15).
- Advertised combat/covenant/relic/upgrade effects must be wired or the claim trimmed in the same change.
- Daniel's den is radially clamped; square clamps must not be reintroduced for circular arenas.

Pending delight decisions (not decided): upgrade-panel insertion points runs 7–12, covenant/relic availability by level, level-card art/music reuse, story-mechanic identity items, human balance targets. See `docs/STATUS.md`.

## Phase 6 recommendation (pending delight approval, 2026-12-22)

Kit recommends keeping realism as a **web-only optional preview**
for v1 (lazy gate, genuinely low tier, excluded from the mobile
bundle), not integrating it into the campaign and not deleting it
yet. Evidence and options: `docs/PHASE6-REALISM-DECISION.md`. This
is a recommendation, not a locked decision, until delight approves.

## Phase 7 security foundation (2026-12-22, pending public-launch decisions)

Implemented locally, online still disabled by default: single router
with allowlisted static files, security headers, exact-origin CORS,
HttpOnly guest-session cookies, signed single-use run tokens bound to
session+level with plausibility checks, atomic leaderboard storage
outside the web root (`ELAH_DATA_DIR`), rate/size limits, and an
allowlisted/validated WebSocket protocol with no generic relay.
Evidence and threat model: `docs/PHASE7-SECURITY.md`.

Not decided (delight): production hosting/database and account
ownership, guest vs real accounts for ranked play, privacy/moderation
policy, and whether/when leaderboard or multiplayer go public. Until
Phase 8 fairness passes and those are decided, `ELAH_ONLINE=1` +
`?online=1` remain local-development only, never a launch switch.


## Phase 8 fairness (2026-12-22, pending public-launch decisions)

Implemented locally, online still disabled by default: sequenced
client intents only, server-authoritative damage/cooldown/range/
facing/movement, server co-op simulation and outcomes, honest co-op
scope (David/Elah only until other levels get server wave data),
reconnect/resume snapshots, explicit host migration, report/block
basics. Evidence and remaining limits: `docs/PHASE8-MULTIPLAYER.md`.

Not decided (delight): hosting/accounts/privacy/moderation as in
Phase 7, launch scope (co-op and/or PvP public vs invite-only vs
hidden, co-op expansion beyond David), and multiplayer balance feel.
`ELAH_ONLINE=1` + `?online=1` remain local-development only.

## Phase 9 release engineering (2026-12-22, pending launch decisions)

Implemented locally, nothing pushed/deployed/signed/submitted: working
PWA install prompt, explicit service-worker update prompt with versioned
cache and offline shell, allowlisted reproducible web/mobile bundles,
hardened Capacitor/Android release config, lifecycle/back handling.
Evidence and blockers: `docs/PHASE9-RELEASE.md`.

Not decided (delight): launch order (web/PWA vs Android vs together;
recommendation web/PWA first), final package id
(`com.blossom.elahwarrior` is permanent once published), Play Console
account and signing-keystore ownership, privacy policy/data-safety
declarations, store screenshots and launch icon approval.

## Phase 10 local evidence complete (2026-12-23, launch decisions pending)

Phase 10 stopped at an execution-risk security gate on 2026-12-22;
delight explicitly approved continuing and finishing Phase 10 on
2026-12-23. Local evidence is now complete: all 12 levels re-won
fresh-save by QA bot with zero console errors, two-client
multiplayer / smoke+transitions+accessibility / PWA offline /
realism Low / abuse+load / reproducible bundles all pass, and a
create/join silent-drop bug found by the rerun was fixed (`56407ca`).
Scorecard and evidence: `docs/STATUS.md` Phase 10 section.

Not decided (delight, `docs/DECISION-PACK.md`): A1–A5 gameplay/story,
realism B1–B3 including asset provenance, online C1–C5, release/store
D1–D5, device target E1, naming F1. Human beta and real-device
evidence remain required. Nothing pushed/deployed/submitted/signed;
online stays disabled/hidden, realism an optional web-only preview,
until delight decides. The launch gate is not met and 10/10 is not
claimed.
