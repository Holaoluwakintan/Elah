# ELAH: Rise of the Shepherd

A 3D Bible combat game that runs in the browser, on phones and on desktop. You play heroes of the Bible through thirty-six story chapters (three books of twelve, Old and New Testament), each with its own cinematic intro, scripture cards (King James Version) and battles.

**Live site:** https://elah-warrior.vercel.app — note this roadmap/growth build has **not** been deployed there; the live site may be an older deployment. Use the local preview bundle to judge this build.

## Optional realism preview (Phase 6, 2026-12-22)
`realism.html` is a **local/dev-only** standalone preview of the David & Goliath scene — not a main mode, not part of the 36-chapter campaign, and **excluded from the public web and mobile bundles** because per-file asset provenance is unverified (see `docs/REALISM-ASSET-PROVENANCE.md`). It is reachable only in a dev-source checkout with `?realism=1` (server: `ELAH_REALISM_DEV=1`), pending delight's integrate / keep-preview / remove decision (see `docs/PHASE6-REALISM-DECISION.md`).

It's plain HTML, CSS and JavaScript (ES modules) with [three.js](https://threejs.org) r160 vendored into the repo. The game itself needs no build step or `npm install` to run; release bundles are built with `node scripts/build_web.js` (web) and `node scripts/build_mobile.js` (Capacitor `www/`), and the Android wrapper uses the Capacitor dependencies in `package.json`.

## Levels

Levels are listed in the order they appear on the title screen and unlock:

1. **David** — From Elah to Adullam (1 Samuel 17–22)
2. **Benaiah** — Moab, the lion in the pit, the Egyptian (2 Samuel 23:20–21)
3. **David's mighty men** — Pasdammim and the well of Bethlehem (2 Samuel 23:8–17; 1 Chronicles 11)
4. **Gideon** — Moreh and the night raid (Judges 7–8)
5. **Deborah and Barak** — Mount Tabor and the river Kishon (Judges 4–5)
6. **Samson** — Lehi and the house of Dagon (Judges 15–16)
7. **Joshua** — Jericho (Joshua 6)
8. **Abram rescues Lot** — Dan and the chase to Hobah (Genesis 14)
9. **Elijah** — Mount Carmel (1 Kings 18)
10. **Daniel** — the lions' den (Daniel 6)
11. **Hezekiah** — Jerusalem and Rabshakeh (2 Kings 18–19)
12. **Jonah** — the deep (Jonah 1–2)

Book II (13–24) continues Moses, Joshua, Caleb, Jonathan, David and
Jehoshaphat; Book III (25–36) runs Elisha, Esther, Nehemiah, the fiery
furnace, Ezekiel, Jonah to Nineveh, Peter, Paul, Stephen (non-combat
endurance), the seven churches and the New Jerusalem. Chapter names,
verses and objectives live in `js/core/growth.js`.

Levels unlock strictly in this order: finish a level to open the next. There is no preview entry for locked levels. Multiplayer and the public leaderboard are disabled by default: Phase 7 rebuilt the server security foundation locally, but Phase 8 fairness plus hosting/account/moderation decisions still gate going public (see `docs/PHASE7-SECURITY.md`); the realism page is local/dev-only and excluded from public bundles, not a main mode.

Progress (which levels are unlocked, spoils and upgrades) is saved in the browser's `localStorage`.

To change the level order, names or story text, edit `js/data/levels.js` (`LEVEL_ORDER`, `STORY_L1`, `STORY_L3` and so on).

## Controls

**Phone / touch:** the joystick on the left moves you. Drag on the right side of the screen to turn the camera. The on-screen buttons are Attack, Sling (or bow, or SPIRIT when the meter is full), Dodge/Roll, PARRY (tap as the blow lands), LOCK (target lock-on), EXECUTE (appears when an enemy is vulnerable), and PUSH (hold it between the pillars in Samson's level). Tap to skip a cinematic.

**Keyboard and mouse:**

| Action | Keys |
|---|---|
| Move | W A S D or the arrow keys |
| Turn camera | Q / E, or drag with the mouse |
| Attack | J, Enter, or left-click |
| Sling / bow / SPIRIT | K, C, or right-click |
| Parry | F |
| Execute (vulnerable enemy) | X |
| Lock on | Tab |
| Dodge / roll | Space, L, or Left Shift |
| Push (Samson) | hold R |
| Sprint (escape sequence) | hold Shift or J |
| Hide (escape sequence) | K or C |
| Pause | P or Esc |
| Skip cinematic | Space, Enter or Esc |

## Run it locally

It needs any static file server, because ES modules don't load from `file://`.

```bash
node scripts/build_web.js   # build the QA-stripped public bundle (dist-web/)
node server.js              # serves dist-web/ only; fails closed without it
# then open http://localhost:8791
```

`server.js` never serves the repo source tree by default: source
`js/game.js` carries the `?bot` QA bot, `window.__elah` hook and
`?online=1`/`?realism=1`/`?dev=1` gates used by local browser tests, and
the public bundle strips all of them (`scripts/strip_qa.js`). Serving
source is an explicit local-dev opt-in only:
`ELAH_DEV_SOURCE=1 node server.js` (or `node server.js --dev-source`).
A plain `python3 -m http.server` in the repo root also serves source —
local testing only, never a deployment.

Online features (multiplayer/leaderboard) are **off by default** and not
approved for public launch. For local development only, run the Node
server with an explicit opt-in and a long random secret:

```bash
ELAH_DEV_SOURCE=1 ELAH_ONLINE=1 ELAH_HMAC_SECRET='<at least 32 random characters>' node server.js
# then open http://localhost:8791/?online=1  (the gate is stripped from
# the public bundle, so online dev needs the explicit dev-source opt-in)
```

Without `ELAH_ONLINE=1`, or without a valid secret, the API and
WebSocket fail closed (503) while single-player keeps working. See
`docs/PHASE7-SECURITY.md` for the threat model and environment
variables, and `docs/PHASE8-MULTIPLAYER.md` for server-authoritative
multiplayer fairness (co-op is David/Valley of Elah only for now) and
the hosting/account/moderation decisions still to make.

These URL flags are useful while testing:

- `?q=low`: lower quality (pixel ratio 1, no shadows, no bloom), for weak phones
- `?nobloom`, `?nomusic`, `?noadapt`
- `?bot&l=N`: QA autoplay starting at display level N (the `?l=` jump is ignored without `?bot`, so it cannot bypass strict locking)
- `?bot`: autoplay, used for automated testing

All QA flags above are inert in the public bundle; they work only when
serving source locally (`ELAH_DEV_SOURCE=1`). Verify the shipped artifact
with `npm run test:public-bundle`, which builds `dist-web/`, serves it via
`server.js` in public mode and loads
`/?bot&l=36&qaSpeed=4&botMenu&online=1`, asserting menu + strict locking +
`window.__elah` undefined + online hidden + zero errors.

## Deploy (web)

**Never publish the repo root**: it contains server code, docs, tests,
scripts and Android sources. Build the allowlisted web bundle and publish
only that:

```bash
node scripts/build_web.js          # writes dist-web/ + build-manifest.json
node scripts/build_web.js --check  # re-verify every file hash
```

On Vercel: Framework Preset **Other**, Build Command
`node scripts/build_web.js`, Output Directory `dist-web` (also pinned in
`vercel.json` so a dashboard drift cannot publish the repo root). The
GitHub Pages workflow (`.github/workflows/deploy.yml`) does the same, the
`Dockerfile` builds `dist-web/` in a build stage and ships only that
bundle + `server.js`/`server/`, and the `Procfile` builds the bundle
before starting the server. Note a static host cannot run the
multiplayer/leaderboard server; online stays disabled by default (see
above). See `docs/PUBLIC-BUNDLE.md` for the full serving contract.

## Project layout

```
index.html            page, HUD and touch controls
style.css             all styling
js/game.js            gameplay monolith: rendering, worlds, AI, combat, UI, level flows
js/core/, js/data/    extracted pure modules: save/settings, timers, input, level/story/upgrade data
js/features.js        feature gates (online off by default, realism preview)
js/net.js             multiplayer/leaderboard client (disabled by default)
realism.html          optional standalone realism preview (web-only)
assets/               hero model, level art, icons, realism assets
audio/                music, SFX, narration manifest
vendor/               three.js r160 and the addons it uses (MIT)
server.js, server/    Node server (static allowlist, API, WebSocket; online fail-closed)
scripts/              bundle builders + perf/boot checks (scripts/archive/ is history)
tests/                honest project checks, unit/abuse tests, browser harnesses
docs/                 roadmap, status, decisions, phase evidence
credits.html          in-game credits page
manifest.webmanifest  PWA manifest
sw.js                 service worker (versioned cache, update prompt, offline shell)
icon.svg, og.jpg      icon and share image
```

## Credits

See [CREDITS.md](CREDITS.md) and the in-game [credits page](credits.html). The campaign's third-party assets are CC0 (Quaternius characters/animations, OpenGameArt music, Kenney SFX) or MIT (three.js); costumes, weapons, worlds and effects are made in code. **Provenance gate:** every realism-preview file is audited in `docs/REALISM-ASSET-PROVENANCE.md`; because per-file licences are unverifiable, the default public web/mobile bundles exclude the preview until files are verified or replaced.


## Historical notes — premium passes (2026-10-19)

> Kept as development history. Details below describe the October build and are superseded where they conflict with the sections above (strict locking, 12 levels, module split, bundle builds). Current truth: `docs/STATUS.md`.

### Premium pass v1
- Graphics quality: SETTINGS in localStorage 'elah-settings' {q: auto|low|med|high, music, sfx, vib, auto}. detectQuality() guesses from the GPU name, memory and cores (swiftshader/Mali-G52/Adreno 5xx → low; most phones → med; Adreno 7xx/Mali-G7xx/Apple with ≥6 GB → high; desktops → high). ?q=low|med|high overrides. QP table: low = DPR 1, no shadow map, no post (CSS vignette); med = DPR 1.25, 1024 PCF shadows, grade pass; high = DPR 1.75, 2048 PCFSoft, bloom + grade, 4x MSAA target. The fps watch (ADAPT) drops bloom → DPR → shadows → post. ?nopost, ?nobloom.
- GradeShader (one ShaderPass, replaces OutputPass): ACES + sRGB, split-tone (GRADE per world), contrast, saturation, vignette, grain, flash (G.flashV). setGrade(name) runs from setEnv.
- Sky: FBM cumulus in skyMat (uTime, uCloud per world; 5 octaves on med/high, 3 on low).
- Characters: RIM uniform (rim light from the world's sun, moonlight at night) in paintMat (paint-v4) and hairMat (hair-rim). Contact-shadow blob under every Actor (blobGeo/blobMat).
- FX: buildSparks/sparks/updateSparks (one Points draw); flashAt() of size ≥0.6 throws sparks; ≥1.4 a screen flash. Combo counter (comboHit, #combo). vibrate() on hurt and heavy hit-stop (settings toggle).
- Audio: recorded CC0 score streamed per level (audio/music_menu.mp3, music_l1..l6.mp3 by run number) through TRACK/trackTick (cross-fade, louder in fights, synth score is the fallback, ?nosong disables). Kenney CC0 samples audio/sfx_*.mp3 via smp(kind) layered in SFX.hit/clang/coin/thud. AU.master = sound volume, AU.musicOut = music volume. See CREDITS.md.
- UI: loading screen with a KJV tip (TIPS), main menu #menu (logo, PLAY = continue, LEVELS, SETTINGS, credits, reset), level select #title with unique procedural SVG art cards for all 36 chapters, settings #settings (graphics, music, sound, vibration; quality change = restart), pause has SETTINGS and MAIN MENU. ?bot&l=N skips the menu (QA only; ?l= alone is ignored under strict locking).
- Fixes: pit walls (rockWallGeo, smooth rock with strata and snow ledges, also in the pit intro), Egyptian intro camera, credits.html (music and sound credits).
- QA tools (kept outside this repo): capture.js <base> <out> phone|desktop [levels] (EXTRA='&q=med', NOMENU=1), win.js <base> <displayLevel> <limitSec>, audiotest.js <base>, clip.js <base> <outdir>, artgen.js, smoke.js.
- Rollback: site-backup-pre-premium/ (local copy) and deployment dpl_5nNxjg5Xf2d54s2f8EHNUMnSp5AE (prod before this pass).


### Premium pass v2 (phase 2)
- Faces (no new files): setupFaceRig/faceMat/faceSetup/faceUpdate in js/game.js. Per-vertex deltas run before skinning on the Quaternius head (aBind + aJaw attributes, uB2L): FACES table gives each look its own jaw, brow, cheek and nose shape; BUILD makes young David and the women slighter. Expressions (uExpr = jaw, brow, wide, smile; uLid = upper, lower lid painted in the fragment shader): blink timer, anger in attack states/clips, pain on hit/flash, eyes shut when dead, jaw flap on Idle_Talking_Loop. Dev: actor._fx = [jaw, brow, wide, smile, lidU, lidL] overrides.
- Headgear per army: armyOf(look) + headgear() (vertex-coloured, HG_MAT). Philistine feathered crown, Moabite pointed bronze helmet, Canaanite iron helmet with neck guard, Israelite leather helmet with cheek pieces, Elamite felt cap with fillet, Goliath plumed bronze helmet. scaleMat bronze scale armour (armourKit(look)). Egyptian striped nemes and banded collar (stripeTex).
- Finisher: finisher(target, boss) on boss kill and on the last enemy of a wave (not L6): 0.75–1.0 s slow motion (G.slow), orbiting camera (finisherCam), white flash, shake, vibrate. Tap, Esc, Space or Enter skips. No blood.
- Narrator: Settings › Narrator (SETTINGS.narr). Plays audio/narration/<id>.mp3 for each story card when the id is listed in audio/narration/manifest.json (files: []). No voices ship and no AI voices. Script with ids: audio/narration/narrator_script.txt; __elah.narrScript() prints the same list in the browser.
- Draw calls: mergeGear(actor) merges rigid gear on bones into skinned meshes per material bucket (?nomerge disables); all fires are two batched billboard meshes (updateFires). Medium, mid-fight: L2 ~325 -> ~258 before the fire batch, L6 ~290-360 -> ~250-290.
- Rollback: site-backup-pre-phase2/ (local) and deployment dpl_4i7QBBfvETWS4WwnVZrzRM1oaRFY.
