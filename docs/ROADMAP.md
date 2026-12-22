# ELAH — Roadmap From Current Build to 10/10

Prepared for delight on 22 December 2026, following the full code review in `ELAH-full-code-review.md`.

## What “10/10” means here

10/10 does not mean “no human will ever find a bug.” It means ELAH passes clear release gates with evidence:

- All 12 levels can be started, played, paused, lost, retried, won and exited by a human player.
- No known softlocks, crashes, NaN stats, invisible screens, broken music/art references or dead advertised systems.
- Combat, bosses, story mechanics, controls, audio and accessibility feel finished, not patched on.
- The game runs acceptably on the target phones we choose, not only on a strong desktop.
- Multiplayer and leaderboard are either safe and correct, or honestly hidden until they are.
- Android/PWA/web builds are reproducible, versioned, signed where required, and update without trapping players on stale versions.
- Every major claim — “12 levels”, “multiplayer”, “realism”, “offline”, “leaderboard” — is true in the shipped build and covered by tests.

## Non-negotiable working rules

1. **Feature freeze until the campaign is completable.** No new heroes, modes or systems before Phase 2 gate passes.
2. **Tests before trust.** A fix is not done because code changed; it is done when a test or playthrough proves it.
3. **Small, reversible steps.** No big-bang rewrite of the 9,977-line `game.js`. Refactor gradually behind tests.
4. **One source of truth.** Level order, run IDs, arena bounds, stats, music/art paths and settings must be data-validated.
5. **No hidden-UI testing.** Bots must click only what a human can see.
6. **Security before publicity.** Multiplayer/leaderboard stay hidden or invite-only until Phase 7 gate passes.
7. **Delight approves meaning and feel.** I handle code, debugging, structure and evidence; delight approves story/scripture presentation, difficulty feel, art/music direction and release choices.
8. **Every phase ends with a playable build and a short report:** what changed, what was tested, what remains, what decision is needed next.

## Decisions to lock in Phase 0

These affect cost and order, so we decide them early:

- Is online multiplayer required for version 1, or can v1 launch as excellent single-player while online is rebuilt?
- Is Realism a real mode, an optional preview, or removed from production until integrated?
- Should locked levels keep “PLAY PREVIEW” unlocking, or should progression be strict?
- What is the minimum target phone class in Nigeria we must support well?
- Launch order: web/PWA first, Android first, or both together?
- Where will the production game server and database live, and who owns those accounts?

My recommendation: **single-player excellence first, online second, realism as optional preview until it earns integration.** That gives players something finishable and shareable sooner, without exposing an unsafe server.

---

# Phase 0 — Freeze, protect and set the baseline

**Goal:** stop the project getting worse while we fix it, and make every later change measurable.

### Work
- Preserve the uploaded zip untouched as the original baseline.
- Create a clean working copy under version control with an initial commit.
- Add `.gitignore` protection for secrets, keystores, scores, room state, local builds and environment files.
- Rotate/remove the hardcoded fallback leaderboard secret; treat the old value as compromised.
- Temporarily hide or disable public multiplayer, leaderboard submission and any broken Realism link in production-facing builds until their phases pass. Keep code available for development.
- Write a decision log for the Phase 0 questions above.
- Define target devices, browsers, network conditions and minimum FPS/load budgets.
- Inventory every level, world, hero, boss, music file, art file, feat, covenant, relic, setting and advertised feature. Mark each: working, broken, dead, missing or undecided.
- Update README/metadata to tell the truth about the current state during repair.

### Gate to leave Phase 0
- Original preserved; working copy versioned; secrets protected.
- No unsafe public online surface.
- Target device and v1 scope decisions recorded.
- Full feature/level inventory exists.

**Size:** Small.  
**Delight needed:** approve v1 scope decisions.

---

# Phase 1 — Honest test gates

**Goal:** build the safety net before major fixes, so we stop “fixing” one thing and silently breaking another.

### Work
- Replace the misleading boot claim with real checks:
  - Syntax and import-resolution checks for all runtime JS, including `realism.js`.
  - Asset-reference checker for static and dynamic paths: music, art, models, textures, narration, icons, manifests.
  - HTML ID checker: every ID referenced by JS exists exactly once; screens are not nested inside hidden screens.
  - Level/world/stat schema validation: display order, run IDs, arena bounds, hero stats, boss stats, ally stats, upgrade tables, feats.
  - Save/settings fixtures: fresh, v1 migration, v2 valid, malformed, imported, reset.
  - Browser smoke tests for menu, level select, settings, pause, covenant, relic, win/lose screens using visible clicks only.
  - Console-error failure: any uncaught error or failed critical asset fails the test.
  - Level-start harness for all 12 levels with deterministic seeds/flags.
  - Performance budget checks that measure real runtime where possible: load bytes, requests, draw calls, FPS sample, memory warnings.
- Run these in CI on every change.
- Keep the old patch scripts archived; do not use them as build steps.

### Gate
- Tests fail on the known current blockers, proving they are honest.
- CI runs automatically and reports clearly.
- No test clicks hidden UI.

**Size:** Medium.  
**Why before fixes:** otherwise we cannot prove 10/10 later.

---

# Phase 2 — Make the 12-level campaign completable

**Goal:** a human can finish the whole campaign. This is the first real milestone.

### Work, in order
1. Move covenant/relic screens out of `#upgrade`; verify visible human flow.
2. Unify arena schema to one format; validate every world; fix Jonah/Daniel/Elijah/Hezekiah bounds.
3. Give Joshua/Gideon/Hezekiah bosses a proper state machine and kill path; make both Gideon kings targetable correctly; use `winGame()` consistently.
4. Fix Elijah trench exit condition.
5. Fix retry for later levels so it restarts the correct flow, not David waves.
6. Fix NaN/undefined stats: Mighty Men `spiritGain`, Hezekiah allies, and schema-test every stat used by code.
7. Fix Goliath stone throw as a true enemy projectile that can hit the player fairly, with telegraph and dodge window.
8. Move `tickPassives()` into the gameplay update, independent of post-processing/quality.
9. Add async flow cancellation/run IDs; make pause stop story timers, `sleep()`/`until()` and scheduled callbacks correctly.
10. Normalise and validate saves/settings on load/import; reset clears v1 and v2; decide preview-unlock behaviour deliberately.
11. Wire feat unlocks for all 16 feats or remove/rewrite unachievable feats.
12. Add upgrade panels to later levels or redesign spoils so they always have a purpose.
13. Map music for runs 7–12 (new tracks, intentional reuse, or synth by design — but no 404s).
14. Fix level-card art reuse or label reuse intentionally; preferably unique art per level.
15. Fix control conflicts: camera/parry/execute/sling keys; delta-time camera rotation; ignore game keys while typing in text fields.
16. Fix attacker-token leaks, Fire Chariot kill handling, Level 1 spawner farming/delay, and other verified combat-state bugs.

### Gate — Milestone 1: “Completable”
- All 12 levels: start → play → pause/resume → lose/retry → win → next/menu, by human-visible flow.
- Covenant, relic, upgrade, feat and save flows work.
- No console errors, NaN HUD values, missing music/art requests or softlocks in the test pass.
- Delight plays a build and confirms it feels like the intended campaign order/story.

**Size:** Large.  
**Delight needed:** playtest the completable build; approve progression/preview rules.

---

# Phase 3 — Combat, story fidelity, accessibility and game feel

**Goal:** move from “it works” to “it feels finished and true.”

### Work
- Decide parry/lock-on/execution: fully wire them into input, damage, HUD, tutorials and balance — or remove the buttons and claims. No dead advertised systems.
- Implement or rewrite every covenant/relic effect so description matches behaviour.
- Balance each hero, enemy, ally, boss, wave, spirit ability, upgrade economy and difficulty curve. Add difficulty options if needed for accessibility.
- Make story mechanics match story promises:
  - Daniel/lions should not feel like ordinary humanoid melee if the counsel says no weapons.
  - Jericho should honour the seven circuits/wall fall fantasy.
  - Gideon night raid should include confusion/stealth/trumpets/torches identity, not only a normal fight.
  - Samson pillars, Jael tent, Elijah fire, Jonah belly and Hezekiah siege should each have a distinct playable identity.
- Scripture/story review: references, wording, sequence, counsel cards, win text; remove duplicate/dead text keys.
- Tutorial/onboarding per control scheme; first-time prompts that disappear correctly.
- Accessibility: reduced motion, focus styles/dialog semantics, associated labels, aria states, live regions, readable HUD text sizes, canvas accessible name, working subtitles setting, colour-independent indicators.
- Audio polish: music transitions, SFX layering, volume settings, narrator only if real files and quality exist; no silent broken feature.
- Camera polish: pitch where needed, prop collision/occlusion handling, lock-on that assists without fighting the player.

### Gate — Milestone 2: “Finished single-player”
- A new player can learn, play and finish without developer knowledge.
- Every advertised system works as described.
- Delight approves story/scripture feel and difficulty.
- Accessibility checklist passes.

**Size:** Large.  
**Delight needed:** story/scripture approval, difficulty and feel playtests.

---

# Phase 4 — Architecture refactor without breaking the game

**Goal:** make future changes safe and fast. This happens gradually, after behaviour is protected by tests — not as a risky rewrite first.

### Work
- Split `game.js` by domain in small steps: config/data, save/settings, input, audio, rendering/quality, actors/AI, combat, UI/screens, worlds, level flows, multiplayer client.
- Introduce a clear game state machine with consistent phase names and transitions.
- Make levels data-driven: one validated definition per level for hero, world, arena, waves, boss, music, art, story, upgrades, feats.
- Centralise resource disposal: geometries, materials, textures, mixers, listeners, timers.
- Remove dead code, duplicate manifests/screens/registrations, unused imports and overlapping historical patch logic.
- Archive `scripts/patch_*.js` as history; keep only reproducible build/check scripts.
- Update README, controls, deployment docs and credits to match reality.
- Add code ownership notes so another developer can understand the project.

### Gate
- Same Phase 2/3 tests still pass after each extraction.
- No file is a 10k-line single point of failure for normal changes.
- A new level or balance change can be made through data/config without hunting through unrelated systems.

**Size:** Large, but spread across later phases.  
**Rule:** refactor only behind tests; behaviour first, beauty second.

---

# Phase 5 — Main-game performance and asset optimisation

**Goal:** ELAH feels smooth on real target phones and loads respectably on Nigerian mobile networks.

### Work
- Set and enforce budgets for: initial download, per-level download, requests, texture GPU memory, draw calls, triangle count, FPS and frame-time spikes.
- Lazy-load level music/art/models; do not preload what the menu does not need.
- Compress/optimise hero and environment models; add LODs where actors multiply.
- Convert suitable textures to GPU-compressed formats (KTX2/Basis) with fallbacks; share LOD textures instead of duplicating embedded copies.
- Reduce god-ray/bloom/composer cost; ensure Medium is truly medium and Low is truly low.
- Audit point lights, standard materials, `frustumCulled=false`, shadow casters and per-frame allocations.
- Pool/reuse vectors, arrays and DOM lookups in hot paths; profile enemy separation/ally targeting.
- Fix world-switch disposal so repeated levels do not leak GPU/CPU memory.
- Proper HTTP compression, cache headers, range support for audio where the server is used; CDN-friendly hashed assets for web.
- Test on low/mid/high Android, iPhone Safari, desktop Chrome, slow 4G/3G throttling and low-storage conditions.

### Gate
- Agreed FPS and load budgets pass on target devices, with recorded evidence.
- Adaptive quality downgrades quickly and visibly recovers playability.
- No level switch memory growth trend over repeated play.

**Size:** Medium–Large.  
**Delight needed:** help choose/test on real phones available to target players.

---

# Phase 6 — Realism: integrate properly or keep it honest

**Goal:** Realism either becomes a real part of ELAH or stops pretending to be one.

### Decision paths
**Option A — Optional preview (recommended first):** label it clearly, add return navigation, exclude or include it deliberately in mobile, and optimise it as a showcase.
**Option B — Integrated mode:** share save/settings/progress, apply to selected levels, and meet the same performance gates as the main game.
**Option C — Remove from production:** keep in development until it can meet gates.

### Work for A/B
- Tiered assets: Low/Medium/High texture and model sets; Low must not download High assets.
- Await critical textures/models before “Tap to begin”; honest loading progress.
- KTX2 textures, compressed human model, shared LOD textures, deferred nonessential detail.
- Fix instancing to include all model primitives and clone materials where colour differs.
- Bokeh/depth-of-field only where device class can afford it; faster adaptive downgrade.
- Shared settings/save/return flow if integrated; clear preview labelling if not.
- Mobile bundle includes it fully and tested, or excludes its assets and hides the link.

### Gate
- Realism load/GPU/FPS budgets pass on target devices.
- No broken link in web/PWA/Android.
- Player understands whether it is preview or main mode.

**Size:** Medium for honest preview; Large/XL for full integration.

---

# Phase 7 — Server and security rebuild

**Goal:** online features cannot be used to crash, cheat, impersonate, inject script or steal files/data.

### Work
- One HTTP router; serve only an allowlisted public directory; confine paths and symlinks; security headers; correct MIME/cache/compression/range handling.
- Replace hand-rolled WebSocket handling with a maintained library or fully spec-compliant implementation: masking, fragmentation, size limits, UTF-8, ping/pong, close handshake, origin checks.
- Strict input validation everywhere: types, lengths, ranges, enums/allowlists for name, hero, level, mode, chat and every message.
- Escape user content; render names/chat/leaderboard with `textContent`/DOM nodes, not `innerHTML`.
- Authentication/session identity appropriate to scope: guest session at minimum, accounts if leaderboard prestige matters; no self-asserted identity for ranked results.
- Match sessions: server-issued, single-use, expiring, bound to player/session/level; client actually requests and submits them; no fallback secret; constant-time signature checks.
- Database persistence outside web root with atomic updates, backups, migrations and deletion/moderation paths.
- Rate limits, connection/room/message limits, idle timeout, heartbeat, abuse logging and alerting.
- Privacy: policy, data minimisation, retention, deletion, block/report/moderation for names/chat, store-compliant UGC controls.
- Deployment hardening: non-root container, `.dockerignore`, health endpoint, graceful shutdown, pinned dependencies/actions, least-privilege CI, staging environment, rollback.

### Gate — security
- Path traversal, XSS, forged score, replayed token, oversized payload, message spam and room abuse tests fail safely.
- No secrets/source/scores/room state are web-readable.
- Leaderboard accepts honest results and rejects forged/replayed results.

**Size:** Large.  
**Delight needed:** hosting/database account ownership and privacy/moderation decisions.

---

# Phase 8 — Multiplayer correctness and fairness

**Goal:** co-op/PvP actually work as advertised, or the advertised scope is reduced honestly.

### Work
- Server-authoritative outcomes: damage, enemy/boss HP, victory/defeat, wave spawns, PvP hits, position sanity, cooldowns, range and state checks.
- Message allowlist only; no generic relay of arbitrary client events.
- Room lifecycle: create/join/leave/rejoin, previous-room cleanup, join-after-start rules, host migration, single start, lobby changes only in lobby.
- Reconnect/resume with session token and state snapshot; heartbeat and stale-player cleanup.
- Co-op content scope: either define waves/bosses for every advertised level or clearly limit co-op to supported levels/modes.
- Fix double-applied damage, enemy snapshot indexing, boss sync, double-spawn transitions.
- Interpolation/prediction where needed so remote players/enemies move smoothly without trusting clients.
- Invite links with unpredictable codes and private/public room choice.
- Load/abuse testing: many rooms, spam, disconnect storms, slow clients.
- Moderation tools: mute/block/report, name filtering, chat limits.

### Gate — Milestone 3: “Safe online”
- Two or more real clients can create, join, play, disconnect/reconnect, finish and leave cleanly.
- Cheating tests cannot forge damage, victory, spawns or scores.
- Multiplayer works from web, PWA and Android against the configured production server — or is hidden where unsupported.

**Size:** Large/XL depending on advertised scope.

---

# Phase 9 — PWA, Android and release engineering

**Goal:** players can install, update and keep playing without broken links or stale builds.

### Work
- One manifest, correct theme/icons/maskable artwork, screenshots/shortcuts if useful.
- Versioned service-worker precache generated from the real build; exclude API responses; bounded runtime cache; update prompt/reload flow; offline test from fresh install.
- Build allowlist: publish only runtime web files, not server/scripts/Android sources.
- Capacitor hardening: disable cleartext/mixed content/WebView debugging in release; review backup/FileProvider scope; align versions; increment version codes.
- Release signing, AAB build, Play Console readiness, privacy/data-safety declarations, target SDK compliance.
- Icons, splash, store screenshots, description, credits/licences, support contact.
- CI: tests, asset checks, security checks, build artifacts, least-privilege permissions, pinned actions, no masking `npm ci` failures.
- Staging → production promotion, rollback plan, release notes, crash/error monitoring with privacy consent where required.

### Gate — Milestone 4: “Release candidate”
- Fresh web/PWA/Android installs work; update from previous version works; offline behaviour matches claims.
- Signed release artifact builds reproducibly in CI.
- Store/web listing claims match the shipped game.

**Size:** Medium–Large.  
**Delight needed:** store/hosting accounts, signing ownership, listing approval.

---

# Phase 10 — Final QA, playtest, polish and launch

**Goal:** prove 10/10 with players and devices, not only with code.

### Work
- Closed beta with target players, including low-end Android and mobile-data conditions.
- Full campaign playthroughs by humans; boss/difficulty tuning from completion/death data and feedback.
- Accessibility audit with keyboard, touch, reduced motion, larger text and colour-vision checks.
- Scripture/story/credits/licence final review.
- Crash-free, FPS, load-time, retention and completion metrics reviewed against gates.
- Fix beta blockers; freeze features; only stability/polish changes.
- Launch checklist: backups, monitoring, support channel, hotfix path, rollback, announcement assets, WhatsApp-shareable clips/cards if desired.
- Post-launch: monitor crashes/abuse/leaderboard, weekly triage, patch cadence, no silent breaking updates.

### Final 10/10 gate
- Campaign completable; no known P0/P1 bugs.
- Performance budgets pass on target devices.
- Online security/fairness tests pass, or online is not advertised.
- Realism claims match reality and performance.
- Android/PWA/web release artifacts are signed/versioned/update-safe.
- Tests and CI are green; docs and store listing are truthful.
- Delight has played the release candidate and approved story, feel and presentation.

**Size:** Medium, plus beta time.  
**Delight needed:** beta recruitment/feedback, final approval.

---

# Milestone summary

| Milestone | Meaning | Phases |
|---|---|---|
| M0 Protected baseline | Original safe, scope decided, unsafe online hidden | 0–1 |
| M1 Completable | Human can finish all 12 levels | 2 |
| M2 Finished single-player | Combat/story/accessibility feel complete | 3–5 |
| M3 Honest realism | Preview integrated or clearly optional and performant | 6 |
| M4 Safe online | Server secure, multiplayer fair and correct | 7–8 |
| M5 Release candidate | PWA/Android/web install/update/store ready | 9 |
| M6 10/10 launch | Beta-proven, monitored, truthful claims | 10 |

## What I will deliver at each step

For every phase I will give delight:
- A playable/testable build or artifact where relevant.
- A plain-language report: fixed, tested, still broken, risks.
- Evidence: test results, screenshots/video or device numbers where useful.
- The next decision needed, with my recommendation.
- An updated checklist so progress toward 10/10 is visible.

## First move

Start with **Phase 0 + Phase 1**, then **Phase 2**. Do not start with graphics, new levels or multiplayer expansion. The fastest path to a game people respect and share is: **finishable campaign → polished single-player → safe online → release proof.**
