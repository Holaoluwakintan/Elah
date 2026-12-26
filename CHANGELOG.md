# ELAH WARRIOR changelog

Versioning: `package.json` is the source of truth. Android `versionName`
must match it (checked in tests); Android `versionCode` increments on
every store upload and never decreases. The service-worker cache name
embeds the version so PWA updates cannot be trapped on a stale build.

## 2.0.0 — unreleased (roadmap Phases 0–10 + growth build, 2026-12-23)
- §110 audit (checkpoint section, delight chose audits to §110): globally refused and deduped player reports no longer burn the per-player or shared NAT report buckets (global budget peeked before either bucket charges, mirroring score; a later honest report after rollover is no longer converted into a strike or NAT-wide refusal, and deduped acks charge nothing). Block/mute lists adopt other tabs' writes via storage events with load-time validation, so a stale tab no longer shows a blocked peer's chat or keeps hiding after an unblock. Initial service-worker registration guard now covers every path: focus/pageshow/visibility/online share the metered/battle/modal eligibility check instead of precaching ~4MB on Save-Data/2G or mid-battle refocus. Touch title hint names the correct movement thumb in both two-handed layouts (was inverted). Android MainActivity handles fontScale/colorMode/layoutDirection config changes without recreation dropping a run, gated in the Android audit (18 pass). Dictionary 801 keys (Yorùbá draft). Perf ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §109 audit (audits to §110 checkpoint, reports batched): invalid HTTP attempts no longer eat shared per-IP NAT buckets (score/board/runs charged only after validation, session only for a valid new mint, reconnects free; a globally refused valid score burns no per-IP bucket via budget peek). Bundle gate refuses plain side-effect static imports off-origin, backslash import/export-from spellings in the builder, and ping property/setAttribute/Object.assign/Reflect.set loads, builder and server; the server exact raw-query construction allowlist is game.js only like the builder. Beta seed-label hold cannot preserve a lowercase room code or slash/underscore-separated phone. Mute button aria-pressed matches its Sound name (pressed means sound on). Lions' Den point-light cube shadow is high-quality only at 256 with bias, and AQE shadows-off clears it too, with diagnostics reporting it. Android adaptive icons and splash icon use the safe-zone vector foreground instead of the clipped PNG, gated in the Android audit. Dictionary 801 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §108 audit (delight chose audits to §110 checkpoint, reports batched): maskable PWA icons regenerated full-bleed (the brown circle on transparency left 21% of opaque pixels outside the maskable safe circle and transparent corners/edges for squircle masks; diamond mark unchanged, 128-colour palette PNGs are smaller than the originals, and a pixel gate in project checks samples corners/edges opaque with gold centre). Story/cinema skip surfaces stay inert under a modal as well as the portrait cover, and every story/cinema skip path checks for an open dialog. Cross-origin GET/HEAD API reads carrying a disallowed Origin charge the bad-origin bucket instead of exhausting the victim IP's API/board buckets (absent-Origin reads stay allowed). Invalid or capacity-refused room create/join and WebSocket handshakes no longer eat shared per-IP buckets a NAT peer needs; the bucket is charged only for an otherwise-valid attempt. Beta redaction seed-label hold cannot preserve an embedded phone number or room-code-shaped value. Audit/generator scripts reject mistyped flags instead of silently skipping a gate or writing docs (Yorùbá generator, asset compression, realism provenance, history dry-run). Docker healthcheck probes the assigned PORT. Dictionary 801 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §107 audit (checkpoint section, delight said continue): delayed staggered spawns defer mergeGear until just before their first visible frame, spreading the wave-start hitch (forced state exits merge too, disposal clears the pending merge); constant unit-scale animation tracks are dropped at boot (23 of 69 lite tracks re-applied (1,1,1) every frame). Story/cinema skip buttons leave the tab order under the portrait rotate cover, with focus captured and restored. Initial service-worker registration 60s fallback no longer overrides battle/modal/metered guards. Public-bundle gate refuses ordinary-syntax off-origin loads in builder and server: parenthesised and optional-call literals, split-slash concatenation, tagged-template fetch, Object.assign/defineProperty load properties and RTCPeerConnection/iceServers (zero shipped uses); <image src>, MathML <mglyph src> and SMIL animate/set href/src references are scanned; the web-manifest URL scan fails closed past its collection cap instead of truncating. Cross-origin preflights and state-changing requests charge a separate bad-origin bucket instead of exhausting the victim IP's API bucket; muted/blocked chat is refused before charging the strike-bearing bucket and a report persist failure no longer strikes the reporter; a malformed score flag past the retention cap fails moderation restore closed instead of being silently dropped. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §106 audit (delight said continue; checkpoint §107): server public-bundle gate now applies the full pattern set to normalised JS too (unicode-escaped/computed-member spellings the builder refused were served), and literal cache.add/addAll, importScripts, EventSource and Request off-origin loads refuse in builder and server. Shipped .glb buffer/image uri fields are scanned in builder and server; only embedded data: URIs ship. Hide/restore score pins its target through retention instead of silently deleting it while auditing success. Dev-source static serving refuses hardlink aliases; builder --check requires exact-case top segments like the server. King of Jericho, Zebah, Zalmunna and Rabshakeh announce their own names at boss phase changes, covenant/relic HUD icons carry accessible names, and name caps never split a surrogate pair. Initial service-worker registration defers off battle/modal/metered surfaces with a 60s fallback, and the hero GLB preload is fetchpriority high. Dictionary 801 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §105 audit (delight said continue): Books II–III Spirit upgrade no longer double-counts (the §104 growth base baked in the 25%-per-level factor the covenant wrapper also applies, squaring it to +75% over the UPG13 promise at level 3; base is now plain 0.7 like every wrapper-fed branch, zero-upgrade balance unchanged). Public-bundle gate refuses aliased URL href/String/destructure reads, arrow/yield location aliases, aliased navigation-entry name, eval/Function/constructor dynamic code, non-literal and data:/blob: dynamic import, innerHTML markup loads, split-scheme/template/new-URL loads, property-assignment and setAttributeNS/Reflect.set loads, style insertRule/setProperty external URLs, FontFace/Audio external, iframe srcdoc, feImage/area-ping/tr-background references and prefer_related_applications external install prompts, in builder and server (exact shipped challenge-link and PWA scope constructions only). Beta redaction: seed/date label holds can no longer re-hold secrets or phone numbers, prose password/token/code secrets redact regardless of digit/case/length shape including passphrases and bare invite/room codes. Leaderboard restore drops far-future/non-hex nonces that pinned capacity forever and rows violating per-level kills/time plausibility, restore-all re-retains within the union cap, and moderation audit action/ids strip spoof characters. Service-worker precache concurrency bounded to 4 in flight instead of buffering the whole shell at once. Dictionary 801 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §104 audit (delight chose to keep audits going): executing the last stage-2 enemy in a growth chapter can no longer softlock the run in the execution cinematic when the boss intro overwrites its camera (stage loop waits for the execution, boss intro clears only its own camera and never steals a cine). Books II–III now use the sword/bow/men/spirit tracks their labels promise, with a matching upgrade table and men-scaled allies, instead of silently applying David's staff/sling progression; Elijah is labelled staff/sling. Fresh corpse spoils killed under 0.7s before a boss are banked at victory. Public-bundle gate refuses aliased URL .search reads, Reflect.get search, toString().split('?'), setAttribute/insertAdjacentHTML/serviceWorker-register off-origin loads and frame/background/formaction references, in builder and server. Shared per-IP room/chat/report bucket refusals no longer earn disconnect strikes for innocent NAT peers. Malformed individual moderation records (report/action/audit/flag/idempotency) fail closed to backup instead of dropping then overwriting it. Leaderboard retains a 20-row backfill buffer so hiding a score keeps a full board. Beta redaction covers quoted prose passwords, URL userinfo and a phone number after 'time:'. Dictionary 801 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §103 audit (delight chose to keep audits going): English endless rank title no longer shows a literal redaction placeholder, with a dictionary guard against corrupted values. Rank-and-file actors animate from finger/leaf-pruned clip variants (126 of 195 tracks dropped per enemy/ally/captive; heroes, bosses and cinematics keep full hands), cutting most per-actor animation cost in crowds. Retry/replay/title-return no longer re-render the PMREM environment when the world is unchanged (single-entry cache). Hidden-online hardening: a malformed trusted-proxy CIDR can no longer parse as trust-all, exact IPv6 proxy rules match any written form, one session cannot churn the report-after-leave roster to evict a victim, and reporting your own departed id is refused as self-report. Moderation restore fails closed to backup when a pending intent is malformed or a container is wrong-typed instead of silently dropping records; an intent completed after the idempotency TTL keeps its replay record; the admin CLI no longer eats a leading numeric note word on unmute/unblock. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §102 audit (delight chose to keep audits going): execution cinematic restores only state it still owns, so a same-flow transition keeps its camera, phase, slow motion and player state, and the growth spoil wait survives a final-enemy execution instead of skipping corpse spoils. Glory-channel and endure-blessing Spirit gains route through gainSpirit and announce Spirit-ready. Adaptive-quality refresh probe only counts menu intervals where frame work was well under the interval and only accepts known 30/48Hz caps below 60, so a GPU-bound menu is not mistaken for a low-refresh display. Frozen choice panels render at about 30fps (250ms reduced motion) instead of display rate. Muted, zero-SFX and Save-Data/2G players no longer download recorded hit sounds; unmute or raising SFX loads them once. Initial service-worker registration update check shares the metered-data and safe-surface guards. Public-bundle gate refuses bare window/globalThis/self/parent aliasing and destructuring location/document from a global, in builder and server. A player who leaves remains reportable for ten minutes from a bounded roster; muted/invalid/repeat chat and invalid/deduped reports no longer eat the shared per-IP bucket; flipping room visibility resets ready state. Restored moderation store with excess open reports fails closed instead of silently dropping the oldest; closed-only trim still loads. Android audit refuses any job/step if or continue-on-error, binds persist-credentials to each checkout step, refuses minSdk/targetSdk alias overrides and a second release block. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §101 audit (delight chose to keep audits going): boot modulepreload for exactly the five heaviest boot modules (three, GLTFLoader, BufferGeometryUtils, SkeletonUtils, i18n; post chain/net/biome-kit stay lazy), perf gate pins the set. Save import syncs stored progress before planning/confirming and rechecks the erase epoch after confirmation, so the downgrade warning describes the save actually replaced. A distinct objective prompt inside the 4s screen-reader throttle is queued and announced if still current instead of dropped. Stun applications never shorten an existing stun and a vulnerable enemy cannot leave hit state before its window expires. Cross-tab remap merge treats interact duplicating any action except the default cameraRight KeyE share as a conflict and keeps the stored map whole. Moderation admin loopback refuses untrusted forwarded headers (a same-host proxy no longer lends loopback to external requests); closed WebSocket clients free capacity synchronously. Beta-triage redaction has no length caps that leak secret tails. Preview package ships the verified manifest bytes. APK workflow caches Gradle. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §100 audit (delight chose to keep audits going): routed enemy stays routed when its vulnerable window expires instead of re-entering chase while counted cleared; muted/zero-music-volume no longer schedules the inaudible synth score; web wake-lock request rechecks wanted state after the await (pause/hide during a pending request cannot leak the lock, system auto-release cannot leave a stale sentinel). Hash gate-probe spellings refused in builder and server (hash.slice/endsWith/startsWith non-#coop=, alias endsWith/slice gate names, '#'+concat; shipped #coop= invite probe stays allowed). Beta-triage redaction removes whole Authorization/Cookie/Set-Cookie header values (Basic credentials and later cookie values leaked). Live moderation audit detail strips bidi spoof characters like note. verify_boot parses every server/*.js module instead of a stale subset while claiming all. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §99 audit (delight chose to keep audits going): attribute parsing in builder and server is now a quote-aware tokenizer (first duplicate wins, entities decoded after tokenising), so attribute-looking text inside another attribute's quoted value can no longer fake the CSP meta or hide external script/img/link/base URLs, and a CSP meta inside title/textarea/xmp/svg/math/plaintext is text, not a policy; WHATWG off-origin forms refused (slash-backslash URLs, unquoted style= url(), fetch/import/beacon/.src= with scheme-colon, leading-space, concatenation, literal WebSocket/Worker and xhr.open forms; data:/blob: literals stay allowed). Manifest cacheHash is mandatory in builder and server and must equal the sw.js stamp, and control characters in manifest paths are refused, so verified-and-served can no longer mean the service worker refuses its own precache. Perfect parry punishes only the actual melee striker by identity (projectile/boss/chariot parries punish nobody; proximity inference punished melee bystanders); same-track upgrade double-charge closed by serialising buy() across tabs with Web Locks where available; simultaneous conflicting remaps keep the stored map whole instead of inventing a fallback binding; boss HUD cache key carries exact boss HP/max/phase/name and pillar progress. PWA update checks never run mid-battle, in a hidden tab or on Save-Data/2G, and the banner MutationObserver disconnects when no banner is desired; resize skips unchanged effective size, coalesces bursts and resizes post targets once. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §98 audit (delight chose to keep audits going): LiveOps rollback after a failed write replays the pre-transaction delta onto the other tab's sync-merged stored save instead of restoring a stale snapshot that the next write would clobber with; Goliath blocked-forehead and shield-block chip floors no longer heal HP below the floor; HUD cache key carries current/max HP (badge and screen-reader label cannot go stale at equal percentage); quality-probe WebGL context released. Moderation unmute/unblock at the 2000-action cap mirrors _active() exactly, so permanent-then-expired-timed sanction is still active and the real un-action is appended instead of an audited false no-op. CSP meta must be a real element before the first load-bearing tag (comment/template/noscript/late copies refused, builder+server parity); srcset/imagesrcset, video poster, anchor ping, SVG use/image href and external importmap scanned; shipped JS refused off-origin fetch/sendBeacon/import/.src= URLs; <style> scan linear (40k unclosed tags fail closed fast, was quadratic). SW install/heal/repopulate verify precache bytes against the same build's manifest (cacheHash identity in build-manifest.json, builder verifies stamp), so a deploy flip mid-install cannot mix two builds into one cache and a stamped build with no verifiable same-build manifest fails install, leaving the old worker serving; range-flight waiters time out after 4s to foreground range; offline miss resolves Response.error(), never null. PWA banner 1s poll replaced by targeted MutationObserver (timer only without MutationObserver). Perf budget gains first-playable raw (shell + hero GLB + post chain, measured 4,010,768 B) and re-export graph edges. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §97 audit (delight chose to keep audits going): stale-tab whole-save overwrite closed — every writeSave re-reads and merges local changes against the last-read baseline onto the stored save (union done/open/feats, max records/upgrades, coin/armour and counter deltas, changed-field names/level, analytics multiset), settings merge the same way, and an erase-epoch change refuses and reloads instead of union-resurrecting reset/import progress; storage adoption merges against actual stored raw, export syncs first, moderation block/mute lists re-read the affected list fresh so a stale tab cannot unblock/unmute another tab's entries. Rate limiter never evicts a live bucket (10k distinct keys in one window reset an exhausted victim/admin bucket to fresh quota): a full limiter fails closed for new keys until the earliest window rolls. External-reference scan normalises CSS escapes and image-set() strings, collects manifest URL fields recursively with backslash/C0/tab rejection, and scans load-bearing HTML/SVG references (style bodies/attrs, link/img/video/audio/source/track/input; <a href> stays allowed), builder and server parity. Menu/title/result rendering caps to ~30fps after the refresh probe (1Hz reduced motion), zero-intensity god-ray pass is disabled instead of costing a full-screen target every frame, web wake lock is held only during play/Adullam/cine/upgrade and re-acquired on show, footer Credits/Reset get 44px coarse-pointer targets, menu gains an sr-only h1 and Settings title is h2. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §96 audit (delight chose to keep audits going): touch players entering Adullam from menu/results get touch controls instead of being stranded in the hub; War Map hides HUD/touch over level select and restores the saved chapter instead of resetting to Level 1; AUTO graphics re-detects every boot (deviceMemory under-reporting, WebView/driver changes, moved settings) without overwriting corrupt/unread settings; AQE is refresh-rate aware (a flawless 30/48Hz cap is no longer stripped to minimum quality) and hitch-aware (long frames count capped at 0.5s instead of discarding the FPS window, so sustained ~1.5FPS or hitchy 20FPS finally downgrades). PWA: precache heal re-posts after a clean update check when reconnecting (throttled, never while a worker waits/installs) so an evicted shell heals without reload; concurrent SW range misses share one download flight instead of double-downloading music on metered data (Save-Data/2g still suppress background fetch). Perf budget now scans lazy biome-kit too (per-module mesh budgets 200/70/0, current 166/59/0). Android audit checks effective last-assignment config (exact SDK assignments, one versionCode/applicationId/namespace, androidScheme https, release proguard-rules applied) instead of first/presence matches. Server serves verified build-manifest.json in snapshot mode so SW runtime copy-forward works on node/Docker hosting; precache duplicates and missing required-shell coverage refused in builder and server (cache.addAll duplicate / offline-boot breakage closed); gate scan refuses non-literal computed member access on window/document/globalThis/self/top/parent, literal String.fromCharCode/fromCodePoint/atob/decodeURIComponent construction, and Reflect/descriptor probes, with server parity; restored leaderboard rows must meet creation rules for hero and real non-future date; builder temp/aside dirs gitignored so a killed dev-QA build cannot be committed unstripped. Dictionary 801 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §95 audit (delight chose to keep audits going): cross-tab upgrade double-spend closed — buy() re-reads the stored save, reconciles the unbanked delta, re-checks affordability and persists the purchase against the stored baseline immediately (unbanked spoils stay unbanked; a purchase paid from them converts, never duplicates); native save/preserved export gains a manual-copy fallback (dedicated readonly selected textarea, success toast still only after clipboard resolves, dictionary 801 keys Yorùbá draft); keyboard Execute falls back to prayer/witness in non-combat modes like gamepad/sling, execution damage stays gated. Builders/server: exact gate-shape/count/live-query checks run on literal-blanked code so a string/regex containing the stripped gate text cannot satisfy them while computed keys enable online/realism/QA, gate scans also run on a comment-stripped copy (location/*x*/.search, window/*x*/.__elah, document/*x*/.URL refused), and script src is allowlisted to shipped JS (credits.txt/style.css/SVG script tags refused) with server parity. Moderation: capacity unmute decision is insertion-order based like _active (restored unmute-before-mute with later `at` no longer reports success while the mute stays), Cherokee lowercase ꭰ folds to a. Performance/accessibility: AQE gains a sub-1.0 render-scale ladder step (Low finally gets pixel relief, restored before post/shadow/bloom on upgrade), pre-importmap browsers/WebViews get an immediate unsupported message with the remedy instead of the 20s Repair loop, safe-area top/bottom insets move the actual HUD/touch controls via --sat/--sab and canvas uses dvh with vh fallback. Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §94 audit (delight chose to keep audits going): endless summary is no longer a Back/Escape/gamepad-B dead end and MAIN MENU resets phase/run through goMainMenu without rolling back banked endless spoils (the §93 result-screen fix had missed horde-over, and stale won/lost phase swallowed Back at the main menu); recorded music respects Save-Data/2g (synth score, no track download), a transient track failure retries after a minute or on reconnect instead of disabling the track for the session, SW range slicing uses blob.slice instead of a full-track copy and the background full-file fetch is skipped on Save-Data/2g. Builders/server: expression-position location/document aliases (true&&location, [location], 1?location:null, location||null) and aliased navigation-entry e[0].name refused with server parity; precache alias/spread-add (const P=true&&PRECACHE, [...PRECACHE,'./js/net.js']) refused in builder and server, only shipped literal read uses allowed; server bundle verification now mirrors builder exclusions for js/realism-gate.js and the six realism vendor modules. Moderation: five-plus-chunk split evasion (ki ll yo ur se lf) blocked within the same 16-char bound, unmute of a never-muted name at capacity is a no-op instead of a 503 loop (duplicate sanction keeps the §89 refusal), restored reports/intents/audit bound future dates, audit detail and flag notes strip bidi/control characters, restored leaderboard names must meet creation rules (legacy single letter kept). Android audit false passes closed by mutation: attribute-order-insensitive exported/permission parsing, comment-stripped variables/gradle views, workflow trigger allowlist (workflow_run refused), disabled/continue-on-error steps anywhere fail, manifest debuggable/testOnly and networkSecurityConfig target checked, MainActivity WebView debugging and Capacitor ProGuard keep rule audited. Dictionary 799 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §93 audit (delight chose to keep audits going): focused Settings controls clear the sticky DONE bar and menu/title controls clear the PWA banner (scroll padding/margins, headless-verified 0/49 tab stops overlapped at 844x390); boot save/settings read failures announce instead of silent fresh Level 1/defaults (dictionary 799 keys, Yorùbá draft); level-select entry focuses the selected card and Back restores LEVELS; defeat/victory Back, Escape and gamepad B return to the main menu (defeat keeps death economy rollback, choice panels still swallowed); preserved-save deletion focuses same-index DELETE else summary. Moderation: restored sanctions validate minutes integer 0-525600 and bound `at` to small clock skew, failing closed to backup instead of silently permanent, duplicate action IDs first-wins, control chars stripped from note/actor/targetName; trim drops a name+hash pair sanction independently covered per channel at least as long with no intervening un-action, ending unnecessary MODERATION_CAPACITY refusals at the 2000 cap. PWA install copies old runtime entries only when SHA-256 matches the new build-manifest.json, so changed music/assets are fetched fresh and unchanged music stays offline. Perf ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §92 audit (delight chose to keep audits going): execution cinematic can no longer overwrite a won/lost phase back to play when the end card is dismissed during its sleep (flow-guarded restore); two comment-swallowed code paths restored (boss-death prompt/marker/finisher and Daniel prayer knockback displacement); season share objective uses a durable shares counter (migrated from retained analytics) so the capped 100-event analytics ring cannot un-complete it; skipping an endless relic no longer unlocks relic_keeper (claiming still does); beta draft saving another field can no longer overwrite a newer cross-tab edit left stale in a focused field (pending value persisted and adopted on blur); erase-all verifies ELAH keys are gone before reloading and reports failure instead of a false success (dictionary 797 keys, Yorùbá draft). Builders/server: gate scan refuses two-step location/document aliasing, import.meta, hash and navigation-entry gate-name probes with builder/server parity (shipped #coop= invite and cinema location property stay allowed); whitespace-collapsed gate/CSS scans and linear precache parsing close crafted quadratic inputs. Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §91 audit (delight chose to keep audits going): season objective counts completed endless runs, not starts (abandon farming closed; new completedRuns save field); Daniel prayer stuns but never damages the Lions' Den champion in non-combat; horde_100 feat unlocks when 100 kills are reached even if death ends the wave; muted or music-volume-0 players no longer stream/download recorded tracks; native shell hides the duplicate DOWNLOAD REPORT button that only copied. Builders/server: gate scan folds optional chaining, parenthesised location receiver and template-interpolated members, and refuses bare location.href alias reads outside exact shipped constructions (builder and server parity). PWA: precache revalidates with no-cache instead of reload re-downloading the whole shell on every install/update, runtime music entries are copied from the old own-scope cache so updates do not wipe them, and scope checks are anchored (subpath pages are not the shell, /api/ scope keeps offline, pinned is exact scope path). Android audit false passes closed: stripped views for every check, disabled gate steps (if/continue-on-error) fail, every checkout must persist no credentials, exact exported-component set, release debuggable/minify checked. Dictionary 796 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §90 audit: focused touch/top combat buttons keep native Enter/Space activation instead of firing attack/dodge; hub-prompt and dialog focus restore uses client rects so fixed-position prompts regain focus; Level 3 chase to Hobah counts and waits only for the five fleeing enemies, not the king's guards; adaptive quality no longer enables post without a composer or overrides ?nopost; native clip recording preflights file sharing before recording; import/restore confirms name when the previous backup copy will be replaced and lost (closing the §89 deferred item). Save unknown fields are aggregate-capped across top-level and growth. Builders/server: normalised gate scan (escape decoding, computed-member folding) refuses equivalent raw-query spellings (self/top/parent location, new URL(location.href).search, href split, computed members, get/has call/apply, escaped identifiers, navigation-entry name, destructured searchParams) with server parity, exact stripped construction and history-preserve reads excepted. PWA: full-coverage range responses are cached without a second full download (metered-data saving), boot Repair probes the server before deleting the offline shell and keeps it when unreachable, failed native install prompt falls back to manual browser-menu guidance. Six realism-only/unused vendor modules (49,181B) excluded from public bundles. Android audit false passes closed (persist-credentials required, anchored run steps, webDir/appName/hostname, namespace, launcher orientation/exported, exact permission set from real attributes). Perf budget counts pwa.js+i18n.js as initial code, mesh occurrences not lines, and Canvas/Data textures as failing budget items. Dictionary 796 keys (Yorùbá draft). Ceilings measured +100B. Online hidden; nothing merged/deployed/signed/submitted.
- §89 audit: Level 1 escape can no longer leak combat through dodge recovery buffering (attack/parry/execute presses are discarded in escape, buffered parry/attack/sling/Spirit gated, dodge kept); boss slam telegraph ring hides on stone catch, kill, angel-rescue daze and run reset, boss vulnerable badge uses the real boss window/reel state instead of dead stumble checks, win summary counts every owned upgrade track. Save/settings honesty: sparse restorable preserved saves export a normalised full save that round-trips Import (future copies stay verbatim export-only, unreadable stay raw), covenants/relics typed as arrays so a v1 copy holding only them is salvageable, native copy messages distinguish restorable/future/raw, flash warning no longer overwrites an unpreserved corrupt settings copy, portrait rotation preserves menu/title focus, stale cross-tab pending level cleared on explicit start/switch, unknown settings fields aggregate-capped. Builders/server/moderation/Android: raw-query gate spellings refused in gate files (parenthesised location.search, searchParams enumeration, toString gate probing, extra live URLSearchParams(location.search)) with server parity, SW precache entries must exist in the manifest/snapshot, server forbidden-path filename boundary fixed, resumed multiplayer player IP refreshed for per-IP caps, future-dated score flags dropped and capacity-discarded flags/sanctions fail instead of false success, moderation snapshot isolated, contradictory builder --check flags refuse, Android audit rejects extra workflow triggers/write permissions/persisted credentials, hardcoded signing passwords, cleartext/user-trust network config and remote Capacitor server, PNG sampler bounded against decompression bombs, resource references expanded. Dictionary 791 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §88 audit: last native blob-download false successes closed (preserved-save export copies text and toasts only on success, boot report goes straight to screenshot wording in the app), extraction panel shows the exact awarded honour including variant multiplier/rounding; SW concurrent range misses share one background full-file fetch and runtime cache hits no longer revalidate over metered data, boot Repair refuses to delete the offline shell while offline and unregisters before cache deletion online; public bundle modes normalised 0755/0644 through no-follow fds so a different serving user can read it (dev-qa stays private) and old-bundle cleanup failure after swap warns instead of failing the committed build; Android audit resolves @xml references, actually evaluates package-id consistency (divergence is a blocker, consistency still warns for delight confirmation) and post-splash theme pins dark window/system bars; moderation sanction minutes are validated once in the shared HTTP/CLI path (malformed values reject instead of clamping to a year/permanent, CLI clamp removed) and chat/name filter term data is precomputed (worst-case message no longer recomputes variants per term). Dictionary 789 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §87 audit: perfect-parry counter-crit keeps crit poise/feedback/flinch (not only doubled damage), story cards share the 300ms tap-through guard, left one-hand short-height lock and one-hand-large push mirror the right-hand offsets (no parry overlap); native Android shell no longer false-succeeds blob downloads (save export copies text, beta download copies the report and only marks exported on success, record card/clip share says unavailable instead of downloaded, challenge shares a pasteable code instead of a localhost link). Builders/server/moderation: destructured-location gate is a linear brace-segment scan in builder and server (regex was quadratic on crafted input), excluded-tree counting shares one enumeration budget, preview copy binds bytes to the verified manifest hash, server parity for inline URLSearchParams, mandatory totalBytes and backslash/reserved paths; moderation trim-preservation sweeps per identity channel instead of rebuilding full state per expiry (quadratic at capacity). Android: missing colors.xml restored (first Gradle resource link would fail), Android 12+ splash background/icon/post-theme pinned, keep-screen-on for story/cinema, Android audit resolves resource references and computes version/signing warnings (17 pass, 4 warnings, 1 dispatch blocker). Dictionary 789 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §86 audit: Daily/Weekly FIGHT AGAIN after UTC rollover starts the current trial instead of replaying/improving the stale seed (challenge replay unchanged, LiveOps weekly recomputes at click); confirm dialogs share the 300ms tap-through guard including destructive confirms (keyboard/pad/BOT exempt); L1 escape stamina bar writes stamina to width and aria-valuenow instead of Spirit; boot-failure copy uses the structured boot report and triage parses early-boot screen/touch plus legacy boot errors as crash/softlock S0. Builders/server: precache lists frozen, post-literal mutation refused, perf budget reuses the builder parser and fails on missing entries; nested script text scanned once as the outermost body (probe inside still refused); sea-concat, String(location)/toString/template/concat stringification and navigation-entry newline spellings refused, benign location.pathname allowed. Moderation cancelled-pair trim indexed at capacity. Android launcher/splash regenerated from the existing ELAH icon on the dark background (no Capacitor template branding, final icon still delight's choice), template tests moved to com.blossom.elahwarrior. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §85 audit: BFCache restore reloads instead of resurrecting reset/stale cross-tab save, settings and beta draft; beta draft tombstone time is restored on reload so a fresh draft carrying it is not misread as a new clear; shrine sling/Samson vows are preserved (not consumed dead) for campaign Samson/Daniel/Jonah, Lions' Den Daniel earns evade Spirit like campaign Daniel, Daniel/Stephen HUD carries no sword/bow; double-tap cannot tap through blessing/extraction/relic/upgrade panels (shared 300ms guard, keyboard/pad/BOT exempt); aborted record-card/clip shares no longer count in the funnel and copy-challenge snapshots score and checks the summary is still open; install snooze is honoured in other open tabs, portrait rotation hides banners promptly and focus lands on the rotate prompt, service-worker registration retries on focus/visibility after the boot budget. Builders/server: navigation-entry gate scan bounded, overlapping meta/base/script tags skipped (no quadratic rescan), out-of-range entities clamp to U+FFFD for builder/server parity. Moderation trim drops shadowed sanctions first and load/apply verify state preservation now and after future expiries, failing closed instead of silently lifting a sanction. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §84 audit: gamepad hold-to-sprint works in the L1 escape (pad parity with touch/keyboard); Horn of Joshua coins grant only in L2-L6 where an upgrade panel can spend them, and a shrine vow the next chapter/variant cannot use is preserved instead of consumed (Horn in L7+, non-Elijah/Shield in Stephen/Lions' Den, sling covenants in Dagon); Daniel survival Spirit is earned by evading a lion strike, not dodge-spamming anywhere; LiveOps/Feats open at their title instead of scrolled to the bottom gold close (pad move/A enters controls); record clip, record-card share and copy-challenge share one summary-export guard (challenge analytics only after clipboard success), double-tap SHARE REPORT cannot copy/mark exported after abort, entry double-tap cannot tap through into a covenant pick; native install dismissal snoozes 30 days and extra INSTALL clicks while the prompt is pending do nothing (failed prompt still not a dismissal). Builders/server: QA-gate meta/base/script scans and CSS comment stripping are bounded/linear (crafted repeated tags/comments no longer hang build or startup), and server parity is type-scoped like the builder (benign CSS .search/comment URLs and bare params.toString() served; uppercase-hex gate escapes, manifest screenshots and ?online=1 start_url refused). Moderation trim drops a sanction cancelled by a superset un-action before evicting a unique active sanction. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §83 audit: Adullam War Map now leaves hub phase/input before level select (held movement, blur/portrait pause and gamepad Start cannot act behind title/menu; chapter switching defensively resyncs title phase); beta draft export/clear first adopts a newer stored draft instead of overwriting or clearing another tab’s unseen focused-field feedback, and exported marking never overwrites newer stored fields; record-card sharing snapshots score/variant/challenge before async encoding, discards if the summary is left/hidden and refuses stacked share clicks; boot recovery and PWA watchdog no longer stack duplicate recovery surfaces. Hidden-online/builders: moderation trim drops an exact cancelled sanction pair before evicting a unique active sanction, server endless spawns are compressed inside simulation bounds instead of teleporting on first tick, and SW precache entries cannot escape the bundle, carry query/hash/empty segments or name a directory/symlink. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §82 audit: death in the 2.2s window can no longer complete older hand-written chapters (Daniel timer, Hezekiah/Jonah/Carmel direct completion removed so guarded winGame owns unlock, lentils-to-well full-HP resurrection, Jericho/Gideon preliminary fights at 0 HP, escape/Jonah position objectives, barley/well objective progress while dead; winGame also refuses hp<=0/lost); gamepad menu focus ring via pad-nav modality (forced-colours included), portrait pause/dialog focus never stranded on body or RETURN TO ADULLAM, record-card null toBlob and throwing canShare no longer corrupt/block sharing, friend-challenge storage failure warns, locked-card fallback interpolates the level, failed install prompt is not a 30-day dismissal; preview docs and dist-web copied no-follow from the verified manifest (symlinked docs/docs dir refused, zip -y), package.json and bundle manifests read no-follow/bounded with bounded name/version, SW verify and stripped-parse use checked bytes; moderation blocks compact/spaced self-harm variants, fuckoff/fuckface/fvck/phuck compounds and elahng/adminonly-style reserved affixes without false positives. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §81 audit: death-window objective completion can no longer advance checkpoint/economy past death (wave/boss/growth transitions check P.state dead, no VICTORY card to a dead player, retry hides run dialogs), gamepad Spirit matches keyboard/touch state and cinema guards (no hitstun/attack/parry/sling cancel), Jael Milk of Sleep works in Adullam hub where she is playable (free training, dummy sleeps); Settings keyboard/gamepad focus no longer sticks on closed details sections, boot settings storage failure no longer suppresses the later save warning (persistent Settings banner while writes fail), Record Clip is discarded if the summary is left/hidden, beta draft null-adoption while editing is a clear and tombstone retry after removal prevents resurrection; bundle gate dual-normalisation refuses quoted-> meta refresh and newline/slash SVG handlers, manifest/CSS external references scanned, document.baseURI/documentURI/navigation-name/Reflect location spellings refused (builder and server parity), moderation blocks leading-leet reserved names (4dmin/0fficial) and 1-as-l chat evasion. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §80 audit: gamepad Execute/Spirit cannot resurrect a dead player in the death window (dead/bound/non-idle guards, training and bound Samson Spirit preserved), Level 1 first-fight toast executable again after the §79 comment swallow, WITNESS/PRAYER labels no longer leak into the next combat chapter; double-tap TAP TO BEGIN/AGAIN/NEXT cannot start two runs or leak a cinema overlay, portrait pause focus lands on SETTINGS not RETURN TO ADULLAM; server QA-gate parity rejects double-quoted concatenation, HTML/SVG inline-handler/javascript:/refresh/frame/form and scripted SVG refused with exact CSP meta pinned (builder and server), builders assert regular tree after copy and strip/stamp/hash/manifest via no-follow fd helpers, moderation folds Cherokee/Canadian I/O/U/A lookalikes. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §79 audit: Continue after endless/Adullam restores the campaign hero, upgrade table and HUD (no Samson/Joshua/Daniel/Jael loadout leaking into the next chapter), Lions' Den Daniel gets his own stats and UPG9 Prayer table, aged spoils get a magnet collect window before panels and fresh spoils bank at win; record clip/card share rejection downloads instead of discarding the file (AbortError still cancels), portrait pause explains disabled RESUME inside the pause screen, story/cinema cannot be skipped unseen under the rotate cover, beta draft cleared in another tab is not resurrected by exporting from the editing tab, multiplayer/leaderboard boxes touch-scroll at short landscape; builder temporary output and preview staging use unpredictable exclusive directories (pre-planted PID symlinks never followed), inner bundle symlinks refuse, public builds final-verify before commit, FEATURES must keep the exact frozen gate shape (computed/spread/quoted duplicates refused, server parity), directory enumeration and verified reads are bounded/no-follow, moderation folds Cherokee/Tai Le/Canadian lookalikes and invisible Hangul fillers without false positives. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §78 audit: progression/choice panels scroll instead of clipping their only exit at short landscape heights and 140% text (safe-center screens, compact covenant/relic/upgrade cards), stale Feats/Live-Ops/locked-card surfaces cannot open over a started run after a slow dictionary load, Calibrate Gyro no longer claims success when motion permission was denied; Dagon's House Samson and Jericho Breach Joshua use their own loadouts (jawbone/Spirit with no sling stone, sword/bow, hero upgrade tables, labels/icons, dead sling covenant/blessing picks excluded), Lions' Den Daniel gets his prayer, growth David no longer triggers Samson's HEAPS ring, Hezekiah Spirit reaches Rabshakeh, angel rescue dazes both Gideon kings, gamepad Execute cannot spend Spirit in the escape; public-bundle gate verification runs on comment-stripped code and rejects duplicate gate properties/constants, non-stripped gate values, searchParams outside gate files and location.search rewriting (server parity), moderation blocks trailing-leet-punctuation evasions (fuck!/kill yourself!) and leading-digit reserved names (123admin) without false positives. Dictionary 786 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §77 audit: cross-tab confirm identity guards closed (restore aborts if another tab banked progress during the confirm, clear-draft aborts if the draft changed, export-preserved exports the exact displayed copy, delete-preserved writes meta first); beta draft storage failures warn once per episode instead of silently losing the typed report, copy/share only mark the exact exported text; duplicate live regions removed (toast/caption visual-only, toast routes to the SR queues once with cross-queue dedupe, dictionary 786 keys Yorùbá draft); endless score time/parries capped per wave (180s/12) so kiting or one-enemy parry loops cannot farm records, Kishon storm flag set so grade-flash lightning runs; hidden-online: comment text can no longer satisfy bundle gate checks (code-position + enabled-form rejection, server parity), QA scan quadratic paths bounded, public room list round-robins by host source, duplicate room names refused (confusables included), own ghost room excluded from create capacity, builder FIFO swap refuses instead of hanging, moderation folds confusables after NFKD (µ/Cherokee evasions blocked). Online hidden; nothing merged/deployed/signed/submitted.
- §76 audit: endless allies/objective toast/SR announcement restored (a §75 mid-expression // comment had swallowed spawnAllies/toast/announceSr, so 4 of 6 variants started ally-less; block comment + executable-code regression test), cinema overlay paints below portrait rotate prompt with localised skip, erase-all makes whole UI inert during async erase, execute prompt label follows remap/input kind (dictionary 784 keys, Yorùbá draft); moderation lowercase reserved compounds (adminteam/officialelah/sysadmin), profanity inflections and Greek upsilon homoglyph blocked without false-positiving Modupe/Model/Modern/Supporter/classes; builder plan→copy race closed (no-follow open, planned size/link re-verified, bounded copy in web+mobile), SW precache parser accepts any quote style and refuses unparseable/non-./ entries. Online hidden; nothing merged/deployed/signed/submitted.
- §75 audit: waveCleared spoils/captives conditions restored (a §72 mid-expression comment had swallowed them, so Level 3 captives could be left bound and fresh spoils froze behind the panel), dummy parry counter-crit cleared on endless start; level-select cards keep LEVEL/name/place/lock visible at phone-landscape heights, LiveOps/MP/leaderboard paint below the portrait rotate prompt, Back sentinel re-arms on dialog/title open, win Adullam button restores ghost/RETURN on later wins, preserved-copy delete verifies removal before claiming success; QA-strip/server assert exact FEATURES field wiring (Object.fromEntries query rewire refused), WS chunk head index (shift() quadratic closed), join/resume acks settle on either room_joined/room_resumed, favicon.ico/credits.txt builder-server parity, empty-file range is 416. Dictionary 780 keys (Yorùbá draft). Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §74 audit: Adullam dummy training works end to end (attack combos build combo/poise off G.enemies, posture window stays open, training execution resets in-hub with no kills/spoils/Spirit, PARRY NOW at 3.60 inside the window, parryWindow honoured, pad/mouse swing at dummy, no Spirit leak from hub Execute/dodge buffer); iOS manual install guidance on the shared PWA banner (Safari Share/Add to Home Screen, non-Safari told to open Safari, guidance acknowledgement uses 30-day dismissal, localised note survives applyLanguage, dictionary 778 keys Yorùbá draft); cross-tab/language rerender for Feats, LiveOps (unsaved typing/focus/selection preserved, untouched inputs adopt newer save), horde-over and win summaries from stored specs; invite-link auto-reconnect installed like button path, join/resume settle only on server acknowledgement (error/disconnect/timeout reject, terminal refusal clears stale room and prefills code, invite code kept in manual input); WebSocket frame parsing uses a chunk list (trickle no longer quadratic); static identity;q=0 honoured for small/incompressible/range responses, If-Range ignores Range, invalid ranges ignored not 416. Perf/asset ceilings measured +100B, code only. Online hidden; nothing merged/deployed/signed/submitted.
- §73 audit: routed host no longer delays Book I sequence transitions or tramples lentils (Hobah chase exempt), Stone from the Brook arms in Jericho/Gideon/Carmel/Hezekiah segments and refreshes with Helm at finale, non-L1 boss head hits use difficulty dealt scaling; PWA banners gamepad-reachable with B dismiss + install live role, level carousel roving tabindex/arrows, in-document downloads with beta exported only after dispatch, vibration Settings follows pad connect/disconnect, escape goal localised, damage numbers aria-hidden; public query surface allowlisted/emptied and QA scanner rejects backtick/concat/entity/base spellings (server parity), moderation reports triage open/repeat-target first, nonce cap 15,000 covers sustained budget, preview zip atomic + contents doc complete. Dictionary 775 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §72 audit: routed host no longer delays stage/wave completion (Hobah chase exempt), Shield panel pick heals +50 delta, Horn of Joshua out of growth/Daniel dead picks, Continue restores campaign level after endless/Adullam, endless upgrade panel after all relics, Golden Ephod vs champions; beta report ID rotation across tabs, rotate prompt live above covered dialogs, cine controls untappable, gyro boundary wrap, boss caption name, fullscreen on retry/again/live-ops/Adullam; secure cookie erase clears both names + plain name unread when secure, per-peer cap trusted-proxy/IPv6-/64, QA scanner bound-alias/concat/external-script spellings (server parity), shutdown lock order, preview relative out dir. Dictionary 774 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §71 audit: Carmel sprint anchored (pre-positioning cannot skip/shrink), angel rescue no longer hard-locks champions, Jerusalem wall/conduit solid; cinema/story timers hold in portrait, cinema skip is a button + gamepad + announced, fullscreen/landscape helper on gameplay entries, hub prompt name/native activation, per-kind storage suppression, Adullam HUD refresh, AudioContext interrupted resume, bounded unknown save fields preserved; per-peer HTTP connection cap (loopback exempt), QA scanner alias/escaped/HTML spellings (server parity), duplicate cookies dropped, long cookie headers parsed, __Host- session cookie when Secure. Dictionary 774 keys (Yorùbá draft). Online hidden; nothing merged/deployed/signed/submitted.
- §70 audit: stagger/stun concurrent (not summed), champions resist Spirit/relic hard-lock, Horn of Joshua out of Lions' Den pool, Goliath throw retry/prompt truthful; portrait-covered dialogs inert, hybrid touch mouse-first, suppressed-key/PWA-heal/storage-ring/flash-focus/title-hint/iOS-zoom fixes; QA scanner spellings, admin 404, room squatting caps, PvP level, seq/reserved-name/store/builder guards. Dictionary 774 keys (Yorùbá draft). Online still hidden; nothing merged/deployed/signed/submitted.
- Audit batch §69 (2026-12-25): boss phase transitions execute again
  (a §64 line comment had swallowed the whole body, so phase
  multipliers and boss-pattern triggers never fired and phase
  presentation re-fired on every qualifying hit; burst still runs
  phase 2 then 3 exactly once). Portrait/dialog inert systems agree,
  so rotating back and resuming no longer leaves HUD/touch/menu inert;
  a late successful boot removes the watchdog recovery bar; AQE never
  supersamples past the display pixel ratio. Bundle --check (web and
  mobile) validates manifest schema/caps before any read, rejects
  extra/oversized actual files from lstat alone, streams hashes, and
  verifies the SW cache from the verified manifest list only — a
  tampered artifact cannot OOM the verifier or make mobile read
  outside the bundle. Moderation dev manual sanctions work again
  (sanctionMinutes hoisted); WS guest-session expiry is enforced per
  message, not only on heartbeat; server bundle traversal is bounded.
  Online remains hidden/disabled.
- Audit batch §68 (2026-12-25): Jonah's zero-damage bow is now the
  Spirit button (no free shield-break/control shots); boss adds clamp
  inside enclosed worlds (den radial, temple clear of dais) and routed
  adds escape inside the room instead of fleeing through walls for 7s;
  camera boom stops at cover colliders; shrine warns when a strike vow
  may be unusable next run. PWA precache self-heals evicted entries
  (missing-only, no build mixing), offline navigation never resolves
  undefined, erase/repair re-download only missing entries, and a
  20s boot watchdog offers Reload/Repair instead of an eternal loading
  screen; erase-all messages every worker, exact-scope fallback and a
  busy guard; beta draft clear confirms unexported drafts and a
  clearedAt tombstone stops cross-tab resurrection; portrait cover
  makes covered surfaces inert and disables RESUME with the rotate
  reason; PWA banner restores focus, reserves space, 44px dismiss
  (3 i18n keys, 772 total, Yorùbá DRAFT). Hidden-online: trim cannot
  resurrect a cancelled permanent sanction behind a timed one;
  duplicate report/intent IDs first-wins; projectiles no longer hit
  targets behind the shooter; enemies stuck inside boulders escape;
  WS frame deadline resets after complete pipelined frames; idle
  playing rooms expire; server QA verification matches strip_qa;
  ordinary refusals earn no disconnect strikes. Online remains
  hidden/disabled.
- Audit batch §67 (2026-12-25): last-enemy spoils can no longer be
  lost to corpse cleanup (stagger cleared on death, wave-clear waits
  undropped corpses); body separation re-resolves cover collision so
  enemies cannot push the player through walls; prison/den/cell bars
  sit exactly on their collider rows; Benaiah seize needs line of
  sight; stuck chariots no longer immunise allies; lionman radius
  honoured. Modal dialogs make underlying surfaces inert; import/
  restore latches save writes until reload; installed-app Back from
  Level Select returns to Menu; decorative summaries are no longer
  live regions; SAVE.unlocked is a display count; browser modifier
  shortcuts are not gameplay; boss badge shows phase 3 (1 i18n key,
  769 total, Yorùbá DRAFT). Beta triage keeps structured crash/
  softlock/save at S0 and redacts exported saves/prose secrets.
  Builders refuse hardlinked source files; trimActions mixed-channel
  cancellation is linear and cannot resurrect sanctions; sanction
  identity no longer folds leet/repeats; restored expiry is derived
  from minutes; moderation UI requires explicit minutes and shows
  resolution; rate limiter evicts LRU; QA-strip rejects more
  spellings. Online remains hidden/disabled.
- Audit batch §66 (2026-12-25): graphics/boot recovery is now a true
  modal alertdialog — focus trapped to Reload/Copy, underlying UI
  inert, Escape/gamepad/Back cannot resume the battle unseen, and the
  simulation stays frozen until reload; recovery copy is localised.
  Open covenant/relic/upgrade panels relocalise in place, and the
  upgrade panel refreshes on cross-tab economy changes. The Adullam
  shrine covenant now reaches the next run; crafted daily/weekly
  challenge codes cannot swap variant or pre-record future trials;
  Jericho/Gideon/Hezekiah boss phases mechanically scale speed,
  damage and cooldowns; season chapter count ignores the forge
  marker. Hidden-online: HTTP connection cap, absolute lobby
  lifetime, WebSocket incomplete-frame deadline, explicit permanent
  sanction duration, fsynced store backups, and QA-strip verification
  that rejects alternate query-gate spellings. Nine i18n keys added
  (768 total, Yorùbá still DRAFT). Online remains hidden/disabled.
- Audit batch §65 (2026-12-25): death-retry and pause-to-Adullam
  abandonment now roll back to a segment economy checkpoint (coins,
  armour, upgrades, kills/parries, covenant, relics, Joshua bonus,
  relic counters), so a cleared segment cannot be farmed by dying or
  banking partial spoils at the forge; routed hold-objective enemies
  drop no spoils. Installed fullscreen PWA gets the same Back
  protection as standalone/Capacitor (display mode captured at boot,
  reported in diagnostics). Reduce Flashes now caps direct sparks,
  god-ray, actor/lion emissive flash and already-high bloom. Save
  export classifies first: future saves export as export-only,
  unreadable/thin saves as raw quarantine text, inaccessible stored
  saves export nothing, instead of a misleading restorable filename.
  Settings banner has one sync path across language/cross-tab/open,
  and pause recap refreshes after remapping. Hidden-online: global
  fixed-window budgets (120/60s each, configurable) on persist-causing
  score submissions and player reports, checked after replay/dedupe
  peeks so refusals consume nothing and report refusal adds no strike;
  a report queue full of open reports refuses instead of evicting
  evidence; both stores stringify once per mutation. Three i18n keys
  added (759 total, Yorùbá still DRAFT). Online remains
  hidden/disabled.
- Audit batch §64 (2026-12-25): Stone from the Brook now arms at every
  growth stage, growth victory waits bounded for final spoils, ally
  rally buffs increase damage and shorten cooldown, Spirit abilities
  include Book I bosses boss-safely, burst damage cannot skip boss
  phase 2, dodge-cancel sling follows the normal Spirit/Samson mapping,
  and Lions' Den timed waves clear stale boss HUD. Future settings now
  warn that changes are session-only (boot, cross-tab, Settings note,
  diagnostics flag; first-run setup skipped), installed standalone PWA
  Back pauses/closes like Capacitor, Execute/Parry aria labels reset
  after non-combat, and remap capture toggles/cancels on outside pointer.
  Beta triage Markdown escapes image/link injection. Hidden-online:
  small-caps/Latin-lookalike reserved/profanity evasion and invisible
  format/tag spoof chars are folded/stripped, audit records keep
  moderator notes (including hide/restore intent reconcile), orphaned
  score flags stay unflaggable, duplicate report/intent IDs dedupe on
  restore, authoritative boulders block movement/melee/enemy attacks,
  and builder path/manifest caps match the server. One i18n key added
  (756 total, Yorùbá still DRAFT). Online remains hidden/disabled.
- Audit batch §63 (2026-12-25): barley hold spawner only runs inside
  the ring and Samson finale guards have a total pulse budget, so
  neither objective farms forever; perfect parry punishes only the
  actual melee attacker, never a bystander; Carmel chariot catch
  resets Elijah's position, not just progress. Portrait rotate cover
  pauses simulation centrally (start/retry/cine-to-play), stale
  Adullam hub prompt hides and cannot fire over dialogs/battle,
  toasts/sound captions render above dialogs, future settings are
  read-only for an older tab, WebGL recovery is topmost/focused/
  announced, and save-export blob revoke is delayed. Trailing
  dot/space bundle paths are refused everywhere, bundle caps match
  the server snapshot, expired sanctions no longer wedge moderation
  capacity, profanity derivatives are blocked, respawn/revive reset
  movement budget time, stale-position melee/spirit/revive intents
  are rejected, expanded IPv4-mapped IPs canonicalize, remote peers
  send real locomotion animation, tied leaderboard rows survive the
  merge, and `__proto__` score flags read own-key only. Online
  remains hidden/disabled.
- Audit batch §62 (2026-12-25): growth/endless champions can no longer
  be posture-broken, executed, slept or routed at full HP; the Level 1
  scout no longer leaks into seeded endless waves; boss HUD clears on
  endless finish/Fight Again. Locked cards restore keyboard focus; open
  confirm/card/blessing/prompt re-localize on cross-tab language change;
  removed future settings fields no longer resurrect and corrupt-settings
  notices are truthful. PWA registration is single-flight and an
  already-applied update re-offers after dismissal; beta triage runs from
  spaced paths with a total input cap. Moderation cap fails closed,
  restored stores normalize to bounded fields, compound profanity and
  staff impersonation are blocked, `/report` toast is fixed, sequence
  caps align, and empty required shell files fail every bundle gate.
  Four i18n keys added (755 total, Yorùbá still DRAFT). Online remains
  hidden/disabled.
- Audit batch §61 (2026-12-25): angel rescue pillar/actor and slow
  motion no longer survive extraction into the next endless run;
  Abram rally stun actually stops chasing enemies; Samson cannot
  dodge-cancel into a forbidden sling stone; Jawbone/Chariot relics
  skip delayed invisible spawns and Chariot picks random targets.
  PWA update discovery watches installing-at-register workers,
  retries registration, checks on resume, and install/update banners
  queue by priority instead of stacking behind pause. A held or
  drifting second gamepad cannot steal control; future settings
  survive older tabs; beta diagnostics list hidden dialogs. Dev
  moderation gains exact-session actions in UI and CLI, name/session
  sanctions cancel independently, trim never drops a distinct
  session identity for a duplicate, WebSocket strikes decay, and
  lobby visibility can be restored after co-op-endless. Online
  remains hidden/disabled.
- Audit batch §60 (2026-12-25): explicit cover heights for prison bars
  (incl. sides), temple pillars, biome columns, gate towers, furnace,
  cliffs, cave mouth and low wall/ship rails, so projectiles and melee
  no longer pass through tall thin cover or stop in empty air; melee
  cover checks for player/enemy/ally; per-boss slam telegraph rings;
  allies target Book I bosses via the canonical target list and ignore
  fleeing/intro targets. Cross-tab level adoption rebuilds hero/world/
  loadout (pending adoption on title return; Samson cords guarded);
  import rejects thin/future-shaped saves and confirms with current vs
  imported summary plus downgrade/read-only warnings; corrupt settings
  quarantine verbatim, unknown settings fields survive, corrupt
  cross-tab settings never reload mid-run; active-gamepad selection
  switches on fresh activity, seeds held buttons, pauses on active-pad
  disconnect and rumbles only the active pad. Three net i18n keys added
  (751 total, Yorùbá still DRAFT). Dev-online server: linear
  semantics-preserving moderation trim + indexed active checks,
  FIFO/symlink-safe store/lock reads, WebSocket close destroy timer and
  pipelined upgrade head, SW cache stamp verified against bundle bytes
  in builders and server, loopback admin origin with public origin set,
  gate rechecks after body reads, honest report persistence failure,
  realism-dev opt-in no longer ships dev/moderation/procedural files,
  QA scan covers quote/bracket/indirect variants and invite links no
  longer carry the online gate. Online remains hidden/disabled.
- Audit batch §59 (2026-12-25): run-scoped blessing/covenant/relic/
  extraction/card/upgrade/result panels are torn down on title, Adullam,
  campaign and endless entry, so a forced pause stacked over a choice
  panel can no longer softlock the hub. The Adullam training dummy
  survives posture break and resets; Paul Shipwrecked boss adds clamp
  inside the ship rails; furnace heat is environment damage with no
  dodge/perfect-parry/Shield rewards to farm. Beta diagnostics record
  the visible UI stack and triage surfaces it; triage input is bounded
  at 10 MiB while reading. Android Back re-arms its sentinel when a run
  starts after menu Back. Future/read-only save Export preserves the
  original version and unknown fields; Reset Progress writes the erase
  epoch first, verifies deletion and reports storage failure instead of
  pretending success. Touch combat buttons accept synthetic switch/
  voice/keyboard clicks without double-firing pointer taps; unavailable
  upgrade cards expose aria-disabled, cost currency and spoken reason.
  Six i18n keys added (748 total, Yorùbá still DRAFT). PWA activation
  cleans own-scope caches from any version. Dev-online server caps
  WebSocket fragment count, refuses FIFO/symlink/oversized bundle
  manifests, builder --check caps manifest reads, unmute/unblock are
  permanent cancellations that cannot reactivate sanctions, and admin
  hide/flag idempotent replay survives score eviction. Asset audit now
  shares bundle exclusions. Online remains hidden/disabled.
- Audit batch §58 (2026-12-25): biome wall/prison-bar/ship-rail collider
  rows are dense enough that bodies can no longer slip through their
  midpoints, production overlay teardown frees instanced buffers, the
  intact Jericho wall cannot be walked around, and Carmel's chariot
  sprint measures Elijah's actual northward ground (standing still is
  caught and reset). Beta triage pages handbook S0 save-loss/guardrail
  phrasing, redacts prose-stated secrets, and floors structured
  "Blocks me" at S1. PWA cross-tab updates offer a reload banner instead
  of silently mixing builds, and SW cache scope encoding is injective
  with exact-scope cleanup. Reduced-motion sequence titles stay visible,
  gyro recalibrates on rotation, punctuation/numpad remaps work, and the
  realism link starts hidden. Dev-online server: leaderboard nonces are
  never evicted unexpired (capacity refuses with 503), IPv6 /64 limits
  cover session/board/runs/score, uppercase .JS QA files fail bundle
  gates, web --check rejects normalized path collisions, and guest
  session expiry closes open sockets. Online remains hidden/disabled.
- Audit batch §57 (2026-12-25): death after a clear can no longer be
  held by blessing/upgrade/victory panels, healed while still dead, or
  overwrite a finished win with defeat. Boss phase adds spawn inside
  enclosed arenas and inherit endless wave/modifier scaling; assault
  momentum preserves completed cycles; endless allies draw enemy
  attention and Spirit follows the variant hero. Nehemiah wall and
  Peter prison-bar centres collide, Seven Churches lamp channels grant
  glory instead of slowing like water, and biome instanced buffers are
  disposed. Gyro aim uses the landscape-correct axis with deadzone,
  smoothing and a capped rate instead of spinning at 48°/s per degree.
  Objective/summary text gains a dark backing pill for bright scenes;
  PWA banners stay off dialogs/cinema/rotate cover; Android Back closes
  dialogs or pauses instead of exiting from live phases. Dev-online
  server: disconnect grace is no longer invulnerability and cannot win
  PvP by forfeit, blessing cannot advance with nobody standing,
  temporary unmute/unblock expire, abuse limits aggregate IPv6 /64s,
  and limiter capacity evicts instead of locking out new clients.
  Builders/server reject case/Unicode-colliding bundle paths, scan every
  shipped JS file for QA gates, verify the stamped SW cache hash, and
  mobile `--check` is read-only. Online remains hidden/disabled.
- Audit batch §56 (2026-12-24): replay/retry/title/endless force-rebuild
  stateful worlds (Jericho wall, Carmel storm/trench, heaps/lights no
  longer leak); growth/endless boss phases gate on boss identity, not an
  HP threshold eight bosses could never reach; boss-rout fleeing is
  distance/time bounded and Jericho pattern adds spawn breach-side;
  Ahab/objective/jaw teardown and InstancedMesh disposal repaired.
  Failed save import/restore preserves the previous backup slot and its
  date; cross-tab economy cannot go negative; storage warnings re-arm
  after a successful write; remap capture cannot leak over confirm
  dialogs or text entry, D-pad cancels pad capture, and Pause-on-A no
  longer breaks A-confirm. Blank beta structured choices parse empty and
  cannot create a false severity floor. PWA banners cannot resurrect
  after dismiss/install/update-dismiss, and SW caches are scope-scoped
  so sibling deployments survive. Dev-online server: non-Latin name
  sanctions match the right people, split-chunk profanity is caught,
  action trimming cannot resurrect cross-identity cancellations, report
  trimming is linear, bundle verification matches builder directory/
  extension rules, and rooms gain aggregate IP create/join limits, a
  per-IP quota, and lobby/finished TTLs. Online remains hidden/disabled.
- Audit batch §55 (2026-12-24): language rerender preserves boot/WebGL
  recovery and refreshes pause/menu copy; corrupt/future v1 saves are
  quarantined/read-only, backup dates stay truthful, cross-tab settings
  and mute apply live side effects, Live-Ops writes roll back on storage
  refusal, HUD keyboard/synthetic activation and gamepad remap focus are
  repaired, beta diagnostics/FPS/draft/report-ID are current and cross-tab
  safe, and triage classification/dedupe/seed handling no longer pages
  praise or loses endless identity. Builder output can no longer delete
  its source root; required-shell/provenance gates agree across builder
  and server; closed moderation reports cannot flip; chat/report gain
  aggregate IP limits; admin moderation pages beyond 200 with totals.
  Online remains hidden/disabled.
- Audit batch §54 (2026-12-24): delayed enemies forced out of spawn by
  Angel/relic effects become visible and targetable; Jericho endless
  spawns on the breach side of its wall and Adullam depth is capped;
  spoils neither drop nor collect behind results. Gamepad Start/Select
  cannot resume behind Settings/confirm, and deferred i18n cannot
  relabel a later destructive confirmation. Dev-online server: hidden
  leaderboard rows cannot starve the visible board, multiplayer Y is
  terrain-grounded, unsolicited pong floods close, and lock/online-ready
  loss closes silent clients and stops simulation. Online remains
  hidden/disabled.
- Audit batch §53 (2026-12-24): Daniel chapter is now truly
  non-combat (attack/execute/posture gated, bespoke Daniel prayer kept,
  refusal copy names Daniel); screen-reader victory/unlock and preserved
  save summaries use display level numbers, not internal run ids;
  non-combat HUD labels read witness/prayer instead of weapons and the
  upgrade panel no longer sells weapon picks in non-combat modes;
  actor/lion/chariot teardown disposes per-actor GPU geometry,
  materials, skeletons, bars and markers while keeping shared
  resources; endless extraction stops the simulation behind results;
  open-field endless spawn depth is capped so late waves have no long
  idle tail. Dev-online server: admin-blocked silent players are swept
  from rooms and rechecked before start, erase-all clears the guest
  cookie on a custom domain without a configured public origin, and
  public-bundle verification rejects oversized actual files from lstat
  before reading them. Online remains hidden/disabled.
- Audit batch §52 (2026-12-24): beta category/severity/frequency start
  unchosen, structured choices set triage severity floors and dedupe
  identity, and triage output keeps report ID, player fields, game wave
  and full boss name; Lions' Den and Dagon endless waves spawn inside
  their enclosed arenas instead of outside the walls; Stephen endures
  without combat allies and Ten-Stringed Harp leaves the non-combat
  relic pool; another tab's routine save no longer erases unbanked
  mid-run economy, while import/restore reloads other tabs; keyboard
  dialog focus scrolls into view, timed boss prompts announce urgently
  to screen readers, and portrait Settings controls wrap instead of
  clipping (742 keys, Yorùbá DRAFT). Dev-online server: pipelined
  frames after strike-close cannot create zombie rooms, lock loss
  closes existing sockets, and admin-blocked connected players are
  ejected. Online remains hidden/disabled.
- Audit batch §51 (2026-12-24): Reduce Flashes alone now caps flash
  sprites and suppresses sparks; growth/endless boss HUD shows, names,
  badges and hides correctly and the Samson finale bar reads as pillar
  progress; Lions' Den relics and Stephen covenants drop damaging/dead
  picks; execution cannot double-count a kill; growth environments no
  longer leak fog/lighting into later same-world chapters; HUD focus,
  mute and angel ARIA state fixed; beta triage keeps report IDs and
  game phase; boot/WebGL report copy gives feedback/download fallback;
  level label, session summary, graphics note and unavailable titles
  localized (741 keys, Yorùbá DRAFT); Yorùbá combining-tone names
  accepted; room-resume block bypass and homoglyph impersonation
  closed; moderation admin flagged/chapter/pagination access; builder
  symlinked-parent output escape closed; erase-all repopulates the
  pinned PWA precache instead of breaking offline play.
- Audit batch §50 (2026-12-24): erase-all now clears the guest cookie
  with online disabled (narrow route, origin/header/rate checks kept),
  signals other tabs before deleting, bounds session/cache waits and
  re-erases; WebGL startup failure records the error and copies an
  early boot report; portrait rotation and window blur pause play and
  resume is blocked under the rotate prompt; pause key/button unpauses;
  resize redraws once while paused and recomputes DPR; Joshua covenant
  coins are run-start only and unspent bonus is never banked; non-combat
  covenant/blessing pools drop dead picks, Daniel/Stephen copy is
  mode-correct and localized (730 keys), sling press gives prayer
  feedback. README live/realism wording made truthful.
- Audit batch §49 (2026-12-24): Cave of Adullam hub movement/action
  restored and entering it fully tears down abandoned combat; SW pinned
  precache hits fetch nothing (metered-data saving) and lazy JS is never
  runtime-cached into the versioned cache; audio resume and WebGL
  creation-failure recovery; prompt wrapping, caption/toast separation,
  Kishon flash-reduction and volatile-prompt SR throttling; leaderboard
  scores honestly `verified:false, plausible:true`, HTTPS-origin session
  cookie Secure, bundle directory+extension allowlist, erase-all session/
  cache cleanup, beta-triage redaction and invite-hash stripping.
- i18n batch (2026-12-24): boss-pattern names/tells/champion toasts,
  Samson counsel/finale/toasts/action aria/Spirit status, escape
  instruction/tips/buttons/toasts and growth-card
  objective/hazard/who/champion/tips/BEGIN/stage/Stephen/prayer are
  dictionary-driven EN/Yorùbá DRAFT (636 → 728 keys, ratchet-tested,
  English byte-identical; names/scripture/story/places stay English).
  Remap, touch-label, sprint-mode and push-mode instruction copy fixed;
  Yorùbá review sheet regenerated and drift-checked in `npm test`.
- Client batch §47 (2026-12-24): endless blessing/reset leaks cleared;
  modal dialog stack holds simulation/input and Enter/Space/Escape no
  longer leak or stack pause; MP invite/authority/corpse/boss/blessing
  reconciliation and unanimous extraction; preserved-save confirm
  identity; dynamic-import retry/degrade; exact cover interval; clip
  cap/error; SW `/healthz` bypass; leaderboard name/fetch/rank/36
  level names; spoils pool merge; real endless modifiers/weekly
  derivation; static compression q-values/cache/HEAD/ETag handling.
- Server/net batch §46 (2026-12-24, online still hidden/disabled):
  admin mutation+audit atomicity with pending-intent reconcile for
  hide/restore, idempotency keys, CLI instance lock, not-found
  no-persist; pairwise HMAC block/mute keys (`peer_block_keys`) with
  legacy-list pruning and ambiguous/self command refusal;
  terrain-height projectile centres with gravity/terrain/cover/
  sphere-entry/range stepping and exactly-one impact/rejected
  reconciliation; HTTP API on the `onlineReady` gate, stale-lock
  takeover race hardening, fresh-room seq baseline (resume replay
  unchanged).
- In-game build label is `2.0.0-beta.1` until delight's P0-6 freeze
  decision (`docs/P0-6-FREEZE-DECISION-PACK.md`); package/Android stay
  2.0.0. Growth §§36–45 (audit batches, one-hand, label/instruction i18n, hold-to-attack/auto-lock, first-run setup, text scaling, one-hand+large, endless
  exit/overlay/cross-tab/SW/server fixes, generated control hints,
  settings summary focus, stable beta report ID + draft persistence,
  one-hand short-height scaling, generated Yorùbá review sheet) are
  recorded in `docs/GROWTH-ROADMAP-PROGRESS.md`.
- i18n/a11y completion (2026-12-24): all 288 dictionary keys wired to
  real UI surfaces (ratchet-tested, English byte-identical, Yorùbá
  still DRAFT), templated prompts replace word-swap localization,
  first-run flashing-lights warning offering Reduce Flashes,
  caption/screen-reader completion for remaining gameplay events,
  bounded toast/caption/announcement queues (no overwrite loss), and
  an in-game accessible confirm dialog replacing native `confirm()`
  for reset/import/erase.
- Public-bundle serving hardened: `server.js`/Docker/Procfile/Vercel now
  serve only the built QA-stripped `dist-web/` (manifest + hash verified,
  fail-closed 503 otherwise); repo source serving needs explicit
  `ELAH_DEV_SOURCE=1`/`--dev-source`. Fixed the QA strip leaving orphaned
  multi-line `window.__elah` methods (public bundle did not parse);
  builders now syntax-check stripped files. SW cache bumped to
  `elah-v6-2.0.0` with HTTP-cache-bypassing precache so installed PWAs
  pick up the stripped shell. New `npm run test:public-bundle` smoke.
- Provenance/moderation/pipeline audits: realism assets audited per file
  and gated out of public bundles pending verification; local/dev
  moderation reports/filters/mute/block/leaderboard review; original
  procedural actor/animation/GLB prototypes (dev-only); Android CI
  readiness audit (dispatch blocked on Actions permission); history
  reconciliation dry-run docs only. Public online remains hidden.
- Growth round 3: Book I unique procedural SVG card art + motifs +
  dressing (shared JPG art deleted, shared-art warning gone); terrain
  overlays/crowd/hazard zones all chapters; premium character pass 2
  (face/hair/armour/cloth/trails/impact/boss phases); beta feedback +
  diagnostics + checklist in Settings; store prep docs/assets/screenshot
  capture set (prep only); Yorùbá draft expanded with review sheet.
- Growth round 2: 24 bespoke procedural biome kits for chapters 13–36
  (lazy-loaded, Low-quality scaling), unique procedural SVG card art
  13–36, per-chapter WebAudio motif layer over reused recorded tracks.
- Growth round 2: hero signature props, enemy tell rings, boss intros,
  victory pose; next-goal panel, mastery titles, first-fight onboarding,
  6s clip export, English/Yorùbá key-menu toggle (Yorùbá draft awaiting
  delight's review).
- Growth round 2: co-op Last Stand endless in hidden invite/dev mode
  only (private rooms enforced, server-authoritative waves/bosses/
  blessings/revive/score). Public online remains hidden/disabled.
- Growth: Mighty Men Last Stand, Daily Trial, blessings, extraction,
  records/mastery, vertical share card and friend challenges.
- Growth: Valley visual/combat-feel slice; local group/weekly boss/season
  systems with public online still hidden.
- Book II chapters 13–24 playable under strict locking (24-level campaign;
  bespoke biome kits/unique art/music and human balance still pending).
- 12-level Book I campaign completable end-to-end (bot/QA evidence; human
  playtest still required), strict level locking, no preview entry.
- Parry/execution/lock-on wired; covenant/relic effects truthful;
  accessibility: dialog focus, reduced motion, gamepad menus.
- Performance: lazy post/art/narration/SFX, measured budgets, gzip/ETag.
- Realism: honest lazy optional preview, web-only (pending decision).
- Online: secure server foundation + server-authoritative multiplayer,
  still disabled by default pending hosting/moderation decisions.
- Release: PWA update prompt, allowlisted web/mobile bundles with hash
  manifests, hardened Capacitor/Android config. Not yet signed/submitted.
- Phase 10: launch-gate honesty fixes, decision pack + beta playtest
  plan + store-copy draft, story-card softlock fix, lobby create/join
  silent-drop fix. Fixed-code rerun: all 12 levels bot-won fresh-save,
  two-client/PWA/realism/smoke evidence green (173 checks + 26 tests).
  Human beta, device evidence and launch decisions still required;
  not a launch claim.
- Sequential QA/objective pass: Books II–III objective mechanics deepened
  (protect targeting + rally, hold ring/contested progress, ambush reveal,
  assault momentum, Stephen prayer-ring composure with non-combat guards),
  six boss patterns with phase triggers and add rout on boss death,
  procedural non-verbal effort-voice layer, frame-time profiling in beta
  diagnostics, and a chapters 13–36 + endless variants bot/QA win harness.
  Bot evidence only; human/device beta still required.
