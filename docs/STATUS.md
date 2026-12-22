# ELAH status

Last updated: 2026-12-22

## Current phase

Phase 0 complete. Phase 1 honest gates in place and growing. Phase 2
(campaign completable) code blockers largely fixed in three batches;
the Phase 2 gate is **not yet passed** because a human/bot playthrough
of all 12 levels with console-error evidence has not been done, and a
few items below remain.

Online/multiplayer/leaderboard remain **disabled by default** until
Phase 7/8. Feature freeze remains in force.

## Commits

- `4878739` Baseline: merged 12-level build as reviewed
- `4642c58` Phase 0-1: baseline decisions, disable unsafe online, honest project checks
- `56ae1d5` Phase 2 batch 1: visible covenant/relic, arena schema, stats, music map, feat unlocks
- `e66fe1e` Phase 2 batch 2: boss kill paths, Elijah trench, retry, hostile stone, passives
- `9683f58` Phase 2 batch 3: save/settings validation, controls, tokens, pause-aware timers

## Test evidence (2026-12-22, after batch 3)

- `npm test` passes: parse checks, perf-budget heuristic, and
  **92 honest project checks**, 2 warnings:
  - level art shared between runs (1/7, 4/9, 6/11, 8/3/12, 5/10)
  - duplicate `manifest.json` + `manifest.webmanifest`
- Local HTTP smoke (server on 127.0.0.1, then stopped):
  - `GET /` → 200
  - `GET /js/game.js` → 200
  - `GET /api/leaderboard` → 503 (online disabled, as intended)
- No browser/WebGL playthrough evidence yet. Static checks do not prove
  gameplay, balance or frame rate.

## Phase 2 fixed

Batch 1 (`56ae1d5`):
- Covenant/relic screens no longer nested inside `#upgrade` (visible).
- Arena bounds unified to one schema.
- Missing STATS keys fixed (incl. Mighty Men `spiritGain`, Hezekiah allies).
- Music mapped for runs 7–12 (no 404s; intentional reuse).
- Every feat has an unlock path.

Batch 2 (`e66fe1e`):
- Joshua/Gideon/Hezekiah bosses: created in `stalk`, `updateBoss`
  handles `idle` → `stalk`, generic boss damage/kill path added
  (30 HP floor is now Goliath-only), `bossHeadHit` routes non-Goliath
  bosses through `hurtBoss`, `killBoss` no longer runs the Goliath
  cinematic for later bosses, boss summon adds only for runs 1/3.
- Zalmunna registered in `G.extraBosses`: included in `targets()`,
  updated in the frame loop, cleared by `resetRun`.
- Joshua and Gideon endings use `winGame()` (stats, unlock, feats)
  instead of manual save + `show('win')`.
- Elijah trench: exits when Spirit is spent (below the granted 100)
  or the guard is defeated; no longer waits on `spirit > 0` while
  spirit regenerates.
- Retry: `curWaves()` returns `[]` for runs 7–12 and the retry handler
  only runs waves for runs 1–6, so later levels restart their flow,
  never David waves.
- Goliath phase-2 throw: uses `st.m.position` (was crashing on
  `st.pos`), stone is `hostile` and hits player/allies in
  `updateStones`, never enemies; pool-busy retries instead of instant
  unfair damage.
- `tickPassives(dt)` runs in the gameplay update, independent of
  post-processing/quality.

Batch 3 (`9683f58`):
- `normalizeSave()` validates/coerces every save field; used on v2
  load, v1 migration and import. Malformed saves cannot crash
  `isOpen()`/`winGame()` or inject NaN. Functional test in
  `tests/check_project.js` runs it against malformed input.
- Settings validated/clamped (quality, volumes, booleans, touch layout).
- Reset clears both `elah-save-v2` and `elah-save-v1`.
- Controls: Q/E camera only, F parry, X execute, Tab lock-on;
  keyboard/gamepad camera rotation is delta-time based; game keys are
  ignored while typing in inputs/textareas/selects/contenteditable.
  README controls updated.
- Attacker tokens: central `releaseAttackToken()`, safety net in
  `updateEnemy` (non-attack state releases), poise/posture paths release.
- Fire Chariot relic damages through `hurtEnemy()` so kills, spoils,
  feats and token release happen.
- Level 1 skirmish spawner capped at 2 scouts per wave, waves 1–3 only.
- `sleep()`/`until()` are pause-aware (also held while tab hidden,
  except QA bot).

## Phase 2 remaining

1. **Playthrough gate (blocking):** all 12 levels start → play →
   pause/resume → lose/retry → win → next/menu by human-visible flow,
   with console-error capture. Boss HP/damage balance for the newly
   killable bosses (1450/980/980/1500 HP) is untested in play.
2. **Async cancellation / direct timers:** `sleep()`/`until()` are
   pause-aware, but many direct `setTimeout` callbacks (boss-kill
   transitions, toasts, cinematic beats, upgrade bot) still advance
   while paused and level flows have no run-ID cancellation token.
   Restart/menu still rely on page reload in places. Needs a careful
   pass with playthrough evidence; not safely fixable by blind replace.
3. **Upgrade panels for later levels** (roadmap Phase 2 item 12):
   runs 7–12 flows do not present `upgradePanel()`; spoils purpose
   there is undecided.
4. **Preview-unlock decision** (delight): strict locking vs
   “PLAY PREVIEW” unlocking the next level.
5. **Level-card art reuse** (warning): 12 cards, 6 unique images.
   Needs unique art or an explicit decision to accept reuse.
6. Browser smoke tests with visible clicks + console-error failure
   (Phase 1 remainder) and CI wiring.

## Later-phase known issues (not Phase 2)

- Parry/lock-on/execution wiring into `damagePlayer`/main loop,
  covenant/relic promised effects, accessibility gaps: Phase 3.
- `js/game.js` monolith refactor: Phase 4, gradual only.
- Performance/asset budgets and device testing: Phase 5.
- Realism preview load/GPU cost and integration decision: Phase 6.
- Server security rebuild; online stays off: Phase 7.
- Multiplayer correctness/fairness: Phase 8.
- PWA/Android release engineering, duplicate manifest: Phase 9.
- Beta/playtest/launch gate: Phase 10.

## Provisional targets (confirm in Phase 5)

- Target: low/mid Android phones common in Nigeria, plus iPhone Safari and desktop Chrome.
- Main game: menu interactive without long blank wait on 4G; 30 FPS minimum on low target in combat, 60 FPS on mid/high where possible.
- No known softlocks/crashes; no missing critical assets; no dead advertised systems.
- Online hidden until secure and fair.

## Phase checklist

- [x] Phase 0 — baseline, scope, hide unsafe online
- [ ] Phase 1 — honest test gates (core checks done; browser smoke + CI remain)
- [ ] Phase 2 — 12-level campaign completable (code blockers fixed; playthrough gate remains)
- [ ] Phase 3 — combat, story fidelity, accessibility, feel
- [ ] Phase 4 — gradual architecture refactor
- [ ] Phase 5 — main-game performance and assets
- [ ] Phase 6 — realism honest preview or integration
- [ ] Phase 7 — server and security rebuild
- [ ] Phase 8 — multiplayer correctness and fairness
- [ ] Phase 9 — PWA, Android and release engineering
- [ ] Phase 10 — beta, polish and launch gate

See `docs/ROADMAP.md` for gates and `docs/CODE-REVIEW-2026-12-22.md` for findings.

## Exact next step

Run the Phase 2 playthrough gate: serve the repo locally, play/bot
each of the 12 levels through win and lose/retry with console capture
(visible UI only), fix what that surfaces (especially boss balance),
then decide preview-unlock + later-level upgrade panels with delight.
