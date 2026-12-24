# ELAH WARRIOR — human beta readiness audit

Date: 2026-12-23 · Scope: read-only audit of `index.html` (386 lines),
`style.css` (941 lines), `js/game.js` (10,370 lines), with spot-checks of
`js/features.js`, `js/core/save.js`, `sw.js`, `package.json` and
`docs/BETA-PLAYTEST.md` / `docs/DECISIONS.md`. No code was changed for this
audit. Line numbers are as of HEAD `30db845`.

## Verdict

**Ready for a small moderated beta now; not ready for an unsupervised
(WhatsApp-link) beta until the P0 items below land.** The game itself has
unusually strong foundations for a beta — strict locking, honest settings,
focus management, reduced motion, save export/import, adaptive quality —
but a human who hits a bug today has **no in-game way to report it, no
visible build version to quote, and no diagnostics bundle to send**. Every
bug report would arrive as "it froze on my phone," which is not actionable.
A facilitator sitting with the player (or on a call, screen-recording) can
compensate for all of that; a forwarded link cannot.

This document complements `docs/BETA-PLAYTEST.md` (what to observe per
level). This one covers the *instrumentation and accessibility surface*
that makes those observations collectable.

## Guardrails — verified intact, keep them

| Guardrail | Evidence | Beta rule |
|---|---|---|
| Strict locking, no PLAY PREVIEW | Locked card only explains requirement (`js/game.js:7021-7027`); `switchLevel()` refuses locked levels (`js/game.js:7002-7003`); `?bot` is the only bypass | Beta build must ship **without** `?bot` in the shared link; fresh save, players unlock in order. Where they stop is data. |
| Online hidden | `btn-mp`/`btn-leaderboard` start `hidden` (`index.html:98-99`) and are only unhidden when `FEATURES` allows (`js/game.js:8624-8625`, `9679-9680`); `js/features.js` defaults online/multiplayer/leaderboard off, `?online=1` is dev-only | Do not put `?online=1` in any beta link. If a tester sees MULTIPLAYER REALM or HALL OF VALOR, that build/link is wrong — stop and re-issue. |
| Realism optional | Menu link labelled "OPTIONAL REALISM PREVIEW" with explanatory `title` (`index.html:100`); hidden in native shell (`js/game.js:9681-9682`) | Test it as a separate optional detour (script §8), never as part of campaign pass/fail. |
| No silent mid-beta updates | SW waits for player-accepted update prompt (`sw.js:5-9`, banner `index.html:37-45`) | Freeze one release candidate; P0 hotfix only, with version bump + changelog + re-issued link. |

## What is already strong (do not regress)

- **Focus management is real, not decorative.** Modal screens trap Tab,
  take focus on open, restore it on close (`js/game.js:2801-2852`);
  `:focus-visible` outline is 3px gold (`style.css:922`); Escape closes
  settings/feats/liveops/pause (`js/game.js:2846-2849`) and Tab is only
  stolen for lock-on during play (`js/game.js:2572`).
- **ARIA basics present.** Dialogs carry `role="dialog" aria-modal`
  + `aria-labelledby` (`index.html:105,144,154,181,191,199,207,217,224,
  235,245,251`); touch buttons, mute/pause, dismiss buttons have
  `aria-label`s (`index.html:34,44,64,73-79`); toggles/segmented controls
  expose `aria-pressed` and update it (`js/game.js:7051,7056-7066`);
  `#prompt`, `#toast`, `#next-goal` are `aria-live="polite"`
  (`index.html:65,94,258`); canvas is labelled (`index.html:25`).
- **Reduced motion is honoured end-to-end.** OS preference seeds the
  setting (`js/game.js:40-42`); CSS kills animation/transition durations
  for both the media query and the in-game toggle (`style.css:924-927`);
  gameplay softens hit-stop, slow-mo, flash, shake, lightning, combo
  (`js/game.js:43-47,2762,2783-2792,6334-6336`).
- **Non-colour-only state cues.** HP has a numeric badge (`index.html:55`,
  `style.css:875-900`), boss phase/vulnerable is text (`index.html:62`,
  `js/game.js:6200-6208`), FPS dot is backed by an F9 numeric HUD
  (`js/game.js:6279-6304`).
- **Contrast of core text is good** (computed): gold `#e8c27a` on bg
  `#140d07` ≈ 11.4:1; ink `#f6ead2` on bg ≈ 16.2:1; gold-button text
  `#2a1a07` on `#c18f3c` ≈ 5.8:1 (`style.css:1,65`).
- **Save safety under the hood.** Versioned save, corrupt/future blobs
  quarantined not overwritten (`js/game.js:60-80`); import validates size
  (256 KB cap), shape, confirms replacement, keeps a
  `-backup-before-import` copy (`js/game.js:95-120`).
- **Controller support is broad.** Menu spatial navigation, A confirm /
  B back / Start pause, gameplay mapping, rumble, connect/disconnect
  toasts (`js/game.js:2580-2745`); controls line documents it
  (`js/game.js:6986`).
- **Touch layouts exist.** Standard / Large / Southpaw
  (`index.html:121`, `style.css:734-800`), floating stick with pointer
  capture (`js/game.js:2545-2552`), safe-area insets
  (`style.css:31,47-49,712-720`), portrait rotate prompt
  (`style.css:106-109`).
- **Honest settings.** Vibration/gyro show N/A + disabled + reason when
  unsupported (`js/game.js:7056-7057,7062`); narrator note admits no
  recordings ship yet (`js/game.js:7060`); quality note says what Auto
  picked and what is running (`js/game.js:7053`).
- **Local analytics exist but are never sent** — last 100 growth events
  in-save (`js/game.js:6462`), funnel shown as "this device only"
  (`js/game.js:6651-6653`). Good privacy posture; useless for beta
  triage until the player can export them (P0-1).

---

## Prioritized checklist

Priority key: **P0** = blocks unsupervised beta · **P1** = fix before
launch / before widening beta · **P2** = polish, schedule after beta
evidence. Each item: gap → fix → acceptance check.

### P0 — before any unsupervised beta link goes out

- [x] **P0-1 · In-game "Report a problem / Send feedback" with one-tap
  diagnostics export.** Today there is *no* feedback, bug-report, mailto
  or WhatsApp affordance anywhere in `index.html`/`style.css`/`js/game.js`
  (grep: zero hits). The only share paths are endless record-card/clip/
  challenge (`js/game.js:6545-6610`) and group export (`js/game.js:6656`).
  Fix: a `REPORT A PROBLEM` button in **Pause** (`index.html:251`) and
  **Settings** (`index.html:105-131`) — pause matters because that is
  where a stuck player already is — opening a small panel: category
  picker + free text + **COPY REPORT** (clipboard, with select-and-copy
  fallback like `copyChallenge`, `js/game.js:6568`) and **DOWNLOAD
  REPORT** (`.txt`/`.json` blob, same pattern as `exportSave`,
  `js/game.js:83-93`). No network send, no account: the player pastes it
  into WhatsApp themselves. That keeps the privacy posture ("never sent
  automatically", `js/game.js:6650`) and needs no backend.
  Acceptance: from a frozen/softlocked-feeling state, player reaches
  Pause → Report → Copy in ≤3 taps; pasted text contains every field in
  "Exact bug report fields" below; works offline and in the PWA.
- [x] **P0-2 · Visible build identity.** `package.json` says `2.0.0` and
  the SW cache is `elah-v5-2.0.0` (`sw.js:12`), but **no version is
  rendered anywhere in the UI** — menu footer is only Credits · Reset
  (`index.html:101`). Two testers on different builds are
  indistinguishable. Fix: render `ELAH WARRIOR v2.0.0 (build <short-sha
  or date>)` in the menu footer and Settings, from one constant also
  used by the report export. Acceptance: tester can read the version off
  the menu in a screenshot; it matches the frozen beta build.
- [x] **P0-3 · Error capture into the report.** There is no
  `window.onerror` / `unhandledrejection` handler; failures surface only
  as `console.warn/error` (`js/game.js:209,233,2004`) and boot failure
  replaces loading text with `Could not load: <message>`
  (`js/game.js:9958`) with no retry button, no report path, and no
  version. Fix: ring-buffer last ~20 errors (message, stack head,
  timestamp, level/stage) in memory + `sessionStorage`; include in
  P0-1 export; boot-error screen gains **RETRY** (reload) and **COPY
  ERROR REPORT**. Acceptance: force a boot failure (offline first load /
  blocked asset) → player can copy a report containing the error without
  opening devtools.
- [x] **P0-4 · Diagnostics snapshot in the export.** The data already
  exists but is trapped: `G.log` (400-event ring, `js/game.js:2485`),
  `G.fpsLog` (120 s, `js/game.js:6313-6314`), AQE state/DPR/draw
  calls/tris/CPU ms (`js/game.js:6279-6304`), quality + Auto pick
  (`js/game.js:7053`), `window.__elah` QA getters (`js/game.js:7095+`,
  console-only). F9 HUD is keyboard-only (`js/game.js:2530-2540`) so
  phone testers — the majority — cannot see FPS at all; the always-on
  FPS dot is colour-only and 8px (`style.css:854-868`, `index.html:52`).
  Fix: export includes the snapshot fields listed below; optionally a
  Settings toggle "Show FPS" for touch (reusing `#fps-hud`,
  `index.html:384`). Acceptance: a "slideshow" report contains fps
  min/median, quality tier, DPR, deviceMemory/hardwareConcurrency (when
  exposed), viewport, UA — enough to reproduce the tier decision.
- [x] **P0-5 · Save-backup prominence + pre-beta backup prompt.** Export/
  Import exist but are the **last row of Settings**, below language and
  touch layout (`index.html:122-128`), with 10px labels and ~26px-tall
  buttons (`style.css:803-814`), and no explanation of *why*. Meanwhile
  **Reset progress** sits on the main menu (`index.html:101`) guarded by
  a single native `confirm()` (`js/game.js:7091`) that does not mention
  exporting first, and reset does not clear settings/quarantine/backup
  keys (fine) nor offer an undo. In a beta where saves are the evidence,
  this is inverted. Fix: (a) Settings row gains one line — "Keep a copy
  before updating or changing phones. Import replaces progress on this
  device."; (b) Reset confirm becomes "Reset all saved progress? Export
  a backup first if you may want it back." with the export reachable in
  one tap from that dialog or Settings; (c) beta onboarding message
  (outside game) tells testers to export after each session and attach
  the file to any progress-loss report; (d) filename includes date +
  level reached, e.g. `elah-save-2026-12-23-L4.txt` (today always
  `elah-warrior-save.txt`, `js/game.js:88`, so successive exports
  overwrite/confuse). Acceptance: a tester who has never opened Settings
  can find Export from the menu in ≤2 taps after being told "back up
  your save"; two exports on different days are distinguishable by name.
- [ ] **P0-6 · Freeze + label the beta build and link.** One RC, version
  bumped, changelog entry, link without `?bot`/`?online=1`, update
  banner verified (`index.html:37-45`). Acceptance: opening the beta
  link on a clean profile shows menu with version (P0-2), no multiplayer/
  leaderboard buttons, Level 2+ locked, realism labelled optional.

### P1 — before launch / widening the beta

Accessibility:

- [x] **P1-1 · Target sizes below 44px.** Combat buttons are generous
  (attack 92, sling 78, dodge/parry 66, push 104, exec 80 —
  `style.css:47-49,128,458-489`) but chrome is not: mute/pause 38×38
  (`style.css:32`), back 40×40 (`style.css:205`), lock-on 52×52 is fine
  (`style.css:478-483`), segmented buttons ≈30px tall
  (`style.css:228`), toggles ≈33px (`style.css:232`), save export/import
  ≈26px (`style.css:803-814`), PWA dismiss ≈26px with 2.99:1 contrast
  (`style.css:700-708`), `.ghost-sm` ≈22px (`style.css:342-346`),
  mp-close 32×32 (`style.css:270-276`, online-hidden but fix with the
  rest). Fix: min-height 44px (or 44px hit area via padding) for all
  non-combat controls; keep visual size if desired. Acceptance: every
  tappable element outside combat measures ≥44×44 CSS px hit area on a
  360px-wide phone.
- [x] **P1-2 · Small text.** *(Code floor closed 2026-12-24: 12px for read-to-act text incl. story-skip, verse refs, level-card arc chip and hidden-online MP labels; touch-button labels stay 10px inside fixed circular buttons, decorative logo sub-line can clamp to 11px. Arm's-length check on the smallest real device still required.)* 9–11px is pervasive: touch labels 9px
  (`style.css:45`), parry/lock labels 8px (`style.css:464,489`), settings
  labels/notes 11px (`style.css:226,230`), segmented 10px
  (`style.css:228`), goal 11px (`style.css:171`), wave 12px
  (`style.css:26`), story ref down to 9px (`style.css:159`), menu tagline
  down to 9px (`style.css:196`), feats/upgrade/covenant detail 10–11px
  (`style.css:521-559`). Fix: floor of 12px for anything a player must
  read to act (settings, prompts, card tips); 8–9px touch labels either
  grow or are accepted as icon+position cues only after beta evidence
  that players learn them. Acceptance: settings + story card + pause
  readable at arm's length on the smallest matrix device (script §6).
- [x] **P1-3 · Contrast weak spots.** *(Closed in code 2026-12-24: named colours raised, HUD pills, 27/27 contrast-gate pairs, `prefers-contrast: more` now gets solid black/white/gold backing and undimmed notes. Brightest-level screenshot spot-check on device still required.)* Core text passes (above), but:
  PWA dismiss `#6a5a40` ≈2.99:1 (`style.css:704`), cinema location
  `#806040` ≈3.67:1 (`style.css:624-629`), cinema-skip white at 30–70%
  opacity (`style.css:646-656`), `.tfoot` at 55% opacity
  (`style.css:71`), locked-card text at 55% opacity (`style.css:140` —
  intentional dimming, but the lock reason itself must stay readable),
  HUD gold text over bright 3D scenes relies on text-shadow only
  (`style.css:16,26-27`). Fix: raise the named colours to ≥4.5:1 against
  their actual backdrops; give `#wave`/`#goal` the same dark pill
  backing `#goal` already has. Acceptance: spot-check with a contrast
  tool on screenshots from the brightest level (Valley/Jericho).
- [x] **P1-4 · Subtitles scope is surprising.** The Subtitles toggle
  hides `#toast`, story text/ref and cinema verse/ref
  (`style.css:923`) — i.e. turning subtitles *off* also kills toasts,
  which carry gameplay instructions ("They tear you from the pillars!…",
  `js/game.js:2864`) and confirmations (save exported, controller
  connected). It does **not** hide `#prompt` (the main instruction line,
  `index.html:65`) or `#seq` banners. There is also no subtitle size/
  background option, and story text has shadow but no backing panel
  (`style.css:158`). Fix: decouple toast from subtitles; document in
  Settings what the toggle covers ("Story text and verses"); consider
  a backing panel / size step if beta readers struggle. Acceptance:
  subtitles OFF → story verses hidden, toasts and prompts still visible;
  subtitles ON → all readable over bright scenes.
- [x] **P1-5 · ARIA gaps outside the main dialogs.** *(Closed 2026-12-24: labelled dialogs + focus trap, MP mode radiogroup with keyboard pattern/aria-checked, leaderboard tablist with aria-selected/roving tabindex, level cards announce completed/locked/selected, settings toggle labels programmatically associated. SR/device pass still outstanding; online remains hidden.)* `#mp-modal`
  (`index.html:263`) and `#lb-modal` (`index.html:363`) have no
  `role="dialog"`/`aria-modal`/`aria-labelledby`, are not in
  `DIALOG_IDS` (`js/game.js:2805`), so no focus trap/restore; lb-close
  has no `aria-label` (`index.html:373`); mp name/code inputs and level
  select have placeholder/unassociated labels (`index.html:273-274,
  299,337-338`). Online is hidden for beta, so this is P1 not P0 — but
  it must land before online is ever unhidden. Also: settings
  `<label for=…>` points at `<button>`s (`index.html:112-119`), which is
  invalid association (buttons already carry `aria-label`, so impact is
  low — switch to `id`+`aria-labelledby` pattern used at
  `index.html:108,120-121`); Save Backup label is unassociated
  (`index.html:123`); `#story`, `#seq`, `#vcard`, `#hud` state (HP,
  wave, boss) are not live regions — acceptable for a 3D game, but the
  HP numeric badge and boss badge should be `aria-live="off"` by design
  and documented, not accidental; level cards convey locked/done by
  class + emoji only — add `aria-label` like "Level 3, Abram, locked —
  finish Level 2" when building cards (`js/game.js:7008-7029`, locked
  class applied at `js/game.js:6962`). Acceptance: keyboard + screen
  reader pass over menu → levels → settings → pause with no unlabelled
  control; mp/lb pass before online gate opens.
- [x] **P1-6 · Focus visibility in menus.** *(Closed: PLAY is focused on menu show only when last input was keyboard/gamepad; `:focus-visible` covers button/a/input/select/textarea/summary/[tabindex]; gold buttons get a white+dark double ring so focus doesn't vanish on gold.)* `:focus-visible` exists
  (`style.css:922`) but menu/title are not dialogs, so initial focus on
  load is body; a keyboard/gamepad player must Tab/D-pad to discover
  focus. Gamepad handles this (`focusFirstIn`, `js/game.js:2660-2695`);
  keyboard does not get the same courtesy on menu show. Fix: focus
  PLAY CAMPAIGN when menu first shows (only if last input was
  keyboard/gamepad, to avoid a focus ring for touch users).
  Acceptance: load → press Tab/Enter only → campaign starts; no focus
  ring appears for touch-first users.

Controller / touch polish:

- [x] **P1-7 · No sensitivity / deadzone / remap options.** Camera drag
  is fixed `0.006`/px horizontal-only (`js/game.js:2558-2560`), gamepad
  deadzone fixed 0.18, right-stick camera fixed 2.7 rad/s, menu stick
  threshold 0.55/240ms (`js/game.js:2618-2685`), gyro fixed 0.014
  (`js/game.js:9601`), keyboard layout fixed (`js/game.js:2562-2576`).
  Beta will surface "camera too fast/slow" with no remedy to offer.
  Fix (minimum): camera sensitivity slider (touch + gamepad) in
  Settings, persisted in `normalizeSettings` (`js/core/save.js:11-24`).
  Remapping can wait for evidence. Acceptance: sensitivity change is
  felt immediately in drag and right-stick, survives reload.
- [x] **P1-8 · Touch camera vs buttons contention.** *(Code closed 2026-12-24: stick, each combat button and camera drag own separate pointerIds with capture; cancel/capture-loss/blur release holds without cancelling another finger; a second finger never steals the camera; controls line documents drag-to-turn + hold-attack-to-sprint. Unit wiring test + `tests/touch_multitouch_browser.js` synthetic-pointer acceptance exist — real-device probe per script §4 still required, synthetic events are not a device claim.)* Camera drag listens
  on canvas (`js/game.js:2557-2561`) while stick zone owns left 45%
  (`style.css:39`) and action buttons stop propagation
  (`js/game.js:2553-2556`); a right-thumb drag starting on a button
  won't rotate, and there is no vertical camera control. This may be
  fine — but beta script must explicitly probe it (script §4) before
  assuming. Also attack button doubles as sprint-hold
  (`js/game.js:2555`) — undiscoverable; document in controls line
  (`js/game.js:6985-6986`) or drop. Acceptance: scripted probe results
  recorded per device; no "camera stuck" reports unexplained.
- [x] **P1-9 · Gamepad discoverability + edge cases.** Mapping is only
  documented on the level-select controls line (`js/game.js:6986`);
  Settings has no controller section, no "press a button" test, and
  disconnect mid-combat only toasts (`js/game.js:2607-2610`) without
  auto-pause. Fix: auto-pause on disconnect during play (respecting
  existing pause flow `js/game.js:5912`); add one-line mapping summary
  in Settings when a pad is connected. Acceptance: yank pad mid-fight →
  game paused, reconnect → resume works, no stuck inputs
  (`IN.kx/ky/push` cleared — cf. dialog branch `js/game.js:2656`).
- [x] **P1-10 · Menu density at short heights.** *(Verified 2026-12-24: `npm run test:short-height` passes — PLAY fully visible/hittable without scroll at 640×360, 740×360, 844×390, 915×412 in the public bundle, headless Chromium. Real-device pass still required.)* Menu stacks Play,
  Last Stand, Daily, 5 variant ghosts, next-goal, growth summary,
  Season, Adullam, continue line, Levels/Feats/Settings/Realism,
  footer (`index.html:86-102`) with height-based compression
  (`style.css:917,941`) and a recent overlap fix (`30db845`). On short
  landscape phones this is the first-impression risk: PLAY CAMPAIGN
  must stay obvious and nothing may clip. Acceptance: screenshot pass
  at 640×360, 740×360, 844×390, 915×412 — Play visible without scroll,
  no overlap, footer reachable.

Save / diagnostics / feedback (beyond P0):

- [x] **P1-11 · Import UX on phones.** (Paste-text import shipped 2026-12-24, shared decode/confirm/backup path.) Import uses a file picker
  (`js/game.js:95-120`); on WhatsApp-received files / iOS Files this is
  where testers get lost, and there is no paste-text alternative even
  though the format is base64 text (`js/core/save.js:86-92`). Fix: add
  "paste save text" field beside Import (same `decodeSaveText` path,
  same confirm + backup-before-import). Acceptance: tester can restore
  from a WhatsApp message by copy-paste without a file manager.
- [x] **P1-12 · Session summary for the facilitator.** *(Closed 2026-12-24: Settings shows `#beta-session-summary` — chapters done/score/wave plus this page-load's session time, chapters attempted/won, deaths, endless runs, quality and FPS — and the same line is in the copy/download diagnostics export. Session counters are page-load only, never sent.)* Endless already
  summarises runs/best/parries (`js/game.js:6650`); campaign has no
  equivalent "your beta session" readout (levels done, deaths, time,
  quality, fps). The P0-1 export covers it if fields below are included;
  a visible summary in Settings ("Progress: Level N · X/36 done ·
  exported saves: …") helps moderated sessions. Acceptance: facilitator
  can read session state off one screen for the log sheet.

### P2 — polish, after beta evidence

- [x] Subtitle size/background options; HUD text scaling. *(Closed in code 2026-12-24: Subtitle Size NORMAL/LARGE/XL scales story/cinema/toast/prompt/sound-caption text with dark backing panels; separate HUD Size slider (80-150%, persisted, EN/Yorùbá-draft) scales wave/goal/HP+boss badges/FPS pill+F9 HUD/purse/combo/relics/hub prompt via `--hud-scale`. Pause/mute keep 44px targets. Real-device readability at 150% on small landscape phones still needs a human pass.)*
- [x] Colour-vision check of enemy telegraphs / vulnerable / parry cues
  beyond text badges; consider shape/icon redundancy. *(Code closed 2026-12-24: shape+motion redundancy on the existing tell ring — dashed ring shrinking = melee windup / parry timing, 3/4 arc slowly turning = archer aim, square ring breathing = vulnerable/execute window, alongside the existing VULNERABLE text, EXECUTE button and boss badge; boss slam already pairs a fixed outer ring with an expanding fill; boss intro now says "dashed ring", not "red". Reduced Motion / Reduce Flashes stop the pulse and rotation, leaving static distinct shapes. Still required: a human colour-vision check on a real device in bright scenes — code shape alone is not that evidence.)*
- [x] Keyboard/gamepad remapping; left-stick camera option; invert-Y. *(Closed in code 2026-12-24: keyboard remapping plus Gamepad Controls remap grid — press-to-bind buttons 0-11 with swap-on-conflict, D-pad and menu A/B/Start fixed, RT/L3/R3/Select aliases yield to any assignment; Left-Stick Camera swaps move/look sticks; Invert Camera Y flips gamepad camera-stick pitch (new pitch offset, clamped). Persisted, EN/Yorùbá-draft. Needs a real-controller pass — headless fake-pad only so far.)*
- [x] `user-select:none` + `touch-action:none` globally (`style.css:2`)
  blocks text selection in report/feedback fields — exempt inputs/
  textareas when P0-1 lands. *(Closed in code 2026-12-24: inputs/textareas/
  selects/contenteditable get `touch-action:auto` + `user-select:text`;
  scrollable screens/settings pan vertically (level carousel horizontally)
  with scroll containers left `auto` so they cannot cap a field back to
  pan-y; game canvas + touch controls explicitly re-pinned to
  `touch-action:none`. Touch text-selection/scroll feel still needs a
  real-device check.)*
- [x] Narrator toggle present but no recordings ship — consider hiding
  until recordings exist, to avoid a dead-feeling control in beta
  feedback. *(Closed 2026-12-24: toggle disabled as N/A with an honest
  EN/Yorùbá-draft note — no recordings ship yet, no synthetic voices, it
  returns when real recordings are added. One flag
  `NARRATOR_RECORDINGS_AVAILABLE` in `js/game.js` re-enables toggle,
  manifest load and playback; stored preference is preserved. Manifest
  `audio/narration/manifest.json` is still empty.)*
- [x] Yorùbá toggle is draft (`js/core/save.js:22`) — label as draft in
  Settings note (`#set-lang-note`, `index.html:120`) so beta feedback
  judges it as draft. *(Closed 2026-12-24: button reads YORÙBÁ (DRAFT) and
  the note says it covers key menus/objectives pending delight /
  native-speaker review. Yorùbá itself remains DRAFT.)*
- [x] FPS dot: add numeric label option or remove colour-only meaning
  (`style.css:854-868`). *(Closed 2026-12-24: always-visible numeric FPS
  pill — number plus warn/crit colour, aria-label with the value, F9 detail
  HUD unchanged; readable on touch without F9.)*

---

## Exact bug report fields

The P0-1 export (and, until it lands, the facilitator's log sheet) must
capture **all** of these. Auto = filled by game; Manual = player/
facilitator. Keep the pasted format plain text so WhatsApp preserves it.

```text
ELAH BETA REPORT
Report ID:            [auto: date-time + 4-char random, e.g. 20261223-1412-K7Q2]
Build version:        [auto: P0-2 constant, e.g. 2.0.0-beta.1 (30db845)]
Date/time + timezone: [auto: ISO local]
Category:             [manual: Crash/freeze | Softlock/stuck | Save/progress |
                       Controls | Performance | Visual | Audio | Story/text |
                       Difficulty/balance | Accessibility | Other]
Severity (player):    [manual: Blocks me | Annoying | Minor | Suggestion]
Where:                [auto: level run + display number + name, stage/seq,
                       phase (menu/play/paused/cine/…), wave, boss + phase,
                       endless variant/seed if applicable]
What happened:        [manual: free text, 1–3 sentences]
Steps to reproduce:   [manual: numbered; "happened once, can't repeat" is valid]
Expected:             [manual: what should have happened]
Frequency:            [manual: Every time | Sometimes (x/y tries) | Once]
Screenshot/video:     [manual: attached? Y/N — strongly requested for visual/stuck]
Device:               [manual/auto: model, RAM class if known]
OS + version:         [auto from UA where possible, manual confirm]
Browser / shell:      [auto: UA string; PWA installed? Y/N; Capacitor? Y/N]
Network:              [manual: Wi-Fi | 4G | 3G/throttled | Offline; data-saver on?]
Display:              [auto: viewport CSS px, DPR, orientation]
Quality:              [auto: setting (auto/low/med/high), Auto pick, running tier,
                       AQE downgrades this session]
Performance:          [auto: fps now / min / median last 60s, draw calls, tris]
Settings snapshot:    [auto: music, sfx, vib, narr, reducedMotion, shake, gyro,
                       subs, touchLayout, lang]
Input in use:         [manual/auto: Touch standard/large/southpaw | Keyboard+mouse |
                       Gamepad (model)]
Progress snapshot:    [auto: SAVE.level, done count + list, coins, armour,
                       upgrades summary, feats count, highKills/highWave]
Recent events:        [auto: last 30 G.log entries with t + type]
Errors:               [auto: last 20 captured errors (P0-3), or "none captured"]
Save attached:        [manual: exported save file attached? Y/N — required for
                       any save/progress/softlock report]
Contact (optional):   [manual: name/WhatsApp for follow-up; never required]
```

Privacy rules for the export: no automatic sending; no precise location;
UA + device model only; player name/group fields from growth save are
**excluded** unless the player opts in; free text is the player's own
words. State this in one line on the report panel.

## Beta session script

Two modes. **Moderated** (facilitator present, 60–75 min) is the default
until P0 lands. **Async** (link + instructions, 2–3 days) only after
P0-1…P0-6. In both: fresh save, strict locking, no `?bot`, no
`?online=1`, realism optional and last. Facilitator does not teach
controls unless the player is stuck >2 minutes — note the intervention.

0. **Before (5 min).** Record device matrix row (below), network,
   battery %. Send/confirm build version. Tell player: "Play as you
   normally would. Say what you're thinking. If anything breaks, pause
   and report — that helps most. You can stop anytime."
1. **First load (5 min).** Tap link on mobile data where possible;
   stopwatch to menu interactive. Ask: "What do you tap first? What do
   you think each button does?" Note install prompt seen/understood.
   Verify version visible (P0-2), no multiplayer/leaderboard buttons.
2. **Menu → Settings tour (5 min).** Ask player to: find subtitles,
   reduced motion, touch layout, save export. Time each. Toggle
   subtitles off/on and reduced motion on; confirm toast behaviour
   (P1-4). Export a save now (baseline) — did the filename/location
   make sense?
3. **Level 1 unaided (15 min).** Story card read or skipped? Learns
   move/attack/sling/dodge/parry/lock-on? Note attempts, deaths, angel
   rescue, where stuck, camera fights (P1-8 probe: "turn the camera
   while moving"), button mis-taps, text readability. Pause → report a
   *practice* bug via P0-1 and paste it to facilitator.
4. **Continue campaign (20 min).** Levels in order as far as they get.
   Per level: attempts/deaths/time, boss verdict (too easy/fair/wall +
   why), covenant/relic/upgrade comprehension, story/scripture trust,
   "would you share this moment on WhatsApp?" Win→Next, lose→Rise Again,
   pause→menu→continue all exercised once.
5. **Modes sampler (10 min).** One Last Stand run (or variant), Daily
   Trial glance, Adullam hub interact, Feats scroll. Ask what each mode
   is *for* in their words — menu comprehension check (P1-10).
6. **Accessibility pass (5 min).** Keyboard-only menu navigation (desktop)
   or gamepad menus; focus visible? Reduced motion calmer but readable?
   Large/southpaw layout switch mid-session; arm's-length readability of
   settings/story/prompt on this device.
7. **Resilience (5 min).** Close/reopen → progress intact? Airplane mode
   → menu + downloaded level? Rotate portrait → prompt, back to
   landscape → resumes? Background the app mid-fight → return state sane?
   Import the baseline save from step 2 (or paste-text, P1-11) →
   confirm + restore correct?
8. **Optional realism detour (5 min, web only).** Gate/size warning
   understood? Low tier playable? Back link found? Explicitly not
   campaign pass/fail.
9. **Close (5 min).** Export save again; copy final report; three
   questions: hardest moment, best moment, one thing you'd change.
   "Would you send this link to a friend today? Why/why not?" Record
   level reached, total deaths, session length, heat/battery note.

Async variant: same steps as a checklist message; require practice
report (step 3) before campaign, save export attached at close, and a
48-hour check-in. Any P0-severity report pauses new invites until triaged.

## Device matrix

Minimum coverage before widening beyond moderated beta. Record exact
model, OS, browser, RAM class, network for every session.

| # | Device class | Shell | Network | Input | Must cover |
|---|---|---|---|---|---|
| 1 | Low-end Android ≤3 GB RAM (e.g. entry Tecno/Infinix/itel class) | Chrome tab | 4G mobile data | Touch standard | First load time, Auto→Low quality, FPS, heat 15 min |
| 2 | Low-end Android ≤3 GB, different OEM | Installed PWA | 4G, then airplane | Touch large | Install, offline, update prompt, save export location |
| 3 | Mid Android 4–6 GB | Chrome/PWA | Wi-Fi + 4G | Touch southpaw | Full Level 1–3, layout switch, gyro if present |
| 4 | Mid/high Android 6 GB+ | PWA | 4G | Touch + gamepad (BT) | Gamepad menus/combat/disconnect, rumble |
| 5 | iPhone (recent, Safari) | Safari tab + Home Screen PWA | 4G/Wi-Fi | Touch | Install path (manual), gyro permission, audio unlock, safe areas |
| 6 | iPhone (older / small screen) | Safari | Wi-Fi | Touch | Short-height menu (P1-10), readability, performance tier |
| 7 | Desktop Chrome (Windows) | Tab | Wi-Fi | Keyboard+mouse | Keyboard-only menus, F9 HUD, focus, resize |
| 8 | Desktop Chrome/Edge | Tab | Wi-Fi | Gamepad (Xbox/PS layout) | Spatial nav, A/B/Start, mapping labels |
| 9 | Tablet Android or iPad (if available) | PWA/tab | Wi-Fi | Touch | Large-viewport HUD, stick reach |
| 10 | Any above, throttled | Tab | 3G/throttled profile | Touch | Loading honesty, no half-broken shell, retry/report |

Player mix: 8–15 total, majority target audience (Nigerian Christian
gamers / WhatsApp-share), mix first-time and returning, at least 2 who
describe themselves as "not really gamers," at least 1 keyboard-only and
1 gamepad-primary session, at least 1 reduced-motion/subtitles user by
preference (not just instructed toggle).

## Pass / fail criteria

**Entry gate (start moderated beta):** frozen build + link without
`?bot`/`?online=1`; facilitator log sheet with exact fields above;
device matrix rows 1,3,5,7 covered or scheduled. P0 items may be open
*only* because facilitator compensates.

**Entry gate (start async/unsupervised beta):** P0-1…P0-6 done and
verified on rows 1,2,5; practice-report round-trip proven with a real
tester over WhatsApp; save export/import proven on Android + iPhone.

**Per-session fail (stop, triage before next session):** crash/softlock
with no recovery; save loss or progress rollback; locked level startable
without `?bot`; multiplayer/leaderboard visible; update prompt loops or
loses progress; report export missing fields or leaking excluded data.

**Beta exit / launch gate (in addition to `docs/BETA-PLAYTEST.md`):**

- ≥5 humans finish the campaign (or delight's agreed chapter target for
  the 36-level build) on target devices; no open P0/P1 from this list.
- ≥90% of bug reports arrive with build version + device + where +
  steps (i.e. P0-1 is actually being used); zero "unknown build" reports
  in the final week.
- Low-end Android (row 1): menu interactive on 4G within delight's agreed
  budget, combat FPS median ≥30 in exported snapshots, no thermal
  shutdown in 15 min.
- Save export → import round-trip passes on rows 1,2,5,7; reset flow
  understood (no accidental-reset reports).
- Accessibility checks in script §6 pass on rows 5,7,8; P1-1…P1-6 closed
  or explicitly waived by delight with beta evidence.
- Delight plays the RC and approves story/feel; realism and online
  remain optional/hidden unless separately decided (`docs/DECISIONS.md`).

**Triage:** P0 = softlock/crash/save-loss/security/guardrail breach →
hotfix + version bump before more beta. P1 = level wall for most
players, broken advertised system, unreadable controls/story, any P1
above confirmed by ≥2 testers → fix before launch. P2 = polish/reuse/
minor confusion → backlog unless delight promotes. Balance changes only
from recorded attempts/deaths, one variable at a time, retest fresh.


## Implementation update — 2026-12-23 sequential build

Visible `2.0.0-beta.1`, local error ring in diagnostics, 44px chrome targets, subtitle/toast decoupling, subtitle size/high-contrast, camera sensitivity, keyboard remapping, difficulty options and gamepad-disconnect auto-pause are implemented and covered by unit/project/browser checks where available. Remaining P1/P2 items above still require human/device evidence before launch claims.

## Implementation update — 2026-12-24 a11y/environment batch

P1-2/P1-3/P1-6/P1-10 closed in code (see notes on each item); P1-5 narrowed to four `js/game.js` wiring items (MP mode-card keyboard/state, leaderboard tab selected state, level-card done announcement, toggle label association) that must land before online is ever unhidden. Yorùbá remains DRAFT. This batch was byte-negative in the shell (dead overridden CSS removed); perf ceilings were not raised.

## Implementation update — 2026-12-24 P1-5 + integrity batch

P1-5 closed in code (see item). Store/moderation/save-import integrity hardened (report eviction/dedupe, per-chapter leaderboard retention, persist rollback, anti-spoofing, junk-key filtering). Human/device/SR evidence still required; Yorùbá remains DRAFT.

## Implementation update — 2026-12-24 colour-vision cues + doc truth

Enemy tell/vulnerable/parry cues gained shape+motion redundancy (see P2 colour-vision item); P1-8/P1-12, Yorùbá draft label and numeric FPS closed in code with device caveats on each item; subtitle size/backing, keyboard remap, input text-selection and narrator note annotated as partly shipped with the genuinely open remainder left unchecked. Human/device/colour-vision evidence still required before launch claims.

## Implementation update — 2026-12-24 partly-shipped close-out

HUD Size slider, gamepad remapping + invert-Y + left-stick camera,
touch-action exemptions for fields/scrollable settings (canvas pinned
`none`), and the disabled-until-recordings narrator toggle landed in code
with unit/i18n wiring tests. Yorùbá strings are DRAFT. Real-controller,
real-device touch-selection/scroll, and small-screen 150% HUD evidence
still required before launch claims.

## Implementation update — 2026-12-24 P0 report/save close-out

P0-1/P0-4/P0-5 are closed in code: category/severity/frequency pickers;
report ID + local timezone; chapter/seq/paused/boss-phase/endless-seed;
FPS min/median (last 60 s), quality setting/Auto/AQE state and
downgrade/upgrade counts; orientation/Capacitor/online/connection/real
input kind; full settings; progress snapshot; last 20 errors with stack
heads; last 30 timestamped log entries; clipboard failure selects the
diagnostics for manual copy. Save Backup is now at the top of Settings,
reset warns to export first and Cancel opens/focuses Export, export
filename uses local date + save level + chapters done, and Settings has
a separate erase-all-data action (progress, settings, names, block/mute
lists, PWA/error state) while ordinary reset keeps its prior semantics.
`tests/check_project.js` summary/exit now runs after every check (the
trailing checks previously could not fail the gate). P0-6 remains open:
it needs delight's freeze/version/link decision and clean-profile
verification on the issued link. Human/device/WhatsApp round-trip
evidence is still required before unsupervised beta claims.
