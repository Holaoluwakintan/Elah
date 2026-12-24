# ELAH status

Last updated: 2026-12-24 (see `docs/GROWTH-ROADMAP-PROGRESS.md` §39 and `docs/BETA-READINESS.md`: 36 chapters, P0-1…P0-5 closed in code, P0-6 freeze/version/link awaiting delight — `docs/P0-6-FREEZE-DECISION-PACK.md`; human/device beta still required)

## Growth build update (2026-12-23)

Delight approved sequential growth building. Implemented and locally
committed: Mighty Men Last Stand/Daily Trial/blessings/extraction/records/
share card; Valley visual and combat-feel slice; local group, weekly boss,
season and challenge systems; Book II chapters 13–24 playable under strict
locking. Public online remains hidden/disabled, realism remains optional
preview, and nothing has been merged to main, deployed publicly, signed or
submitted in this growth sequence. See `docs/GROWTH-ROADMAP-PROGRESS.md`
for evidence and honest limits (asset ceiling, reused Book II world/art/
music systems, human/device balance still required).

## Current phase

Phase 0 complete. Phase 1 honest gates in place, including a real
browser harness and a local CI workflow (run on GitHub for roadmap/phase-0-10; growth commits pushed to roadmap/phase-0-10 with CI green each round; remote main unchanged). Phase 2 win gate: **all 12 levels won end-to-end in
real Chromium/WebGL with zero console errors/exceptions/failed
requests** (fresh-save QA bot evidence, not human evidence). Strict
level locking implemented and browser-proven. Phase 2 remainder that
needs no human/design decision is now closed (flow-scoped pause-aware
timers, Daniel radial clamp, Joshua lose/retry/next/menu transition
evidence), and Phase 3 wiring has begun: parry/posture/execution/
lock-on and covenant/relic effects are wired or their claims trimmed,
plus accessibility basics, dialog/focus semantics, reduced 3D motion,
touch-layout mirroring and gamepad menu navigation. Phase 2 gate is still **not formally
passed**: human playthrough/balance, later-level upgrade-panel and
covenant/relic availability decisions, and level-card art reuse remain.

Phase 4 gradual refactor has begun (pure-module slices only, no
gameplay/balance/story change): save/settings, level navigation, math/
noise, text, input queue, flow timers and config/upgrade/wave tables
extracted to `js/core/*` + `js/data/*` with Node unit tests; one-off
patch scripts archived; service-worker precache now covers every
runtime module. See `docs/ARCHITECTURE.md` for the map and remaining
refactor debt. Phase 4 gate is partial: `game.js` (~10,087 lines) is
still the gameplay monolith.

Phase 5 main-game performance/assets is done for the safe,
no-design-decision slice (measured below): Low no longer downloads
post-processing, level art/SFX/narration manifest are lazy/deferred,
service-worker registration is deferred and its runtime cache bounded
and API-free, duplicate manifest removed, static server gzips and
serves ETag/cache/Range, world disposal frees material textures, and
perf budgets are measured thresholds in `scripts/check_perf_budget.js`.
Realism assets were not touched in Phase 5. No gameplay/balance/story/
art/music-uniqueness decision was made. Device FPS remains unproven.

Phase 6 realism honest preview is implemented and measured (below):
the preview is now a lazy, clearly-labelled optional standalone
showcase (not the campaign, no progress carry-over), Low is genuinely
low (DPR 0.75, resized textures, LOD models, no shadows/post/HDR),
and the mobile bundle excludes the whole preview consistently
(web-only). Nothing was deleted or integrated; delight's decision
(keep preview / integrate / remove, menu prominence) is pending —
see `docs/PHASE6-REALISM-DECISION.md`.

Phase 7 server/security foundation is implemented locally (below):
single router, allowlisted static files, security headers, exact-origin
CORS, HttpOnly guest sessions, signed single-use run tokens, atomic
storage outside the web root, rate/size limits, allowlisted WebSocket
protocol with no generic relay, and XSS-safe client rendering.
Online/multiplayer/leaderboard remain **disabled by default** and not
approved for public launch until delight decides
hosting/accounts/moderation/launch scope. Feature freeze remains in force.

Phase 8 multiplayer correctness/fairness is implemented locally (below):
sequenced client intents only (no client damage/HP claims), server
damage/cooldown/range/facing/movement-budget validation, server co-op
enemy/boss simulation with wave/victory/defeat/respawn authority,
honest co-op scope (David/Elah only), reconnect/resume snapshots with
host migration, report/block basics and slow-client protection.
Online stays disabled by default; see `docs/PHASE8-MULTIPLAYER.md`.

Phase 9 PWA/Android/release engineering is implemented locally (below):
working install prompt, explicit SW update prompt with versioned cache
and offline shell, allowlisted reproducible web/mobile bundles with hash
manifests, hardened Capacitor/Android config, lifecycle pause/audio and
Android-back handling, least-privilege CI. Nothing pushed/deployed/
signed/submitted; no APK built locally (no Java/Android SDK on this
machine). See `docs/PHASE9-RELEASE.md`.

Phase 10 local evidence is complete (2026-12-23, delight approved
continuing after the execution-risk security gate): fixed-code
fresh-save bot rerun won all 12 levels first attempt with zero
console errors/exceptions/failed requests; two-client multiplayer,
browser smoke/transitions/accessibility, PWA offline, realism Low,
server/multiplayer abuse+load, and reproducible-bundle evidence all
pass (below). A create/join silent-drop bug found by the two-client
rerun was fixed (`56407ca`). **The launch gate is not met**: no
human beta, no real-device evidence, and delight's design/launch
decisions in `docs/DECISION-PACK.md` remain. Phase 10 is therefore
locally complete but not a 10/10 launch claim.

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
- `846728b` Docs: Phase 2 win-gate evidence, strict locking decision, remaining gate items
- `58303da` Phase 2 remainder + Phase 3 wiring: flow-scoped timers, Daniel radial clamp, parry/execution/lock-on, covenant/relic truth, accessibility basics
- `92a00ab` Phase 3 audit fixes: settings honesty, horde/Adullam save safety, wave-start hooks, input expiry
- `47452f4` Phase 3: dialog focus, reduced 3D motion, touch mirroring, gamepad menus, honesty fixes
- `ad25402` Docs: Phase 3 independent accessibility/controls evidence
- `84cb2c2` Phase 4: extract pure core modules (save/settings, level nav, math, text, input, timers, config) with unit tests
- `7ae89b6` Phase 4: extract upgrade/wave data tables with run-mapping unit tests
- `1df4c05` Phase 4: archive one-off patch scripts, precache all runtime modules, architecture map
- `9f31992` Phase 5: browser perf instrumentation (network bytes, draw calls, renderer info)
- `a4ab670` Phase 5: lazy post/art/narration/SFX, deferred SW, single manifest, texture disposal
- `424711c` Phase 5: gzip, ETag/cache headers and Range for static server
- `fe8bd24` Phase 5: measured perf budgets and quality-tier browser runs
- `d49d1f5` Docs: Phase 5 performance evidence and remaining device-testing needs
- `f325c29` Phase 6: honest lazy realism preview, genuinely low tier, web-only mobile exclusion
- `9fe75e3` Docs: Phase 6 realism evidence, decision brief, status
- `a0b0139` Phase 7: secure server foundation (allowlist static, sessions, single-use run tokens, atomic store, WS allowlist)
- `78c83a8` Phase 7: client session/run-token wiring and XSS-safe user-content rendering
- `f49d19d` Docs: Phase 7 security evidence, threat model and pending hosting/account decisions
- `af62f08` Phase 8: server-authoritative multiplayer (intents, sim, resume, host migration)
- `c3c722a` Phase 8: client sequenced intents, server-event outcomes, honest coop scope
- `d293b96` Phase 8: fairness abuse tests, load measurement, regression checks
- `412887d` Phase 8: CSP blob connect for GLTF textures, two-client browser harness
- `1a51c9a` Docs: Phase 8 multiplayer fairness evidence, limits and decisions
- `e663cd0` Phase 9: working install prompt, SW update contract, offline shell, CSP without inline scripts
- `4fa302e` Phase 9: allowlisted reproducible bundles, Android hardening, least-privilege CI
- `3fce989` Docs: Phase 9 release evidence, blockers and launch decisions
- `90c77b2` Phase 10: launch-gate honesty fixes (deploy docs, credits, bundle exclusions, hidden online buttons, offline claim)
- `764aa6c` Phase 10: fix audit P0/P1 (Adullam interact/pause trap, save import/corruption safety, recorded-only narrator, honest feats/war-bonds)
- `c90b9be` Phase 10: honesty/CI hardening (boss badge, Jael scope, feat unlocks at choice, workflow guards)
- `7a8f5b0` Phase 10: restore duckMusic removed with synthetic voices (story-card softlock)
- `56407ca` Phase 10: lobby actions wait for socket (create/join silent-drop fix)

## Test evidence (2026-12-22, after Phase 4 refactor slices)

- `npm test` passes: parse checks (every `js/**` module), perf-budget
  heuristic, **10 Node unit tests** (`tests/unit_core.mjs`: save/settings
  normalisation, strict locking, noise/arena clamp, text/input helpers,
  flow timers, config and upgrade/wave tables), and
  **141 honest project checks**, 2 warnings:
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

## Phase 2 remainder + Phase 3 wiring evidence (2026-12-22, 58303da)

- Async cancellation: `sleep()`/`until()`/`after()` are pause-aware
  (held while paused or tab-hidden, QA bot excepted for hidden),
  flow-scoped via `G.flowId`/`bumpFlow()` at start/retry/next/menu/
  title/Adullam/endless/multiplayer transitions, and measure real
  elapsed time so a busy main thread cannot stretch story timers.
  High-risk direct `setTimeout` transitions (death, boss kills, win
  screen, wave toasts, bot panel clicks) converted to `after()`;
  15 cosmetic/audio/UI direct timers remain, budget-checked.
  Card/covenant/relic/upgrade panels capture flow id; stale panels
  cannot resolve an abandoned flow. `enterAdullam` no longer leaves
  the game paused with the old flow alive.
- Daniel corner: root cause was a square arena clamp inside a
  circular den — corner (±13.5,±13.5) is radius 19.1, outside the
  r14 floor/wall, on an invisible slope (y 3.96). Den now radially
  clamped (player r≤12.5, enemy r≤12.7), re-clamped after body-push,
  bot flee gained centre bias, `resetRun` resets wave/spirit/lock.
- Combat: parry now deflects real damage inside its window
  (Shield of Faith widens it and blocks 30% late), perfect parry
  posture-breaks non-bosses, execution kills through `killEnemy()`
  (kill count/spoils/token/hooks fire) and cannot target bosses,
  `updateCombatOverhaul` runs in the frame loop, lock-on target is
  preferred by `pickTarget`. Balance unproven by human play;
  perfect-parry poise damage can break ordinary enemies at once.
- Covenant/relic truth: Abraham flee state, Mantle of Elijah 85-cost
  spirit spend, Samson rage no-flinch, Jawbone shockwave stun,
  Samuel's Oil coin drops + honest description, Golden Ephod and
  Ten-Stringed Harp effects, spirit-upgrade gain scaling with false
  radius/duration claims trimmed. Covenant panel still only in
  David/endless/Adullam and relic panel after wave levels/endless;
  availability in runs 7–12 is a delight decision (below).
- Accessibility basics: zoom re-enabled, canvas labelled, prompt/toast
  live regions, settings labels + `aria-pressed`, focus-visible
  outline, subtitles-off hides toast/story/cinema text, reduced-motion
  CSS + shake default, truthful 12-level metadata/README, controls
  onboarding names parry/execute/lock-on. Full dialog/focus-trap and
  3D-motion reduction remain Phase 3 work.
- Browser evidence (`phase2-3-final/`, exit 0, console errors 0,
  exceptions 0, failed requests 0): menu + strict locking re-proven;
  Daniel sample in survival at radius ~3.5, y≈0 (inside den);
  level 1 pause/resume + lose/retry; Joshua transitions — pause
  during death held the lose screen, resume showed it, visible retry
  returned to play unpaused at 135 HP, QA-hook win → visible NEXT →
  Abram (run 3) started, pause → MAIN MENU returned to menu/title.
  Death/win setup used `__elah` QA hooks; every button clicked
  visibly. This proves transition wiring, not natural human win/lose.
- Audit follow-ups: Tab free for menu/dialog keyboard navigation
  outside play; gyro and vibration (incl. HX haptics/gamepad rumble)
  respect OFF; horde/Adullam load campaign save + UPG1 so their
  panels cannot wipe saved coins/upgrades; wave-start hooks fire
  every horde wave (Helmet/Brook reachable there); upgrade panel
  restores prior phase; covenant counters reset; save upgrade tracks
  clamped to panel caps; stale execute press expires; gamepad A
  confirm picks visible panel; Hezekiah bow draw speed scales.
  Remaining audit items: Goliath's Helmet finale hook fixed 2026-12-24 (see GROWTH §33); formerly unreachable in
  campaign (relic chosen after last wave), Adullam shrine covenant
  wiped on level start, covenant/relic not saved, Benaiah UPG4
  fallback names, shared upgrade tracks mostly MAX by run 7,
  dialog focus trap, Daniel/Jonah weapon identity, Moses advisor
  staging, sequence banner alignment — Phase 3/design decisions.
- CI: `.github/workflows/ci.yml` added locally (npm test + Chromium
  browser smoke for levels 1/7/10 with transitions, artifacts
  uploaded). Not yet run on GitHub — nothing pushed, per delight.

## Phase 3 independent accessibility/controls evidence (2026-12-22)

Implemented without delight design/story decisions (upgrade panels
runs 7-12, covenant/relic availability, art/music uniqueness and
story-mechanic identity deliberately untouched):

- Dialog semantics/focus: settings, card, live-ops, feats, upgrade,
  covenant, relic, horde-over, win, lose and paused are
  `role="dialog" aria-modal="true"` with labelled-by titles (card also
  described-by its text). `show()` moves focus into a dialog on open,
  Tab/Shift+Tab trap inside the top dialog, Escape closes
  settings/feats/live-ops and resumes from pause, and focus is
  restored on close.
- Reduced Motion setting (defaults from `prefers-reduced-motion`,
  persisted, body class mirrors the CSS media query): camera shake
  off, hit-stop quartered with no kick/chroma, frame hit-stop factor
  0.55 instead of 0.05, slow-mo factor floored at 0.78, flash
  sprites/screen flash/hurt flash/lightning flash reduced.
- Touch layouts: southpaw now mirrors HOLD PUSH (EXECUTE already
  mirrored); LARGE now sizes PUSH (116px) and EXECUTE (90px); stick
  home position clears the stale `right` offset when switching sides.
- Gamepad menu navigation: any visible screen or pause takes the
  controller (frame loop polls the pad while paused, previously
  impossible); D-pad/left stick move focus spatially with repeat,
  A confirms the focused control (or skips story), B goes back where
  a back action exists, Start pauses/resumes. Gameplay buttons do
  not leak through dialogs. Controls onboarding names this.
- Advertised-but-dead honesty: live-ops no longer claims a fake
  global/community counter or "CLAIMED & EQUIPPED" rewards; it shows
  personal war-bond progress earned on this device and "RANK
  REACHED" titles. Narrator/gyro/vibration toggles show N/A and
  disable with an explanatory note/title when the device/browser
  lacks speech synthesis, motion sensors or a vibration motor.

Browser evidence (`~/workspace/games/elah-qa/2026-12-22/phase3-a11y/`,
exit 0, console errors 0, exceptions 0, failed requests 0; visible
clicks, PUSH/EXECUTE force-shown for geometry and an injected fake
gamepad, labelled QA setup): settings dialog role/modal/labelled-by
verified, focus lands inside, Tab and Shift+Tab stay trapped,
Reduced Motion toggle sets aria-pressed + body class + saved setting,
southpaw PUSH/EXECUTE/attack centres all left of midline
(270/106/64 of 1280), LARGE PUSH 116px / EXECUTE 90px, fake-pad
D-pad-down moves focus inside settings, A on DONE closes to menu,
Escape closes settings to menu, strict locking re-proven, level 1
reached play, pause/resume and lose/retry still pass.

Still Phase 3 / delight: human combat balance, upgrade-panel
insertion points, covenant/relic availability, art/music reuse,
story-mechanic identity (see decisions below).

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

## Remaining human/design decisions

1. **Human playthrough/balance (blocking for Phase 2 sign-off):** no
   human has played all 12 end-to-end. Boss balance (King of Jericho
   1450, Zebah/Zalmunna 980 each, Rabshakeh 1500), Joshua march/breach
   without campaign upgrades (fresh bot win used angel rescue),
   Daniel survival fairness after radial clamp, and new parry/
   execution strength need human evidence.
2. **Upgrade panels runs 7–12:** tables UPG7–UPG12 exist, `setLevelUI`
   selects them, spoils drop and STATS reads the keys — intent is
   clear, insertion points are design. Recommendation: panel at a
   natural stage break (Joshua before breach, Gideon before raid,
   Elijah before sprint, Hezekiah before midnight, Jonah before
   sanctuary, Daniel before survival only). Not implemented until
   delight approves points/pacing; spoils meanwhile carry over to
   hub/campaign spending.
3. **Covenant/relic availability:** covenant only David/endless/
   Adullam, relic after wave levels/endless. Every level or as-is?
4. **Level-card art reuse** (warning): 12 cards, 6 unique images;
   music for runs 7–12 reuses earlier tracks. Unique art/scores or
   accept reuse?
5. **Story-mechanic identity (delight approval, not invented here):**
   Daniel attack systems in a dodge/survive level; Jericho king boss
   fight; Gideon twin kings; Jael milk posture-break; Samson spirit
   heave/rage; Elijah fighting Baal prophets; Hezekiah player-triggered
   Angelic Wrath + Rabshakeh boss; Jonah carnivorous fish/bone blade;
   covenant/relic verses attached to buffs and execution quotes.

## Later-phase known issues (not Phase 2)

- Phase 3 continued: human combat balance and story-mechanic decisions above.
- `js/game.js` monolith refactor: Phase 4 in progress, gradual only (see docs/ARCHITECTURE.md).
- Performance/asset budgets and device testing: Phase 5.
- Realism preview load/GPU cost and integration decision: Phase 6.
- Server security foundation done locally (Phase 7 below); online stays off until Phase 8 + hosting/account/moderation decisions.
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
- [x] Phase 1 — honest test gates (browser harness + local CI workflow; CI unrun until push)
- [ ] Phase 2 — 12-level campaign completable (all 12 bot-won fresh; async/Daniel/transitions closed; human balance + panel/art decisions remain)
- [ ] Phase 3 — combat, story fidelity, accessibility, feel (wiring/truth, dialog/focus, reduced motion, touch/gamepad controls done; balance + story decisions remain)
- [ ] Phase 4 — gradual architecture refactor (pure core/data slices + script archive + precache coverage done; game.js monolith debt in docs/ARCHITECTURE.md)
- [ ] Phase 5 — main-game performance and assets (safe slice done + measured; real-device FPS/target decision remain)
- [ ] Phase 6 — realism honest preview or integration (honest lazy preview + evidence done; delight keep/integrate/remove decision + device test remain)
- [ ] Phase 7 — server and security rebuild (foundation + abuse tests done locally; hosting/account/privacy/moderation decisions + Phase 8 still gate public online)
- [ ] Phase 8 — multiplayer correctness and fairness (server authority + abuse/load/two-client browser evidence done locally; hosting/account/moderation/launch decisions + real-network/device playtest remain)
- [ ] Phase 9 — PWA, Android and release engineering (install/update/offline + reproducible bundles + Android hardening done locally; CI APK/AAB build, signing, store listing/privacy and launch-order decisions remain)
- [ ] Phase 10 — beta, polish and launch gate (local evidence complete 2026-12-23; human beta/device/decisions remain, see below)

See `docs/ROADMAP.md` for gates and `docs/CODE-REVIEW-2026-12-22.md` for findings.

## Exact next step

Delight works through `docs/DECISION-PACK.md` (recommended defaults
included; reply with item numbers to change): upgrade panels and
covenant/relic for runs 7–12, art/music reuse, story-mechanic
identity, realism keep/integrate/remove + asset provenance, launch
order, online scope/hosting/accounts/privacy/moderation, package id/
signing/store assets, target phone class. Then human beta per
`docs/BETA-PLAYTEST.md` in strict-locking order on real devices.
Push everything at once only when delight says so (roadmap branch
first, CI first run); online stays disabled/hidden and realism an
optional web-only preview until delight decides otherwise.

## Phase 5 performance evidence (2026-12-22)

Method: Chromium SwiftShader (software rendering; timings/FPS are
**not device claims**), `?q=low&nomusic`, service worker bypassed via
CDP so encoded bytes are real asset bytes, menu → level select →
strict-lock check → level 1 → pause/resume → lose/retry.

Before → after:
- Menu ready: 38 requests / 3,397,263 B → **29 / 3,370,950 B**
  (−9 requests, −26,313 B: 8 post-processing modules + narration
  manifest no longer fetched on Low/menu).
- Level select cumulative: 59 / 3,599,132 B → **39 / 3,479,550 B**
  (−20 requests, −119,582 B: only 8 near-viewport card images
  107,815 B instead of all 12 at 163,163 B; 8 SFX files deferred to
  idle instead of fetched on the LEVELS click).
- Level 1 play sample unchanged visually: 47 draw calls, 112,232
  triangles, ~21 FPS SwiftShader; boot-to-play sample 8,887 ms →
  8,402 ms in these runs (noisy, localhost, not a device claim).
- Menu (Low): 34 draw calls, 94,828 triangles. Medium menu loads
  post-processing dynamically (37 requests / 3,398,792 B, 47 draw
  calls, 196,485 triangles, zero errors; level 1 had not reached
  play inside a 6 s SwiftShader sample, so no Medium play claim).
- Strict locking still passes; pause/resume and lose/retry pass;
  **zero console errors/exceptions/failed requests** on Low.

Static measurements / budgets now enforced by
`scripts/check_perf_budget.js` (measured + headroom):
- Initial shell+code: 1,649,324 B raw / 441,431 B gzip, 17 static
  modules; post-processing must stay dynamic-import only.
- Hero `assets/hero2.glb`: 1,706,612 B, 20,389 triangles, 6 embedded
  JPEGs (~214 KB); geometry/animation dominate, so no risky manual
  GLB rewrite was attempted without a meshopt/gltfpack encoder.
- Level art: 12 × 480×300 JPG, 160,823 B total, largest 15,658 B
  (already small; not recompressed). Shared-art warning remains a
  delight decision.
- Music: 7 tracks, 4,536,078 B total, largest 864,592 B, already
  ~64 kbps (not recompressed); streamed per track, preload=metadata.
- Service-worker precache: 17 files / 1,500,646 B raw, registration
  deferred to load+idle, runtime cache capped at 140 entries, `/api/`
  and cross-origin never cached, range responses not cached.
- Main game references no realism-only dirs (`assets/tex|mh|models|real`,
  ~11.1 MB combined) — Phase 6 owns those textures/models.
- Server: gzip for text assets (game.js 687,003 B → 197,865 B on the
  wire in local test), ETag/304, HTML/SW `no-cache`, other statics
  `max-age=3600, stale-while-revalidate=86400`, single Range 206 for
  GLB/MP3; `/api/leaderboard` still 503 while online is disabled.

Still needed before any performance claim: real-device testing on
low/mid Android phones common in Nigeria and iPhone Safari (first
load on mobile data, menu/level FPS, thermal throttling, memory on
level switches), a decision on target phone class/FPS budget, and
Phase 6 realism payload work. Hero GLB (1.71 MB) and Three.js+game
code (~1.37 MB raw before gzip) remain the dominant first-load cost;
showing the menu before the hero finishes would be a UX/flow change
for delight to approve, not done here.

## Phase 6 realism evidence (2026-12-22)

Method: Chromium SwiftShader (software rendering; timings/FPS are
**not device claims**), cache disabled, localhost, 960×540 @DSF 1.5,
`tests/realism_browser.js` (`npm run test:realism-browser`). Texture
GPU estimate = Σ(width×height×4×4/3) over renderer textures (no
compression; estimate, not a driver measurement). Before = commit
`d49d1f5` behaviour measured with the same harness.

Before → after (requests / encoded bytes / draw calls / triangles /
texture estimate):

| Tier | Before | After |
| --- | --- | --- |
| Gate (no start) | auto-downloaded everything | 3 / 13,326 B / — |
| Low | 94 / 11,203,779 / 116 / 817,123 / ~121 MiB | **65 / 5,244,728 / 93 / 436,074 / ~46 MiB** |
| Medium | 94 / 11,203,779 / 173 / 1,059,487 / ~139 MiB | **84 / 7,603,788 / 179 / 1,032,205 / ~101 MiB** |
| High | same 11.2 MB payload (1440p SwiftShader run stopped after ~13 min) | 94 / 11,215,760 / 210 / 1,539,107 / ~139 MiB |

Final run: **zero console errors/exceptions/failed requests**; gate
shows START PREVIEW + back link and no TAP TO BEGIN; each tier reached
the walk phase after clicking visible TAP TO BEGIN and skipping the
cinematic; main-menu link reads OPTIONAL REALISM PREVIEW.

What changed: lazy start gate with honest labelling/navigation
(gate/HUD/end back links, "not the 12-level campaign, no progress
carry-over"); genuinely tiered quality (Low DPR 0.75, terrain 96,
grass 1,500, shadows/post/HDR off, resized texture derivatives
1.36 MB vs 4.05 MB originals, LOD models only, no distant-army GLB;
Medium derivatives 2.79 MB, shadow 1024, bloom/bokeh off; High
originals + HDR + bloom/bokeh/MSAA); post-processing and RGBELoader
are dynamic imports only; all textures awaited before TAP TO BEGIN;
`instanced()` instances every primitive with cloned materials;
quality switching scales counts/shadows/terrain; music streams
instead of full PCM decode; full disposal on pagehide/replay;
mobile bundle excludes realism page/code/assets consistently
(70 files / 7.92 MiB bundle; 132 realism files / 13.81 MiB kept out,
verified by building then removing `www/`); realism link hidden in
the native shell. Perf budgets enforce gate size, derivative sizes,
Low ≤5.6 MB / Medium ≤8 MB estimated payload, Low no shadow/post/HDR.

Recommendation (delight decides): keep as a web-only optional
preview for v1; do not integrate (separate engine/scene/save, 11.2 MB
High payload, ~139 MiB texture estimate, no device proof) and do not
delete yet (it is the game's visual showcase). Full options, costs
and risks in `docs/PHASE6-REALISM-DECISION.md`. Still needed:
real-device test (low/mid Android + iPhone Safari) before any FPS or
"runs on phones" claim; Medium's ~101 MiB texture estimate is the
main remaining risk.

## Phase 7 server/security evidence (2026-12-22)

Implemented locally from `9fe75e3`; nothing pushed or deployed, online
disabled by default (`ELAH_ONLINE=1` + `?online=1` are local-dev only,
and the API/WebSocket fail closed without a >=32-char
`ELAH_HMAC_SECRET`). Full threat model, design and delight decisions:
`docs/PHASE7-SECURITY.md`.

What changed: one HTTP router (double-listener crash class removed);
static files served only from an allowlist (named root files + `js/`,
`assets/`, `audio/`, `vendor/`) with traversal/dotfile/symlink
confinement, so server source, docs, scripts, tests and data are never
web-readable; CSP and other security headers on every response; no
wildcard CORS (same-origin or exact `ELAH_ALLOWED_ORIGINS`); CSRF
defence via allowed Origin + `X-ELAH-Client` header + `SameSite=Lax`;
signed HttpOnly guest-session cookies; signed run tokens bound to
session+level with nonce/expiry, requested by the client at level
start and consumed exactly once on score submission, with
plausibility checks (kill ceiling, minimum time, server-observed run
age, kill rate); strict input validation and 8 KB body cap; per-IP
rate limits with `Retry-After`; atomic leaderboard/nonce storage in
`ELAH_DATA_DIR` (default `.elah-data/`, outside the web allowlist)
with backup fallback and corrupt-store fail-closed; WebSocket on
`/ws` requiring origin + session, masked/fragmentation/size/UTF-8
frame enforcement, heartbeat/idle timeout, connection/room caps,
unpredictable room codes, private-by-default rooms, and an
allowlisted message protocol with strict schemas and per-type rate
limits — no generic relay, forged victory/spawn/death events rejected,
chat names server-stamped, damage bounded; client chat/roster/HUD/
leaderboard/room-list rendering moved to `textContent`/DOM nodes;
Dockerfile hardened (Node 22, runtime-only copy, non-root, `/data`,
healthcheck) with `.dockerignore`; graceful shutdown; `/healthz`.

Evidence: `tests/server_security.test.mjs` (in `npm test`;
`npm run test:server`) — 7 abuse tests pass: disabled/missing-secret
fail-closed, traversal/source/data 404s + headers, honest score
accepted once with forged/replayed/other-session/implausible/XSS
submissions rejected, oversized/wrong-type/rate-limit handling,
WebSocket auth/origin/allowlist/name-stamping/join-after-start/leave,
unmasked/oversized frame disconnects, store atomicity/backup/
corrupt-fail-closed. `npm test` green overall (149 honest project
checks, 1 shared-level-art warning; 17 Node tests). Browser smoke
after the client changes (menu, strict locking, level 1 play,
pause/resume, lose/retry; multiplayer/leaderboard still hidden):
zero console errors/exceptions/failed requests.

Still needed before any public online claim: Phase 8 multiplayer
correctness/fairness (server-authoritative outcomes, position/
cooldown/range checks, reconnect snapshots, load/abuse testing),
delight's hosting/database/account-ownership decision, guest-vs-account
identity policy, privacy/retention/moderation (name/chat filtering,
block/report) and store UGC compliance, plus a staging deployment
test on the chosen host. CSP still allows inline script/style until
the HTML inline boot code is extracted (Phase 9).


## Phase 8 multiplayer evidence (2026-12-22)

Implemented locally from `f49d19d`; nothing pushed or deployed, online
disabled by default. Full audit, design, limits and delight decisions:
`docs/PHASE8-MULTIPLAYER.md`.

What changed: clients send sequenced intents only — the protocol has no
client `dmg`/`hp` fields and strict schemas reject forged ones;
duplicates/replays drop. Server tables decide damage, range, facing
and cooldowns (shared swing/projectile cooldowns); movement is
arena-bounded with a refillable speed budget and correction snap-back.
Co-op enemies/boss are server-simulated at 10 Hz (movement, attacks,
HP, wave-clear, victory, total-wipe defeat, death/respawn); host
`sync_enemies` snapshots were removed. Co-op scope is honestly
David/Valley of Elah only, enforced server-side and in the UI; match
start no longer double-spawns via the local campaign flow. Disconnect
holds the slot for 60 s; same-session `resume_room` restores playerId
plus a full snapshot mid-match; host migration is explicit and not
stolen back. Private/public room choice, reserved staff names,
repeated-chat rejection, report recording and client `/block` +
`/report` commands, and slow-client buffer protection landed. A CSP
gap found by the two-client run (`connect-src` blocking GLTF blob
textures on the real server) was fixed.

Evidence: `tests/multiplayer.test.mjs` in `npm test` — 8 tests
(movement budget, attack rules, enemy tick, co-op forged
damage/teleport/duplicate/rapid rejection with server damage numbers,
resume/host migration, kill/respawn/wipe defeat, PvP
damage/cooldown/duplicate/victory, report/reserved names).
`npm run test:mp-load` (local, raised same-IP caps): 16 rooms × 4 =
64 clients, setup ~0.66 s, 1,600 state intents, 32-client disconnect
storm all resumed, heap ~17.7 MB — localhost measurement, not a
production capacity claim. Browser: single-player smoke (level 1,
strict locking, pause/resume, lose/retry, multiplayer/leaderboard
hidden) zero console errors/exceptions/failed requests;
`npm run test:mp-browser` two isolated contexts with visible clicks
(create → join by code → host start) both reached play with 3 server
wave enemies, guest HP 141 after server enemy damage, zero console
errors/exceptions. Artifacts `/tmp/elah-phase8-single/` and
`/tmp/elah-phase8-mp/` (report.json + screenshots).

Still needed before any public online claim: delight's
hosting/database/account-ownership, guest-vs-account, privacy/
moderation and launch-scope decisions; real-network latency and
device playtests; balance tuning of server damage/cooldown/respawn
values; co-op beyond David needs per-level server wave/boss data.
Known fairness limits: simple enemy steering (no navmesh/LOS/boss
phases), ranged intents check range/cooldown not LOS, and position is
client-reported within speed/arena sanity (no server physics).

## Phase 9 release evidence (2026-12-22)

Install prompt fixed (it previously read a variable that was never set),
SW update contract (no install-time skipWaiting; player-accepted reload;
versioned cache asserted against package.json; network-first navigation,
offline shell fallback), manifest/credits truthfulness, CSP script-src
without unsafe-inline (import-map hash), allowlisted `dist-web/`
(205 files, 21.71 MiB) and `www/` (70 files, 7.93 MiB) bundles with
deterministic SHA-256 manifests (rebuilds byte-identical), deploy
workflow publishes dist-web only, APK workflow least-privilege with
debug APK + unsigned AAB, Capacitor/Android cleartext/mixed/debug off,
backup off, WAKE_LOCK removed, FileProvider narrowed, minify+shrink,
versionName synced, lifecycle pause/audio-suspend and Android-back
sentinel. Evidence: `npm test` 166 checks + 25 Node tests, 1 known
warning; `npm run test:pwa-browser` fresh-profile real-server run —
installable banner shown, SW cache `elah-v5-2.0.0` (23 entries),
offline reload reached menu, zero console errors. No APK/AAB built
locally: no Java/Android SDK/node_modules on this machine and no
downloads/secrets in scope. Decisions: launch order, package id/store
account/signing ownership, privacy/data-safety, real screenshots/icon.
Full detail: `docs/PHASE9-RELEASE.md`.

## Phase 10 local evidence and scorecard (2026-12-23)

Delight explicitly approved continuing/running ELAH on 2026-12-23
after Phase 10 stopped at an execution-risk security gate. Nothing
pushed/deployed/submitted/signed/enabled online. All browser numbers
are Chromium SwiftShader (software rendering), not device claims;
campaign evidence is QA-bot, not human.

Campaign rerun (fixed code, fresh save per level, `?bot&l=<display>`,
320x180 @0.5, artifacts `~/workspace/games/elah-qa/2026-12-23/phase10-win-*/`):
**12/12 won first attempt, zero console errors/exceptions/failed
requests on every level.** David 18 kills/HP 176, Benaiah 17/220,
Mighty Men 62/121.5, Gideon 9/32.7, Deborah 28/236.2, Samson
21/168.4, Joshua 12/38.4, Abram 24/260, Elijah 5/117.6, Daniel
0 (survival)/100, Hezekiah 13/150, Jonah 11/120. Closest finishes
Gideon and Joshua — human balance questions, not bot proof.

Other evidence, all passing with zero console errors:
- Two-client multiplayer (`phase10-mp-browser/`): visible-click
  create → join by code → host start; both in play, 3 server
  enemies, host HP 150, guest HP 141. First attempt exposed a real
  bug: CREATE REALM clicked before the socket opened vanished
  silently. Fixed in `56407ca` (shared connect promise; lobby
  actions wait; failure toasts) with a regression check.
- Browser smoke/transitions/accessibility (`phase10-smoke/`): menu,
  12 cards, strict locking, dialog focus trap, reduced motion,
  southpaw/large touch, gamepad menu, level 1 play, pause/resume,
  lose/retry, Joshua pause-during-death/retry/next/menu.
  Multiplayer/leaderboard hidden.
- PWA (`phase10-pwa/`): install banner shown, SW cache
  `elah-v5-2.0.0` (23 entries), offline reload reached menu.
- Realism Low (`phase10-realism-low/`): 66 requests, 5,244,978 B,
  93 draw calls, 436,074 triangles, ~46 MiB texture estimate.
- Multiplayer load (localhost): 16 rooms x 4 = 64 clients, 1,600
  state intents, 32-client disconnect storm all resumed, heap
  ~17.6 MB. Not production capacity.
- `npm test`: **173 honest project checks + 26 Node tests**, 1
  warning (shared level-card art). Perf budgets pass.
- Bundles reproducible after the net.js fix: web 205 files/21.71 MiB
  (manifest SHA-256 `a6aca51e…`, identical on rebuild, `--check`
  passes, realism included as web-only preview); mobile 70
  files/7.93 MiB (manifest `68aa9335…`, realism 134 files/13.78 MiB
  excluded). No server/docs/tests/scripts/secrets in either bundle.
  Build outputs removed after verification.

Honest scorecard vs the 2026-12-22 review (bot/QA evidence only):

| Area | Was | Now | Cap |
|---|---:|---:|---|
| Concept/scope/presentation | 8 | 8 | Story-mechanic identity is delight's call |
| Core combat systems | 6 | 7 | Human balance unproven |
| Campaign completeness | 3 | 7 | No human finish; panel/art decisions open |
| Main-game performance | 6 | 7 | No real-device FPS evidence |
| Realism preview | 3 | 5.5 | Separate, High heavy, licence provenance incomplete |
| Multiplayer/server security | 1.5 | 7 code / 3 public | Disabled; no hosting/moderation/privacy |
| Mobile/PWA/Android | 4 | 6 | No APK/AAB built, unsigned, no device pass |
| Maintainability | 3 | 5 | `js/game.js` still ~10.2k lines |
| Testing | 2 | 7 | CI never run on GitHub; no human/device beta |

Overall roughly **6.5–7/10 as a single-player web/PWA beta
candidate — not 10/10.** Launch blockers are exactly the
DECISION-PACK items: human beta (≥5 full-campaign finishes on
target devices incl. low-end Android/iPhone Safari/mobile data),
A1–A5 gameplay/story decisions, realism B1–B3 (provenance is a hard
blocker if it ships), device budgets E1, release/store D1–D5
(push + CI first run, signing, privacy, screenshots/icon), online
C1–C5 if advertised, naming F1, and delight playing the release
candidate. **Phase 10 local gate: complete. Launch gate: not met.**

## Sequential QA/objective pass (2026-12-23)

Chapters 13–36 bot-won and all six endless variants reached wave 3 with zero
console/exception/failed-request errors (seeded upgrades, documented QA flags;
see GROWTH-ROADMAP-PROGRESS.md). Objective/boss/effort/perf systems landed.
Human/device beta, realism licence, signing/store, online launch and main
history reconciliation remain delight decisions. Public online stays hidden;
strict locking and optional realism unchanged.
