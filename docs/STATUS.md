# ELAH status

Last updated: 2026-12-22

## Current phase

Phase 0 complete. Phase 1 honest gates in place, including a real
browser harness. Phase 2 win gate: **all 12 levels have now been won
end-to-end in real Chromium/WebGL with zero console errors, zero
exceptions and zero failed requests** (fresh-save QA bot evidence, not
human evidence; see table below). Strict level locking is implemented
and browser-proven. The Phase 2 gate is still **not formally passed**:
human playthrough/balance, async-cancellation pass, later-level upgrade
panels decision, level-card art reuse and CI wiring remain (below).

Online/multiplayer/leaderboard remain **disabled by default** until
Phase 7/8. Feature freeze remains in force.

## Commits

- `4878739` Baseline: merged 12-level build as reviewed
- `4642c58` Phase 0-1: baseline decisions, disable unsafe online, honest project checks
- `56ae1d5` Phase 2 batch 1: visible covenant/relic, arena schema, stats, music map, feat unlocks
- `e66fe1e` Phase 2 batch 2: boss kill paths, Elijah trench, retry, hostile stone, passives
- `9683f58` Phase 2 batch 3: save/settings validation, controls, tokens, pause-aware timers
- `c39628e` Docs: Phase 2 status, evidence and remaining gate items
- `7174c44` Phase 2 playthrough gate: browser harness, menu scroll fix, runtime evidence
- `946dc67` Phase 2 win gate: QA bot stage play, cineClear action-lock fix, Jericho wall colliders
- `b6db70f` Phase 2 win gate: Goliath phase-2 catch once only; QA bot clears garrison first
- `40fc9fb` QA bot: Goliath mid-range forehead stone, centre-biased kite, spend Spirit pre-window
- `9a6e489` Phase 2 win gate: boss body cylinder no longer covers forehead
- `ba79fe2` QA harness: timestamp errors, dedupe error summary
- `a30f81e` Phase 2 win gate: phase-2 emissive only on standard materials
- `a0c0f84` Phase 2: wave-clear softlock fix, strict level locking, QA spoil sampling
- `300f784` QA bot: Samson finale pushes pillars instead of fighting every guard
- `473cc38` Phase 2 win gate: HOLD PUSH alone takes hold in Samson finale
- `078a504` Phase 2: level carousel first cards reachable; strict-locking browser evidence

## Test evidence (2026-12-22, after batch 3)

- `npm test` passes: parse checks, perf-budget heuristic, and
  **104 honest project checks**, 2 warnings:
  - level art shared between runs (1/7, 4/9, 6/11, 8/3/12, 5/10)
  - duplicate `manifest.json` + `manifest.webmanifest`
- Local HTTP smoke (server on 127.0.0.1, then stopped):
  - `GET /` → 200
  - `GET /js/game.js` → 200
  - `GET /api/leaderboard` → 503 (online disabled, as intended)
- Browser playthrough evidence (2026-12-22): see section below.
  Static checks alone do not prove gameplay, balance or frame rate.

## Browser playthrough evidence (2026-12-22)

Harness: `tests/browser_smoke.js` (`npm run test:browser`), driving
Chrome for Testing 161.0.8219.4 headless (SwiftShader WebGL, `?q=low&nomusic`)
via CDP, serving the repo on localhost. The VM's bundled
`/opt/meta-chromium/chrome` refuses direct launch ("Hatch WebGL domain
policy is required"), so Chrome for Testing was downloaded to
`~/.cache/elah-chrome/`; set `ELAH_CHROME` to its path. Menu/pause/retry
use real mouse clicks on verified-visible elements only. Level starts
use `?bot&l=<display>` (direct level flag + in-game autoplay bot) with
human-style Space cinematic-skip and visible card/covenant/relic/upgrade
clicks from the harness. The in-game bot also auto-dismisses story cards
(900 ms) and picks covenant/relic/upgrade options programmatically, so
this is bot evidence, not human evidence.

Artifacts: `~/workspace/games/elah-qa/2026-12-22/all-levels-35s/`
(report.json + menu/level-select/per-level/paused/lose/after-retry PNGs)
and `.../long-90s/` (display 1/2/7, 90 s each).

Results, all-levels run (35 s sampling per level after boot):
- Menu boots; PLAY and LEVELS visible; MULTIPLAYER and LEADERBOARD
  hidden; realism link present; level select shows 12 cards (visible click).
- **All 12 display levels reached `phase=play`** with enemies alive,
  player HP full, ~20 FPS under SwiftShader at 960x540 (software
  rendering; not a device FPS claim), boot-to-title 7.6–17.6 s.
  Display→run/world: 1→1 elah, 2→4 moab, 3→6 beth, 4→8 moreh,
  5→5 kishon, 6→2 lehi, 7→7 jericho, 8→3 dan, 9→10 carmel,
  10→9 den, 11→11 jerusalem, 12→12 belly.
- Pause/resume on level 1: visible pause button → paused screen →
  visible RESUME → resumed. Lose/retry: death set up via
  `__elah.hurt(99999)` QA hook, lose screen shown, visible RISE AGAIN
  click → back in play at 100 HP.
- **Zero console errors, zero exceptions, zero failed requests**
  across menu, all 12 levels, pause and lose/retry.
- Long 90 s runs: display 1 reached 3 kills (wave cleared to 0 enemies),
  display 2 reached 2 kills and took damage (91 HP), display 7 (Joshua)
  got **0 kills in 90 s** — bot arrows/melee repeatedly `blocked` by
  shield enemies, HP fell to ~112, still stage `march`. Balance/bot
  observation only; no boss rebalance made on this evidence.
- No level was won or naturally lost in these runs. Full win/lose/retry
  per level remains unproven.

Runtime blocker found and fixed: at short landscape viewports
(960x540, 1024x640) the main-menu LEVELS button was below the fold and
not hit-testable (menu did not scroll; PWA banner overlays the bottom).
Fixed with `#menu{overflow-y:auto}`, centred `.mbox` with bottom
padding, compact short-height menu sizing, plus a regression check in
`tests/check_project.js`. Verified: harness at 960x540 now clicks
LEVELS visibly and shows 12 level cards, zero console errors.

How to run:
`ELAH_CHROME=/path/to/chrome npm run test:browser`
(`ELAH_LEVELS=1,7 ELAH_SECONDS=90 ELAH_OUT=/tmp/elah-qa` to customise).

## Phase 2 win-gate evidence (2026-12-22)

Method: `tests/browser_smoke.js`, Chrome for Testing headless
(SwiftShader WebGL, `?q=low&nomusic&bot&l=<display>`, 320x180 at 0.5
scale for speed), fresh save (no seeded upgrades), one level at a time.
This is **bot/QA evidence, not human evidence**: the in-game bot plays,
auto-dismisses story cards and picks covenant/relic/upgrade options;
the harness clicks only visible UI for menu/cards. It proves each
level's stages, kill paths and win flow can complete without console
errors; it does not prove human difficulty/balance or device FPS.
Artifacts: `~/workspace/games/elah-qa/2026-12-22/win-*/report.json`
(+ `level-<display>.png`; later runs also `run.log`).

All 12 display levels **won, console errors 0, exceptions 0, failed
requests 0**:

| Display | Level (run) | Kills | Final stage | Final HP | Artifact |
|---|---|---|---|---|---|
| 1 | David (1) | 18 | adullam | 148 | win-david-clean |
| 2 | Benaiah (4) | 17 | end | 192 | win-benaiah-fresh |
| 3 | Mighty Men (6) | 65 | well | 310 | win-mighty-fixed |
| 4 | Gideon (8) | 9 | raid | 93 | win-gideon-fresh |
| 5 | Deborah (5) | 28 | end | 260 | win-deborah-fresh |
| 6 | Samson (2) | 24 | finale | 270 | win-samson-fresh3 |
| 7 | Joshua (7) | 9 | breach | 135 | win-joshua-fresh2 |
| 8 | Abram (3) | 27 | end | 260 | win-abram-fresh |
| 9 | Elijah (10) | 5 | storm | 94 | win-elijah-fresh |
| 10 | Daniel (9) | 0 | angel | 60 | win-daniel-fresh |
| 11 | Hezekiah (11) | 13 | midnight | 150 | win-hezekiah-fresh |
| 12 | Jonah (12) | 9 | sanctuary | 120 | win-jonah-fresh |

Notes: Daniel is a survival level (0 kills is correct); the bot ended
stuck at corner `[-13.5,3.96,13.5]` for the second half — terrain/
collision fairness there still to check (Phase 3). Joshua fresh-save
win used the angel rescue; King of Jericho 1450 HP + garrison remains
the main human-balance question. David won twice earlier with 825/868
renderer exceptions (phase-2 emissive on basic materials); after
`a30f81e` the clean rerun above has zero exceptions.

Strict locking runtime evidence (`menu-strict-locking/`, visible clicks,
fresh save): menu boots, PLAY/LEVELS visible, MULTIPLAYER/LEADERBOARD
hidden, 12 level cards; clicking locked Level 2 shows
"LEVEL 2 · LOCKED / Level 2 unlocks when you finish David (Level 1)."
with only BACK, level stays 1; `?l=7` without `?bot` also stays on
level 1. Zero console errors/exceptions/failed requests.

### Win-gate blockers found and fixed

- `cineClear()` did not clear `G.cine`, so Joshua breach (and similar
  sequences) left the player unable to attack (`946dc67`).
- Jericho inner-wall colliders were two radius-16 circles covering the
  breach spawns; segmented (`946dc67`).
- Goliath phase-2 stone catch re-armed forever, making him unkillable
  (body damage floors at 30 HP); catch is once only (`b6db70f`).
- Boss body cylinder (top +3.8) covered Goliath's forehead, intercepting
  forehead stones as chip damage; body now ends below the head and the
  head sphere is larger (`9a6e489`).
- Goliath phase-2 emissive was set on MeshBasicMaterials, throwing in
  the renderer every frame; standard materials only (`a30f81e`).
- Mighty Men wave-clear softlock: corpse cleanup could empty
  `G.enemies` while spoils aged, and `waveCleared()` required
  `enemies.length > 0`, so wave 2 never cleared (28 kills, 0 enemies,
  spoils collected, idle forever). Now keyed on `G.waveSpawned`
  (`a0c0f84`).
- Samson finale: HOLD PUSH (R / touch) alone never entered push state —
  `startPush()` was only reachable via a sling press while holding
  push, so the advertised control did nothing. Holding push at the
  pillars now takes hold (`473cc38`).
- Level carousel centred its overflowing cards, clipping levels 1–3 off
  the left edge where scrolling could not reach them at 1280px;
  carousel is left-aligned (`078a504`).
- Strict locking (delight, 2026-12-22): no PLAY PREVIEW; locked card
  explains + BACK only; `isOpen` requires previous level done;
  `?l=`/`?dev=` jumps gated behind QA `?bot` (`a0c0f84`). See
  `docs/DECISIONS.md`.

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

1. **Human playthrough/balance (blocking for gate sign-off):** all 12
   levels are bot-won fresh with zero console errors (above), but no
   human has played them end-to-end. Boss balance (King of Jericho
   1450, Zebah/Zalmunna 980 each, Rabshakeh 1500), Joshua march/breach
   difficulty without campaign upgrades, and Daniel corner position
   need human evidence. Natural lose/retry per level and next/menu
   flow after a win are only partly proven (level 1 pause/lose/retry).
2. **Async cancellation / direct timers:** `sleep()`/`until()` are
   pause-aware, but many direct `setTimeout` callbacks (boss-kill
   transitions, toasts, cinematic beats, upgrade bot) still advance
   while paused and level flows have no run-ID cancellation token.
   Restart/menu still rely on page reload in places. Needs a careful
   pass with playthrough evidence; not safely fixable by blind replace.
3. **Upgrade panels for later levels** (roadmap Phase 2 item 12):
   runs 7–12 flows do not present `upgradePanel()`; spoils purpose
   there is undecided (delight decision).
4. **Level-card art reuse** (warning): 12 cards, 6 unique images.
   Needs unique art or an explicit decision to accept reuse.
5. Browser smoke harness exists (`tests/browser_smoke.js`, visible
   clicks, console-error failure, strict-locking check). CI wiring
   remains (needs a Chrome binary in CI; set `ELAH_CHROME`).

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
- [ ] Phase 2 — 12-level campaign completable (all 12 bot-won fresh, zero console errors; human balance + items above remain)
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

Human playtest (delight or tester) through the campaign in strict-locking
order, starting David → Benaiah → Mighty Men, recording difficulty,
deaths and any softlock; then decide later-level upgrade panels and
level-card art, and do the async-cancellation pass. Do not start
Phase 3 systems work until Phase 2 gate is signed off or delight
explicitly reorders.
