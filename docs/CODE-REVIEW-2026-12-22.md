# ELAH — Full Code Review

Reviewed: `ELAH_MERGED_12_LEVELS_0_4kxx.zip` on 22 December 2026  
Method: extracted and statically inspected the whole project; ran `npm test` and syntax checks; cross-checked critical findings in source. No game files were edited. I did not do a full human playthrough of all 12 levels or test on a physical phone, so frame-rate figures below are code/asset-based estimates, not device measurements.

## Executive verdict

ELAH is an ambitious and genuinely impressive browser 3D game in scope: 12 authored Bible levels, story cards, cinematics, combat, bosses, touch/keyboard/gamepad controls, upgrades, audio, a realism preview, PWA support, an Android/Capacitor wrapper, multiplayer and a leaderboard.

But in its current merged state it is **not yet a fully completable 12-level campaign, and the public multiplayer/leaderboard server is not safe to deploy as-is**.

The pattern is clear: a strong original 6-level game has had many later systems patched on top — levels 7–12, covenants, relics, parry/execution, co-op, leaderboard anti-cheat, realism — and several of those additions were never fully wired into the main flow. The code parses and the included tests pass, but those tests only check syntax and a rough performance heuristic, so they miss the real blockers.

### Scores (my judgement)

| Area | Score |
|---|---:|
| Concept, scope and presentation ambition | 8/10 |
| Core single-player combat feel systems | 6/10 |
| 12-level campaign completeness | 3/10 |
| Main-game performance design | 6/10 |
| Realism preview performance | 3/10 |
| Multiplayer / leaderboard / server security | 1.5/10 |
| Mobile / PWA / Android readiness | 4/10 |
| Maintainability | 3/10 |
| Testing | 2/10 |

## What is in the zip

- 220 files, about 19.2 MB uncompressed (14 MB zip).
- `js/game.js`: 9,977 lines, about 677 KB — rendering, worlds, characters, AI, combat, audio, UI, every level flow and multiplayer hooks in one file, with roughly 415 top-level functions.
- `js/realism.js`: 1,385 lines, about 109 KB — a separate realism preview.
- `js/data/levels.js`: 465 lines; `js/data/feats.js`: 23 lines.
- `server.js`: 569 lines — static file server, hand-written WebSocket multiplayer, rooms, co-op waves, leaderboard API.
- `index.html` 378 lines, `style.css` 902 lines.
- Assets about 12 MB; audio about 4.5 MB; vendored Three.js r160 about 0.9 MB.
- Android/Capacitor project, PWA manifest/service worker, Dockerfile, Procfile, Vercel config, GitHub workflows.
- 39 scripts in `scripts/`, mostly one-off patch scripts (6,756 lines).

Actual display/unlock order in `js/data/levels.js:6-29` is:

1. David, 2. Benaiah, 3. Mighty Men, 4. Gideon, 5. Deborah, 6. Samson, 7. Joshua, 8. Abram, 9. Elijah, 10. Daniel, 11. Hezekiah, 12. Jonah.

The README still lists only the old six levels in the old order, and `index.html` metadata also still describes six levels. Internal `run` IDs differ from display order; that is workable in principle, but the code mixes run ID, display number, world name and hero identity often enough that it has become a major source of bugs.

## Checks I ran

- `npm test` **passes**: `scripts/verify_boot.js` parses `server.js`, data modules, `js/net.js`, `js/game.js`, `sw.js`; `scripts/check_perf_budget.js` reports 156 uninstanced mesh-like constructor sites against a 200 budget.
- All runtime JS and all 39 scripts parse successfully.
- Important caveat: `verify_boot.js` does **not** boot the game, resolve imports, check asset paths, check HTML IDs, render WebGL, test saves, or test multiplayer. Its message “Game boot is 100% verified” is overstated. The perf checker’s texture regex finds 0 texture loads in `game.js`, which shows how weak the heuristic is; it also ignores `realism.js`, the heaviest renderer.

## Critical single-player blockers

### 1. Covenant and relic screens are invisible — human softlock
`#covenant-screen` and `#relic-screen` are nested inside `#upgrade` (`index.html:189-210`). `.screen` is `display:none` unless shown (`style.css:52-53`), so showing the child does nothing while the parent is hidden.

- Level 1 can wait forever at `covenantPanel()` (`js/game.js:4234`).
- Relic selection can also wait forever (`js/game.js:4250`, `4064-4097`).
- The QA bot clicks hidden buttons programmatically, which masks this in automated testing.

Fix: move both screens out of `#upgrade`, and add a human-visible click smoke test.

### 2. Joshua, Gideon and Hezekiah bosses cannot be killed properly
The Jericho king, Zebah/Zalmunna and Rabshakeh are created as bosses in `idle` state (`js/game.js:7038-7045`, `7256-7276`, `8264-8272`), but `updateBoss()` has no `idle` → `stalk` transition, and generic `hurtBoss()` for levels other than 1, 3 and 4 floors HP at 30 (`js/game.js:3475-3479`). Their flows wait for `boss.alive` to become false. Zalmunna is also not initially in `targets()` because only `G.boss` is included (`js/game.js:2740`).

This affects display Levels 7, 4 and 11 in the new order (Joshua/Gideon/Hezekiah flows).

### 3. Arena bounds use two different schemas
Older arenas use `{x0,x1,z0,z1}` (`js/game.js:289`); den/carmel/belly/jerusalem use `{minX,maxX,minZ,maxZ}` (`js/game.js:7296`, `7451`, `7768`, `8062`). `buildWorld()` merges with `Object.assign(ARENA, ARENA_BY[name])` (`js/game.js:1061`), leaving stale bounds from the previous world.

Jonah is the clearest blocker: he must reach `z >= 26` (`js/game.js:7998-8002`), but normal previous arenas do not permit that after the clamp margin. Starting Jonah directly clamps him into the default arena.

### 4. Elijah trench sequence can softlock
The loop waits while enemies remain **or spirit is above zero** (`js/game.js:7685-7689`), while spirit passively regenerates (`js/game.js:2811`). After using Spirit it can become positive again before the poll sees exactly zero, so killing every enemy does not reliably exit.

### 5. Retry is broken for later levels
`curWaves()` returns David’s `WAVES` for every level except runs 2–6 (`js/game.js:4214`). Retry checks `resumeWave < curWaves().length` before checking later levels (`js/game.js:6628`), so retry can start David waves inside the current world instead of restarting the correct flow.

### 6. Parry / posture / execution / lock-on are largely unwired
- `updateCombatOverhaul()` is defined at `js/game.js:9527` but never called.
- `handlePerfectParry()` is only called from the training dummy (`js/game.js:9898`), not from enemy damage.
- `damagePlayer()` does not check parry state (`js/game.js:2716-2732`).
- `triggerExecution()` bypasses `killEnemy()`, so kills/spoils/hooks/health-bar cleanup would be skipped.

These advertised combat systems are mostly dead code right now.

### 7. NaN / undefined stat bugs
- Level run 6 `STATS()` omits `spiritGain` (`js/game.js:2459-2460`); `gainSpirit()` multiplies by it (`js/game.js:2920`), making spirit `NaN` and Mighty Men spirit unusable.
- Hezekiah stats omit `ally` / `allyHp` (`js/game.js:2447-2448`) while `spawnAllies(3)` is called, so ally HP is `undefined` and ally damage is `NaN`.

### 8. Goliath phase-2 stone throw crashes
The throw accesses `st.pos` (`js/game.js:3668`), but pooled stones store position in `st.m.position` (`js/game.js:2103`). Even if fixed naively, `updateStones()` treats stones as player projectiles hitting enemies, not the player.

### 9. Gameplay passives depend on post-processing
`tickPassives()` is called only inside the `POST && composer` render branch (`js/game.js:6170-6182`). On low quality, or after adaptive quality disables post, Samson rage and timed relic effects stop. Gameplay logic should never be coupled to the render path.

## Save, progression and content integration

Good foundations: versioned save migration, export/import, settings persistence, immediate writes on major progression.

Problems:
- `loadSave()` returns any parsed v2 object without normalising missing fields (`js/game.js:67-84`); malformed/imported saves can crash `isOpen()` or `winGame()`. Import accepts any `_v >= 2` object without schema/range validation (`js/game.js:103-124`).
- Reset removes only `elah-save-v2`; an old `elah-save-v1` will migrate again on reload and resurrect progress.
- `SAVE.unlocked` mixes display order and run IDs and is not actually the locking mechanism; locking uses `SAVE.open` plus previous-level `SAVE.done`.
- Locked levels offer “PLAY PREVIEW”, and winning a preview unlocks the next level, so locking is porous. That may be intentional, but it should be a deliberate design choice.
- Coins/armour/upgrades persist globally across heroes, while caps and meanings differ by level.
- Retry preserves kills/coins/armour/covenant/relics in many cases, allowing farming and score inflation.
- Only five feats have unlock calls; eleven feats — including Goliath, lion, Jericho, Gideon, Daniel, Carmel, Hezekiah and Jonah — appear never to unlock.
- Later levels define upgrade tables but their flows do not present `upgradePanel()`, so spoils accumulate without the expected spending step.
- Several covenant/relic descriptions promise effects that are not implemented (for example Abraham flee, Elijah spirit-cost reduction, Samson no-flinch, Shield parry/block bonuses, Ephod, Harp, Samuel’s Oil effects).
- Story promises sometimes exceed mechanics: Daniel can still melee “lions” (captain-type humanoids), Gideon stealth/confusion and Jericho’s seven circuits are mostly ordinary fights.

## Combat, AI, camera and input — strengths and risks

Strengths worth keeping:
- Input buffering and action cancellation (`js/game.js:2475-2476`, `2825-2875`).
- Melee range + facing cone, combo timing, hit-stop, knockback, shield facing, poise and crits.
- Enemy attack tokens so not every enemy swings at once (`js/game.js:3235-3255`).
- Archers keep distance; allies choose targets; captives, chariots, escape hunters and bosses have distinct behaviours.
- Boss telegraphs and vulnerability windows.
- Touch joystick, southpaw/large layouts, mouse drag, keyboard and gamepad.
- Camera terrain avoidance, boss framing, cinematics, finisher camera, shake settings; auto-pause on visibility change.

Risks/bugs:
- Q/E/F are overloaded: Q/E rotate camera, Q also parries, E also executes, F is parry while README says F is sling.
- Keyboard/gamepad camera rotation is per-frame, not delta-time based, so turn speed differs at 60 Hz vs 120 Hz.
- No vertical camera pitch control and no prop/building camera collision.
- Global key handling has no guard for text inputs, so typing a multiplayer name/room code can trigger attack/dodge/pause.
- Pause does not stop `sleep()`, `until()` or many `setTimeout()` story callbacks; cinematics/timers can advance while paused/hidden.
- Async level flows have no cancellation token/run ID; stale timers often check only `G.phase`.
- Enemy separation is O(n²), ally targeting rescans enemies, and `targets()` allocates frequently. Acceptable at current counts, risky on weak phones.
- Some spirit/poise paths set enemies to `hit` without clearing `attacking`, potentially leaking attacker tokens.
- Fire Chariot relic subtracts HP without `killEnemy()`, leaving possible zero/negative-HP enemies marked alive.
- Level 1 skirmish spawner can keep adding enemies at low counts, delaying completion and enabling farming.

## Server, multiplayer and leaderboard — do not deploy publicly yet

This is the weakest part of the project.

### Critical: API requests can crash the server
`server.js:23` registers a static handler via `http.createServer(...)`, and `server.js:508` registers a second `request` listener for `/api/*` and `OPTIONS`. Both run for API requests. One ends the response; the async static handler can then try `writeHead(404)` afterwards, throwing `ERR_HTTP_HEADERS_SENT` uncaught.

### Critical: static server exposes the project and allows traversal
`server.js:24-28` joins the decoded URL path directly to the project root without confining it to a public directory. `/server.js`, `/package.json`, `/scripts/...`, Android/workflow files, `scores.json` and `rooms_state.json` are web-readable if present, and `../` paths can escape the root. If a secret file is placed in the deployment directory, it may be served. Static responses also send `Access-Control-Allow-Origin: *`, and there are no security headers.

### Critical: XSS through names, chat and leaderboard
User strings are relayed/stored unescaped and inserted with `innerHTML`:
- Chat name/text: `js/net.js:300-302` → `server.js:488-495` → `js/game.js:8723-8725` via `toast()` (`js/game.js:2708`).
- Lobby roster: `js/game.js:8812-8819`.
- Multiplayer HUD: `js/game.js:8991-8998`.
- Room mode: `js/game.js:8524-8530`.
- Leaderboard name: stored `server.js:543-551`, rendered `js/game.js:9272-9286`.

### Critical: multiplayer is client-authoritative and spoofable
After a few special cases, `server.js:488-495` relays almost any client message type without an allowlist or payload validation. A room member can forge victory/defeat, wave/boss spawns, enemy deaths, arbitrary `hit_player` damage, teleport/HP state, and chat under another displayed name. Co-op damage trusts client `msg.dmg` (`server.js:442`, `477`) with no bounds/cooldown/range/state checks; negative damage can heal enemies/boss.

### High: leaderboard anti-cheat is broken both ways
- Client submits `G.matchToken || ''` (`js/game.js:4389`), but nothing fetches `/api/match/token` or assigns `G.matchToken`, so honest submissions send an empty token and should be rejected.
- Anyone can request a token directly (`server.js:510-516`), wait, and submit maximum kills without playing.
- Tokens bind only level + timestamp: no player/session, nonce, single-use, or expiry.
- There is a hardcoded fallback HMAC secret if the env var is absent (value not reproduced here). Rotate/remove it; anyone with source can forge tokens in that configuration.
- Validation does not reject negative kills, absurd times, arbitrary heroes, or out-of-range levels.
- No accounts: names are self-asserted, impersonation is trivial.

### High: no abuse limits
Unbounded POST body (`server.js:525-527`), unbounded WebSocket frame buffering (`server.js:186-210`), no connection/room/message/rate limits, no idle timeout/heartbeat. Room codes are predictable/publicly listed, so invite links are not private access control.

### High: persistence can lose/corrupt data
Scores live in `scores.json` in the web root, rewritten synchronously without atomic rename/backup/locking/database. `readScores()` returns `[]` on any error, so the next submission can overwrite history. Only top 100 by kills are kept, evicting speed entries. Rank lookup can return 0 due to truncated/rounded comparison mismatch. On ephemeral hosts scores vanish on restart; multiple instances diverge. `rooms_state.json` is write-only, never loaded, omits players, and sits in the web root.

### High: multiplayer does not work on the configured deployments
Client WebSocket connects to `location.host` (`js/net.js:42-46`) and leaderboard uses relative `/api/...`. GitHub Pages and Vercel config here are static-only; Capacitor bundles local assets, so it tries the local WebView host. There is no configurable production API/WebSocket base URL. Only a Node host running `server.js` can support these features — and there the double-handler/token bugs apply.

### Medium multiplayer lifecycle bugs
- `leave_room` is sent (`js/net.js:228-233`) but has no server handler; players remain room members/host.
- Joining/creating another room does not remove the socket from the previous room.
- Players can join after match start; host can repeatedly `start_game` and change mode/level mid-play.
- `mode/level/name/hero` are not validated; non-strings can break clients.
- Reconnect is dead code: `js/game.js:8411-8433` expects `NET.onDisconnect` / `NET.rejoinRoom`, which `js/net.js` does not define.
- Co-op only defines Level 1 waves; other levels fall back to them, boss is always 500-HP Goliath.
- Attacker damage is applied locally and again from server broadcast, causing HP divergence.
- Host enemy snapshots reindex alive enemies while receivers treat index as original, so sync targets wrong enemies after deaths.
- Client never sends `hit_boss`; server boss path is disconnected.
- Hand-rolled WebSocket lacks masking/fragmentation/size/UTF-8/origin/close-handshake enforcement.

What is sound: host-only start/lobby checks, room capacity checks, server overwrites `senderId`, and the HMAC/kill-ceiling idea is a reasonable starting point once token issuance is fixed.

## Realism preview, performance and assets

### Realism is separate, not integrated
Main game only links to it (`index.html:101`); `realism.html:34` loads independent `js/realism.js` with its own renderer/input/HUD/settings/audio/world/storage. No shared progress/save/settings/combat state. Its ending tells the player to return to `index.html` in text, with no return link. Treat it as a standalone Level 1 preview, not a realism mode for the 12-level game.

### Realism load and GPU cost are high
- Initial referenced payload about 10.67 MiB, roughly 70 requests, about 8.08 MB gzip because most bytes are already-compressed GLB/JPG/HDR.
- At ideal 5 Mbps that is about 18 seconds transfer; at 2 Mbps about 45 seconds, before decode/shader compile.
- Textures start at `js/realism.js:85-101`, but `loads` only awaits GLBs/HDR; “TAP TO BEGIN” can appear before 40 external textures finish, causing pop-in/hitches.
- Estimated texture GPU memory about 140 MiB with mipmaps, excluding HDR/PMREM, geometry, shadows, composer/bloom/bokeh/MSAA targets. No KTX2/Basis GPU-compressed textures.
- Low quality does not reduce texture resolution or asset count; same assets load on every tier. Low still has soft shadows and standard materials.
- High combines Bokeh + bloom + grade + MSAA + half-float targets; Bokeh is especially expensive on mobile GPUs.
- Terrain alone is roughly 45k/72k/157k triangles on Low/Medium/High; grass adds up to 96k triangles at High; instanced rocks/shrubs can add several hundred thousand more before actors/shadows.
- Adaptive downgrade waits at least about nine seconds of struggling before first downgrade, and `applyQuality()` does not rebuild terrain or unload textures/models.
- `instanced()` only instances the first mesh in a GLB (`js/realism.js:358-376`), discarding parts of stones/branches models; it also mutates shared material, so colour reuse can bleed between meshes.

### Main-game performance is better designed
- Code/CSS/data/Three/addons about 1.64 MB raw, about 433 KB gzip; adding preloaded `hero2.glb` brings initial referenced payload to about 3.35 MB raw.
- Sensible tiers (`js/game.js:38`): Low DPR 1/no shadows/no post; Medium DPR 1.25/1024 shadows/grade; High DPR 1.75/2048 soft shadows/bloom/post/4× MSAA.
- Adaptive quality (`js/game.js:6027-6114`) can disable bloom → DPR → shadows → post. Instancing/merging and shader warm-up are good.
- Risks: half-float composer on Medium/High, god-rays fullscreen pass with 60 taps/pixel when active, many point lights/material construction sites, 23 `frustumCulled=false`, hero model 20,389 triangles with embedded textures estimated 14.8 MiB GPU, adaptive quality only in play/adullam phases, world disposal does not explicitly dispose material textures.

### Broken/duplicated assets
- Music for runs 7–12 is missing: only `music_menu.mp3` and `music_l1..l6.mp3` exist, while `js/game.js:2292-2296` dynamically requests `audio/music_l<LEVEL>.mp3`. Synth fallback prevents a crash, but those levels get failed requests and inconsistent audio.
- 12 level-art files contain only 6 unique images; several levels visibly reuse card art.
- Boulder LOD GLBs duplicate about 317 KB of embedded textures.
- `manifest.json` and `manifest.webmanifest` are byte-identical duplicates; only the latter is linked.
- `OutputPass` is imported (`js/game.js:8`) but never used.
- Realism-only assets total about 10.18 MB and are not used by the main game.
- Narration manifest is empty; feature is correctly gated but inert.
- Realism fully decodes music into an AudioBuffer (roughly 13 MB PCM), with no catch on fetch/decode failures.

### Vendor
Three.js r160 is vendored (670,681 B, about 166 KB gzip). Vendoring avoids CDN dependency, but r160 is old/pinned with no package-managed update path, and there is no bundling/tree-shaking. Most addons are used; `OutputPass` is the clear exception.

## Mobile, PWA, Android and deployment

- Mobile bundle (`scripts/build_mobile.js:35-58`) copies almost everything (about 17.69 MiB) but omits `realism.html`/`realism.css`, so the REALISM PREVIEW link is broken in Capacitor while realism-only assets and `js/realism.js` still ship.
- Capacitor config enables cleartext, mixed content and WebView debugging — these should not all ship in production, especially with XSS-prone multiplayer content.
- Android `allowBackup=true` with no backup rules; FileProvider exposes broad external/cache roots if a URI grant is issued; release minification disabled; no release signing config; CI builds only a debug APK, not a Play Store AAB.
- Android version is `versionCode 1` / `1.0` while `package.json` says `2.0.0`.
- Capacitor versions are aligned at 8.6.2; compile/target SDK 36, min SDK 24, AGP/Gradle/Java look intentionally aligned. But Capacitor CLI needs Node >=22 while Dockerfile uses Node 20 and `package.json` declares no engines.
- Service worker precaches only seven items and omits data modules/addons/hero/art/audio/realism, so offline play after first visit is not guaranteed. Cache name is fixed `elah-v2`; stale-while-revalidate can serve the previous version after update; it also caches `/api/leaderboard`; runtime caching is unbounded.
- Service-worker registration is duplicated (`index.html:21`, `349`). Manifest theme colour disagrees with HTML theme colour.
- Dockerfile copies whole context as root with no `.dockerignore`, healthcheck, non-root user or graceful shutdown. GitHub Pages workflow uploads repo root, publishing server/scripts/Android files. APK workflow grants `contents: write` unnecessarily and uses `npm ci || npm install`, masking lockfile failures. Actions are pinned to major tags, not SHAs.

## Accessibility

Positives: labelled large touch buttons, numeric/text HP and boss badges, adjustable shake/vibration/narrator/touch layout/quality, readable story cards.

Gaps: viewport disables zoom; no `prefers-reduced-motion`; no visible focus style, focus trap or dialog semantics; settings labels not programmatically associated; toggles lack `aria-pressed`/radio semantics; HUD/toast/story have no live regions; canvas has no accessible name; subtitles setting is stored but never read; several HUD texts are 8–11 px; global `touch-action:none`/`user-select:none` can interfere with accessibility gestures.

## Maintainability and testing

- The 9,977-line `game.js` monolith plus global mutable state (`G`, `P`, `LEVEL`, `WORLD`, `SAVE`, `SETTINGS`, `CAM`, `IN`, level globals) makes every patch risky. `G.phase` values are inconsistent (`won` vs `win`, etc.). Duplicate `WIN_TXT` keys, unused functions/imports, and reload-based restart/menu are warning signs.
- `scripts/` is poor as a continuing workflow: 39 scripts, 34 mutate files, 63 `writeFileSync` calls, exact-string anchors into `game.js`, no dry-run/backups/atomic writes/post-patch validation, inconsistent guards. Specific broken scripts include a hardcoded Windows path in `check_lehi.js`, CWD-relative paths in two scripts, and a CRLF-only patch that cannot work on the current LF file. Treat patch scripts as historical records, not rerunnable build steps.
- No meaningful unit/integration/browser/visual/device tests. Android tests are templates (`2 + 2 = 4`).
- README/metadata/controls are outdated relative to the 12-level build.

## Recommended fix order

1. **Make the campaign completable:** move covenant/relic screens out of `#upgrade`; fix arena schema; give Joshua/Gideon/Hezekiah bosses a real kill path; fix Elijah exit, later-level retry, run-6 spirit, Hezekiah ally stats, Goliath throw; move passives out of render path.
2. **Wire or remove dead systems:** parry/lock/execution, feat unlocks, later-level upgrade panels, covenant/relic promised effects, subtitles setting.
3. **Fix audio/art completeness:** map or add music for runs 7–12; give each level unique card art or accept reuse deliberately.
4. **Do not expose the current server publicly until:** single HTTP router, allowlisted public directory with traversal confinement, security headers, escape all user content, allowlist/validate multiplayer messages, server-authoritative damage/outcomes, proper single-use expiring match sessions, remove fallback secret, rate/size/connection limits, database persistence outside web root.
5. **Decide multiplayer deployment honestly:** configure one production API/WebSocket URL for web/PWA/Capacitor, or hide/disable multiplayer and leaderboard on static/mobile builds.
6. **Decide realism’s status:** integrate properly, keep as explicit optional preview with much lighter Low tier, or remove from production/mobile bundles. Fix mobile bundling either way.
7. **Reduce realism floor:** KTX2 textures, lower-res Low/Medium sets, shared LOD textures, compressed human model, await critical textures, genuinely low Low mode.
8. **Harden Android/PWA/CI:** disable cleartext/mixed-content/WebView debugging in release, signing/AAB/versioning, versioned precache excluding API, publish only web artifacts, least-privilege workflow permissions, pin actions, stop masking `npm ci` failures.
9. **Add real test gates:** asset-reference checker, import/HTML-ID checker, browser smoke tests with human-visible clicks for both pages, save-migration tests, level-completion bot that cannot click hidden UI, device FPS/memory budgets.
10. **Refactor gradually:** split `game.js` by domain (input, combat, AI, UI, save, worlds, level flows) under version control; archive patch scripts; update README/metadata/controls.

## Bottom line

Do not throw this away — the foundation and ambition are real, and the core combat/presentation systems show serious work. But do not market it yet as a finished 12-level game with safe online multiplayer. The next milestone should not be more features; it should be a **completable campaign + safe server + honest tests**. Once those gates pass, ELAH has a credible path to being a distinctive Bible action game people can actually finish and share.
