# Phase 9 — PWA, Android and release engineering (2026-12-22)

Local only: nothing pushed, deployed, submitted or signed; online remains
disabled by default. This phase makes installs/updates/bundles honest and
reproducible; it does not by itself make ELAH a store release candidate.

## What was wrong

- The INSTALL button silently did nothing: the inline boot script kept
  the deferred install event in a page-local variable while `game.js`
  read `window._deferredInstall`.
- The service worker called `skipWaiting()` on install and served pages
  cache-first: updates could swap assets mid-session with no prompt, and
  a broken precache was swallowed (`.catch(() => {})`).
- The GitHub Pages workflow published the whole repo root (server,
  scripts, Android sources, docs). The APK workflow had `contents: write`
  and masked dependency failure with `npm ci || npm install`.
- Capacitor release config allowed cleartext, mixed content and WebView
  debugging; Android allowed backup, held an unused WAKE_LOCK permission,
  and exposed all shared storage through FileProvider paths.
- Manifest theme disagreed with the page, description omitted most
  heroes, credits page still said "six levels", Android versionName
  (1.0) disagreed with package.json (2.0.0).

## What changed

- `js/pwa.js`: install prompt wired end-to-end (dismiss = 30 days,
  standalone/native honoured), deferred SW registration, explicit update
  banner (UPDATE reloads once after the new worker takes control;
  dismiss applies next launch), hourly update checks, no SW in the
  native shell. Boot/gate scripts extracted, so CSP `script-src` drops
  `'unsafe-inline'`; the import map is allowed by exact SHA-256 hash
  (asserted in tests). `style-src 'unsafe-inline'` remains — inline
  menu styles and JS `cssText` still need it (tracked debt).
- `sw.js`: versioned cache (`elah-v5-2.0.0`, asserted = package.json),
  no install-time skipWaiting, critical precache fails install atomically
  (old worker keeps serving), hero/icons best-effort, network-first
  navigation with offline shell fallback, stale-while-revalidate assets,
  bounded runtime cache, API never cached.
- Manifest: truthful 12-level description, `id`/`lang`/`dir`,
  theme = page theme, any+maskable icon entries. No screenshots field:
  the repo has card art/OG art, not real gameplay captures — faking them
  would be a false store claim. Real captures are a Phase 10 task.
- Bundles: `scripts/build_web.js` builds allowlisted `dist-web/`
  (205 files, 21.71 MiB incl. realism preview) and `build_mobile.js`
  builds `www/` (70 files, 7.93 MiB, realism excluded). Both write a
  deterministic sorted SHA-256 `build-manifest.json` (no timestamps);
  rebuilding the same commit reproduced identical manifest hashes, and
  `build_web.js --check` re-verifies every file. Deploy workflow now
  publishes `dist-web/` only; CI builds/verifies both bundles and
  uploads the manifests; APK workflow is `contents: read`, `npm ci`
  only, and builds a debug APK + clearly-labelled unsigned release AAB.
- Android/Capacitor: cleartext/mixed-content/WebView-debug off,
  `allowBackup=false`, network security config denies cleartext,
  WAKE_LOCK removed (INTERNET + VIBRATE only), FileProvider narrowed to
  cache/files, release minify+shrink with Capacitor keep rules,
  versionName synced to 2.0.0 (versionCode still 1 — bump on every
  store upload), target/compile SDK 36, min SDK 24, OpenGL ES 3 required
  (truthful: three.js r160 needs WebGL2).
- Lifecycle: hiding the app pauses play, pauses the music element and
  suspends the audio context; returning resumes audio but not gameplay.
  Android Back in the native shell pauses instead of exiting mid-battle
  (history sentinel; no `@capacitor/app` dependency added).
- `CHANGELOG.md` + versioning rule (package.json is source of truth).

## Evidence

- `npm test` green: 25 Node tests, **166 honest project checks** (10 new
  Phase 9 checks), 1 known warning (shared level art).
- `npm run test:pwa-browser` (fresh profile, real server + CSP, online
  disabled): menu reached, install banner shown by Chromium (PWA is
  installable), update banner correctly hidden, SW active with cache
  `elah-v5-2.0.0` holding 23 entries incl. index/game/hero/manifest,
  **offline reload reached the menu**, zero console
  errors/exceptions/failed requests. Artifacts:
  `~/workspace/games/elah-qa/2026-12-22/phase9-pwa/`.
- Bundle rebuilds byte-identical by manifest hash (web + mobile).

## Not done / exact blockers

- **No APK/AAB built locally**: this machine has no Java, Android SDK or
  `node_modules` (`java`/`javac`/`adb` missing, `ANDROID_HOME` unset),
  and downloads/secrets were out of scope. The CI workflow is ready to
  build debug APK + unsigned AAB once pushed; signing needs delight's
  keystore ownership decision. Minify/shrink therefore also unproven
  until that first CI build.
- No store submission, listing, screenshots, privacy/data-safety form,
  or support contact — all need delight's accounts/decisions below.
- Update-prompt flow is code- and check-verified; a two-version live
  update test needs a staging deploy (Phase 10).
- iOS: no iOS project exists; PWA install is the iOS path for now.

## Decisions for delight

1. Launch order: web/PWA first, Android first, or together?
   (Recommendation: web/PWA first — it is provable today; Android after
   the first CI build + a real-device pass.)
2. Package id: keep `com.blossom.elahwarrior`? It is permanent once
   published. Store account ownership (Play Console) and who holds the
   signing keystore.
3. Privacy policy URL + data-safety answers: today the game stores
   progress locally; online (guest session, leaderboard, chat) is
   disabled — enabling it changes the declarations and needs the
   Phase 7/8 moderation decisions first.
4. Real store screenshots/feature graphic approval (Phase 10 captures),
   and whether the generic diamond icon is the launch icon.
