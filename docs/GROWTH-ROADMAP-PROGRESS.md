# ELAH growth build progress

Delight approved building sequentially without waiting for approval between
items (2026-12-23). Guardrails remain: strict locking, single-player first,
online hidden/disabled by default, realism optional preview, no merge to
main, no public deploy/signing/submission/spending, no unlicensed assets.

## 1. Retention core — built

- Mighty Men: Last Stand replaces the old endless entry point.
- Escalating seeded waves, elite every 3, champion every 5, modifiers.
- Blessing choice 1-of-3 after every wave; effects are wired into stats,
  healing, Spirit, parry window, cooldown and spoils.
- Extraction choice after champion waves with honour bonus.
- Score from kills, wave, survival time, perfect parries and extraction.
- Personal best score/time/parries, Daily Trial best, mastery stars.
- Daily Trial uses a UTC date seed: same wave/blessing plan for everyone.
  Enemy micro-behaviour still uses runtime randomness, so this is not a
  deterministic replay claim.
- Vertical 720×1280 record card via 2D canvas; Web Share file where
  available, download fallback; friend challenge link/code.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth-retention/`
  (visible UI clicks; QA hooks only to clear waves/force death).

## 2. Combat feel + premium visual slice — in progress

Implemented in Three.js with existing assets only:

- Golden-hour Valley of Elah environment tuning.
- Hero face/rim fill light following the player in the Valley.
- Instanced distant birds and brook glints for foreground/background depth.
- Idle breathing, weight shift and cloth-skirt sway; reduced-motion safe.
- Animation crossfade timing by action class (locomotion softer, attacks
  and hits crisper).
- Attack lunge, max-combo tracking, existing hit-stop/shake/sparks retained.

Honest limit: this is a stylised-realism polish slice, not photoreal or
COD-level human fidelity. The current single hero GLB, shared animation set,
procedural costume/face system and lack of licensed mocap, facial
blendshapes, hair cards, cloth simulation, unique hero sculpts and PBR
texture sets are the ceiling. Premium-human next asset pipeline:

1. Licensed/original hero sculpts per major character with LODs.
2. PBR skin/cloth/leather/bronze texture sets, KTX2 compression.
3. Facial blendshapes, eyes/teeth, hair cards, beard variants.
4. Mocap or authored animation library: locomotion, combat, injury,
   victory, idle life, cloth/hair secondary motion.
5. Modular biome kits with baked lighting/probes and destruction states.
6. Device lab measurement on low/mid Android and iPhone Safari before any
   engine-rewrite decision.

No unlicensed asset was added. Realism preview asset provenance remains a
separate launch blocker if that preview ships publicly.

## 3. Social-ready local systems — built

- Friend challenge codes/links encode mode, seed, score, wave, kills,
  seconds and warrior name; paste/open from the Season panel or open link
  then start Last Stand/Daily.
- Local warrior/group/church/clan profile and group code.
- Local leaderboard data model and display; best score never lowered by a
  weaker run.
- Weekly boss rotation with playable seeded launch.
- Season/event structure with end date.
- Analytics hooks are local-only, capped, and never sent automatically.
- Public online remains hidden/disabled. Co-op endless blocker: existing
  server co-op is David/Valley-only and public social needs delight's
  hosting, accounts, privacy, moderation, anti-cheat and launch decisions.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth-social/`.

## Remaining sequence

4. Book II — built as 12 playable chapters (13–24), unlocking strictly
   after chapter 12 and then one-by-one. Each has a story card/verse,
   objective, covenant choice, three combat stages, named elite/boss
   finale, allies, win/lose/retry and mastery recording. Environments use
   existing world systems plus chapter-specific instanced overlay, tint
   light, hero look, music/art reuse; this is not yet 12 bespoke biome
   kits or unique card art/music. Browser sampling reached play in
   chapters 13 and 24 with 24 level cards and strict locking intact;
   full human balance playthrough remains required.
5. Final integration — local tests/bundles/docs done; branch push/CI
   verification recorded in the coordinator report.

## 6. Book III — built (growth continuation)

- Chapters 25–36 playable under strict locking after chapter 24, then
  one-by-one: Elisha/Dothan, Esther, Nehemiah, fiery furnace, Ezekiel
  (symbolic), Jonah/Nineveh, Peter prison, Paul shipwreck, Paul/Ephesus,
  Stephen, seven churches (symbolic), New Jerusalem (symbolic).
- Each has story/verse/objective/hazard, covenant choice, three stages or
  Stephen's 50-second non-combat endurance (attack/sling disabled; dodge,
  parry, witness), named finale, win/lose/retry and mastery recording.
- Distinct hero looks, tint light and instanced prop overlays
  (palace/wall/fire/bone/wave/chain/lamp/crystal) over existing worlds;
  music/art reuse remains an honest limit, not bespoke biome kits.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth2-book3/`
  — 36 cards, chapters 25/36 locked on fresh save, play reached in 25, 36
  and Stephen with nonCombat=true, zero console/exception/failed requests.

## 7. Endless variety — built

- Menu variants: Adullam Defence (wild/cave, shield bias), Valley Waves
  (archer bias), Lions' Den Endurance (den, Daniel, no weapons, 35-second
  timed waves), Jericho Breach (captain bias/dust), Dagon's House (temple,
  Samson, pillar tremors), plus original Last Stand.
- Distinct objective/hazard text, hero/world/allies, enemy bias, score
  multiplier and healthy-wave bonus. Daily Trial rotates variant by UTC
  date while keeping the same daily seed for everyone.
- Per-variant best records; share card, challenge code/link and results
  carry variant identity and remain backward-compatible with old codes.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth2-book3-endless/`
  — visible variant menu, Lions' Den play with nonCombat=true, Daily
  rotation to Valley on 2026-12-23, zero console/exception/failed requests.

## 8. Premium/human + environment depth — built within asset ceiling

- Deterministic per-actor variation: skin/tunic/hair/trim colour jitter,
  build/height silhouette variation, beard-length variation, headband or
  sash accessories; existing face shapes, blinking, brows, jaw, hair/beard
  meshes and costume/armour kits remain the base.
- Eye material glint (lower roughness, higher environment intensity),
  subtle idle gaze/head sway, hit/death head and torso recoil, existing
  breathing/weight-shift/cloth sway and animation crossfades retained.
- Hero face/rim fill now follows play in campaign and endless variants.
- Book II/III overlays gained instanced backdrop pillars, arena ring and
  drifting atmosphere particles (90 Low / 220 higher), plus existing tint
  light and prop kits. Perf budgets still pass.
- Honest ceiling unchanged: one shared hero GLB/animation library and
  procedural costume/face system cannot equal COD/photoreal humans.
  Licensed/original hero sculpts, PBR sets, facial blendshapes, hair cards,
  mocap/authored animation, cloth simulation, bespoke biome kits and device
  lab evidence remain required for that claim. No unlicensed assets added.

## 9. Social/season depth — local-only, built

- Six season objectives with progress and cosmetic title rewards (no power,
  no paid randomness): chapters, endless runs, score, parries, extractions,
  shares/challenges. Current cosmetic title shown in Season panel.
- Weekly boss now rotates boss + endless variant + modifier; launch uses
  that variant locally.
- Group/church/clan export code (`ELAHG1.…`), copy, import and merge that
  never lowers an existing member's score/wave. Records remain on-device;
  no fake server leaderboard or public online was added.
- Local analytics funnel summary: chapter clears, endless starts/finishes,
  finish rate, extractions, shares/challenges, share rate, imports and
  group saves. Events are capped/local and never sent automatically.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth2-final/`
  — objectives/funnel/weekly variant visible, group save/export/import
  merge succeeded, zero console/exception/failed requests.

## 10. Growth continuation final integration

- Campaign is now 36 chapters; endless has six variants including Daily
  rotation; visual/human variation and biome atmosphere are in; season,
  group sharing and local funnel are in. Public online remains hidden and
  disabled, realism remains optional preview, strict locking remains.
- Remaining honest limits: human/device balance and FPS, bespoke Book II/III
  biome kits/unique art/music, premium asset pipeline, co-op endless and
  public social/leaderboards pending delight's hosting/accounts/privacy/
  moderation/anti-cheat decisions, signing/store launch decisions.

## 11. Bespoke biome kits, Books II–III — built (growth round 2)

- 24 distinct procedural biome families for chapters 13–36 (Nile, Red Sea,
  Sinai, Jordan, Ai, Gibeon, Hebron, Michmash, Adullam, Keilah, Ziklag,
  praise valley, Dothan, palace, wall, furnace/Babylon, dry bones,
  Nineveh storm, prison, shipwreck, Ephesus, Stephen, seven churches,
  New Jerusalem), each with its own palette, sky/fog/lighting, weather
  particles, hazard ring and at least four prop types.
- Original procedural Three.js only — no external or unlicensed assets.
  Instanced prop sets, deterministic placement, Low-quality count scaling
  (0.55×, 130 particles vs 340), colliders only on major side props.
- The kit builder (`js/core/biome-kit.js`) is lazy-loaded only for
  chapters 13–36 so the initial shell budget did not grow; sampled kits
  measured 846–2,971 triangles and 10–16 meshes in browser QA.
- Honest ceiling: kits dress the shared base worlds with bespoke
  geometry/atmosphere; they are not bespoke terrain meshes per chapter,
  and base-world silhouettes can still show at the edges.

## 12. Unique card art + music motifs — built

- Chapters 13–36 each get unique procedurally generated SVG card art
  (biome palette gradient, silhouettes, icon, chapter number) generated
  in-repo at runtime; no external images. Book I keeps its existing art
  (shared-art warning for Book I remains).
- Recorded tracks are still reused across chapters; an original
  procedural WebAudio motif layer (per-chapter root/tempo/scale, kinnor
  plucks + pad + rim) now varies chapters 13–36 under the recorded track.
  This is variation, not 24 unique recorded scores.

## 13. Character premium pass — built within ceiling

- Hero signature props (Esther crown/sceptre, Nehemiah trowel, Paul/
  Ezekiel/John scroll, Peter keys, Stephen palm, Elisha mantle, Caleb
  staff, Jonathan bow, Jehoshaphat harp), shoulder mantles, arm bands.
- Enemy tell rings (red melee / amber archer) that flare during windup;
  boss intro with horn, shake, warning toast and brief cinematic framing
  (reduced-motion safe); victory dance pose for player and allies.
- Ceiling unchanged: shared base rig/animation library, no new mocap,
  facial capture or unique hero meshes — stylised polish, not photoreal
  or COD-level human fidelity.

## 14. Co-op Last Stand (invite/dev only) — built, still hidden

- `coop-endless` room mode behind the existing gates only
  (`ELAH_ONLINE=1` server + `?online=1` client); public UI stays hidden
  and the server refuses public endless rooms (private/invite only).
- Server-authoritative: deterministic seeded waves, elite every 3,
  champion boss + adds every 5, blessing choices issued and applied by
  the server (heal/might/guard/swift/endure), proximity revive with
  server range validation, server score (kills/wave/time/revives).
  Forged blessings, duplicate choices and client damage claims rejected.
- Two-client tests cover public-room refusal, wave spawn, blessing sync,
  once-per-wave enforcement, wave advance, revive and score.
- Not a public launch: hosting, accounts, privacy, moderation and
  real-network playtest decisions remain delight's.

## 15. Retention polish — built

- Next-goal home panel with mastery stars/title ladder; first-fight
  onboarding toast; 6-second canvas clip export (WebM/MP4 via
  MediaRecorder, share or download, honest unsupported fallback).
- English/Yorùbá toggle for key menus/objectives. Yorùbá strings are a
  draft explicitly marked as needing delight's review — not a full
  localisation claim.
- Settings panel now scrolls instead of overflowing under the install
  banner.
- Browser evidence: `~/workspace/games/elah-qa/2026-12-23/growth3/`
  (next-goal, Yorùbá settings, 24 unique SVG cards, biome screenshots
  for chapters 13/14/18/26/28/36, zero console/exception/failed).

## 16. Growth round 3 — Book I art/motifs, terrain, character, beta, store, Yorùbá

- Book I chapters 1–12 now have unique procedural SVG card art (bespoke
  silhouette masks: valley/river/wall/columns/den/fire/sea), per-chapter
  WebAudio motifs (root/tempo/scale + harmony/drum layers) and lazy
  dressing-only biome overlay (terrain rings/path, silhouette mask ring,
  background crowd, particles; no colliders, so campaign flows/escape are
  untouched). Shared Book I JPG card art deleted (165 KB); shared-art
  warning removed honestly — unit test proves 36 unique SVG cards.
  Card-art data URIs are quoted in CSS (unquoted data URIs rendered blank;
  found by browser screenshot, fixed).
- Terrain/base-world differentiation for 13–36 (and Book I dressing):
  concentric ground rings, worn slab paths, field rows, river/sea/furnace/
  gold channels, street grid, palace carpet, wall parapet, prison/den bars
  and rim, ship deck planks + rails + sea, pit/altar/cave rims and steps,
  silhouette skyline mask ring, instanced background crowd actors with bob.
  Hazard zones are real: water slows the player (0.62×), furnace heat
  warns then ticks damage; colliders only on major side props/rails/wall.
  Honest ceiling remains: procedural overlays dress shared base worlds;
  they are not bespoke terrain meshes, and SwiftShader screenshots are
  not device/FPS evidence.
- Premium character pass 2 (procedural/original only): nose/ears/jaw forms,
  hair locks, beard braid, layered chest armour, cloak panel, belt pouches,
  knee guards, per-kind proportions, weapon trails during swings, impact
  squash/recoil, boss phase 2/3 presentation (horn/flash/toast, speed/damage
  step) for generic/growth bosses. Ceiling unchanged: shared rig/animation,
  no mocap/facial blendshapes/unique sculpts — stylised polish, not
  photoreal/COD human fidelity.
- Human beta readiness: Settings → Beta Feedback & Diagnostics (nothing
  auto-sent; copy/download report with version, level/world, FPS, quality,
  DPR, draw calls/tris, CPU ms, load ms, device cores/memory/screen,
  settings, recent log, tester text), beta checklist, save-backup note,
  44–48px targets, touch-action polish. Audit + session script:
  `docs/BETA-READINESS.md` (audit at 30db845; P0 report/diagnostics items
  above implemented after it — human/device beta still required).
- Store/launch prep only (nothing published): `docs/STORE-LAUNCH-PREP.md`
  (36-chapter/endless copy, privacy/data-safety draft accurate to hidden
  online + local-only analytics, unrelated-history reconciliation plan),
  original procedural icon variants + 1024×500 feature graphic in
  `docs/store-assets/`, real gameplay screenshot capture set via
  `tests/store_screenshots.js` with provenance README (headless
  Chromium/SwiftShader Low — recapture on device before listing).
- Yorùbá draft expanded to settings/objectives/results/feedback keys
  (EN/YO key parity unit-tested; prompt localisation for
  stage/wave/boss/survive/protect/defeat/seconds). Review sheet for
  delight: `docs/YORUBA-REVIEW.md` — draft, not final translation.

## 17. Beta P1 + balance/QA sequential pass

- Visible build `2.0.0-beta.1` in menu/settings/diagnostics; local-only
  error ring (error + unhandled rejection, sessionStorage, last 20) in
  beta report; boot failure now offers RETRY + COPY ERROR REPORT.
- Accessibility: 44px chrome targets, subtitle/toast decoupling,
  subtitle size, high-contrast HUD, camera sensitivity (touch/gamepad/
  keyboard/gyro), keyboard remapping with duplicate swap + reset,
  gamepad-disconnect auto-pause with input clearing.
- Difficulty: Story/Warrior/Mighty (damage taken/dealt only; progress
  and strict locking unchanged).
- Objective/boss audit: Books II–III protect/hold/ambush/assault/
  endurance stage compositions and stage-2 rules; boss kind selects
  profile; growth bosses summon guard adds at 67% HP.
- Balance simulation across 36 chapters + endless variants:
  `docs/BALANCE-SIMULATION.md`, `npm run test:balance` (model/bot only).
- Performance/load split: multiplayer `net.js` is dynamic-import only
  and removed from critical SW precache (online hidden by default).
- Save migration, PWA update (install waits → SKIP_WAITING → activate
  clears old caches) and co-op endless reconnect/host-migration tests.

## Sequential QA/objective pass (2026-12-23)

- Objective mechanics are now real systems, not labels: protect companions are
  genuinely targeted and can be rallied by standing beside them; hold requires
  staying in the ring (contested = slower, outside = decay); ambush flankers
  reveal after 7s for Spirit; assault momentum rewards 3 kills in 9s; Stephen
  endurance uses a prayer ring/composure and non-combat Spirit prayer (heal,
  clear arrows, no damage). Execute/posture-break/ally kills are blocked in
  non-combat chapters/variants.
- Six boss patterns (guard-caller, shield-wall, archer-rain, charger, duelist,
  zealot) trigger on phase changes in chapters 13–36 and endless champions;
  growth boss HP is on the HUD and remaining adds rout when the champion falls.
- Procedural non-verbal effort voice layer (swing/hurt/dodge/parry/execute/
  boss/rally/prayer) — WebAudio only, no samples, no synthetic speech.
- Performance: frame median/p95/long/worst in beta diagnostics, squared-distance
  enemy separation, preallocated biome crowd temps. Initial shell budget was
  raised ~12KB raw/+~3KB gzip for these systems; precache budget still passes.
  SwiftShader timings are not device FPS evidence.
- Honest bot/QA evidence (`tests/growth_wins_browser.js`, seeded mid upgrades
  sword/bow/bronze/men/staff/sling level 2, visible card/covenant/blessing/
  extraction clicks, documented `?bot&l=N`, `qaSpeed`, `qaRender`, `botMenu`;
  no win/hurt hooks): **chapters 13–36 all won** (Stephen 0 kills), zero
  console errors/exceptions/failed requests in every batch. Endless variants
  laststand/adullam/valley/lions/jericho/dagon each reached wave 3 (Lions'
  Den 0 kills), zero errors. This is bot evidence only — human/device beta
  balance and feel remain required, especially hold chapters 15/35 where the
  bot finished on low HP.
- Local preview package: `npm run package:preview` builds an allowlisted web
  bundle zip + instructions + beta pack + SHA256SUMS into
  `~/workspace/your_files`. No public deploy.

## 18. Provenance, moderation, procedural pipeline, Android/history audits

- Realism provenance audit completed per file: 131/131 realism-only files
  (13.66 MiB) are unverifiable from repository evidence, so the default
  public web bundle now excludes the realism preview and all realism-only
  assets, matching mobile. Source preview remains local/dev only
  (`?realism=1`, `ELAH_REALISM_DEV=1`, or `--include-realism-dev` bundle);
  it must not ship publicly until files are verified or replaced.
  Evidence: `docs/REALISM-ASSET-PROVENANCE.md`.
- Moderation/admin local/dev tools built without public enablement:
  persistent hashed-session reports, name/chat filters with separator/leet
  variants, server mute/block enforcement, client block/mute/unblock/
  unmute commands, leaderboard flag/hide/restore review, loopback-only
  token-gated admin API and explicit-opt-in local CLI. Public online
  remains hidden/disabled. Evidence: `docs/MODERATION-ADMIN.md`.
- Original procedural actor pipeline prototypes built: parametric
  hero/enemy/champion/witness rigs, 12-clip animation library with
  sampling/blending/additive life, deterministic original hero/enemy GLB
  generation (5,668/5,836 triangles, 12 clips each), and a dev preview
  that parses both GLBs. Preview/GLBs are excluded from public/mobile
  bundles pending visual/device integration approval. This is stylised
  pipeline work, not photoreal/COD fidelity.
- Android CI readiness audit: 13 pass, 4 warnings, 1 blocker. Workflow,
  SDK/version/hardening/bundle gates are ready; dispatch was not attempted
  because the stored token lacks Actions: Read and write. Signing,
  package-id confirmation, versionCode bump and device evidence remain.
- History reconciliation dry-run script/docs only: read-only comparison
  and options, no refs/index/worktree/commits/merges/pushes written.
  Main and roadmap histories remain unreconciled pending delight's choice.
- Regression at this stage: `npm test` green (232 honest project checks,
  40 Node tests, perf budgets pass); public web and mobile bundles both
  61 files / 7.93 MiB with realism/procedural prototypes excluded.


## 19. Dev arena, replacement preview, moderation UI, packs, a11y, compression

- Procedural actors integrated behind `?dev=1` + `ELAH_DEV_ARENA=1` in one
  arena with high/medium/low LODs, actor-count/detail controls, benchmark
  and screenshots. Nine actors: high 382 meshes/51,276 tris, medium
  382/21,514, low 337/10,739. SwiftShader only, not device FPS.
- Original procedural scene prototype preview (mannequin actors — not realism, see CHARACTER-QUALITY-GATE.md) built from generated
  actors/textures/terrain/instancing only; dev-only and bundle-excluded.
  It is a stylised replacement candidate, not photoreal/COD fidelity.
- Moderation dev UI added over the loopback token-gated admin API:
  reports/actions/scores, resolve/dismiss, mute/block, hide/flag. Public
  online remains hidden/disabled.
- Beta invite/recruitment pack, feedback triage templates, Android
  versionCode/package decision pack (no change without delight), and Play
  listing final draft added.
- Accessibility/localization expansion integrated: expanded EN/Yorùbá draft
  i18n helper, Reduce Flashes and Sound Captions settings/live region,
  localized accessibility/HUD aria labels. Yorùbá remains draft for review.
- Asset compression audit/gate added; Node server now brotli/gzip
  compresses text/GLB/HDR with encoding-aware ETag and raw Range responses,
  saving about 868 KB on hero GLB gzip transfer (more with brotli).

## 20. A11y/i18n, character quality gate, security refresh, beta triage

- Accessibility gaps closed: screen-reader gameplay announcements
  (polite status + assertive alert live regions; pause/resume, wave,
  boss intro/phase, low health throttled, victory/defeat, level
  unlocked, controller connect/disconnect), southpaw+large combined
  touch layout, forced-colors (Windows High Contrast) CSS, and a WCAG
  contrast gate (`scripts/check_contrast.js`, 15 pairs, in `npm test`).
- i18n draft expanded 205→212 keys (EN/Yorùbá parity) and migrated to
  more surfaces: touch/difficulty/quality/subtitle segments, pause
  extras, rotate/story-skip, beta refresh/privacy note, gyro/camera/
  difficulty labels, win/lose buttons. Yorùbá remains draft for review.
- Character quality gate (`docs/CHARACTER-QUALITY-GATE.md`): delight
  asked whether procedural arena images look human — honest answer no,
  they are humanoid mannequin prototypes, not premium human. Dev-only
  `character-compare.html?dev=1` close-ups (full/face/hands) compare
  hero GLB (20,389 tris, 17 clips) vs procedural prototype (5,916 tris)
  with proportions/face/hands/material/animation criteria and a
  licensed/original sculpt+rig+PBR+hair+facial+mocap pipeline plan.
  Procedural actors are NOT integrated into David/campaign; the
  procedural scene is no longer called a realism replacement without
  the prototype caveat. Premium characters need artist/licensed work.
- Security/privacy audit refresh (`docs/SECURITY-PRIVACY-AUDIT-2026-12-23.md`):
  headers mirrored to `vercel.json`, CSP meta in index/credits,
  loopback-only bind by default (`ELAH_HOST` opt-in), Docker image
  excludes realism/dev/moderation, save-import migration only for
  pre-v2 saves, toastText for device/file-derived strings, SW precache
  now includes statically-imported vendor addons (offline boot).
  Remaining delight decision: strip vs keep QA query gates
  (`?bot`/`?online=1`/`window.__elah`) in public builds.
- Beta feedback import/triage local tool (`scripts/beta_triage.js`,
  `npm run beta:triage`): parses in-game reports, redacts contacts,
  classifies category/severity, dedupes by fingerprint, emits
  markdown/CSV/JSON log. No network/tracker.

## 21. Hero GLB presentation, Valley polish, public QA strip

- Delight visual correction applied: procedural actors stay dev-only,
  never campaign. Campaign presentation work is on the sculpted hero
  GLB only. Removed primitive nose/ear/jaw/hair-lock/beard-braid/
  knee-sphere overlays that made the sculpted base look toy-like.
- Costume layers on the sculpted base: folded/hem-trimmed skirt,
  woven diagonal sash + leather strap + bronze ring, tapered displaced
  cloak, rounded pouches; cloth weave shader detail, skin/cloth/metal
  roughness separation, env-map intensity, softer camera-side hero
  fill, less orange sun/hemi, closer/lower combat camera (giant
  framing unchanged), longer locomotion/idle animation blends.
  Hero variants remain costume/skin/hair/accessory on the same base.
- Valley/David environment: terraced camp ridges (tents/hosts sit on
  ground, not a cliff), branched olive trees with irregular canopies,
  clustered bushes, finer grass, smoother rocks, tent doors/poles,
  wavy banners, standard-material brook, calmer host materials.
- Close-up evidence for delight review: `docs/hero-presentation/`
  (David full/face, hero variants, Valley) via
  `tests/hero_presentation_browser.js`. Headless SwiftShader only —
  shape/material judgement, not device FPS or photorealism. Honest
  ceiling unchanged: stylised-realistic, not COD/photoreal; premium
  humans still need licensed/original sculpt pipeline + delight
  visual approval.
- Public QA strip: `scripts/strip_qa.js` removes `?bot`, `?qaSpeed`,
  `?qaRender`, `?botMenu`, direct `?l=N` jump, `window.__elah`,
  `?online=1`, `?realism=1`, `?dev=1` from web/mobile bundles by
  default (manifest `qaStripped: true`, `--check` re-verifies).
  `--dev-qa` retains source behaviour for local QA builds only.
  Strict locking, hidden online and dev-only realism now hold even
  if a player edits the URL. Source/browser tests keep the bot/hook.
- Accessibility/i18n: Reduce Flashes now caps bloom pulses, lightning
  flash/bloom/god-rays and grade flash; HP/boss progressbars with
  localized labels; boss-tell sound caption; wider focus-visible;
  subtitle-size scaling for toast/prompt; invalid label-for removed;
  already-translated keys wired (variants, season/Adullam, horde-over,
  blessing, win/lose titles, remap, PWA banners, touch aria);
  EN-revert bug fixed. Referenced i18n keys 55→74 (ratchet-tested).
  Yorùbá remains draft for delight/native review.
- Beta triage integration: pause → REPORT A BUG opens Settings beta
  box; diagnostics gain date/time, wave/variant/boss, standalone,
  input, UA; triage parser reads them plus DPR/frame-p95/settings,
  CSV formula-injection guard, option validation, `--summary` counts.
- gltfpack animation-quantization prototype: **not run** — no
  gltfpack/gltf-transform encoder is installed locally and installing
  one needs delight approval (no spend/install in this round). Gate
  and success criterion remain in `docs/ASSET-COMPRESSION.md`;
  hero2.glb untouched.

## 22. Character-reference pass, CC0 base prototypes, a11y/beta/security

- David/Goliath second iteration on existing CC0 sculpted base: David
  younger/finer curls/slimmer, Goliath beard strand breakup, quieter larger
  armour plates, neutralised Valley exposure/saturation, grounded versus
  staging, spear ~3.4m, consistent named-hero identity. Still not reference
  fidelity: adult base face, displaced hair/beard masses, scalloped pauldrons.
- Deborah translated default and Esther regal translation applied to
  looks/gear/captures; no felt/glasses/phone/modern fashion. Delight can
  overrule Deborah toward literal felt.
- Blender/MakeHuman/MPFB not installed; Blender/MPFB direct downloads 403
  and /tmp too small. MPFB v2.0.18 source clone succeeded; only CC0 bundled
  assets read. Original generator produced dev-only David/Goliath base
  prototypes (youthful 1.65m / massive 2.55m, 53 bones, 8 clips, LOD0/1/2,
  hair/beard cards, PBR-ish procedural textures, manifest/hashes, three.js
  posed validation). Base prototypes only, not final/wired/public/mobile.
- Accessibility/i18n/security: labelled leaderboard/multiplayer dialogs and
  controls, forced-colors completeness, referrer/CSP frame-src parity,
  one EN/Yorùbá-draft key. Beta triage redacts secrets/invite codes/URL
  queries, Unicode fingerprints, bounded hostile input, clean CLI errors.
- Verification: npm test green (70 Node tests, 241 project checks, contrast,
  perf/asset budgets); character/public-bundle browser evidence in report.
  Remaining references: Moses/Elijah, Samson, Philistine soldier, Valley
  environment; unlabeled mapping and Deborah literal choice remain delight's.

## 23. Blender obtained; Deborah/Esther CC0 bases; leaderboard/dialog fixes

- Blender 4.2.0 tarball via OCF mirror into ~/workspace/tools (apt approval
  timed out, not retried; no spend/account). Headless Cycles CPU renders
  (Eevee blocked: no libEGL) via scripts/blender_render_prototypes.py.
- CC0 generator now four characters: Deborah/Esther female bases with
  facial morphs, long-curl/sleek-bob hair, robe/gown shells, earrings;
  1K procedural PBR textures all four, LOD texture caps. Dev-only,
  bundle-excluded, crude bases — not premium, not campaign-wired.
- Leaderboard strings localized (8 leaderboard.* keys, Yorùbá draft);
  lb-modal/mp-modal focus trap (open focus, Tab trap, Escape, restore).
- Still need Moses/Elijah, Samson, Philistine, Valley references.

## 24. Character eye/hair/brow/skin fix; reset i18n/privacy

- Generator: UV eyeball spheres (iris/pupil/limbal/catchlight), eyelid
  arcs + lashes, tapered brow strand cards, scalp caps, layered curl/
  bob/beard strand cards, low-specular hair materials, richer skin +
  vertex-colour warmth; Blender SSS evidence renders recaptured.
  Honest grade ~3.5-4/10 vs references: eyes fixed, hair/beard still
  card-like, skin still smooth. Dev-only, not campaign-wired.
- Reset progress localized (label + confirm, Yorùbá draft) and now
  deletes backup-before-import + quarantine save copies; anchor
  preventDefault. Settings/block lists preserved.
- Still need Moses/Elijah, Samson, Philistine, Valley references.

## 25. Per-character Blender pass; bundle/a11y/i18n/security batch

- Characters: scripted sculpt displacements, curve-ribbon hair/beard/
  bob/brows, collar trims, 2K skin/cloth PBR (Goliath pores/wrinkles/
  scars). Blender refine script: sculpt-smooth + Cycles bake-check +
  GLB round-trip export verified (53 bones, 8 actions, all four).
  Three.js browser validation all characters x LODs, zero errors.
  Honest grade ~4/10 vs references; procedural ceiling reached, hand
  sculpt/commission next. Dev-only, bundle-excluded, not campaign.
- Security/bundle: shared bundle_exclusions module, mobile full-tree
  final scan + QA-strip assert, secret-file denylist widened.
- PWA: post-processing chain precached (cache elah-v7), offline
  Medium/High keeps bloom. A11y/i18n: 14 more localized aria-labels,
  menu.endlessVariants (222 keys, Yorùbá draft), aria-atomic prompt/
  toast, credits.html CSP/referrer/focus parity.
- Still need Moses/Elijah, Samson, Philistine, Valley references;
  Deborah mapping choice remains delight's.

## 26. Commission brief; beta robustness, hazards, pause recap, security caps

- Character direction: scripted/procedural work is at its ~4/10 ceiling;
  no further card tweaking. `docs/CHARACTER-COMMISSION-BRIEF.md` prepares
  (no spend/contact) a paid David test-slice-first commission on a CC0
  base, licensed-asset shortlist criteria (extractable-GLB licence is the
  gate; ordinary marketplace royalty-free is not enough), technical spec,
  IP/provenance contract points, budget tiers for delight's decision, and
  acceptance tests. Still need Moses/Elijah, Samson, Philistine and Valley
  references, Deborah literal/translated choice, unlabelled-reference
  mapping, and budget/artist decision.
- Deborah/Esther obvious-defect fixes only: generator ribbon side vector
  now radial/tangent-to-skull; Deborah long curls gained a scalp cap and
  wider forehead exclusion; Esther detached fringe ribbons deleted (the
  lowered scalp-cap edge forms the fringe) and bob roots sit on the skull
  ellipsoid; prayer clip now keys hand pronation + finger curl with elbows
  in. Prototypes regenerated (dev-only, bundle-excluded, still ~4/10).
  Campaign Deborah headband raised; Esther circlet/earrings tightened and
  sceptre angled upright clear of the skirt.
- Beta: paste-text save import beside file import (shared validation,
  confirm, backup-before-import), dated/progress save export filename,
  Settings session summary, WebGL context-loss pause + reload/copy-report
  overlay, and one-time storage-failure warning instead of silent loss.
- Gameplay/environment: hazard zones are rectangles matching the visible
  river/sea/furnace/gold channels (not small circles); heat timer decays
  outside the channel (no instant re-entry tick) with localized toast +
  caption; gold "glory" channels now grant Spirit. Valley brook gained
  instanced reeds and wet-bank stones from existing materials.
- A11y/i18n: pause dialog shows current objective + remapped-controls
  recap; objective prompts are announced to screen readers on change;
  next-goal and best-summary localized (Yorùbá draft); remapping rejects
  reserved movement/camera keys (also enforced when normalizing imported
  settings) and remap labels are localized.
- Security: bundle final scan is now extension-allowlist based and rejects
  stray html/json/txt in asset/audio dirs; challenge/group imports are
  capped/sanitized (score/wave/kills/seconds, mode/variant/seed validated)
  so a crafted code cannot poison the local board.
- Perf ceilings raised minimally with recorded reason in
  `scripts/check_perf_budget.js` (+~8.2KB raw shell for the above; no new
  assets). Public online stays hidden/disabled; nothing merged, deployed,
  signed or submitted.

## 27. Beta/security robustness batch (no delight/device/spend needed)

- Leaderboard parity for the 36-chapter campaign: run tokens, score
  submission and board queries previously capped at level 12, so Books
  II–III wins could never submit if online is ever enabled. Server now
  accepts levels 1–36 with per-chapter kill/time plausibility (Stephen
  34 is non-combat: near-zero kills, 40s minimum) and the chapter-name
  hero tokens the client actually sends. Co-op/PvP room levels stay
  1–12 (David-only co-op unchanged); public online stays hidden.
- Moderation admin hardening (audit remaining item): failed admin auth
  is rate-limited (10/min/IP, still 404 for the first attempts),
  authorized admin use has its own 120/min bucket, and every successful
  admin mutation — HTTP API and local CLI — appends a bounded,
  persistent audit entry (action/actor/time/detail, cap 1000, no
  tokens) returned in the admin snapshot. Pre-audit stores still load.
- Imported-save/group/challenge integrity: `done` keeps only real run
  keys (+ `adullam_forge`) so junk keys cannot inflate finished counts;
  mastery stars clamp to 0–3 per chapter; daily/variant bests keep only
  real date/variant keys; analytics data is bounded like the write path
  (key shape, 64-char strings, finite numbers); player/group/row names
  strip control/bidi/newline spoofing; group-code paste is length-capped
  like challenge codes; score/objective/season math survives
  NaN/Infinity/hostile state (objective dt clamped to 1s).
- Anti-freeze core: `angDiff` reduces modulo (Infinity/huge angles hung
  the old subtract-loop), NaN actors recover to arena centre, flow
  `sleep(NaN/Infinity)` resolves instead of busy-looping/hanging,
  `until()` gives up after ~5s of a throwing predicate instead of
  softlocking, press queue ignores unknown actions and clock rewinds.
- Shell size: these core changes add ~2.3KB raw; combined with the
  parallel a11y/menu work the perf-budget ceilings need one minimal
  documented raise at integration (precedent §26) — not raised here to
  avoid colliding with that work.

- Accessibility batch: 12px read-to-act text floor (touch labels 10px
  fixed-button exception), contrast pills for wave/goal/boss/FPS,
  cinema-skip/locked-card/season/leaderboard contrast raised (27/27
  contrast pairs), short-height menu footer/widening, numeric FPS pill
  with aria-label (badge previously never updated when F9 HUD hidden),
  keyboard/gamepad menu focus on PLAY, Yoruba labelled DRAFT. Short-height
  browser pass (`tests/short_height_browser.js`) verifies PLAY fully
  visible/hittable without scroll at 640x360/740x360/844x390/915x412;
  real-device pass still needed.

## 28. A11y/environment close-out (P1-2/3/6/10; P1-5 narrowed)

- `prefers-contrast: more` shipped (solid backing, undimmed notes,
  stronger focus ring) funded by deleting dead overridden CSS; batch
  is byte-negative in `index.html`+`style.css`, no perf ceiling raised.
- 12px text floor completed incl. story-skip, verse refs, level-card
  arc chip and hidden-online MP labels (10px touch labels and
  decorative logo clamp remain deliberate exceptions); gold-button
  focus ring fixed; save-backup group labelled; leaderboard
  close/tabs 44px; decorative/duplicate HUD text aria-hidden.
- P1-10 short-height menu re-verified (`test:short-height` pass,
  640×360–915×412, headless). Contrast gate 27/27.
- P1-5 remainder is `js/game.js` wiring only: MP mode-card
  keyboard/pressed state, leaderboard tab selected state, level-card
  done announcement, toggle label association — required before
  online is ever unhidden. Yorùbá remains DRAFT; SR/device pass and
  native review still outstanding. Strict locking and hidden online
  unchanged; nothing merged/deployed/signed/submitted.
- Gameplay/beta (P1-8/P1-12): first canvas finger owns camera drag
  (later fingers cannot steal), pointercancel/lost-capture handled,
  combat/push holds track pointerId sets so one lift/slide-off cannot
  cancel another finger, gamepad push no longer overwrites touch push,
  blur clears stuck inputs. Facilitator session summary tracks chapters
  attempted/won, starts/retries, deaths, endless runs, elapsed, quality/
  fps in Settings + beta diagnostics export (page-load only, never sent).
  Synthetic multi-touch browser test 18/18 (not a real-device claim).
  Perf ceilings minimally raised (+1.2KB raw/+0.6KB gzip) after
  dead-code reclaim; no new assets/requests.

## 29. Store/moderation/save integrity batch (hidden-online hardening)

- Moderation: report cap evicts closed before open + one-open-report
  dedupe per reporter→target→reason (flood cannot evict others' open
  reports); action trimming preserves active mute/block and the
  unmute/unblock cancelling them; score flags capped; snapshot limit
  clamped (`slice(-0)` dumped the store).
- Leaderboard: per-chapter retention (top 100 × 36) replaces global
  top-500 that would evict low-kill chapters; duplicate-id submissions
  idempotent; persist-failure rollback exact for scores/nonces; both
  stores size-bounded/validated on load, `.bak` 0600, directory fsync.
- Anti-spoofing: zero-width/bidi controls stripped from chat/notes/
  report fields; duplicate cookies first-wins; rate limiter survives
  NaN limit/window and prunes expired buckets periodically.
- Save import: junk `done` keys filtered before the cap so they cannot
  evict real progress; group rows dedupe best-per-name before cap;
  daily-best dates calendar-shaped; junk analytics dropped.
- No `js/game.js`/`index.html`/`style.css` changes (parallel P1-5 work);
  `js/core/save.js` +231 B shell for the import fixes — perf ceilings
  are the coordinator's integration call, as in §27. Online stays
  hidden/fail-closed, realism dev-only, strict locking unchanged.

## 30. P1-5 accessibility close-out

- MP mode cards: radiogroup/radio semantics, aria-checked, roving
  tabindex, Arrow/Home/End/Space/Enter keyboard pattern.
- Leaderboard: tablist/tab/tabpanel, aria-selected, roving tabindex,
  automatic activation. Dialogs remain unreachable while online hidden.
- Level cards announce completed/locked/selected (aria-label +
  aria-current); strict locking untouched.
- Settings toggles: visible localized labels programmatically
  associated (label for + aria-labelledby); clicking label toggles.
- Perf ceilings minimally raised for P1-5 + save-import shell growth;
  no new assets/requests. SR/device pass still outstanding.

## 31. Level-card i18n + colour-vision tell shapes

- Level-card state words localized EN/Yorùbá DRAFT (9 `level.*` keys):
  aria-label completed/locked/selected, visible lock line and the
  locked-card dialog; `applyLanguage()` re-renders card states on
  language switch. English copy byte-identical; strict locking
  untouched. Yorùbá wording listed in docs/YORUBA-REVIEW.md for
  delight/native review.
- Colour-vision cues: enemy tell identity is now shape, not hue —
  dashed shrinking ring = melee windup/parry timing, turning ¾ arc =
  archer aim, breathing square ring = vulnerable/execute (persistent
  marker for the full window). Reduced Motion / Reduce Flashes stop
  pulse/rotation, leaving static distinct shapes. No new assets or
  draw calls. Human CVD/device check still required.
- Beta-readiness doc corrected: P1-8, P1-12, colour-vision, Yorùbá
  DRAFT label and numeric FPS checked with dated device caveats;
  partly-shipped items annotated, genuinely open items left open.
- Perf ceilings minimally raised (+~1.8KB raw/+~0.8KB gzip shell,
  +3.1KB precache for lazy i18n strings) with reasons recorded.

## 32. HUD/gamepad/touch/narrator beta close-out + environment integrity

- HUD Size slider 80–150% scales wave/goal/badges/bars/FPS/combo/prompt
  (subtitle size still owns story/toast/prompt text; pause/mute keep
  44px). Gamepad press-to-bind remapping (buttons 0–11; D-pad/menu
  confirm/back fixed), Invert Camera Y, Left-Stick Camera; all
  persisted, EN/Yorùbá DRAFT, in beta diagnostics.
- Touch-action: inputs/textareas/selects/contenteditable and scrollable
  screens regain native touch/selection; canvas/touch controls stay
  `touch-action:none`. Narrator toggle disabled N/A behind
  `NARRATOR_RECORDINGS_AVAILABLE=false` (no recordings ship, no
  synthetic voices; stored preference preserved, one-flag re-enable).
- Environment: dressing-only Book I biome kits no longer create gameplay
  hazards; water animation frame-rate independent; Sinai lightning
  honours Reduce Flashes; overlay GPU resources disposed on rebuild;
  Furnace palm prop and run-28 world parity fixed.
- Integrity: chapter counts exclude `adullam_forge` (no 37/36),
  dailyBest keeps newest 90 days, shared names strip zero-width/bidi
  spoofing, server wave name rendered as text.
- Device caveats: real-controller remap/invert/left-stick, touch
  text-selection/settings scroll and 150% HUD on small landscape
  phones still need human/device evidence.

## 33. P0 beta report/save + Helmet + erase-all + content-keyed SW cache

- Beta report: category/severity/frequency, report ID/timezone, full
  where/progress/settings/device/input snapshot, FPS min/median, AQE
  state/history, 20 errors with stacks, 30 timestamped log entries;
  clipboard failure selects diagnostics for manual copy. Triage parser
  reads report ID/category/player severity/frequency.
- Save Backup moved to top of Settings; reset export-first warning with
  Cancel opening/focusing Export; local-date/level export filename;
  import confirm/toasts localized EN/Yorùbá DRAFT. Separate erase-all
  removes every `elah*` local/session key (shared-device privacy);
  ordinary reset semantics unchanged.
- Gameplay: Goliath's Helmet (and Brook stone) relic wave-start hooks now
  fire once on campaign finale entry, so the Helmet choice is no longer
  dead in Levels 1–6; covenant hook is not double-fired.
- PWA: builders stamp SW cache name with a hash of precached contents
  after QA stripping (`scripts/sw_cache.js`); forgotten manual cache
  bumps can no longer serve a stale shell.
- `tests/check_project.js` dead trailing gate fixed (summary/exit moved
  to EOF). Perf ceilings minimally raised with recorded reason.
- Still delight/device gates: P0-6 freeze/version/link, human/device
  beta, references/budget/Deborah/mapping, Android/history/online/Yorùbá.

## 34. Collider leak + storage persistence + gate parity + P0-6 pack

- Bug: biome-kit prop colliders accumulated in the shared `COL` array
  across retries and same-world chapter switches (invisible phantom
  blockers). Kits now own their colliders; `disposeBiomeKit` removes
  exactly those (idempotent, base-world colliders untouched), and
  `growthOverlay` gained the flow/level/world race guard Book I
  dressing already had. Unit test covers build→dispose→rebuild and
  chapter switch counts.
- Save durability: first successful save requests
  `navigator.storage.persist()` once; diagnostics report
  persisted/denied/unsupported so an eviction loss is explainable.
  (No mid-level spoils checkpointing: `resetRun` reloads coins from
  save, so naive checkpointing would create a farm-and-retry loop.)
- Gates: CI now also runs public-bundle + short-height browser gates;
  CSP `frame-src 'none'` added to server + Vercel headers with a
  parity check across meta/server/Vercel surfaces.
- Docs truth: README/preview/public-bundle/store-copy/status aligned
  to 36 chapters, content-keyed SW cache, realism excluded from
  public preview. `docs/P0-6-FREEZE-DECISION-PACK.md` prepared for
  delight (freeze point, version scheme, channel, wave shape,
  placeholders, hotfix policy) — nothing decided or deployed.
- Still delight/device gates: P0-6, human/device beta,
  references/budget/Deborah/mapping, Android/history/online/Yorùbá.

## 35. i18n/a11y completion + controls batch

- All 288 i18n dictionary keys wired to real surfaces (256 literal
  references + goal/endless template families); `localizePrompt`
  word-swap retired for templated prompt/objective keys; ratchet test
  fails on any unreferenced key. English copy preserved; Yorùbá DRAFT.
  Bespoke story/verse/boss-name copy remains English in Yorùbá mode.
- First-run flash warning (once, persisted, EN/Yorùbá draft, offers
  Reduce Flashes), caption/SR completion, bounded toast/caption/SR
  queues, and in-game accessible confirm dialog replacing native
  `confirm()` for reset/import/erase.
- Movement/camera keyboard remapping in the existing grid
  (swap-on-conflict, reset, reserved fixed keys; arrows/QE defaults
  preserved), touch opacity slider, hold-vs-toggle push/sprint,
  gyro single-listener/permission/calibration/sensitivity guard.
- Device caveats: real assistive-tech, gyro sensor/permission,
  controller/touch and Yorùbá native review still required.

## 36. Gameplay/beta/environment/security audit batch

- Strict locking: unknown/soon level runs are never "open" and have no
  next run (`js/core/level-nav.js`); previously `isOpen({}, 99)` was true
  (findIndex -1 fell through the first-level exemption) and
  `NEXT_RUN(99)` wrapped to level 1.
- Save integrity: `dailyBest` keys must be real calendar dates
  (2026-02-31 / non-leap Feb 29 dropped); `__proto__` bool-map keys are
  refused explicitly.
- Server (online still hidden/fail-closed): oversize request bodies are
  drained without buffering after the 413 reject (chunked bodies could
  grow memory unbounded); static file stream errors fail one response
  instead of crashing the process; leaderboard/moderation stores recover
  from `.bak` when the main file is missing (not just corrupt), the
  first persist after recovery no longer copies a corrupt/missing main
  over the good backup, and failed persists no longer leak temp files.
- Net client (hidden online): a socket closing/erroring/timing out
  before open now rejects the connect attempt instead of caching a hung
  promise every lobby action waits on; session fetch has a timeout;
  storage access is guarded and corrupt seq/block/mute values sanitised.
- PWA/environment: SW activation deletes only `elah-*` caches (shared
  origins keep other apps' caches), asset matching is scoped to this
  worker's cache (no version mixing from a waiting update), offline
  navigation fallback serves the shell only for shell URLs (credits
  stays credits), and a future-dated install-prompt dismissal no longer
  suppresses the prompt forever.
- Tests: unit (level-nav, dailyBest, net connect), server security
  (chunked oversize drain, backup recovery, temp-file leak), moderation
  (backup recovery), PWA (cache scope, navigation fallback).

## 37. Sprint toggle refinement + templated story/boss i18n framing

- Sprint toggle: latch turns on only in the escape stage, unpaused,
  while already moving; combat/menu/cinematic attack presses and
  stationary taps do nothing, tap again turns off, and stopping/hiding/
  tiring ends it (no surprise auto-resume). Hold mode unchanged.
  Latched push/sprint buttons expose `aria-pressed` in toggle mode.
- i18n framing only (288→300 keys, all referenced, ratchet enforced):
  sequence/verse-reference/boss-intro/boss-phase/HUD sprint-hide-roll-
  stamina labels localized EN/Yorùbá DRAFT; names, titles, story prose
  and scripture remain English. Escape buttons' accessible names now
  swap with their visible SPRINT/HIDE/ROLL labels and restore on exit.
- Refused locked level switch no longer cancels story timers
  (`bumpFlow` after the strict-locking guard).
- Perf ceilings minimally raised with recorded justification
  (sprint helpers/wiring + lazy dictionary); no new assets/requests.

## 38. One-hand mode + visible HUD/combat label i18n

- One-hand touch layouts (`one-right` / `one-left` in Settings › Touch
  Controls): stick and every combat button (attack/sling/dodge/parry/
  lock/execute/push) cluster in one thumb arc on the chosen side;
  tapping empty screen attacks (touch, no drag) so the thumb never has
  to cross the screen. Persisted/validated like other layouts;
  synthetic browser test asserts every control centre sits on the chosen
  side of midline for both hands. Real-device thumb-reach pass still
  needed; camera drag still needs a second finger or lock-on.
- Visible labels localized EN/Yorùbá DRAFT (+28 keys, all
  referenced, ratchet enforced): HP badge (normal/wounded/critical/
  fallen), boss badge (vulnerable/phase 1 armoured/phase 2 enraged),
  combat button spans (weapon names track level/Jael loadout; escape
  keeps SPRINT/HIDE/ROLL), endless wave tags (DAILY/WEEKLY BOSS/
  CHAMPION/ELITE), goal cave default, one-hand settings labels/note.
  Wave/story titles, boss/hero names and scripture stay English.
  Language switch resets the HUD cache so badges re-render immediately.
- Perf ceilings minimally raised with recorded justification
  (one-hand CSS/wiring + lazy dictionary); no new assets/requests.
- Audit fixes (read-only audit, each reproduced first): endless score
  time is active play only (pause/panels/hidden no longer inflate
  daily/group scores); a `?challenge=` link applies once and is
  stripped from the URL instead of hijacking later menu starts; server
  movement budget caps at slack + 0.5s credit (idle cannot bank a
  full-arena teleport; MP tests now walk in honest steps); corrupt
  moderation store fails online closed; leaderboard rank is per
  chapter; save import checks the write and never claims success or
  reloads into the old save on failure; hold objective honestly reads
  "hold the ring or rout the host"; SW shell navigation is cache-first
  so a deploy cannot mix new HTML with old assets or defeat the
  update prompt. Regression tests for movement, rank and SW nav.

## 39. Audit batch: endless exit, overlay teardown, cross-tab, SW, server

Two read-only audits (gameplay/beta/environment/security +
a11y/i18n/controls) against `2e152b3`; every item below was reproduced
from source first. No character work, no P0-6 decision.

- **Endless abandon soft-lock (P1):** Pause → RETURN TO ADULLAM left
  `G.isEndless` set, so the next campaign death suppressed the
  lose/retry screen forever. Central `exitEndless()` now runs on
  Adullam entry and every full `resetRun` (title/campaign start).
  Growth browser test now abandons via visible pause UI and asserts
  the flag/overlay are cleared; it also dismisses the first-run flash
  warning that had been blocking it since §35.
- **Biome overlay leak (P1):** hazards/colliders/visuals survived
  world and mode switches (invisible furnace heat in endless, chapter
  dressing inside same-world Last Stand). Single
  `clearBiomeOverlay()` (remove + dispose + null + hazard/collider
  teardown) runs on world build, endless start, title, Adullam, level
  switch and overlay rebuild; `updateWorld` additionally gates on
  `BOOK2_OVERLAY.parent === W`. `disposeBiomeKit` clears hazard zones.
- **SW precache poisoning (P1):** asset stale-while-revalidate put
  next-deploy responses into the old worker's versioned cache, mixing
  new assets with the old shell after a deploy (the §38 navigation
  fix, for assets). Precached paths are never runtime-put now;
  runtime media still SWRs. VM test proves both halves.
- **Cross-tab clobber/resurrection (P1):** a stale tab's next
  `writeSave` overwrote another tab's progress/import, or resurrected
  erased data. A `storage` listener adopts the other tab's
  save/settings (erase included, normalised) and re-renders
  title/summary/settings. Mid-run quality still applies on reload.
- **Endless hero immortal (P1, found by the growth browser test):**
  variant hero replacement (`new Actor(variant.hero)`) never set
  `hp`, so damage produced NaN and the player could not die in most
  endless variants (Daily Lions' Den reproduced it). `Actor` now
  defaults `hp = maxHp = 100`; enemies/allies overwrite as before.
- **Fight Again variant (P2):** replaying Adullam/Lions'/Dagon/
  Jericho/Valley/Weekly silently became plain Last Stand. The variant
  (and weekly seed) now carries through; browser-asserted for Daily.
- **Daily date (P2):** scores were filed under the finish date, so a
  run crossing UTC midnight marked the next day's Daily done. The
  start date is captured from the seed (`G.dailyKey`) and recorded.
- **Settings labels (a11y):** twelve `<label for>` pointed at
  `<button>`s — invalid, and clicking the label never toggled
  anything despite the pointer cursor. `for=` removed (aria-labelledby
  already names each toggle; gyro-calibrate gained one), label clicks
  now activate the row's toggle or focus its segmented control.
- **Server (online still hidden):** corrupt moderation now fails the
  whole score API closed (503), not just WS/admin; dead co-op players
  can no longer crawl via `state` or pick blessings (revive happens
  at the death position); score submission is one atomic store
  mutation (`submitScore`: nonce + row, single persist, replay
  refused) so a persist failure cannot burn a run token; retry
  re-arms a run token and token resolution is flow-stamped so a stale
  fetch cannot overwrite the current attempt's token.
- **Bundle symlink guard:** both builders refuse symlinks in bundle
  sources instead of following them out of the repo past the
  forbidden-file scan (excluded dev paths are skipped, never followed).
- **CI:** synthetic multi-touch gate (`test:touch`) added beside
  public-bundle/short-height.
- Perf ceilings minimally raised with recorded justification
  (+~1.7KB raw shell after label reclaim; no new assets/requests).
- Known remaining audit items, not in this batch: client block/mute
  lists key on ephemeral player IDs (online-only; needs a stable
  server-exposed identifier decision before public online).

## 40. A11y/i18n/controls/beta audit batch (2026-12-24)

Second read-only audit (accessibility/i18n/controls/beta UX/docs truth)
landed after §39; its top findings fixed here. No character work.

- **Settings summaries reachable:** `summary` added to the focusable
  selector, so keyboard Tab trap and gamepad spatial nav can open the
  remap / pad-remap / paste-save / beta `<details>` sections (previously
  unreachable — remapping was behind an unfocusable summary). Settings
  and Upgrade now open focused at the top, not on DONE / NEXT WAVE.
- **Generated control hints:** the title-screen hint is built from
  actual state — chapter loadout incl. Books II–III and non-combat
  Stephen (no more Level-1 STAFF/SLING/escape text for chapters
  13–36), remapped keys, touch layout side, sprint hold/toggle mode —
  via `title.hint*` i18n keys (Yorùbá DRAFT); language switch
  re-renders it.
- **Beta report integrity:** report ID minted once and stable across
  preview/copy/download/share; feedback draft (category/severity/
  frequency/text) persists in localStorage across reload/rotation and
  clears after copy/download/share; SHARE REPORT button
  (`navigator.share`, copy fallback) for WhatsApp-first testers.
- **One-hand short landscape:** ≤430px-height media query shrinks the
  one-hand arc; browser test now asserts all centres incl. EXECUTE at
  960×540 and 640×360 both hands, EXECUTE clearing the top buttons.
- **Yorùbá review sheet generated:** `scripts/generate_yoruba_review.mjs`
  regenerates `docs/YORUBA-REVIEW.md` from the dictionary — all 354
  keys (was 70 of 344) — with honest "shipped as labelled draft"
  status; `--check` detects drift; test asserts full coverage.
- **Docs truth:** README Books II–III + New Testament chapters;
  STORE-COPY-DRAFT superseded banner; BETA-PLAYTEST a11y checklist +
  staged 36-chapter exit criteria; CHANGELOG beta-label/P0-6 note;
  stale 288-key counts corrected.
- Perf ceilings minimally raised with recorded justification (§40
  shell/i18n net +2.2KB after removing hard-coded hint strings).
- Verification: 117 Node tests + project checks green; public-bundle,
  short-height and synthetic-touch (incl. new 640×360 one-hand)
  browser gates pass, zero errors. Headless/synthetic only.
- Still open from that audit: instruction-string i18n subset
  (prompts/toasts/Live-Ops/Feats/Upgrade panels), hold-to-attack /
  auto-lock, settings reorder/first-run setup, text scaling beyond
  subtitles, one-hand+large combination. Yorùbá remains DRAFT.

## 41. Instruction i18n + controls/a11y completion (2026-12-24)

Remaining §40 items built. No character work, spend, contact, merge,
deploy, sign, submit, public online, or P0-6 decision.

- **Instruction-string i18n subset:** prompts, core toasts, Live-Ops,
  Feats and Upgrade panels localized EN/Yorùbá DRAFT. Dictionary
  354 → **499 keys** (145 net new; obsolete `menu.season` removed so the
  Live-Ops button no longer flip-flops between two English labels).
  Feat/upgrade descriptions use explicit keys; dictionary English is
  byte-identical to source data (unit-tested). Feat/upgrade names, KJV
  refs, season/boss/modifier/objective names, story and scripture stay
  English. `docs/YORUBA-REVIEW.md` regenerated (499 keys). The settings
  language note still says "key menus and objectives" — widening that
  claim is delight's copy decision, flagged not silently rewritten.
  Also fixed: game `prompt()` shadowed `window.prompt`, so copy-challenge
  fallback and MP quick-chat could never open a native dialog; fallback
  is now a localized toast, MP chat uses `window.prompt` (online hidden).
- **Hold to Attack (default off):** direct held-state checks at the same
  attack decision points as tap buffering (idle/move, attack/dodge/parry
  recovery), so maximum DPS is unchanged and release stops immediately —
  no queued repeat presses. Fresh press during play required; holding
  through menu/pause/dialog/push/spirit/hit/escape/non-combat disarms.
  Touch, remapped key, Enter and gamepad; mouse stays click-to-attack.
- **Auto Lock-On (default off):** nearest target within 22, retained to
  34, silent retarget on death/range, manual Lock release suppresses
  auto-acquire for 5s. Audit fixes: delayed-spawn/invisible/gone enemies are no longer
  targetable (`isTargetable`); fleeing enemies remain hittable but are
  not lockable (`isLockable`), stale lock cleared
  on wave clear/reset, `#b-lock` exposes `aria-pressed`, no auto-acquire
  in cinematic/escape. Stephen/non-combat lock remains available for
  camera/dodge framing.
- **Settings reorder + first-run setup:** Save Backup stays at top, then
  Play, Accessibility, Controls, Graphics & Sound, beta, erase-all last
  (no longer beside Export/Import), DONE. Fresh profiles get flash
  warning → setup Settings (banner, language focused) → DONE persists
  `setupDone`; existing users default `setupDone=true` from
  `flashWarningSeen` and are not trapped; interrupted setup resumes.
- **Text Size 90–140%:** `--text-scale` across menus, level cards,
  Settings, panels, prompts/toasts (combined multiplicatively with
  Subtitle Size), pause/win/lose/confirm, covenant/relic/blessing,
  beta diagnostics/inputs, damage text capped at 120%. Subtitle Size
  and HUD Size remain separate.
- **One-hand + large:** `one-right-large`/`one-left-large` thumb arcs;
  geometry reworked so centres stay on the chosen side at 640px width,
  EXECUTE clears top buttons just above the short-height breakpoint,
  and push/parry no longer overlap. Browser-asserted both hands at
  960×540 and 640×360 (synthetic/headless only).
- **Cross-tab settings:** adopting settings now applies touch layout,
  latch visuals, clears held attack, and clears lock if auto-lock was
  turned off; device reduced-motion/shake defaults preserved on erase.
- Perf ceilings minimally raised with recorded justification (§41
  shell +~21.6KB raw/+~4.9KB gzip, precache +~45.3KB incl. dictionary;
  no new files/assets/requests/draw calls).
- Still open: bespoke combat/story instruction toasts, blessing panel,
  Live-Ops modifier/season-objective names, covenant/relic/Adullam/
  endless summary/share-card text (Tier B); Yorùbá native review;
  real-device thumb-reach/text-scale/hold/auto-lock judgement.

## 42. Audit-fix batch (2026-12-24)

Two read-only audits of §41 (accessibility/i18n/controls/beta and
gameplay/beta/environment/security) produced ranked findings. This batch
fixes the clear, bounded subset below. No character work, spend, contact,
merge, deploy, sign, submit, public online, or P0-6 decision.

- **Controls/accessibility:** Adullam keyboard/gamepad interact now works
  (`interact` added to the buffered press queue); gamepad D-pad left/right
  adjusts a focused range/select instead of moving focus away; gamepad B
  cancels the confirm dialog; Escape/B during first-run setup no longer
  marks setup complete, and the focused language control is scrolled into
  view at short landscape heights; turning Auto Lock-On off clears the
  current lock immediately.
- **Hold to Attack:** holding through pause or an open covenant/relic/
  blessing/upgrade/confirm/settings panel now disarms, matching the §41
  documented behaviour.
- **HUD:** the update key now includes rounded Spirit, boss badge state
  (vulnerable/armoured/enraged) and language, so the Spirit bar and badge
  cannot go stale; the Spirit bar exposes progressbar semantics.
- **Endless integrity:** restarting endless clears live enemies, captives,
  extra bosses, spoils, arrows, stones, prompt, Spirit and angel state,
  seats the hero at full upgraded HP, and holds phase `cine` behind the
  covenant panel; earnings are banked (`saveProgress`) when a best is
  recorded, so death/extraction before the upgrade panel cannot lose
  coins/armour/upgrades. Timed/objective-ended enemies are marked dead
  and release attack tokens so they cannot hit after the wave ends.
- **Campaign honesty:** retry resets the run timer and kill count, so the
  leaderboard token measures the retry attempt only.
- **Multiplayer/server (still hidden/dev-gated):** duplicate same-socket
  join/resume is a no-op snapshot instead of destroying the room; many
  legal small WebSocket frames coalesced into one TCP chunk are processed
  (per-frame/fragment caps unchanged, 10,000-frame chunk cap added);
  co-op endless final score is frozen at finish; peer arrow/stone visuals
  use `m.position` (the pool objects have no `.pos`); admin-token compare
  is byte-length safe for multibyte tokens.
- **Moderation:** blocked-term matching is token-based — separator/leet/
  repeated-letter evasion still caught, ordinary words containing a term
  as a substring ("Kyson", "retardant", "the sky's blue") no longer
  blocked.
- **Group records:** merges keep the whole winning record instead of a
  composite max-score/max-wave row; sorting considers 5,000 input rows so
  a champion beyond row 500 is not dropped.
- **Docker:** image build copies/unignores `scripts/sw_cache.js` (required
  by `build_web.js`) and excludes `assets/cc0-prototypes` from the build
  context. Docker build itself was not run in this environment.
- **Finisher flash** honours Reduce Flashes (off) and reduced motion
  (dimmed). Browser-smoke Chrome candidates include the local
  `~/.cache/elah-chrome` install.
- Perf ceilings minimally raised with recorded justification (§42 shell
  +~2.6KB raw/+~0.7KB gzip, precache +~2.4KB; no new files/assets/
  requests/draw calls).
- Still open from the audits (not claimed fixed): one-hand tap-attack
  surface covered by the stick zone; modal focus/input-grace and remap
  focus/Shift collision; beta diagnostics preview/draft polish; Tier B
  instruction i18n (blessing/covenant/relic/Adullam/endless summary);
  ranged multiplayer projectile validation and sequence reset; save
  quarantine/cross-tab resurrection; PWA offline range/query gaps;
  static-serving dev symlink/bundle-hash gaps; trust-proxy/origin
  hardening; lobby atomicity/readiness; FPS/AQE measurement honesty.
  Yorùbá remains DRAFT; human/device/SR evidence still required.

## 43. Audit-fix batch 2 (2026-12-24)

Continuing the §42 audit list. No character work, spend, contact, merge,
deploy, sign, submit, public online, or P0-6 decision.

- **One-hand tap/hold:** the stick zone no longer swallows the promised
  tap-empty-screen attack — a quick no-move tap in the zone attacks, and
  holding the zone still feeds Hold to Attack (`IN.attackZone`); moving
  the stick past 12px cancels both, so movement never attacks.
- **Modal input grace:** held Enter/Space key-repeat is swallowed while a
  dialog/panel is topmost, so a held key cannot choose/buy/retry through
  a panel that opens under it.
- **Remap:** Shift/Tab/F9 join the reserved fixed keys (Shift already
  dodges/sprints; existing Shift bindings normalise back to defaults),
  the fixed-keys note names them EN/Yorùbá DRAFT, and keyboard/gamepad
  remap grids restore focus to the action button after listen/cancel/
  complete instead of dropping focus to body.
- **Gyro calibrate:** label and button no longer share the "Gyro Aim"
  accessible name, and clicking the label focuses the button instead of
  calibrating.
- **Beta report:** diagnostics preview refreshes when Settings opens and
  on every field change (preview matches copy/download/share), clearing
  a sent draft also clears the visible fields, download no longer clears
  the draft (a cancelled save cannot lose the report), and the preview
  is no longer an aria-live region that could announce the whole report.
- **FPS/AQE honesty:** FPS is measured from the raw frame delta (clamped
  only for gameplay), so it can report below 20 instead of bottoming out
  at the 0.05s clamp; AQE does not evaluate while paused or hidden.
- Perf ceilings minimally raised with recorded justification (§43 shell
  +~1.2KB raw/+~0.3KB gzip, precache +~1.3KB; no new files/assets/
  requests/draw calls).
- Still open from the audits (not claimed fixed): extraction/settings
  focus restoration, upgrade-panel focus, Tier B instruction i18n,
  ranged multiplayer projectile validation and sequence reset, save
  quarantine/cross-tab resurrection, PWA offline range/query gaps,
  static-serving dev symlink/bundle-hash gaps, trust-proxy/origin
  hardening, lobby atomicity/readiness. Yorùbá remains DRAFT;
  human/device/SR evidence still required.

## 44. Audit-fix batch 3 (2026-12-24)

Continuing the §43 audit list. No character work, spend, contact, merge,
deploy, sign, submit, public online, or P0-6 decision. Online remains
hidden/fail-closed; multiplayer fixes are launch blockers cleared in
code, not a public-online launch.

- **Large layout / focus:** root cause was a `transition: all` animating button width
  (stuck at base size when the animation timeline is paused);
  `.act` now transitions only transform/opacity/border, so large
  PUSH/EXECUTE measure 116/90px in browser smoke and synthetic touch. Settings captures the opener before hiding its screen and
  close re-shows the opener screen before restoring focus
  (smoke asserts focus returns to SETTINGS after DONE and Escape); dialog close also
  restores when focus fell to body, falling back to the top screen or
  the game canvas (tabindex=-1); upgrade buys keep focus on the bought
  card after re-render. Extraction/blessing/covenant/relic close returns
  focus to the canvas instead of body.
- **Tier B i18n:** blessing/covenant/relic descriptions, panel
  titles/subs/keep/skip/acquired, extraction title/sub, endless summary
  labels/rank/title/challenge, share-card/share-text/challenge text,
  and Adullam hub welcome/sanctum/zone names+descs/advisor counsel/
  Jael/forge/parry-now are dictionary-driven EN/Yorùbá DRAFT
  (499 -> 583 keys incl. horde rank titles, win-screen Adullam
  button and clip share text; ratchet-expanded, review sheet
  regenerated; share-card text shrink-to-fits canvas width).
  Names, scripture and story prose stay English.
- **Ranged multiplayer:** ranged `hit_*` claims removed; the server
  simulates projectiles (alive/fresh-position/facing/kind/cooldown at
  shoot time, swept segment collision, disconnected PvP targets
  immune). Visual attack is melee-only/alive. Sequence: snapshots carry
  `lastSeq`, client adopts it, gap bound stops slot poisoning,
  duplicates get a rate-limited `seq_resync`.
- **Trust proxy / origin:** forwarded headers honoured only from a
  trusted peer (same-host loopback for legacy `ELAH_TRUST_PROXY=1`, or
  `ELAH_TRUSTED_PROXIES` CIDRs); client IP is the rightmost untrusted
  chain entry, validated/canonicalised; forwarded proto uses the
  proxy-observed hop. Origin must match `ELAH_PUBLIC_ORIGIN` or a
  validated allowlist; Host-based same-origin is loopback-dev only.
  Admin requires resolved client loopback too. OPTIONS no longer
  answers while online is off; an unverified static bundle closes
  online as well as static serving.
- **Lobby:** validate-then-commit updates (no partial mutation, error
  returns authoritative snapshot), readiness enforced at start and
  reset on hero/mode/level change and resume, ready/start UI synced
  from snapshots and connection-waiting, ghost rooms unlisted and
  joiner/resumer host migration, MP hero allowlist, endless level
  pinned to 1, room revision + deferred slow-client close stop stale
  snapshot regression, half-close sockets clean up their slot.
- **Save quarantine / cross-tab:** corrupt/future v2 saves are
  quarantined in slots (never stale-v1 fallback); future saves play
  read-only instead of being rewritten as v2; quarantine failure is
  read-only; v1 deleted only after a verified v2 write; future imports
  refused. Cross-tab adoption refreshes the live economy snapshot,
  corrupt/future cross-tab saves and erase-all force other tabs to
  reload instead of resurrecting progress. No quarantine restore UI
  yet — preserved data only.
- **PWA range/query:** hero GLB + post chain are critical precache
  (boot awaits hero; Medium/High import post); cache keys canonicalised
  (query variants share entries); range requests slice cached full
  files into proper 206/416 and background-cache full files on miss,
  never caching a 206; scope-root and non-shell navigation handled.
  SW cache stamp hashes SW logic + every bundle file.
- **Static serving:** bundle verification is exact (manifest list =
  disk list, every hash/size, no symlinks/special files, QA-stripped,
  realism excluded); dev-source real-path gates stop symlink/case
  aliases bypassing realism/dev/moderation gates or crashing on
  unknown extensions; builders reject special files and verify exact
  bundles. Manifest remains self-attested (skew evidence, not a
  signature).
- Perf ceilings: shell +~5.0KB raw/+~1.4KB gzip (Tier B dictionary,
  save/net/focus code); critical precache +hero/post (~1.75MB, 9
  files) with optional ceiling tightened to icons/credits. No new
  assets/requests/draw calls.
- Still open (not claimed fixed): quarantine/backup restore UI,
  two-tab browser evidence, builder symlink functional tests,
  post-start static swap re-verification, multi-instance rooms,
  line-of-sight scenery for projectiles. Yorùbá remains DRAFT;
  human/device/SR evidence still required.

### §45 — preserved-save recovery, two-tab evidence, builder/static hardening, projectile LOS, audit batch (2026-12-24)
- **Recover Preserved Saves (Settings):** backup-before-import + all 20
  quarantine slots are now enumerated with kind/progress/date summaries
  (metadata sidecar for new copies, "date unknown" for older). Valid v2
  and salvageable pre-v2 copies restore through a verified transaction:
  current raw save snapshotted verbatim to the backup slot and read back
  before any write, restored write verified, failure rolls back with
  in-memory state untouched; restoring the backup swaps, so restoring
  again undoes it. Future-version and unreadable copies are export/delete
  only, never restorable. Export copy uses the save-text codec for
  parseable copies and verbatim raw text for unparseable ones. Import
  shares the same transaction (raw snapshot, abort if it cannot be kept,
  no mutate-before-verify). Boot notice + read-only warning direct the
  player to recovery; diagnostics list preserved copies. Reset now
  broadcasts the erase epoch (other tabs reload instead of resurrecting),
  cross-tab adoption re-renders the menu, backup/quarantine storage
  events refresh the recovery list, and focused remap/gamepad/recovery
  controls survive cross-tab re-renders.
- **Two-tab browser evidence:** `tests/save_two_tab_browser.js`
  (`npm run test:save-two-tab`, in CI) runs two Chromium targets in one
  browser context sharing localStorage: save adoption without reload,
  language adoption with focus preservation, recovery classification,
  restore + undo, live delete propagation, corrupt/future cross-tab
  reload + quarantine + read-only, reset epoch with no resurrection.
  Seeded storage is labelled QA setup; actions are visible clicks.
- **Builders:** shared preflight planner (identical web/mobile rules:
  required root files/dirs, symlink/special refusal, excluded trees
  counted via lstat only) + atomic tmp-dir build/swap, so a failed build
  never destroys the previous bundle. Exclusion matching is
  case-insensitive and strips Windows trailing dots/spaces
  (`js/REALISM.js` cannot ship). `--check` rejects manifest symlinks,
  unsafe/duplicate/`../` manifest paths before reading them, and extra
  empty directories. Functional tests: 20 builder cases in `npm test`
  (temp-only root/output override, outside content never shipped,
  previous bundle preserved, excluded-dir/broken/cycle links skipped).
- **Post-start static swap:** public-bundle verification returns an
  in-memory snapshot (64 MiB cap) of verified bytes; the server serves
  only from that snapshot (ETag = verified SHA-256, range/304/HEAD/
  gzip/Brotli preserved). Tampering, deleting, symlink-swapping or
  adding files after startup cannot change responses; restart adopts a
  new build. Manifest size/file-count/path-length caps, dev/realism
  paths rejected in verification regardless of flags, QA-marker scan at
  strip_qa parity. Docker bundle/server are root-owned read-only to the
  runtime user; only `/data` is writable. Manifest remains
  self-attested, not a signature.
- **Projectile line-of-sight:** server stones/arrows stop on the six
  visible Elah boulders (height-aware: chest shots pass over low rocks,
  target-before-cover still hits, nearest target along the segment
  wins, PvP kind is always stone, arena Y bound tightened to terrain +
  jump). Single-player stones/hostile stones/arrows use swept
  segment-vs-cylinder cover with per-collider tops (boulders exact,
  other props inferred from radius; tiny props no longer block chest
  shots), arrows substep against tunnelling, sling aim-assist requires
  line of sight, archers hold fire when cover blocks the lane.
- **Multi-instance guard (no hosting decision):** heartbeat instance
  lock on the data directory plus explicit `ELAH_SINGLE_INSTANCE=1`
  acknowledgement; a second process serves static but online/admin fail
  closed. This is not multi-instance support: rooms stay in-memory,
  stores stay whole-file JSON, shared-filesystem clock skew can defeat
  heartbeat assumptions. SQLite/Postgres/hosting remains delight's call.
- **Audit batch:** swap-safe keyboard remap (shared cameraRight/interact
  pair cannot cascade unrelated bindings on reload; invariant-tested),
  campaign deaths reset per fresh chapter, campaign time is active-play
  only (pause/hidden/panels excluded), retry-from-resume keeps
  cumulative time/kills/deaths and never submits as a full clear,
  win/endless finish idempotent per flow, clip recorder re-entry guard
  + raw timer + track stop + chunk cap, canonical warrior name for
  challenge/leaderboard, PWA banners deferred out of battle + 44px
  install target, friend-challenge link expires on campaign/Adullam
  start, Adullam Forge sequence only on first visit, beta draft kept
  until explicit CLEAR DRAFT, prompt single SR channel with
  length-scaled dwell, lifecycle pause in Adullam + pageshow audio
  resume, MP hero cards are real buttons, invite link preserves only
  `?online=1`, PvP forfeit on leave/timeout, co-op blessing advances
  when remaining players have picked, leaderboard speed retention union
  + `sort=speed` + client fetches both boards, reserved-name filter no
  longer rejects Modupe/Model/Modern/Supporter, WebSocket ping flood
  rate-limited with backpressure guard.
- **i18n:** beta category/severity/frequency options, placeholder and
  checklist, win stats labels, level-card LEVEL/CAMPAIGN/finish-first
  are dictionary-driven EN/Yorùbá DRAFT (583 -> 636 keys incl. recovery;
  ratchet + review sheet regenerated). Names/scripture/story stay
  English; Yorùbá remains unreviewed DRAFT.
- Perf ceilings: shell +~20.7KB raw/+~6.3KB gzip, critical precache
  +~28.3KB incl. dictionary (recovery/LOS/remap/audit code). No new
  assets/requests/draw calls. Minimal raise to measured +~100B.
- Still open after §45 (not claimed fixed): true multi-instance
  rooms/stores (hosting/database decision), admin mutation+audit
  atomicity, local block/mute stable identity, projectile impact
  events/terrain-height enemy centres, boss-pattern/Samson/escape/
  growth-card instruction i18n subset. Yorùbá native review and
  human/device/SR evidence still required.

### §46 — admin atomicity, pairwise block keys, projectile terrain/impact (2026-12-24)
- Admin mutation + audit + idempotency record commit in one persist;
  hide/restore use durable pending intent + roll-forward reconcile;
  CLI takes instance lock; not-found persists nothing.
- Local block/mute uses pairwise HMAC keys (`peer_block_keys`), stable
  for a session pair across reconnects/rooms without exposing session
  identity; legacy ephemeral lists pruned; ambiguous/self refused.
- Server projectiles use exact terrain-height enemy/boss centres,
  gravity, sphere-entry/cover/terrain/range stepping, and exactly-one
  impact/rejected reconciliation. HTTP API shares `onlineReady()`;
  stale-lock takeover and fresh-room seq baseline hardened.

### §47 — modal/input holds, endless/MP authority, audit fixes (2026-12-24)
- Endless blessing/reset leaks cleared; modal dialog stack holds SP
  simulation/input, Enter/Space no longer leak into gameplay, Escape
  does not stack pause, focus restore is stack-aware.
- MP invite first render, preserved-save confirm identity, dynamic
  import retry/degrade, MP visual-only stones/boss authority, corpse/
  bar/boss-death/blessing reconciliation and unanimous extraction.
- Exact client cover interval, clip cap/error, SW `/healthz` bypass,
  leaderboard name/fetch/rank/36 level names, spoils pool merge,
  real endless modifiers/weekly derivation, static compression
  q-values/cache/HEAD/ETag handling.

### §48 — boss/Samson/escape/growth-card i18n (2026-12-24)
- 92 keys added (636 -> 728 EN/Yorùbá DRAFT): boss-pattern
  names/tells + champion toasts, Samson counsel/finale/toasts +
  loadout action aria + Spirit status, escape instruction/tips/
  buttons/toasts, growth-card who/objective/hazard/champion/tips/
  BEGIN/stage/Stephen/prayer. Names/scripture/story/places stay
  English; remap/touch/sprint/push-mode labels fixed; EN
  byte-identical guards, ratchet expansions, review sheet regenerated
  and drift-checked in `npm test`.
- Still open (not claimed fixed): true multi-instance rooms/stores
  (hosting/database decision), Yorùbá native review, human/device/SR
  evidence, character commission route, P0-6 freeze/version/link.
  Public online remains hidden/disabled; nothing merged, deployed,
  signed, submitted, spent or contacted; no character tweaking.

### §49 — audit batch: Adullam, SW data, recovery, a11y, security honesty (2026-12-24)
- Adullam hub movement/action restored (was immobile, zones unreachable);
  entering hub tears down enemies/boss/extraBosses/captives/allies/ESC/
  cine/chariots/projectiles/spoils/angel/objective.
- SW pinned precache hit returns cache with zero fetch; runtime cache
  media/assets only, lazy JS never mixes next-deploy into version cache.
- AudioContext resume on init/unmute/show; WebGL creation failure shows
  reload/copy-report instead of infinite loading.
- Prompt wraps within 92vw, sound caption clears toast, Kishon lightning
  honours flash reduction, volatile countdown prompts SR-throttled.
- Leaderboard `verified:false, plausible:true`; Secure cookie when
  configured origin is HTTPS; bundle directory+extension allowlist;
  erase-all deletes session + elah caches; triage redacts invite
  fragments/codes/cookies/phones; coop hash stripped when MP disabled.
- Still delight/human: multi-instance/hosting, Yorùbá native review,
  human/device/SR/balance, character commission/refs, P0-6, Android,
  history, online launch. Online hidden; nothing merged/deployed.

### §50 — audit batch: erase, boot report, pause, economy, non-combat (2026-12-24)
- Erase-all: narrow `DELETE /api/session` works with online disabled
  (origin/custom-header/rate checks kept, nothing else opens); client
  writes erase epoch before deleting, bounds session/cache waits with
  abort/timeout, re-erases and writes a final epoch so another tab
  cannot resurrect data.
- WebGL creation failure: error recorder is TDZ-safe before `G`
  exists; failure screen copies a minimal early boot report.
- Portrait rotation (rotate prompt) and window blur pause play/hub;
  resume blocked while portrait-covered. Pause key and remapped pad
  pause button unpause. Resize redraws one frame while paused and
  recomputes DPR preserving adaptive-quality fraction.
- Joshua covenant: coins granted at run start only (shrine sets vow),
  unspent bonus tracked, spent first, excluded from `saveProgress()`,
  expired on Adullam/endless finish — no farming into permanent saves.
- Non-combat: covenant pool limited to Elijah/Joshua/Shield, blessing
  pool drops weapon/sling picks in Lions' Den, attack toast names
  Daniel vs Stephen and is localized (728 -> 730 keys, Yorùbá DRAFT),
  sling press routes to prayer feedback.
- README: live site flagged as not this undeployed build; realism
  stated local/dev-only and bundle-excluded.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §51 — audit batch: flash safety, boss HUD, non-combat, beta/security (2026-12-24)
- Accessibility/gameplay: Reduce Flashes alone now caps flash-sprite
  size/duration/opacity and suppresses sparks; growth/endless boss HUD
  is shown/named/badged and hidden on death, Samson finale bar reads as
  pillar progress, diagnostics name growth/endless bosses; Lions' Den
  relic pool drops damaging/dead picks, Stephen covenant pool drops
  Joshua (coins unspendable/unbankable there; Lions' Den keeps it),
  execution/kill are idempotent, growth-environment overlays restore
  base fog/lighting on clear, pointer mute/pause no longer leave focus
  for Enter to retrigger, mute/angel ARIA state stays in sync.
- Beta/i18n: triage keeps real report IDs and parses game phase (not
  boss phase); boot/WebGL copy buttons report success or download the
  report when clipboard is blocked; visible level label, session
  summary fallback, graphics note and unavailable-control titles are
  dictionary-driven (730 -> 741 keys, Yorùbá DRAFT, native review
  still pending); Yorùbá names with combining tone marks (ẹ́/ọ́) are
  accepted as display names.
- Security/PWA (online still hidden/disabled): room resume checks the
  stored slot name against blocks, so a clean supplied name cannot
  bypass a block; common Cyrillic/Greek/Armenian homoglyphs cannot
  impersonate reserved names or evade profanity; moderation admin rows
  carry flagged state plus kills/time, with chapter filter and
  limit/offset in API, CLI `list [level]` and dev UI chapter loader;
  builder output override canonicalises the nearest existing ancestor,
  so a symlinked parent cannot escape temp or enter the build root;
  erase-all asks the active service worker to purge runtime entries
  and repopulate the pinned precache instead of deleting the shell
  and breaking offline play.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §52 — audit batch: beta triage, enclosed endless, a11y, server guards (2026-12-24)
- Beta: category/severity/frequency start at a neutral Choose… option
  (742 keys, Yorùbá DRAFT); structured choices set triage severity
  floors (blank Crash/Save/Softlock + Blocks me = S0, Controls + Blocks
  me = S1), join the dedupe fingerprint, and markdown/CSV output keeps
  report ID, player category/severity/frequency, game wave and the full
  multi-word boss name.
- Gameplay/environment: Lions' Den and Dagon's House endless waves now
  spawn on deterministic slots inside the den/temple instead of the
  open-field jog-in coordinates outside the walls (Daily/Weekly spawn
  positions change for those two variants; open variants unchanged).
  Stephen's non-combat chapter spawns no combat allies, and the
  Ten-Stringed Harp (stagger-only, no stagger source) leaves the
  non-combat relic pool.
- Save/accessibility: another tab's routine save write preserves this
  tab's unbanked mid-run coins/armour/upgrades while adopting banked
  progress; import/restore writes the erase epoch so other tabs reload
  instead of resurrecting replaced progress. Keyboard dialog focus
  scrolls the focused control into view, timed boss dodge/strike
  prompts announce assertively without the objective throttle, and
  portrait Settings segment controls wrap instead of clipping.
- Security (online still hidden/disabled): pipelined frames after a
  strike-close can no longer create permanent zombie rooms, existing
  WebSocket clients are closed on the next message after instance-lock
  loss, and an admin-blocked connected player is removed and closed on
  their next room-scoped message.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §53 — audit batch: Daniel, display levels, teardown, endless, server (2026-12-24)
- Daniel chapter sets non-combat: attack, execute and posture damage
  are gated, sling gives prayer feedback, Spirit keeps the bespoke
  Daniel prayer, and refusal copy names Daniel. Screen-reader
  victory/unlock announcements and preserved-save summaries now use
  display level numbers. Non-combat HUD reads witness/prayer, and the
  upgrade panel filters weapon picks in non-combat modes.
- Actor, lion and chariot teardown disposes owned GPU geometry,
  materials, skeletons, health bars and markers (shared BASE/MAT/cache/
  blob/tell resources kept; sprite geometry never disposed), so long
  endless sessions no longer grow GPU resources per spawn.
- Endless extraction sets phase won/lost so simulation, input and
  spoils stop behind results/menu. Open-field Elah endless spawn depth
  is capped at z=-40, bounding late-wave arrival instead of a ~20s tail
  (future Daily/Weekly spawn positions change for those variants).
- Security (online still hidden/disabled): admin block sweeps silent
  connected players from rooms and start_game rechecks every player;
  erase-all cookie clear accepts exact same-origin Host on a custom
  domain with no configured public origin (Secure on https, cross-origin
  still refused); bundle verification and builder --check reject
  oversized actual files by size before reading/hashing.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §54 — audit batch: spawn visibility, Jericho, results, dialogs, server (2026-12-24)
- Gameplay: alive enemies outside delayed spawn are forced visible, so
  Angel/Jawbone/Fire Chariot cannot create invisible untargetable
  attackers. Jericho endless spawns are capped to z>=-24 (breach side of
  the z=-28 wall); Adullam joins the z>=-40 open-field cap. Daily/Weekly
  spawn positions change for those variants. Spoils drop/collect only in
  play phase, never behind endless/campaign results.
- Accessibility/beta safety: gamepad Start/Select resumes only from the
  actual pause screen, not behind Settings/confirm; each confirm dialog
  has an identity token so deferred i18n loading cannot relabel a later
  destructive confirmation.
- Security (online still hidden/disabled): hidden leaderboard rows use a
  separate bounded retention pool; multiplayer movement Y must stay near
  Elah terrain; unsolicited pong floods are rate-limited while heartbeat
  pong remains free; simulation/heartbeat fail closed and close silent
  clients when online-ready is lost.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §55 — audit batch: beta/save/settings, triage, builder/server guards (2026-12-24)
- Client: language rerender preserves boot/WebGL recovery controls and
  refreshes pause/menu dynamic copy. Corrupt/future v1 saves quarantine
  verbatim with read-only protection; preserved-backup dates update on
  overwrite. Cross-tab settings/mute apply audio, gyro, latch, reduced-
  motion and narrator side effects. Live-Ops group/challenge writes are
  transactional with rollback and no false success. Focused HUD buttons
  keep native Enter/Space and synthetic activation; gamepad remap focus
  restores. Beta diagnostics gate stale endless/boss state, FPS samples
  only live unpaused play, and beta draft/report ID adopt cross-tab,
  persist, and rotate after exported content changes.
- Beta triage: clause/word-boundary classification with defect context
  and broad negation, feedback classified separately from error stacks,
  endless mode/variant/seed/date parsed and output in all formats,
  labelled seeds survive redaction, report-ID dedupe handles edited
  resends, and fingerprints cover full feedback.
- Builder/server (online hidden/disabled): output ancestor containing
  the source root is refused; required-shell and provenance gates agree
  across builder/server including realism-low/med and cc0-prototypes;
  closed moderation reports refuse re-resolution with 409 while
  idempotent replay still succeeds; chat/report have aggregate IP
  buckets in addition to per-player limits; admin moderation API/CLI/UI
  page reports/actions/audit beyond 200 with totals.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §56 — audit batch: world reset, boss phases, save/remap/PWA, server guards (2026-12-24)
- Gameplay/environment: `buildWorld(name, force)` and reset/endless/
  Adullam entry force-rebuild stateful worlds, so Jericho's fallen wall,
  Carmel storm/trench, Gideon/Daniel lights and Lehi heaps cannot leak
  into replay/retry/title/endless. Boss phases gate on growthBoss/
  bossPattern identity (eight ched/egypt bosses were below the old
  420-HP gate and never fired advertised patterns; scaled regular
  endless captains/shields no longer phase). Rout fleeing targets at
  most 30 m and escapes by 7 s; Jericho pattern adds clamp breach-side.
  Ahab chariot, objective ring and jawbone teardown on Adullam entry;
  InstancedMesh buffers disposed in world/actor/cine teardown.
- Client/beta/accessibility: failed import/restore rolls back the prior
  backup slot and preserved-date metadata, not only the current save;
  cross-tab coin/armour deltas clamp at zero/bonus; storage warning
  re-arms after success. Remap capture cancels over confirm dialogs and
  text entry, D-pad cancels pad capture, Pause remapped to A/B no longer
  steals pause-screen confirm/back. Blank beta category/severity/
  frequency parse empty; only known severity words set a triage floor.
  PWA show-when-safe loops carry cancellation tokens, update dismiss is
  per-worker, and SW cache names are registration-scope-scoped.
- Security (online hidden/disabled): Unicode-preserving sanction name
  keys (non-Latin blocks match, mixed-script collisions separated);
  split-chunk profanity concatenations caught without substring false
  positives; action trimming retains cross-identity cancellations;
  report trimming is linear; server bundle verification enforces the
  builder directory+extension allowlist; room create/join gain
  aggregate IP buckets, per-IP room quota, and lobby/finished TTL sweep.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §57 — audit batch: death/panels, gyro/back/PWA, bundle/server guards (2026-12-25)
- Gameplay/environment: death carries a sequence token; blessing,
  upgrade, extraction and victory paths refuse a dead player, and the
  delayed defeat cannot overwrite a finished win. Boss phase adds clamp
  to both arena axes and inherit endless scaling/modifiers. Assault
  momentum accumulates completed cycles instead of a fourth kill erasing
  readiness. Endless allies are valid enemy targets and Spirit follows
  the variant hero (Samson/Joshua/Daniel prayer) instead of always David.
  Biome centre wall/prison props collide, lamp channels are glory not
  water, and biome-kit disposal frees instanced buffers.
- Accessibility/beta/input/PWA: gyro aim selects beta/gamma by screen
  orientation with 2.5° deadzone, smoothing and capped rate (was about
  48°/s per degree of tilt; real-device axis/sign still needs human
  confirmation). Objective prompt and growth summary have dark backing
  pills and bright-scene contrast pairs. Install/update banners hide
  over dialogs, cinema and portrait rotate cover and keep polling.
  Android/Capacitor Back closes the top dialog or pauses from play,
  Adullam, cinema, upgrade, win and lose instead of exiting the app.
- Security/builders (online hidden/disabled): disconnected players stay
  targetable during reconnect grace and cannot win PvP when the connected
  player leaves; blessing does not advance with nobody standing;
  temporary unmute/unblock expire; abuse buckets aggregate IPv6 /64
  prefixes and limiter capacity evicts oldest buckets instead of denying
  every new client. Bundle planning rejects case/Unicode-colliding paths
  (an unstripped `js/GAME.js` could previously ship), builders and server
  scan all shipped JS for QA markers and require a stamped SW cache
  hash, manifest ordering is deterministic, unknown builder arguments
  fail, and mobile `--check` verifies read-only instead of rebuilding.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.


### §58 — audit batch: colliders/Carmel, triage/PWA, nonce/bundle guards (2026-12-25)
- Gameplay/environment: wall terrain, prison bars, ship rails and wall
  props use dense collider rows, so the single-pass collide() can no
  longer push bodies through row midpoints at walk/run/dash speeds.
  Production clearBiomeOverlay now disposes InstancedMesh buffers (the
  §57 helper had no production caller). Temporary isWall blockers close
  Jericho's flanks until collapse. Carmel's sprint tracks furthest
  northward ground; Ahab's chariot catching a stationary/slow Elijah
  resets the run instead of elapsed time winning it.
- Beta/accessibility/input/PWA: triage classifies save disappeared/gone/
  deleted/corrupted, locked-chapter-playable and multiplayer-showing as
  S0 (negations stay S3), redacts prose secrets from summary/Markdown/
  CSV while keeping "password is wrong" readable, and floors structured
  Blocks-me at S1 for every category. A controllerchange accepted in
  another tab offers this tab a safe reload banner; SW scope suffixes
  are injective code-point encodings with exact-scope activation
  cleanup (legacy caches orphaned, never sibling-deleted). Reduced-
  motion sequence titles hold visible until the timed clear, gyro
  recalibrates on orientation change, punctuation/numpad keys remap and
  persist, and the realism link starts hidden in public HTML.
- Security/builders (online hidden/disabled): unexpired leaderboard
  nonces are never evicted; at the 10,000 cap submissions refuse with
  503 and over-cap stores fail closed. Session/board/runs/score limits
  aggregate IPv6 /64s like the other abuse buckets. QA scans are
  case-insensitive in both builders and server verification, web
  --check rejects normalized path collisions, and guest-session expiry
  closes already-open WebSockets. Deferred: moderation action indexing
  and linear trimActions (hidden-online scale only).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §59 — audit batch: panel softlock, dummy/ship/heat, save/input, WS/moderation (2026-12-25)
- Gameplay/environment: hideRunDialogs tears down blessing, covenant,
  relic, horde-over, lose, win, upgrade, card and paused panels on
  goTitle/enterAdullam/startLevel/startEndlessHorde, closing the
  forced-pause-over-choice-panel softlock. Training dummy gained play(),
  posture-break guard and poise/state reset. Chapter 32 boss-pattern
  spawns clamp to x -9.5..9.5 inside the rails. Furnace heat uses
  environment damage: no dodge i-frames, perfect-parry rewards or
  Shield reduction.
- Beta/accessibility/i18n/save/PWA: diagnostics add `ui:` visible-screen
  stack; triage parses/surfaces it and bounds total CLI input to 10 MiB
  while reading. Android Back sentinel re-arms on run entry after menu
  Back consumed it. Main Export preserves future/read-only save data
  verbatim (version + unknown fields); Reset Progress writes erase
  epoch before deleting, verifies removals and announces failure.
  Touch combat/lock buttons accept detail-0 synthetic clicks only.
  Unavailable upgrade cards get aria-disabled, full aria-label with
  cost currency/reason, toast + assertive announcement. Six keys added
  (748 total; Yorùbá DRAFT, native review pending). SW activation
  cleans own-scope caches regardless of version.
- Security/builders (online hidden/disabled): WebSocket fragments cap
  at 64 (empty-continuation flood closed 1009); server manifest must be
  regular non-symlink <=1 MiB before reading (FIFO cannot hang startup);
  builder --check caps manifest at 1 MiB. Unmute/unblock forced
  permanent, including legacy timed records, so sanctions cannot
  reactivate. Admin hide/restore/flag/unflag peek idempotent replay
  before score existence, so replay after retention eviction returns
  the stored result. Asset audit shares bundle_exclusions and counts
  character-compare.html as dev root.
- Deferred (named, not hidden): Adullam Defence arena-size override
  (balance/design), cross-tab hero/loadout rebuild, corrupt-settings
  quarantine, active-gamepad selection, PWA banner queue/polling,
  import-confirmation summary, moderation action indexing/trim.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §60 — audit batch: cover/melee/telegraph/ally, cross-tab/import/settings/gamepad, server guards (2026-12-25)
- Gameplay/environment: explicit top metadata on prison bars incl.
  sides, temple pillars, biome columns, gate, furnace (footprint
  radius), cliffs (row), cave mouth (row), cells sides, low wall
  terrain and ship rails; shared meleeBlocked for player/enemy/ally;
  per-boss slam telegraph ring pool; allies use targets()+isLockable
  (Book I bosses included, flee/intro excluded).
- Client/save/input/i18n: cross-tab title adoption rebuilds world/hero/
  UI with focus restore, non-title adoption pending to goTitle, armour
  visuals refresh, cords guard; planImport rejects {_v:2}, mistyped and
  string-version saves, summary/downgrade/read-only confirm, raw
  re-read after confirm; settings classify/quarantine, unknown-field
  preservation, corrupt cross-tab toast without reload; active gamepad
  selection/seeding/pause/rumble. 751 i18n keys, Yorùbá DRAFT.
- Security/builders (online hidden/disabled): linear trimActions +
  indexed _active; O_NONBLOCK regular-file bounded store/lock reads;
  WS close destroy timer with cap accounting until close, upgrade head
  frames; SW stamp recomputed in build --check (web+mobile) and server
  snapshot; admin loopback origin beside publicOrigin; post-body gate
  rechecks; report_received only on persist; realism-dev split from
  always-excluded dev surfaces; QA scan quote/bracket/indirect forms,
  invite online read stripped.
- Deferred (named): Adullam Defence arena override (design/balance),
  PWA banner queue/polling + SW registration retry, moderation UI/CLI
  exact-session sanctioning, jaw teardown/endless-start orphan sweep,
  subpath API/WS paths, WS strike decay, lobby visibility restore.
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §61 — audit batch: angel/sling/rally/relics, PWA/gamepad/settings, exact-session moderation (2026-12-25)
- Gameplay: angel pillar/actor and slow/hitstop teardown unconditional on
  reset and endless start (extraction + Fight Again no longer leaves a
  frozen rescue pillar at spawn); Abram rally stun enters hit state;
  Samson dodge-cancel cannot sling (guard inside startSling, play phase
  only); Jawbone/Chariot relics skip delayed invisible spawns and
  Chariot targets are shuffled as described; jaw item disposal and
  posture-break st reset.
- Client/PWA/input/beta: SW installing-at-register watched, register
  retry with backoff + online retry, throttled update checks on
  resume/pageshow/focus/online, redundant-worker UPDATE reloads;
  install/update banners are a priority queue (one visible, paused
  blocks, hidden document stops polling, focus blurred on hide);
  held/drifting second gamepad cannot steal (fresh button/axis
  crossing only); future settings round-trip _v and large unknown
  fields through older tabs; beta ui: stack includes hidden dialogs
  in open order plus cinema.
- Hidden-online server/moderation: exact-session mute/block/unmute/
  unblock in moderation UI (report + action history + hash manual
  target) and CLI (*-session commands); empty name with hash accepted;
  name and session sanctions are separate channels (name-only unmute
  cannot cancel exact mute); trimActions redundancy requires identity
  superset, never shared-name/different-hash; WS strikes decay in a
  5-minute sliding window; lobby visibility host-restorable after
  co-op-endless, public endless still rejected, client select restores.
- Deferred (named): subpath API/WS/cookie deployment model (hosting
  decision), Adullam Defence arena override (design/balance),
  open confirm/card/prompt re-localization on cross-tab language
  change, static compression precompute (measured not worthwhile).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §62 — audit batch: champions/scout/focus/relocalize, PWA/triage, moderation/store/bundle (2026-12-25)
- Gameplay: growth/endless champions are boss-like for perfect-parry
  poise, posture break, execution, Jael sleep and Abraham rout, so a
  full-HP champion can no longer be executed or routed without the
  champion kill teardown; Level 1 Vanguard scout no longer leaks into
  seeded endless waves; boss HUD/reference clear on endless finish and
  Fight Again.
- Client/accessibility/i18n: locked and coming-soon cards restore focus
  to the same card; open confirm, card framing, blessing/extraction and
  keyed prompt re-localize on cross-tab language change without
  re-announcing the prompt; cross-tab settings adoption deletes removed
  future fields; corrupt-settings notices tell the truth about current
  settings and quarantine failure, and boot auto-quality never overwrites
  an unpreserved corrupt blob. 755 i18n keys, Yorùbá DRAFT.
- PWA/beta: service-worker registration is single-flight with retry
  timer cleared and one hourly interval; dismissing an already-applied
  update snoozes and re-offers instead of mixing old JS with new assets
  all session; failed update check does not throttle online retry. Beta
  triage CLI runs from paths with spaces and its 10 MiB cap is shared
  across all files and stdin.
- Hidden-online server/moderation/builders: moderation action cap fails
  closed with 503 instead of silently discarding a new or unrelated
  active sanction, with mutation rollback on refusal; restored
  moderation and leaderboard records normalize to bounded known fields;
  `__proto__` score flags persist as own keys; compound profanity and
  camel-case/plural staff impersonation are blocked without blocking
  Modupe/Model/Modern/Supporter; quick-chat `/report` no longer toasts
  `undefined`; sequence caps align with headroom; empty required shell
  files fail source plan, both builder checks and server verification.
- Deferred (named): subpath API/WS/cookie deployment model (hosting
  decision), Adullam Defence arena override (design/balance), static
  compression precompute (measured not worthwhile).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §63 — audit batch: farming/parry/chariot, cover/hub/toast, bundle/moderation/server (2026-12-25)
- Gameplay: barley spawner gated on standing in the ring; Samson
  finale guard pulses capped at 12; perfect parry only punishes the
  actual melee attacker (state + source position), projectile parries
  punish no bystander; Carmel catch resets player position to start.
- Client/accessibility: portrait cover pauses centrally in the frame
  loop; hub prompt hidden/guarded on flow change, world build, dialog
  open and click; toast/sound-caption z-index above dialogs; future
  settings read-only for older-tab writes; WebGL context-lost recovery
  topmost, focused and announced, Adullam paused; save export revoke
  delayed. 755 i18n keys unchanged, Yorùbá DRAFT.
- Hidden-online/builders: trailing dot/space paths refused in plan,
  forbidden check, QA scan (normalized) and server verification;
  2000-file/64 MiB caps shared plan + both --check; woff2 allowed;
  procedural-preview.html always excluded; expired sanction no longer
  wedges moderation capacity; profanity derivatives blocked;
  budgetAt reset on respawn/revive/match start; stale-position
  spirit/melee/revive rejected; expanded mapped/loopback IP
  canonicalization; peer locomotion anim allowlist-mapped; leaderboard
  multiset merge; __proto__ flag own-key reads.
- Deferred (named): subpath API/WS/cookie deployment model (hosting
  decision), Adullam Defence arena override (design/balance), static
  compression precompute (measured not worthwhile).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §64 — audit batch: Spirit/boss/rally/growth, future settings/PWA/a11y, moderation/cover/builders (2026-12-25)
- Gameplay: cvOnWaveStart at every growth stage (Brook stone arms);
  bounded spoil wait before growth victory card; rallyBuff = +35% ally
  damage and 0.65x attack cooldown while active; Spirit abilities use
  targets() so Book I bosses/extra bosses are included boss-safely;
  bossPhase(3) first fires phase 2; dodge-recovery sling routes through
  non-combat/Spirit/Samson-push mapping; Lions' Den timed clear hides
  boss HUD and manual clears drop no spoils.
- Client/accessibility/i18n/beta: future settings session-only notice
  at boot/cross-tab/in Settings, diagnostics settingsFuture flag, setup
  skipped when completion cannot persist; standalone PWA Back sentinel;
  Execute/Parry aria reset; remap toggle + outside-pointer cancel;
  beta triage Markdown image/link escaping. 756 i18n keys, Yorùbá DRAFT.
- Hidden-online server/moderation/builders: small-caps and Latin
  lookalikes fold in filter/identity keys, invisible format/tag spoof
  chars strip; audit note field incl. hide/restore intent reconcile;
  orphan unflag allowed; duplicate report/intent IDs dedupe first-wins;
  boulder cover blocks validateMove, player melee and enemy attacks;
  200-char bundle path cap in plan and 1 MiB manifest asserted at build.
- Deferred (named): subpath API/WS/cookie deployment model (hosting
  decision), Adullam Defence arena override (design/balance), static
  compression precompute (measured not worthwhile), death-retry economy
  checkpoint snapshot (larger design-sensitive change, not rushed).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §65 — audit batch: economy checkpoint, fullscreen PWA/flash/export, global server budgets (2026-12-25)
- Gameplay/economy: segment economy checkpoint snapshot (delta over
  banked save, so cross-tab banked gains/purchases survive restore);
  death-retry and pause-to-Adullam abandonment roll back coins,
  armour, upgrades, kills/parries, covenant, relics, Joshua bonus and
  relic counters to wave/finale/special-segment/chapter start (growth
  and Books II-III snapshot after covenant, never refreshed per stage;
  Books I waves/finale/specials snapshot per retry segment; endless
  abandonment rolls back to banked save). Deaths/time stay honest for
  mastery. Routed hold-objective enemies drop no spoils.
- Client/accessibility/i18n: installed fullscreen display mode
  captured at boot enables Back sentinel and truthful diagnostics
  (element fullscreen in a browser tab does not); Reduce Flashes caps
  direct sparks, god-ray pulse, actor/lion emissive flash and clamps
  existing bloom; save/preserved export classifies future vs raw
  quarantine vs restorable vs inaccessible before downloading;
  settings banner syncs across language, cross-tab and open; pause
  recap refreshes after remap/reset/return from Settings. 759 i18n
  keys, Yorùbá DRAFT.
- Hidden-online server: separate global fixed-window mutation budgets
  for score submissions and player reports (default 120/60s each,
  config-overridable, admin exempt), checked after exact replay/dedupe
  peeks and before mutation; score refusal is 429 + Retry-After with
  run token unconsumed, report refusal is plain sendWS with no strike
  and no in-room record; full open-report queue refuses instead of
  evicting evidence; leaderboard/moderation stores clone + deep-equal
  and stringify once per mutation.
- Deferred (named): WebGL context-loss recovery modal behaviour,
  covenant/relic/upgrade panel relocalisation and upgrade-panel
  cross-tab refresh, subpath API/WS/cookie deployment model (hosting
  decision), Adullam Defence arena override (design/balance), static
  compression precompute (measured not worthwhile), nonce-cap
  exhaustion at scale (identity/hosting decision).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §66 — audit batch: recovery modal, panel relocalisation, shrine/challenge/boss/season, server hardening (2026-12-25)
- Client/accessibility/i18n: WebGL create/context-loss and boot failure
  share one recovery surface — alertdialog, aria-modal, focus on
  Reload, assertive announcement, underlying UI inert, Tab trapped to
  Reload/Copy, Escape/remapped pause/gamepad/Back cannot resume the
  battle unseen, simulation/story timers/FPS sampling held in every
  phase until reload. Recovery copy localised (9 new keys, 768 total,
  Yorùbá DRAFT) and relocalises in place. Covenant/relic/upgrade
  panels relocalise open cards in place (picks/order/focus preserved);
  upgrade panel also refreshes purse/cards/aria/reason on cross-tab
  economy adoption with focus preserved.
- Gameplay/economy: Adullam Covenant Shrine vow is now consumed by the
  next campaign or Last Stand run (keep/swap panel where one exists;
  Joshua coins once at run start, including no-panel chapters 2–12).
  Crafted daily/weekly challenge codes can no longer swap variant or
  pre-record a future trial: variant derives from the seed date/week,
  invalid/future seeds refused. Jericho/Gideon/Hezekiah boss phases
  2–3 now mechanically scale stalk speed, slam/charge damage and
  cooldowns. Season "Finish 12 chapters" counts only numeric chapters
  1–36, not the Adullam forge marker.
- Hidden-online server/builders: HTTP connections capped (default 512,
  ELAH_MAX_HTTP_CONNECTIONS 16–10000); lobby rooms have a 2-hour
  absolute lifetime so keepalives cannot squat capacity; trickled
  incomplete WebSocket frames/messages expire (60s) and only complete
  frames refresh liveness; permanent mute/block requires explicit
  minutes:0 in API, admin actions and CLI; leaderboard/moderation
  backups are fsynced via temp+rename+directory fsync before main is
  replaced; QA-strip verification rejects alternate query-gate
  spellings, direct location.search probing and URLSearchParams
  outside the two gate files, and asserts exact stripped gate values
  in builders and server bundle verification.
- Deferred (named): report-queue prioritisation/trust limits and
  nonce-cap exhaustion (identity/hosting decisions), rate-limiter
  eviction policy (refusing new keys would deny legitimate clients),
  subpath API/WS/cookie deployment model (hosting decision), Adullam
  Defence arena override (design/balance), static compression
  precompute (measured not worthwhile).
- Still delight/human: hosting/multi-instance, character commission/
  refs, P0-6, Android/signing/store, Yorùbá native review, human/
  device/SR/balance, history, online launch. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent or contacted.

### §67 — audit batch: spoils/cover/bars/seize, dialog inert/import latch, triage/moderation/builders (2026-12-25)
- Gameplay/environment: stagger cleared on death and waveCleared waits
  undropped corpses, so last-enemy spoils survive cleanup in Book I and
  endless; player body separation re-applies collide() so enemies cannot
  push the player through walls/pillars/rails; prison/den/cell visual bars
  generated exactly on collider rows (x=±14, full z extent); Benaiah seize
  requires line of sight and collision-resolves its destination; chariot
  ally hit markers clear on stuck/launch so a mud-stuck chariot cannot
  immunise an ally; lionman radius 0.5 honoured.
- Client/accessibility/save/beta: modal dialogs (show + hidden) make all
  other top-level surfaces inert except toast/SR live regions, restoring
  prior inert state per stack change; import/restore latches writeSave
  until the reload so old in-memory economy cannot overwrite the imported
  save; installed-app Back from Level Select returns to Menu (main menu
  still exits); next-goal/growth/beta summaries are no longer aria-live;
  SAVE.unlocked stores display count (NUM+1) and import/export labels use
  display chapter; Ctrl/Meta/Alt shortcuts ignored for gameplay; boss
  badge shows PHASE 3 (1 new i18n key, 769 total, Yorùbá DRAFT). Beta
  triage: structured crash/softlock/save stays S0 regardless of reporter
  severity; redaction covers exported-save blobs, bare prose secrets and
  long base64.
- Hidden-online server/builders: bundle planner refuses hardlinked source
  files (outside/excluded content cannot alias in); trimActions inert
  un-action phase is linear (indexed) and mixed-channel correct (sharing
  name OR hash can cancel), so trimming cannot resurrect a cancelled
  sanction; identityNameKey drops leet/repeat folding (Ade1≠Adei);
  restored action expiry derived from at+minutes, mismatched score
  intents dropped; moderation dev UI requires explicit minutes (confirm
  for permanent) and renders resolution/resolvedAt; rate limiter is LRU
  so key flooding cannot evict an active victim bucket first; QA-strip
  rejects location.href probing, document.URL, bracketed get/has,
  concatenated keys and globalThis.__elah.
- Deferred (named): SW precache self-heal + boot watchdog, shrine dead-pick
  warning, endless enclosed spawn depth, camera collider boom, Jonah
  zero-damage sling intent, erase-all cache scope, beta draft clear
  confirm/tombstone, PWA banner focus/overlap, remaining English surfaces
  in Yorùbá mode, bundle --check read caps, subpath/hosting, Adullam arena
  override, static compression precompute.
- Still delight/human: hosting/multi-instance, character commission/refs
  and Deborah interpretation, P0-6, Android/signing/store, Yorùbá native
  review, human/device/SR/balance, history, online launch. Online
  hidden/disabled; nothing merged, deployed, signed, submitted, spent or
  contacted. Evidence bot/headless/synthetic only.

### §68 — audit batch: Jonah Spirit/enclosed adds/camera, precache heal/watchdog, server guards (2026-12-25)
- Gameplay/environment: Jonah (zero sling damage) routes the ranged
  button to Spirit with SPIRIT label/icon, so zero-damage shots no
  longer break shields, damage poise or control enemies for free;
  boss-pattern adds use world-aware clampArenaPoint (Lions' Den radial
  clamp, Dagon temple adds clear of the dais); routed adds in den/
  temple flee inside the room and escape after 2.5s instead of
  pathing through walls until the 7s cap; camera boom segment-tests
  cover colliders (earliestCoverT + coverTop) and shortens against
  pillars/bars/wall rows; shrine warns on strike-vow picks that a
  non-striking next hero may gain nothing.
- Client/accessibility/PWA/save/beta: service worker self-heals
  evicted precache entries (page requests only with no waiting/
  installing worker, missing-only re-add, no build mixing); offline
  navigation resolves Response.error(), never undefined; erase
  repopulate and repair re-download only missing entries; js/pwa.js
  20s boot watchdog (independent of module graph) offers Reload /
  Repair offline copy (exact-scope cache clear) instead of an eternal
  loading screen; erase-all messages active+waiting+installing
  workers, exact scope-suffix fallback (no cross-scope deletion),
  disabled/aria-busy/re-entry guard; beta draft clear confirms
  unexported drafts and publishes a clearedAt tombstone so an editing
  tab cannot resurrect it under the old report ID; portrait rotate
  cover makes menu/title/HUD/touch inert and disables RESUME with the
  rotate reason (Settings/save export stays reachable); PWA banner
  restores focus, reserves bottom space and has 44px dismiss targets
  (3 new i18n keys, 772 total, Yorùbá DRAFT, native review pending).
- Hidden-online server/builders: trimActions inert un-action requires
  a later permanent sanction, so a timed sanction cannot make the
  un-action droppable and resurrect a cancelled permanent one;
  duplicate report/admin-intent IDs first-wins as documented;
  segmentSphereEntryT misses targets behind the shooter; enemies
  inside boulder cover keep moving out; WS incomplete-frame deadline
  resets when a complete pipelined frame is followed by a partial;
  idle playing rooms expire after 30min instead of squatting capacity;
  server bundle QA regex at parity with strip_qa FORBIDDEN; capacity/
  full/started/muted/Spirit-cooldown/blessing/revive refusals are
  strike-free. Perf/asset ceilings moved to measured +100B, code only.
- Deferred (named): remaining English gameplay toasts/dmgText and
  settings/menu summaries in Yorùbá mode (needs native-reviewed draft
  batch, not rushed), bundle --check read caps, report-queue
  prioritisation, nonce-cap exhaustion, subpath/hosting, Adullam
  arena override, static compression precompute.
- Still delight/human: hosting/multi-instance, character commission/refs
  and Deborah interpretation, P0-6, Android/signing/store, Yorùbá native
  review, human/device/SR/balance, history, online launch. Online
  hidden/disabled; nothing merged, deployed, signed, submitted, spent or
  contacted. Evidence bot/headless/synthetic only.

### §69 — audit batch: boss phases/portrait/watchdog/AQE, bundle --check caps (2026-12-25)
- Gameplay: bossPhase body was comment-swallowed since §64 (multipliers
  and bossPatternTrigger never executed, phase presentation re-fired
  per hit); fixed with a behavioural extraction test (burst runs phase
  2 then 3 exactly once, later hits fire neither).
- Client/accessibility/PWA: portrait-cover and dialog inert systems
  agree (restore re-applies portrait state; rotation under a dialog
  keeps surfaces inert), so resume after rotating back no longer
  leaves HUD/touch/menu permanently inert; late boot removes the
  §68 watchdog recovery bar; AQE upgrade caps at device pixel ratio
  (no supersampling heat/battery cost).
- Hidden-online/builders: shared verifyBundleTree validates manifest
  schema/caps (2000 files / 64 MiB / 200-char paths / safe bytes / SHA)
  before walking or reading, bounded iterative tree walk, extra or
  oversized actual files rejected from lstat, streamed hashing, SW
  cache verified from the verified manifest list only; mobile no
  longer reads outside the bundle on unsafe paths. Moderation dev
  manual sanction buttons fixed (sanctionMinutes scope); WS session
  expiry enforced per message; server bundle traversal bounded
  (4000 entries / depth 32). Perf/asset ceilings measured +100B.
- Deferred (named): remaining English gameplay toasts/dmgText and
  settings/menu summaries in Yorùbá mode (native-reviewed draft
  batch, not rushed), report-queue prioritisation, nonce-cap
  exhaustion, subpath/hosting, Adullam arena override, static
  compression precompute.
- Still delight/human: hosting/multi-instance, character commission/
  refs and Deborah interpretation, P0-6, Android/signing/store,
  Yorùbá native review, human/device/SR/balance, history, online
  launch. Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent or contacted. Evidence bot/headless/synthetic only.

### §72 — audit batch: rout/covenant/continue, portrait/cine/gyro, cookie/cap/QA guards (2026-12-25)
- Gameplay: champion/Abraham routed adds no longer delay stage/wave
  completion (visual rout kept; Hobah chase still waits); Shield of
  Faith panel pick heals its +50 max-HP delta like the shrine route;
  Horn of Joshua excluded where its coins cannot be spent (growth
  chapters, Daniel, Lions' Den; shrine vow keeps its warning, Daniel
  shrine grant removed); menu Continue restores the campaign level
  after endless/Adullam set LEVEL=1; endless upgrade panel stays
  after all 8 relics are owned; Golden Ephod x1.3 now applies to
  growth/endless champions as promised.
- Client/accessibility: beta draft exported marker adopted while
  editing so the next edit rotates the report ID; rotate prompt
  exempt from modal inert and covered dialogs open inert with focus
  on the prompt; cine-mode HUD/touch children no longer tappable or
  in the accessibility tree; gyro yaw wraps beta/gamma deltas across
  the sensor boundary; boss-intro sound caption passes the boss name;
  fullscreen/landscape helper also on retry, fight-again, live-ops
  and Adullam returns, and locks landscape even when already
  fullscreen.
- Hidden-online server/builders: secure session cookie erase clears
  both __Host- and plain names and the plain name is never read in a
  secure context (subdomain-toss fixation closed); per-peer HTTP cap
  exempts configured trusted proxies and aggregates IPv6 by /64;
  QA scanner rejects bound-alias get/has, concatenated
  location/search/gate spellings and unquoted or quoted-'>' external
  scripts, server parity kept; shutdown releases the instance lock
  only after the server has closed; package_preview.sh canonicalises
  a relative output directory.
- Deferred (named): §71/§70 deferred lists unchanged. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only.

### §71 — audit batch: sprint/angel/wall, cinema/display/save, connection/cookie/QA guards (2026-12-25)
- Gameplay: Carmel chariot sprint anchored at z>=6 (pre-positioning
  north cannot skip or shrink it; caught reset returns there); angel
  rescue heal/ordinary control kept but growth/endless champions no
  longer hard-stunned/knocked back; Jerusalem wall and conduit edge
  dense colliders along full length (no walk-through, cover tops set).
- Client/accessibility/save: story/cinema timers hold under portrait
  cover; cinema skip is a real button, gamepad A/B via skipStory,
  panels announced, touch wording; one fullscreen/landscape helper
  called from campaign/endless/daily/variant/Adullam/again/next
  entries (user gesture, touch only, BOT excluded); hub prompt
  accessible name follows visible zone, Enter/Space native activation;
  storage-failure suppression clears per recovered kind only; HUD
  refreshes in Adullam; AudioContext resumes from interrupted too;
  normalizeSave preserves bounded unknown top-level/growth fields.
- Hidden-online server/builders: per-peer HTTP connection cap
  (max/8, min 16, loopback exempt) so partial-header floods cannot
  exhaust all slots; QA scanner rejects params/Q.toString probes,
  gate= strings, unicode-escaped gate letters, bracket-concat
  __elah and location.search alias, and scans HTML inline/external
  scripts in builders, bundle verify and server parity; duplicate
  cookie names dropped, long unrelated cookie headers still parse,
  __Host- session cookie issued/read when Secure. Perf/asset
  ceilings moved to measured +100B, code only. Dictionary 774 keys.
- Deferred (named): level-select arrow nav, PWA banner gamepad,
  iOS manual install guidance, beta download exported marking,
  vibration settings rerender, cross-tab dynamic panel relocalisation,
  plus §70 deferred list. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed, submitted,
  spent on, contacted about or enabled publicly.

### §70 — audit batch: stagger/champion/input/portrait/PWA, room/admin/builder guards (2026-12-25)
- Gameplay: stagger and stun now run concurrently (control lasts the
  longer of the two, not their sum; Joshua shofar 3s+3s was ~6s);
  growth/endless champions take Spirit/relic damage but are no longer
  hard-locked by Spirit abilities, poise stagger, knockback or the
  Jawbone shockwave; Horn of Joshua excluded from Lions' Den endless
  covenant pool (no coin upgrade there; Daniel keeps it); Goliath
  pool-busy stone throw retries in 0.5s without false HURLED and the
  retry is no longer overwritten, prompt singularised to match the
  once-only catch (periodic throws remain a balance decision).
- Client/accessibility/PWA/save/beta: portrait rotate cover inerts the
  covered top dialog, moves/restores focus, announces via alert, and
  keyboard/gamepad refuse covered dialogs; hybrid touchscreen laptops
  start mouse-first (coarse pointer only), first real touch enables
  touch UI, mouse ignored by stick/buttons; suppressed keys cleared on
  blur/hide; title hints truthful for Daniel/Jonah/Stephen with
  witness/prayer labels (2 new keys, 774 total, Yorùbá DRAFT, native
  review pending); iOS settings/feedback inputs floored at 16px;
  storage-failure kinds captured once until a successful write, so
  repeats cannot flood the beta error ring; flash warning defaults
  focus to Reduce Flashes (destructive confirms keep Cancel); PWA
  precache heal waits for an update recheck and never heals blind.
- Hidden-online server/builders: QA-strip scanner catches
  u.search.*, searchParams.get?.() and destructured location spellings
  (server parity); disabled/unconfigured admin always 404 (429 only
  for configured loopback guessing); room keepalives no longer extend
  rooms, finished/playing absolute caps added; PvP advertised level
  must be Level 1; client seq capped at server range; staff/brand
  reserved names; stores refuse oversize persist; moderation paging
  ignores invisible audit; --include-realism-dev requires --dev-qa;
  builder refuses backslash/control/Windows-reserved paths and deep
  trees cleanly. Perf/asset ceilings moved to measured +100B, code only.
- Deferred (named): per-chapter leaderboard UI, invite-link
  auto-reconnect/resume ack, WS trickle-frame buffer copying,
  report-queue prioritisation/trust, nonce-cap exhaustion,
  subpath/hosting, Adullam arena override, static compression
  precompute, remaining English toasts/dmgText and settings/menu
  summaries in Yorùbá mode (native-reviewed draft batch, not rushed).
- Still delight/human: hosting/multi-instance, character commission/
  refs and Deborah interpretation, P0-6, Android/signing/store,
  Yorùbá native review, human/device/SR/balance, history, online
  launch. Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent or contacted. Evidence bot/headless/synthetic only.

### §73 — audit batch: rout/Brook/boss, banner/carousel/download, QA/moderation/nonce/preview (2026-12-25)
- Gameplay: routed enemies no longer delay barley/lentil/river/pursuit/
  Jericho/Gideon/Carmel/Hezekiah sequence transitions or trample the
  lentil field; Hobah chase remains alive-only because catching the
  fleeing host is the objective. Stone from the Brook arms at Jericho,
  Gideon, Carmel defend/trench and Hezekiah conduit segment starts
  (covenant-only, no added Helm heal), and the finale refreshes Brook
  and Helm exactly once. Non-L1 boss head hits now use difficulty dealt
  scaling like body hits; Goliath fixed forehead pacing unchanged.
- Client/accessibility/beta: PWA install/update banners are reachable
  by gamepad on menu/title, B dismisses the focused banner, install
  banner is a live status; level carousel has roving tabindex with
  Arrow/Home/End/Page focus movement only (locked cards still explain
  strict locking on Enter); record-card, beta-report and clip downloads
  use an in-document anchor, beta exported is marked only after dispatch
  succeeds and failure selects diagnostics for manual copy (1 new key,
  775 total, Yorùbá DRAFT, native review pending); Vibration Settings
  rerenders on pad connect/disconnect with focus rescue; escape goal
  label localises; pooled damage numbers are aria-hidden.
- Hidden-online server/builders: public bundle query surface is removed
  rather than only scanned (features params empty; game Q allowlists
  q/challenge/nomusic/intro), QA scanner and server parity reject
  backtick member access, any-prefix gate concatenation, template gate
  interpolation, entity/space/tab-normalised external scripts and
  external <base>; moderation report snapshot triages open and
  repeat-target reports before closed history; nonce cap raised to
  15,000, above the 14,400 sustained budget/TTL need; preview packaging
  zips to a temp file and atomically replaces only on success, unzip
  listing is best-effort, and the contents doc lists every copied doc.
  Perf/asset ceilings moved to measured +100B, code only, no new assets,
  requests or draw calls.
- Deferred (named): Adullam dummy execution/combo promise, iOS manual
  install guidance, cross-tab dynamic panel relocalisation, remaining
  English toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, WS trickle-frame buffer copying,
  invite-link auto-reconnect/resume ack, per-chapter leaderboard UI,
  static identity;q=0/If-Range, subpath/hosting model, static
  compression precompute, Adullam Defence arena override and Goliath
  periodic throws. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted, spent
  on, contacted about or enabled publicly. Evidence bot/headless/
  synthetic only; not premium, 10/10 or launch-ready.

### §74 — audit batch: dummy/iOS/panels, invite ack, WS trickle, static identity (2026-12-25)

- Gameplay: Adullam training dummy promise kept. Staff hits on the
  dummy build combo and poise damage through a dedicated path (never
  G.enemies, so no kills/spoils/wave counts, no Spirit farming);
  posture break from hits or two perfect parries opens a real 4.5s
  vulnerable window (previously self-cancelled the same frame);
  Execute (keyboard/touch button/gamepad) runs a training execution
  that resets the dummy and stays in the hub. PARRY NOW flash moved
  to 3.60 so pressing on the prompt lands inside the parry window at
  the 3.80 strike, and P.parryWindow is honoured. Gamepad attack
  swings near the dummy and interacts elsewhere; mouse click attacks
  in the hub; hub Execute and dodge-buffered sling no longer leak
  Spirit.
- Client/PWA/accessibility: iOS manual install guidance on the
  shared install banner (iPhone/iPad/iPod and iPadOS desktop Safari;
  Safari gets Share then Add to Home Screen, non-Safari/in-app
  browsers are told to open Safari first; same safe-surface queue,
  focus, gamepad and 30-day dismissal, acknowledgement counts as
  dismissal; applyLanguage picks the guidance note, 3 new keys, 778
  total, Yorùbá DRAFT native review pending). Cross-tab language and
  save adoption rerender open Feats and LiveOps panels; LiveOps
  rerender preserves unsaved typing, focus and selection while
  untouched inputs adopt newer saved values, so stale group inputs
  cannot overwrite another tab. Horde-over and win summaries rerender
  from stored specs on language change without re-recording results.
- Hidden-online server/builders: invite-link joins install the same
  auto-reconnect as the button path; joinRoom/resumeRoom settle only
  on room_joined/room_resumed acknowledgement, server error,
  disconnect or timeout, so reconnect success is never declared on
  socket-open alone; terminal resume refusal clears stale room state,
  shows the browser view and prefills the code; the invite code is
  kept in the manual input before the hash is cleared. WebSocket
  frame parsing uses a chunk list with header peek and single
  concatenation per complete frame, so trickled frames no longer
  copy quadratically. Static serving honours identity;q=0 for
  small, incompressible and range responses (encoded full body or
  406, never refused identity), If-Range ignores Range (weak ETags
  cannot strong-match), and invalid ranges are ignored instead of
  416. Perf/asset ceilings moved to measured +100B, code only, no
  new assets, requests or draw calls.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override and Goliath
  periodic throws. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted, spent
  on, contacted about or enabled publicly. Evidence bot/headless/
  synthetic only; not premium, 10/10 or launch-ready.

### §75 — audit batch: wave-clear/cards/rotate/back, QA wiring, WS head index (2026-12-25)

- Gameplay: waveCleared spoils and captives conditions restored. A
  §72 mid-expression line comment had swallowed them, so the Level 3
  captives wave could advance with all three captives still bound
  and fresh spoils froze behind the upgrade panel. Routed hosts
  still do not delay the next wave. Dummy parry counter-crit is
  cleared when endless starts, closing the training-farm leak §74
  closed for Spirit.
- Client/accessibility/save: level-select cards cap art and shrink
  the text stack at short landscape heights so LEVEL, hero name,
  place and lock requirement stay inside the card at 844x390 and
  640x360 instead of clipping to art plus arc chip. LiveOps,
  multiplayer and leaderboard dialogs paint below the portrait
  rotate prompt they are inert under. The Back sentinel re-arms
  when a dialog or the title opens, so a menu Back cannot strand
  the next dialog into exiting the installed app. The win-screen
  Adullam button restores ghost and RETURN TO ADULLAM on later
  wins, so initial focus lands on Next. Preserved-copy deletion
  verifies removal before the success toast and falls back to a
  visible settings control for focus. Two English toasts localised
  (780 keys, Yorùbá DRAFT native review pending).
- Hidden-online server/builders: QA-strip and server bundle
  verification assert the exact FEATURES field wiring
  (online/multiplayer/leaderboard: devOnline), so a second query
  read such as Object.fromEntries over location.search cannot
  rewire the hidden-online gate in a public bundle. WebSocket
  chunk consumption uses a head index instead of Array.shift(),
  closing the remaining quadratic trickle cost. Join/resume
  acknowledgements settle on either room_joined or room_resumed,
  matching the server alias. favicon.ico and credits.txt have
  builder/server parity (MIME plus root-file allowlist) instead
  of passing --check while the server refused the whole bundle.
  A valid range on an empty file is 416 with bytes */0.
  Perf/asset ceilings moved to measured +100B, code only.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override and
  Goliath periodic throws. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §76 audit (2026-12-25)
- Endless allies spawn again: §75's `P.counterCrit=null; // ...` comment
  had swallowed `spawnAllies(variant.allies)`, the objective toast and
  the SR announcement on the same physical line, so laststand/adullam/
  valley/jericho started with zero allies. Block comment now, plus a
  regression test asserting the endless-start line carries no `//`
  before those calls (third instance of this pattern).
- Cinema overlay z-index 2000 -> 49, below the portrait rotate prompt
  (50) it freezes under; skip button text/aria localised. Erase-all
  makes the whole UI inert during the async erase so mid-erase
  imports/settings cannot appear to succeed then vanish. Execute
  prompt label follows remap/input kind instead of hard-coded [X]
  (dictionary 784 keys, Yorùbá DRAFT).
- Moderation: lowercase reserved compounds (adminteam, officialelah,
  sysadmin, theadmin...), profanity inflections (fucks/fucked/shits/
  pussies...) and Greek upsilon homoglyph blocked; Modupe/Model/
  Modern/Supporter/classes/glass stay allowed.
- Builders: plan->copy race closed with shared copyPlannedFile
  (O_NOFOLLOW, regular/single-link/exact planned size, bounded copy)
  in web and mobile. SW precache parser accepts single/double/backtick
  entries and refuses unparseable or non-./ entries instead of
  silently skipping them.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, cross-tab confirm identity guards,
  beta draft storage-failure surfacing, duplicate live regions,
  subpath/hosting model, static compression precompute, Adullam
  Defence arena override and Goliath periodic throws. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §77 audit (2026-12-25)
- Cross-tab confirm identity: restore aborts when another tab banks
  progress during the confirm (old undo copy preserved), clear-draft
  aborts when the draft changed, export-preserved exports the exact
  displayed copy, delete-preserved writes meta first. Beta draft
  storage failures warn once per episode (typed report no longer
  silently lost); copy/share mark only the exact exported text.
- Duplicate live regions: toast/sound-caption visual-only, toast text
  routes to the SR queues once with cross-queue dedupe (dictionary
  786 keys, Yorùbá DRAFT).
- Endless score-bearing time (180s) and parries (12) capped per wave;
  survival time/total parries stay uncapped stats. Kishon setStorm
  sets G.storm so grade-flash lightning is no longer dead code. No
  fourth mid-expression // swallow found in gameplay/core.
- Hidden-online/builders: comment text cannot satisfy bundle gate
  checks (code-position exacts + enabled-form rejection, server
  parity); QA scan quadratic regex/HTML paths bounded; public room
  list round-robins by host source; duplicate room display names
  refused via identity key; own disconnected sole-player room
  excluded from create capacity; builder FIFO swap refuses via
  O_NONBLOCK; moderation folds confusables after NFKD (micro-sign
  and Cherokee evasions blocked, ordinary names still pass).
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override and
  Goliath periodic throws. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §78 audit (2026-12-25)
- Short-landscape panels: .screen scrolls with safe centring and
  covenant/relic/upgrade cards compact under 500px height, so the
  only exit (Next Wave, covenant cards, win Next, horde-over return,
  paused controls) is reachable by touch at 640x360 and 140% text
  instead of clipped off-screen. Feats/Live-Ops/locked-card opens
  capture flow before the dictionary await and abort if a run
  started meanwhile; Calibrate Gyro reports denied permission
  instead of false success.
- Endless hero loadouts: Dagon's House Samson fights with jawbone
  and Spirit only (no David sling stone, labels/icons/UPG2, sling
  covenants and Swift blessing excluded from pools, Might kept),
  Jericho Breach Joshua with sword/bow and UPG7; Lions' Den Daniel
  uses spiritDanielPrayer; Ziklag David no longer triggers Samson's
  Lehi HEAPS ring; Hezekiah Spirit iterates targets() so Rabshakeh
  is hit (bosses not hard-stunned); angel rescue dazes Zebah and
  Zalmunna; gamepad Execute cannot spend Spirit during the escape.
- Hidden-online/builders: bundle gate checks run on comment-stripped
  code in strip_qa and server parity; duplicate gate properties or
  constants, non-stripped gate values (online: !false), searchParams
  outside gate files and location.search rewriting are refused, so
  a tampered bundle that enabled online/QA no longer verifies.
  Moderation blocks trailing leet punctuation evasions and
  leading-digit reserved names; ordinary exclamations and names
  (Modupe, Dickens, shiitake) still pass.
- Deferred (named): builder temporary-output symlink race (local
  write access plus PID/timing prerequisite; predictable tmp dir
  and preview zip path), per-chapter leaderboard UI, remaining
  English toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override and
  Goliath periodic throws. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §79 audit (2026-12-25)
- Gameplay: startLevel restores campaign hero/UPG/HUD after endless
  or Adullam Jael (Continue no longer runs Abram with Samson's actor,
  jawbone labels and UPG2); enterAdullam relabels the hub; Lions' Den
  Daniel uses Daniel stats (spiritGain 1.2, staff 18, no sling) and
  UPG9 Prayer of Daniel instead of David/UPG1; waveCleared spoil age
  threshold moves past the 7s magnet so aged spoils collect before
  panels freeze them, and winGame banks fresh live spoils instead of
  stranding them when the phase leaves play.
- Client: record clip/card share rejection (expired transient
  activation, NotAllowedError) downloads the file instead of
  discarding it; only AbortError cancels. Portrait pause shows the
  rotate instruction inside the pause screen (visible + describedby)
  instead of only a tooltip on disabled RESUME. Story/cinema skip
  paths (keyboard, gamepad, pointer, synthetic click) are gated on
  the portrait cover. Beta export from a tab editing during another
  tab's clear tombstone no longer republishes the cleared fields.
  Multiplayer/leaderboard scroll boxes join the touch pan-y
  exemption for short landscape.
- Builders/server/moderation: temporary bundle output and preview
  staging use unpredictable exclusive mkdtemp directories, so a
  pre-planted predictable PID symlink is never followed; commit
  refuses symlinked temp trees and uses a random aside path;
  assertRegularTree refuses inner symlinks/special files; public
  web/mobile builds final-verify the temp tree before commit;
  FEATURES must keep the exact frozen gate shape in strip_qa and
  server verification (computed/spread/quoted duplicates and
  unfrozen gates refused); directory enumeration caps during the
  walk and verified reads are no-follow, nonblocking, exact-size;
  moderation folds Cherokee/Tai Le/Canadian lookalikes, corrects
  Armenian ս to u, and strips invisible Hangul fillers from filter,
  identity and display names without false positives.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override, Goliath
  periodic throws and growth-chapter Spirit redesign. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §80 audit (2026-12-25)
- Gameplay: gamepad Execute/Spirit can no longer resurrect a dead
  player during the 2.2s death window (tryExecute/trySpirit reject
  dead/zero-HP, bound and non-idle/move states, aligning the direct
  gamepad path with the keyboard/touch queue; Adullam training,
  bound Samson Spirit and pillar-push Spirit still work). The §79
  line comment that swallowed the Level 1 first-fight toast is a
  block comment, so the toast is executable again. exitEndless and
  resetRun clear/resync nonCombat, so WITNESS/PRAYER labels no
  longer leak from Daniel/Lions' Den into the next combat chapter.
- Client: TAP TO BEGIN / AGAIN / NEXT share an in-flight entry
  guard, so a double-tap during the fullscreen/orientation await
  cannot start two runs or leak a black/invisible cinema overlay;
  cinemaIntro also removes any superseded overlay. Portrait pause
  initial focus lands on SETTINGS/REPORT, never RETURN TO ADULLAM,
  so a confirm press cannot abandon the run.
- Server/builders/moderation: server QA-gate parity now rejects
  double-quoted concatenation spellings; HTML/SVG script surface is
  gated in builder and server (inline handlers, javascript: URLs,
  meta refresh, iframe/form/object/embed and scripted/external SVG
  refused) and the exact CSP meta is pinned for index/credits,
  since preview/Capacitor have no header CSP. Builders assert the
  regular tree immediately after copying and strip/stamp/hash/
  manifest through no-follow, nonblocking, single-link fd helpers,
  so a swapped symlink/FIFO refuses instead of redirecting writes
  or hanging. Moderation folds Cherokee/Canadian I/O/U/A
  lookalikes (admᎢn, mᎣd, sᎤpport, admᐃn) without false positives.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute, Adullam Defence arena override, Goliath
  periodic throws and growth-chapter Spirit redesign. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §81 audit (2026-12-25)
- Gameplay: death-window wave/boss/growth completion no longer
  advances checkpoint or economy past death; gamepad Spirit has
  keyboard/touch state and cinema parity; Jael Milk of Sleep works
  in the Adullam hub (free training, dummy posture break).
- Client: closed Settings details no longer trap keyboard/gamepad
  focus; storage failure warning survives boot and shows a
  persistent Settings banner; Record Clip discarded on leaving the
  summary; beta draft clear cannot resurrect via null adoption or
  failed tombstone fallback.
- Server/builders/moderation: meta-refresh quoted->, newline/slash
  SVG handlers, external manifest/CSS, and baseURI/documentURI/
  navigation-name/Reflect-location query spellings refused in
  builder and server; leading-leet reserved names and 1-as-l chat
  evasion blocked without false positives.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, preview/builder non-bundle
  no-follow inputs, Adullam Defence arena override, Goliath
  periodic throws and growth-chapter Spirit redesign. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §82 audit (2026-12-25)
- Gameplay: the §81 death-window guard now covers the older
  hand-written chapter flows. Dying inside the 2.2s window can no
  longer win Daniel on the timer, win Hezekiah/Jonah/Carmel by
  simultaneous death or direct SAVE.done writes (guarded winGame
  owns completion/unlock and refuses hp<=0/lost), resurrect at
  full HP from lentils into the well, enter Jericho/Gideon boss
  fights at 0 HP, or complete escape/Jonah/barley/well objectives
  with a dead body.
- Client: gamepad navigation has a visible focus ring (pad-nav
  modality, forced-colours included); portrait rotation and
  exempt-dialog close never strand focus on body/RETURN TO
  ADULLAM; record-card null toBlob and throwing canShare cannot
  corrupt or block sharing; friend-challenge storage failure
  warns; locked-card fallback shows the level number; a failed
  install prompt does not count as a 30-day dismissal.
- Builders/moderation: preview docs and dist-web are copied
  no-follow from the verified manifest (symlinked doc or docs
  directory refused, zip stores links); package.json and bundle
  manifests are read no-follow/bounded with bounded name/version;
  SW verify and stripped-file parse use already-checked bytes.
  Moderation blocks compact/spaced self-harm variants,
  fuckoff/fuckface/fvck/phuck and elahng/adminonly-style reserved
  affixes without false positives.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, Adullam Defence arena
  override, Goliath periodic throws and growth-chapter Spirit
  redesign. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted,
  spent on, contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or launch-ready.

## §83 audit (2026-12-25)
- Gameplay/client: Adullam War Map clears gameplay input and leaves
  hub phase before level select, so held movement, blur/portrait
  pause and gamepad Start cannot act behind title/menu; chapter
  switching defensively resyncs title phase. Beta export/clear
  adopts a newer stored draft before acting instead of overwriting
  or clearing another tab’s unseen focused-field feedback.
  Record-card sharing snapshots score/variant/challenge before
  async encoding, discards when the summary is left/hidden and
  refuses stacked clicks. Boot recovery and the PWA watchdog no
  longer stack duplicate recovery surfaces.
- Hidden online/builders: moderation trim drops an exact cancelled
  sanction pair before evicting a unique active sanction; server
  endless spawn rows stay inside simulation bounds instead of
  teleporting on first tick; SW precache entries cannot escape
  the bundle, carry query/hash/empty segments or name a
  directory/symlink, and verify rejects escaping entries.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath
  periodic throws and growth-chapter Spirit redesign. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about or
  enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §84 audit (2026-12-25)
- Gameplay: gamepad hold-to-sprint works in the L1 escape; Horn of
  Joshua coins grant only in L2-L6 where a panel can spend them, and
  a shrine vow the next chapter/variant cannot use is preserved
  (Horn L7+, non-Elijah/Shield in Stephen/Lions' Den, sling
  covenants in Dagon); Daniel Spirit is earned by evading a lion
  strike, not dodge-spamming anywhere.
- Client: LiveOps/Feats open at the title, not scrolled to the
  bottom gold close (pad move/A enters controls); clip, card share
  and copy-challenge share one summary-export guard; double-tap
  SHARE REPORT cannot copy/mark exported after abort; entry
  double-tap cannot tap through into a covenant pick; native install
  dismissal snoozes 30 days, pending-prompt clicks do nothing.
- Builders/server/moderation: QA-gate meta/base/script scans and CSS
  comment stripping are bounded/linear in builder and server;
  server parity is type-scoped (benign CSS .search/comment URLs and
  bare params.toString() served; uppercase-hex escapes, manifest
  screenshots and ?online=1 start_url refused); moderation trim
  drops a sanction cancelled by a superset un-action first.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath periodic
  throws and growth-chapter Spirit redesign. Still delight/human
  gates unchanged. Online hidden/disabled; nothing merged, deployed,
  signed, submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §85 audit (2026-12-25)
- Gameplay/client: BFCache restore reloads (no reset/stale-state
  resurrection); beta tombstone restored on reload; shrine dead
  vows preserved for campaign Samson/Daniel/Jonah; Lions' Den
  evade Spirit; Daniel/Stephen no sword/bow HUD; shared panel
  tap-through guard across blessing/extraction/relic/upgrade;
  aborted shares do not count; copy-challenge snapshot/still-open.
- PWA: cross-tab install snooze honoured; portrait banner hide
  and rotate-prompt focus; SW registration retry on focus/
  visibility after boot budget.
- Builders/server/moderation: navigation gate scan bounded;
  overlapping tag scans skipped; out-of-range entities clamp;
  moderation shadowed-sanction trim plus state-preservation
  verification (now and future expiries) failing closed.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath periodic
  throws and growth-chapter Spirit redesign. Still delight/human
  gates unchanged. Online hidden/disabled; nothing merged, deployed,
  signed, submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §86 audit (2026-12-25)
- Gameplay/client: Daily/Weekly FIGHT AGAIN after UTC rollover
  starts today's/this week's trial instead of replaying and
  improving the stale seed (challenge replay unchanged); LiveOps
  weekly recomputes at click. Confirm dialogs share the 300ms
  tap-through guard (destructive confirms included; keyboard,
  pad and BOT exempt). L1 escape stamina bar writes stamina to
  width and aria-valuenow, not Spirit. Boot-failure copy uses
  the structured boot report; triage parses early-boot
  screen/touch and legacy boot errors as crash/softlock S0.
- Builders/server/moderation: precache lists are frozen and
  mutation after the literal is refused; perf budget reuses the
  builder parser and fails on missing entries instead of
  filtering them out. Nested script text is scanned once as the
  outermost body in builder and server (probe inside still
  refused); sea-concat, String(location)/location.toString()/
  template/concat stringification and navigation-entry newline
  spellings refused with benign location.pathname allowed.
  Moderation cancelled-pair trim is indexed (8,000 distinct
  sanctions trim in tens of ms, pair semantics preserved).
- Android: launcher, round, adaptive foreground and splash
  regenerated from the existing ELAH icon on the dark app
  background (no Capacitor template branding; final icon still
  delight's choice); template tests moved to
  com.blossom.elahwarrior with matching instrumented assertion;
  Android audit samples the PNGs (15 pass, 4 warnings,
  1 dispatch blocker).
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath periodic
  throws and growth-chapter Spirit redesign. Still delight/human
  gates unchanged. Online hidden/disabled; nothing merged, deployed,
  signed, submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §87 audit (2026-12-25)
- Gameplay/client: perfect-parry counter-crit passes crit to
  hurtEnemy (poise/feedback/flinch, not only doubled damage);
  story cards share the 300ms tap-through guard; left one-hand
  short-height lock (190px) and one-hand-large push (167px)
  mirror the right hand, ending parry overlap. Native shell
  honesty: save export copies text, beta download copies the
  report (exported marking only on success), record card/clip
  share reports unavailable instead of a false download, and
  challenge sharing emits a pasteable code, never localhost.
- Builders/server/moderation: destructured-location gate is a
  linear brace-segment scan in builder and server (regex was
  quadratic, 2.3s at 112KB crafted input); excluded-tree
  counting shares one 20,000 enumeration budget; preview copy
  verifies bytes against the manifest hash; server parity for
  inline URLSearchParams, mandatory totalBytes, backslash and
  reserved path segments. Moderation trim-preservation sweeps
  per identity channel (was ~1s at capacity, tens of seconds
  on restored stores).
- Android: colors.xml restored (AppTheme colours were undefined;
  first Gradle resource link would fail), Android 12+ splash
  background/icon/post-splash theme pinned dark, keep-screen-on
  in MainActivity, audit resolves @resource references and
  computes version/signing warnings (17 pass, 4 warnings,
  1 dispatch blocker). Native share/filesystem plugin route
  remains a device-verified follow-up; no false success meanwhile.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath
  periodic throws and growth-chapter Spirit redesign. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §88 audit (2026-12-25)
- Gameplay/client: preserved-save export and boot-report fallback
  were the last native blob-download false successes; both now copy
  or say screenshot honestly in the app. Extraction panel displays
  endlessScore(true)-endlessScore(false), the exact awarded honour
  including variant multiplier and rounding.
- PWA: concurrent range misses share one background full-file fetch
  per canonical URL; versioned runtime cache hits serve without
  metered revalidation. Boot Repair will not delete the offline
  shell while offline, and online it unregisters before deleting
  caches so a fresh worker installs.
- Builders/Android: public bundle modes normalise to 0755 dirs /
  0644 files through no-follow fds (mkdtemp 0700 + umask 077 made
  bundles unreadable to a different serving user; dev-qa stays
  private), and old-bundle cleanup failure after the swap warns
  instead of failing the committed build. Android audit resolves
  @xml references, evaluates package-id consistency (divergence
  blocks; consistency still warns for delight confirmation), and
  the post-splash theme pins dark window background and system bars.
- Moderation: sanction minutes validate once in the shared
  HTTP/CLI admin path and in the store apply path; malformed values
  reject instead of clamping to one year or permanent, and the CLI
  clamp is removed. Chat/name filter blocked-term data and chunk
  variants are precomputed once instead of per message/per term.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath periodic
  throws, growth-chapter Spirit redesign, native share/filesystem
  plugin with device verification, PWA maskable/apple icon variants,
  and beta/status doc refresh. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

## §89 audit (2026-12-25)

- Gameplay/client: Level 1 escape no longer leaks combat through
  dodge recovery buffering; combat presses are discarded during
  escape and buffered parry/attack/sling/Spirit are gated, dodge
  kept. Boss slam telegraph ring hides on stone catch, kill,
  angel-rescue daze and run reset. Boss vulnerable badge uses the
  real boss window/reel state. Win summary counts every owned
  upgrade track, including tracks outside the chapter table.
- Save/settings/accessibility: sparse restorable preserved saves
  export a normalised full save that round-trips Import; future
  copies stay verbatim export-only and unreadable copies stay raw,
  with distinct native copy messages. Covenants/relics are typed
  as arrays. Flash warning no longer overwrites an unpreserved
  corrupt settings copy. Portrait rotation preserves menu/title
  focus. Stale cross-tab pending level is cleared on explicit
  start/switch. Unknown settings fields are aggregate-capped.
  Dictionary 791 keys (Yorùbá draft, native review pending).
- Builders/server/moderation/Android: raw-query gate spellings
  refused in gate files with server parity; SW precache entries
  must exist in the manifest/snapshot; server forbidden-path
  filename boundary fixed; resumed multiplayer player IP refreshed;
  future-dated score flags dropped and capacity-discarded
  flags/sanctions fail instead of false success; moderation
  snapshot isolated; contradictory builder --check flags refuse.
  Android audit rejects extra workflow triggers, write permissions,
  persisted credentials, hardcoded signing passwords, cleartext or
  user-trust network config and remote Capacitor server; PNG
  sampler bounded; resource references expanded.
- Deferred (named): import/restore replacing the single backup
  copy without naming that loss in confirm text, per-chapter
  leaderboard UI, remaining English toasts/damage text/settings
  summaries in Yorùbá mode as a native-reviewed draft batch,
  subpath/hosting model, static compression precompute/first-hit
  cost, builder/server bundle parity remainder, Adullam Defence
  arena override, Goliath periodic throws, growth-chapter Spirit
  redesign, native share/filesystem plugin with device
  verification, PWA maskable/apple icon variants, beta/status doc
  refresh, hidden-online projectile/terrain perf near theoretical
  capacity, and Android supply-chain remainder. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

## §90 audit (2026-12-25)

- Gameplay/client/accessibility: focused touch and top combat
  buttons keep native Enter/Space activation; focus restore uses
  client rects so the fixed-position hub prompt regains focus after
  panels close; Level 3 chase to Hobah counts and waits only for
  the five fleeing enemies, not the king's guards; adaptive
  quality cannot enable post-processing without a composer or
  override an explicit ?nopost; native clip recording preflights
  file sharing before recording. Import and restore confirms now
  name when the previous backup copy will be replaced and lost,
  closing the §89 deferred item. Save unknown fields are
  aggregate-capped across top-level and growth objects.
  Dictionary 796 keys (Yorùbá draft, native review pending).
- Builders/server/PWA/Android/perf: normalised gate scan decodes
  escapes and folds computed members, refusing equivalent
  raw-query spellings in builder and server (exact stripped
  construction and history-preserve reads excepted), so tampered
  bundle code cannot read the query around the frozen gate. Full
  range responses are cached without a second full download;
  boot Repair probes the server before deleting the offline
  shell and keeps it when unreachable; a failed native install
  prompt falls back to manual browser-menu guidance. Six
  realism-only or unused vendor modules (49,181 bytes) leave the
  public bundle. Android audit false passes closed for workflow
  credentials and steps, Capacitor identity, namespace, launcher
  orientation/exported and the exact permission set. Perf budget
  counts pwa.js and i18n.js as initial code, mesh occurrences
  rather than lines, and canvas/data textures as failing items.
  Ceilings measured +100 bytes; initial shell accounting rises
  because previously uncounted boot code is now included.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/damage text/settings summaries in Yorùbá mode as a
  native-reviewed draft batch, subpath/hosting model, static
  compression precompute/first-hit cost, builder/server bundle
  parity remainder, Adullam Defence arena override, Goliath
  periodic throws, growth-chapter Spirit redesign, native
  share/filesystem plugin with device verification, PWA
  maskable/apple icon variants, beta/status doc refresh,
  hidden-online projectile/terrain perf near theoretical
  capacity, and Android supply-chain remainder. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

- §91 audit (2026-12-25, delight chose to keep audits going):
  completed-runs season counter (abandon farming closed),
  non-combat Daniel prayer never damages the champion, horde_100
  on death, muted/music-0 players never stream recorded tracks,
  native duplicate download-report button hidden. Gate scan folds
  optional chaining, parenthesised receiver and template members
  and refuses bare href alias reads (builder/server parity). SW
  precache revalidates (no-cache) instead of full reload download,
  runtime music survives updates, scope checks anchored. Android
  audit: stripped views everywhere, disabled gate steps fail,
  every checkout credential-free, exact exported set, release
  debuggable/minify checked. Deferred and delight/human gates
  unchanged. Online hidden/disabled; nothing merged, deployed,
  signed, submitted, spent on, contacted about or enabled
  publicly. Evidence bot/headless/synthetic only; not premium,
  10/10 or launch-ready.

- §92 audit (2026-12-25, delight chose to keep audits going):
  execution cinematic flow-guarded so it cannot overwrite won/lost
  back to play; boss-death finisher and Daniel prayer knockback
  restored from comment-swallowed code; durable season shares
  counter migrated from retained analytics so ring eviction cannot
  un-complete the objective; relic Skip no longer unlocks
  relic_keeper; beta draft pending focused-field value cannot be
  overwritten by saving another field; erase-all verifies removal
  before reload and reports failure honestly. Gate scan refuses
  two-step location/document aliasing, import.meta, hash and
  navigation-entry gate probes (builder/server parity, shipped
  #coop= allowed); whitespace-collapsed gate/CSS scans and linear
  precache parsing close crafted quadratic inputs. Dictionary
  797 keys (Yorùbá draft, native review pending). Ceilings
  measured +100 bytes, code only.
- §93 audit (2026-12-25, delight chose to keep audits going):
  focused Settings controls clear the sticky DONE bar and menu/title
  controls clear the PWA banner (scroll padding/margins; headless
  844x390, 0 of 49 Settings tab stops overlapped); boot save/settings
  read failures announce instead of silent fresh defaults (2 i18n
  keys, 799 total, Yorùbá draft); level-select entry focuses the
  selected card and Back restores LEVELS; defeat/victory Back,
  Escape and gamepad B return to the main menu (defeat keeps the
  death economy rollback, victory does not roll back; choice panels
  still swallowed); preserved-save deletion focuses the same-index
  DELETE, else the summary. Moderation: restored sanctions validate
  minutes integer 0-525600 and bound `at` to small clock skew,
  failing closed to the backup instead of silently permanent,
  duplicate action IDs first-wins, control chars stripped from
  note/actor/targetName; trim drops a name+hash pair sanction when
  each channel is independently covered at least as long with no
  intervening un-action, so unmute/new mute at the 2000 cap are no
  longer refused unnecessarily (_trimPreservesState backstop kept).
  PWA: install copies old runtime entries only when their SHA-256
  matches the new build-manifest.json, so changed music/assets at
  the same URL are fetched fresh while unchanged music keeps its
  offline copy. Ceilings measured +100 bytes, code only.
- Deferred (named): previous deferred list unchanged, plus native
  save-export manual-copy fallback, remaining Android audit false
  passes outside stripped checks, import transaction cross-tab
  overwrite, Android keep-screen-on scope, server precache parity
  remainder, and whether every endless variant should credit
  mastery.laststand. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted,
  spent on, contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or launch-ready.
- §94 audit (2026-12-25, delight chose to keep audits going):
  endless summary Back/Escape/gamepad B exit to the main menu and
  MAIN MENU resets phase/run without rolling back banked spoils;
  recorded music honours Save-Data/2g and retries transient track
  failures after a minute or on reconnect; SW range responses slice
  the cached blob and skip the background full-track fetch on
  Save-Data/2g. Builders/server refuse expression-position
  location/document aliases, aliased navigation-entry name, and
  precache alias/spread-add outside shipped literal read uses, with
  server parity including realism-gate and the six realism vendor
  modules. Moderation blocks five-plus-chunk split evasion, treats
  unmute of a never-muted name at capacity as a no-op, bounds
  restored future dates, strips bidi/control characters from audit
  detail and flag notes, and requires restored leaderboard names to
  meet creation rules. Android audit mutation false passes closed:
  attribute-order-insensitive manifest parsing, comment-stripped
  gradle/variables, trigger allowlist, disabled steps anywhere,
  debuggable/testOnly, network config target, MainActivity WebView
  debugging and ProGuard keep rule. Dictionary 799 keys (Yorùbá
  draft, native review pending). Ceilings measured +100 bytes,
  code only.
- §95 audit (2026-12-25, delight chose to keep audits going):
  transactional buy closes cross-tab upgrade double-spend (re-read,
  reconcile unbanked delta, re-check, persist purchase delta);
  native export manual-copy fallback; keyboard Execute prays in
  non-combat. Builders/server: literal-blanked exact gate checks,
  comment-stripped gate scan, script-src JS allowlist, parity.
  Moderation order-based capacity unmute + Cherokee ꭰ fold. AQE
  sub-1.0 render-scale step for Low, pre-importmap unsupported
  message instead of Repair loop, safe-area insets move controls.
  Dictionary 801 keys (Yorùbá draft, native review pending).
  Ceilings measured +100 bytes, code only.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/summaries in Yorùbá mode as a native-reviewed batch,
  subpath API/cookie hosting model, static compression precompute,
  builder/server parity remainder, Adullam Defence arena size,
  Goliath periodic throws, growth Spirit redesign, native
  share/filesystem plugin with device verification, PWA
  maskable/Apple icons, beta/status doc refresh, hidden-online
  capacity performance, Android supply-chain remainder, remaining
  Android audit false passes (icon/splash density sampling, CI
  lint/native tests), import transaction cross-tab overwrite,
  Android keep-screen-on scope + web wake lock, menu full-rate
  rendering/god-ray cost, native immersive bars, boot
  parse/precache weight, whether every endless variant should
  credit mastery.laststand. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

- §96 audit (2026-12-25, delight chose to keep audits going):
  Adullam touch controls restored for touch entry, War Map hides
  HUD/touch and restores saved chapter, AUTO quality re-detects per
  boot, AQE refresh-rate and hitch aware (30/48Hz caps no longer
  stripped, long frames capped instead of window discarded). PWA
  precache heal re-posts on reconnect, SW range misses share one
  download flight. Perf budget scans biome-kit (166/59/0 of
  200/70/0). Android audit effective-config checks. Server serves
  verified build-manifest.json in snapshot mode; precache duplicate
  and required-shell coverage refused builder+server; gate scan
  computed-member/literal-construction/Reflect probes refused with
  parity; restored leaderboard hero/date creation rules; builder
  temp dirs gitignored. Dictionary 801 keys (Yorùbá draft, native
  review pending). Ceilings measured +100 bytes, code only.
- Deferred (named): stale-tab whole-save overwrite outside buy()
  (needs shared monotonic reconciliation), external-reference CSS
  escape and manifest URL scan remainder (CSP blocks present
  loads), RateLimiter eviction resetting live buckets at ~10k keys,
  plus prior list: per-chapter leaderboard UI, remaining English
  toasts/summaries in Yorùbá mode, subpath API/cookie hosting,
  static compression precompute, builder/server parity remainder,
  Adullam Defence arena size, Goliath periodic throws, growth
  Spirit redesign, native share/filesystem plugin, PWA
  maskable/Apple icons, beta/status doc refresh, hidden-online
  capacity performance, Android supply-chain remainder, remaining
  Android audit false passes, Android keep-screen-on scope + web
  wake lock, menu full-rate rendering/god-ray cost, native
  immersive bars, boot parse/precache weight, endless mastery
  laststand crediting. Still delight/human gates unchanged.
  Online hidden/disabled; nothing merged, deployed, signed,
  submitted, spent on, contacted about or enabled publicly.
  Evidence bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.
- §97 audit (2026-12-25, delight chose to keep audits going):
  stale-tab whole-save/settings overwrite closed by baseline merge
  on every write (epoch change refuses/reloads, no resurrection),
  moderation lists fresh-read per change. Rate limiter fails
  closed for new keys instead of evicting live buckets. External
  scan decodes CSS escapes/image-set, recursive manifest URLs,
  load-bearing HTML/SVG refs, builder+server parity. Menu render
  ~30fps cap after refresh probe, god-ray pass disabled at zero
  intensity, web wake lock scoped to active phases, footer 44px
  coarse targets, sr-only h1, Settings h2. Dictionary 801 keys
  (Yorùbá draft, native review pending). Ceilings measured +100
  bytes, code only.
- Deferred (named): per-chapter leaderboard UI, remaining English
  toasts/summaries in Yorùbá mode, subpath API/cookie hosting,
  static compression precompute, builder/server parity remainder,
  Adullam Defence arena size, Goliath periodic throws, growth
  Spirit redesign, native share/filesystem plugin, PWA
  maskable/Apple icons, beta/status doc refresh, hidden-online
  capacity performance, Android supply-chain remainder, remaining
  Android audit false passes (effective Gradle short names/suffixes,
  workflow uses/secret allowlist, CI echo gates, WebView settings,
  intent-filters, icon density sampling), native keep-screen-on
  scope (plugin), native immersive bars, boot parse/precache
  weight, endless mastery laststand crediting. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.
- §98 audit (2026-12-25, delight chose to keep audits going):
  LiveOps rollback after a failed write no longer restores a stale
  snapshot over another tab's sync-merged progress (pre-transaction
  delta replayed onto stored save, mutation dropped). Goliath
  blocked-forehead and shield-block chip floors no longer heal HP
  below the floor. HUD cache key carries current/max HP so the
  health badge and screen-reader label cannot go stale at equal
  percentage. Quality-probe WebGL context released. Moderation
  unmute/unblock at the 2000-action cap mirrors _active() exactly:
  permanent sanction followed by an expired timed one is still
  active, so the real un-action is appended instead of an audited
  false no-op. CSP meta must be a real element before the first
  load-bearing tag (comment/template/noscript/late copies refused,
  builder+server parity); srcset/imagesrcset, video poster, anchor
  ping, SVG use/image href and external importmap scanned;
  shipped JS refused off-origin fetch/sendBeacon/dynamic+static
  import/.src= URLs; <style> body scan linear (40k unclosed tags
  fail closed fast, was quadratic). Service-worker install/heal/
  repopulate verify precache bytes against the same build's
  manifest (cacheHash identity in build-manifest.json, builder
  verifies stamp); a deploy flip mid-install can no longer mix two
  builds into one cache, and a stamped build with no verifiable
  same-build manifest fails install so the old worker keeps
  serving. Range-flight waiters time out after 4s to foreground
  range; offline non-navigation miss resolves Response.error(),
  never null. PWA banner 1s poll replaced by a targeted
  MutationObserver on screen/HUD/modal class changes (timer only
  where MutationObserver is unavailable). Perf budget gains a
  first-playable raw budget (shell + hero GLB + post chain,
  measured 4,010,768 B) and re-export graph edges. Dictionary 801
  keys (Yorùbá draft, native review pending). Ceilings measured
  +100 bytes, code only.
- Deferred (named): same-track upgrade double-charge when both
  tabs are inside buy() simultaneously or a purchase write fails
  and merges later (normal stale-panel case already reconciles);
  perf heuristic blind spots (mesh/texture counting scope, aliasing,
  clone-in-loop, long-line warnings); per-chapter leaderboard UI,
  remaining English toasts/summaries in Yorùbá mode, subpath
  API/cookie hosting, static compression precompute,
  builder/server parity remainder, Adullam Defence arena size,
  Goliath periodic throws, growth Spirit redesign, native
  share/filesystem plugin, PWA maskable/Apple icons, beta/status
  doc refresh, hidden-online capacity performance, Android
  supply-chain remainder, remaining Android audit false passes
  (effective Gradle short names/suffixes, workflow uses/secret
  allowlist, CI echo gates, WebView settings, intent-filters, icon
  density sampling), native keep-screen-on scope (plugin), native
  immersive bars, boot parse/precache weight, endless mastery
  laststand crediting, Vercel sw.js cache-header live check before
  beta. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted,
  spent on, contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or launch-ready.
- §99 audit (2026-12-25, delight chose to keep audits going):
  builder/server attribute parsing is a quote-aware tokenizer
  (first duplicate wins, entities decoded after tokenising):
  attribute-looking text inside another attribute's quoted value
  can no longer fake the CSP meta or hide external
  script/img/link/base URLs, and CSP meta inside
  title/textarea/xmp/svg/math/plaintext is text, not a policy.
  WHATWG off-origin forms refused (slash-backslash URLs, unquoted
  style= url(), scheme-colon/leading-space/concatenated
  fetch/import/beacon/.src=, literal WebSocket/Worker, xhr.open;
  data:/blob: literals allowed). Manifest cacheHash mandatory in
  builder and server and equal to the sw.js stamp; control
  characters in manifest paths refused. Perfect parry punishes
  only the actual melee striker by identity (projectile/boss/
  chariot parries punish nobody). Same-track upgrade
  double-charge serialised across tabs with Web Locks where
  available. Simultaneous conflicting remaps keep the stored map
  whole. Boss HUD key carries exact HP/max/phase/name and pillar
  progress. PWA update checks gated on visible safe surface and
  not Save-Data/2G; banner observer disconnects when idle.
  Resize skips unchanged size, coalesces, single post resize.
  Dictionary 801 keys (Yorùbá draft, native review pending).
  Ceilings measured +100 bytes, code only.
- Deferred (named): first-session music/SFX service-worker
  warm-up, Android Gradle cache in APK workflow, mobile bundle
  web-only files (~126 KB), perf heuristic blind spots,
  per-chapter leaderboard UI, remaining English toasts/summaries
  in Yorùbá mode, subpath API/cookie hosting, static compression
  precompute, builder/server parity remainder, Adullam Defence
  arena size, Goliath periodic throws, growth Spirit redesign,
  native share/filesystem plugin, PWA maskable/Apple icons,
  beta/status doc refresh, hidden-online capacity performance,
  Android supply-chain remainder and remaining audit false
  passes, native keep-screen-on/immersive bars, boot
  parse/precache weight, endless mastery laststand crediting,
  Vercel sw.js cache-header live check before beta. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.
- §100 audit (2026-12-25, delight chose to keep audits going):
  routed enemy stays routed when its vulnerable window expires
  (was re-entering chase while counted cleared); muted or
  zero music volume no longer schedules the inaudible synth
  score; web wake-lock rechecks wanted state after the pending
  request resolves (no leak on pause/hide, no stale sentinel
  after system auto-release). Hash gate-probe spellings refused
  in builder and server (hash.slice/endsWith, non-#coop=
  startsWith, alias gate-name probes, '#'+concat; shipped
  #coop= allowed). Beta-triage redacts whole Authorization/
  Cookie/Set-Cookie header values (Basic and later cookies
  leaked). Live moderation audit detail strips bidi spoof
  characters like note. verify_boot parses every server/*.js
  module. Dictionary 801 keys (Yorùbá draft, native review
  pending). Ceilings measured +100 bytes, code only.
- Deferred (named): first-session music/SFX service-worker
  warm-up, Android Gradle cache in APK workflow, mobile bundle
  web-only files (~126 KB), perf heuristic blind spots,
  per-chapter leaderboard UI, remaining English toasts/summaries
  in Yorùbá mode, subpath API/cookie hosting, static compression
  precompute, builder/server parity remainder, Adullam Defence
  arena size, Goliath periodic throws, growth Spirit redesign,
  native share/filesystem plugin, PWA maskable/Apple icons,
  beta/status doc refresh, hidden-online capacity performance,
  Android supply-chain remainder and remaining audit false
  passes, native keep-screen-on/immersive bars, boot
  parse/precache weight, endless mastery laststand crediting,
  Vercel sw.js cache-header live check before beta. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.
- §101 audit (2026-12-26, delight chose to keep audits going):
  boot modulepreload for exactly five boot modules (three,
  GLTFLoader, BufferGeometryUtils, SkeletonUtils, i18n), perf
  gate pins the set, post/net/biome stay lazy. Save import syncs
  stored progress before planning and rechecks erase epoch after
  confirm. Distinct objective prompt inside the 4s SR throttle
  is queued still-current instead of dropped. Stun never
  shortens; vulnerable enemy stays in hit until window expiry.
  Remap merge: interact duplicating any action except default
  cameraRight KeyE share is a conflict, stored map kept whole.
  Admin loopback refuses untrusted forwarded headers; closed WS
  clients free capacity synchronously. Beta redaction caps that
  leaked tails removed. Preview ships verified manifest bytes.
  APK workflow Gradle cache. Dictionary 801 keys (Yorùbá draft).
  Ceilings measured +100 bytes, code only.
- Deferred (named): first-session music/SFX service-worker
  warm-up, mobile bundle web-only files (~126 KB), perf
  heuristic blind spots, per-chapter leaderboard UI, remaining
  English toasts/summaries in Yorùbá mode, subpath API/cookie
  hosting, static compression precompute, builder/server parity
  remainder, Adullam Defence arena size, Goliath periodic
  throws, growth Spirit redesign, native share/filesystem
  plugin, PWA maskable/Apple icons, beta/status doc refresh,
  hidden-online capacity performance, Android supply-chain
  remainder and remaining audit false passes, native
  keep-screen-on/immersive bars, boot parse/precache weight,
  endless mastery laststand crediting, Vercel sw.js
  cache-header live check before beta, muted/invalid chat and
  report shared-bucket ordering, report-queue Sybil aggregation,
  co-op score kiting/revive caps. Still delight/human gates
  unchanged. Online hidden/disabled; nothing merged, deployed,
  signed, submitted, spent on, contacted about or enabled
  publicly. Evidence bot/headless/synthetic only; not premium,
  10/10 or launch-ready.

- §102 audit (2026-12-26, delight chose to keep audits going):
  execution restore is ownership-checked and growth spoil wait
  survives final-enemy execution. Glory/endure Spirit gains
  announce Spirit-ready. AQE refresh probe is work-aware and
  known-cap only. Modal panels render capped. Muted/zero-SFX/
  Save-Data SFX download gated with once-only load on unmute.
  Initial SW update check shares metered/safe guards. Bare
  global alias gate parity in builder and server. Report after
  leave (bounded ten-minute roster), shared IP bucket spent
  only on valid chat/reports, visibility flip resets ready.
  Moderation restore with excess open reports fails closed.
  Android audit: any if/continue-on-error refused, checkout
  credential persistence bound per step, SDK alias overrides
  and second release block refused. Dictionary 801 keys
  (Yorùbá draft). Ceilings measured +100 bytes, code only.
- Deferred (named): first-session music/SFX service-worker
  warm-up, mobile bundle web-only files (~126 KB), perf
  heuristic blind spots including boot dynamic-import budgets,
  per-chapter leaderboard UI, remaining English toasts and
  summaries in Yorùbá mode, subpath API/cookie hosting, static
  compression precompute, builder/server parity remainder,
  Adullam Defence arena size, Goliath periodic throws, growth
  Spirit redesign, native share/filesystem plugin, PWA
  maskable/Apple icons, beta/status doc refresh, hidden-online
  capacity performance, Android supply-chain remainder and
  remaining audit false passes, native keep-screen-on/immersive
  bars, boot parse/precache weight, endless mastery laststand
  crediting, Vercel sw.js cache-header live check before beta,
  report-queue Sybil aggregation, co-op score kiting/revive
  caps. Still delight/human gates unchanged. Online
  hidden/disabled; nothing merged, deployed, signed, submitted,
  spent on, contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

- §103 audit (2026-12-26, delight chose to keep audits going):
  corrupted English endless rank title repaired with dictionary
  guard. Rank-and-file actors use finger/leaf-pruned clip variants
  (126 of 195 tracks dropped; heroes/bosses/cinematics keep full
  hands), and unchanged-world retry/replay reuses the PMREM
  environment from a single-entry cache. Hidden-online: malformed
  trusted-proxy CIDR no longer parses as trust-all, exact IPv6
  proxy rules match any written form, same-session churn cannot
  evict a departed report target, departed self-report refused.
  Moderation restore fails closed to backup on malformed pending
  intent or wrong-typed container; late-completed intent keeps
  its idempotency replay record; CLI unmute/unblock keep leading
  numeric note words. Dictionary 801 keys (Yorùbá draft).
  Ceilings measured +100 bytes, code only.
- Deferred (named): wave spawns still construct every actor
  synchronously in one frame (queue/pool needs its own round),
  full world rebuild on retry beyond the PMREM cache, Android
  portrait splash removal until resource fallback is verified on
  device, plus the §102 deferred list unchanged. Still
  delight/human gates unchanged. Online hidden/disabled; nothing
  merged, deployed, signed, submitted, spent on, contacted about
  or enabled publicly. Evidence bot/headless/synthetic only; not
  premium, 10/10 or launch-ready.

- §104 audit (2026-12-26, delight chose to keep audits going):
  growth stage-2 execution softlock closed (stage loop waits for
  the execution; boss intro clears only its own camera). Books
  II–III use sword/bow/men/spirit tracks with matching upgrade
  table and men-scaled allies; Elijah labelled staff/sling.
  Undropped fresh corpse spoils banked at victory. Bundle gate
  refuses aliased URL .search, Reflect/toString query probes,
  setAttribute/injected-markup/SW-register off-origin loads and
  frame/background/formaction, builder and server. Shared per-IP
  bucket refusals earn no disconnect strikes. Malformed
  individual moderation records fail closed to backup.
  Leaderboard 20-row backfill buffer. Beta redaction: quoted
  prose passwords, URL userinfo, phone after time:. Dictionary
  801 keys (Yorùbá draft).
- Deferred (named): §103 deferred list unchanged (wave-spawn
  queue/pool, full world rebuild on retry, Android splash,
  first-session SW warm-up, mobile web-only files, perf
  heuristics, per-chapter leaderboard UI, Yorùbá batch, subpath
  hosting, compression, parity remainder, Adullam arena, Goliath
  throws, growth Spirit redesign, native plugins, PWA icons, doc
  refresh, hidden-online capacity, Android supply chain, native
  bars, boot weight, endless mastery crediting, Vercel sw.js
  header check, Sybil aggregation, co-op kiting/revive caps).
  Still delight/human gates unchanged. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent on,
  contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

- §105 audit (2026-12-26, delight said continue): Books II–III
  Spirit upgrade applied once, not squared (§104 regression).
  Bundle gate refuses aliased URL href/String/destructure,
  arrow/yield location alias, aliased nav-entry name,
  eval/Function/constructor, non-literal/data:/blob: import,
  innerHTML/split-scheme/property-assignment external loads,
  srcdoc, feImage/area-ping/tr-background and
  prefer_related_applications, builder and server. Beta
  redaction label holds cannot re-hold secrets/phones; prose
  secrets redact at any shape incl. passphrases. Leaderboard
  restore bounds nonces to live hex/TTL shape, drops
  per-level-implausible rows, restore-all re-retains;
  moderation audit action/ids strip spoof chars. SW precache
  concurrency bounded to 4. Dictionary 801 keys (Yorùbá draft).
- Deferred (named): §104 deferred list unchanged, plus
  deferred mergeGear for delayed spawns and idle-sliced boot
  warm-up (measured §105, behaviour-preserving but its own
  round), invalid-WS-intent room idle stamping (low, absolute
  caps bound it), navigation-spelling external loads
  (a.href click/location.assign/window.open — credits links
  out legitimately, needs explicit scope decision). Still
  delight/human gates unchanged. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent on,
  contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.

- §110 audit (2026-12-26, checkpoint section): globally
  refused/deduped reports burn no per-player or shared
  NAT bucket (global peek first, mirroring score);
  block/mute lists adopt cross-tab storage writes;
  initial SW registration guard covers focus/pageshow/
  visibility/online paths; touch hint movement thumb
  corrected; Android configChanges covers fontScale/
  colorMode/layoutDirection, audit-gated (18 pass).
  Dictionary 801 keys (Yorùbá draft).
- §109 audit (2026-12-26, audits to §110 checkpoint,
  reports batched): invalid HTTP attempts no longer eat
  shared NAT buckets (score/board/runs after validation,
  session only on valid new mint, global-budget peek);
  bundle gate refuses side-effect static imports,
  backslash from-spellings and ping loads builder+server,
  server raw-query allowlist game.js only; beta seed hold
  refuses lowercase room codes and slash/underscore
  phones; mute aria-pressed matches Sound name; den cube
  shadow high-only 256 and AQE-covered; Android adaptive
  and splash icons use safe-zone vector, audit-gated.
  Dictionary 801 keys (Yorùbá draft).
- §108 audit (2026-12-26, delight chose audits to §110
  checkpoint, reports batched): maskable icons full-bleed
  with pixel gate (was circle on transparency, 21% opaque
  outside safe circle); story/cinema inert under modal too,
  all skip paths dialog-checked; cross-origin GET/HEAD API
  reads charge bad-origin bucket; invalid/capacity-refused
  room create/join and WS handshakes no longer eat shared
  per-IP buckets; beta seed hold cannot preserve embedded
  phone/room code; audit/generator scripts reject mistyped
  flags; Docker healthcheck uses assigned PORT. Dictionary
  801 keys (Yorùbá draft).
- §107 audit (2026-12-26, checkpoint section): delayed
  spawns defer mergeGear to first visible frame; constant
  unit-scale animation tracks dropped at boot; story/cinema
  skip buttons inert under portrait cover; SW registration
  fallback no longer overrides battle/metered guards.
  Bundle gate refuses parenthesised/optional-call/split-
  slash/tagged-template/Object.assign/defineProperty/
  RTCPeerConnection load spellings, image/mglyph src and
  SMIL href/src, builder+server; manifest scan fails
  closed past its cap. Bad-origin API requests charge a
  separate bucket; muted chat and report persist failures
  earn no strikes; malformed score flag past cap fails
  restore closed. Dictionary 801 keys (Yorùbá draft).
- §106 audit (2026-12-26, delight said continue; checkpoint
  §107, reports batched): server bundle gate applies full
  patterns to normalised JS (builder parity restored);
  literal cache.add/addAll, importScripts, EventSource,
  Request off-origin loads refused builder+server; shipped
  .glb uri fields scanned builder+server (data: only);
  hide/restore score pins target through retention;
  dev-source hardlink aliases refused; builder exact-case
  top segment parity. King of Jericho/Zebah/Zalmunna/
  Rabshakeh phase announcements use boss names; covenant/
  relic HUD icons get accessible names; name caps are
  surrogate-safe across save/group/challenge/display.
  Initial SW registration defers off battle/modal/metered
  surfaces (60s fallback); hero GLB preload fetchpriority
  high. Dictionary 801 keys (Yorùbá draft).
- Deferred (named): mergeGear deferral for delayed spawns
  (measured §106: ~15-30ms of a ~100ms 16-actor wave hitch
  headless, safely bounded, own round), boot warm-up
  idle-slicing pending program-count redundancy measure,
  wave-spawn queue/pool, full world rebuild on retry,
  Android splash, first-session SW warm-up, mobile web-only
  files, perf heuristics, per-chapter leaderboard UI,
  Yorùbá batch, subpath hosting, compression, parity
  remainder, Adullam arena, Goliath throws, growth Spirit
  redesign, native plugins, PWA icons, doc refresh,
  hidden-online capacity, Android supply chain, native
  bars, boot weight, endless mastery crediting, Vercel
  sw.js/GLB header live check, Sybil aggregation, co-op
  kiting/revive caps, invalid-WS-intent idle stamping,
  navigation-spelling loads scope decision. Still
  delight/human gates unchanged. Online hidden/disabled;
  nothing merged, deployed, signed, submitted, spent on,
  contacted about or enabled publicly. Evidence
  bot/headless/synthetic only; not premium, 10/10 or
  launch-ready.
