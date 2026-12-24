# ELAH beta playtest plan + checklist (Phase 10)

Purpose: prove 10/10 with humans and devices, not bots. Bot/QA
evidence already exists (all 12 levels bot-won fresh, zero console
errors; abuse/load/PWA harnesses green). This plan covers what bots
cannot: difficulty feel, story fidelity, real-phone performance,
mobile-data loading, and update safety.

## Beta shape (recommended)

- **Players:** 8–15 target players (Nigerian Christian gamers /
  WhatsApp-share audience), mix of first-time and returning.
- **Devices:** at least 2 low-end Android (≤3 GB RAM class), 2 mid
  Android, 1 iPhone (Safari PWA), 1 desktop Chrome. Record exact
  model, Android/iOS version, browser.
- **Network:** at least half on mobile data (4G and, if possible,
  throttled/3G), not only Wi-Fi.
- **Build:** one frozen release candidate; no silent updates mid-beta
  except P0 hotfix with version bump + changelog.
- **Order:** strict locking, fresh save, no QA flags, no seeded
  upgrades. Players may stop anytime; where they stop is data.

## Per-player checklist

Record for every session: device, browser, network, quality tier
(auto/low/med/high), start/end time, level reached.

### First load / install
- [ ] Time from tap link → menu interactive (stopwatch, mobile data)
- [ ] Menu understandable without help? PLAY CAMPAIGN obvious?
- [ ] Install prompt: seen, understood, accepted/dismissed cleanly
- [ ] Installed PWA opens standalone; icon/name correct
- [ ] Airplane mode after first play: menu + downloaded level work;
      anything broken is noted exactly (offline claim check)
- [ ] Update prompt on new version: UPDATE reloads once, progress kept

### Campaign (each level, in order)
For David → Jonah record: attempts, deaths, time, where stuck,
boss attempts, angel rescue used?, spoils earned/spent, confusion.
- [ ] Level 1 David: learns move/attack/sling/dodge/parry unaided?
- [ ] Covenant/relic/upgrade panels understood when they appear
- [ ] Benaiah lion pit + Egyptian spear readable?
- [ ] Mighty Men well sequence clear?
- [ ] Gideon night raid: does text promise stealth that isn't there?
- [ ] Deborah/Jael milk moment clear and acceptable?
- [ ] Samson HOLD PUSH discovered without help?
- [ ] Joshua march/breach: shield enemies fair? King fight length?
- [ ] Abram chase pacing?
- [ ] Elijah trench/altar/chariot sequence clear, no softlock?
- [ ] Daniel survival: fair, lions readable, corner behaviour?
- [ ] Hezekiah conduit/midnight/Rabshakeh difficulty?
- [ ] Jonah belly navigation + sanctuary ending clear?
- [ ] Win → NEXT → next level; lose → RISE AGAIN; pause → menu;
      retry restarts the correct level every time
- [ ] Save survives closing/reopening; export/import backup works;
      reset really resets

### Combat feel / balance questions
- [ ] Parry timing learnable? Perfect parry too strong/weak?
- [ ] Execution prompt noticed and satisfying? Too frequent?
- [ ] Lock-on helps or fights the camera?
- [ ] Touch controls: joystick, camera drag, button sizes (standard/
      southpaw/large), accidental taps
- [ ] Keyboard/mouse and gamepad (if available): menus + combat
- [ ] Difficulty verdict per boss (too easy / fair / wall) + why
- [ ] Spirit abilities understood; cooldowns fair?

### Story / scripture / presentation
- [ ] Story cards read or skipped? Scripture references trusted?
- [ ] Moses-as-advisor across eras: works or distracts?
- [ ] Daniel/Jonah/Joshua/Gideon/Hezekiah abstractions (DECISION-PACK
      A4): acceptable, confusing, or wrong-feeling?
- [ ] Music per level fits; reuse in later levels noticed?
- [ ] Level-card art reuse noticed?
- [ ] Would you share a clip/screenshot on WhatsApp? Which moment?

### Accessibility
- [ ] Subtitles off/on honoured; text readable at arm's length
- [ ] Reduced Motion: shake/flash/slow-mo calmer, game still readable
- [ ] Keyboard-only menu navigation + focus visible; Escape behaviour
- [ ] Colour-independent cues: enemy/boss/vulnerable states readable
- [ ] Vibration/gyro/narrator toggles honest on this device (N/A shown
      where unsupported)
- [ ] First-run flashing-lights warning + Reduce Flashes; sound captions
- [ ] Screen-reader announcements (pause/wave/boss/victory) on device
- [ ] One-hand L/R, southpaw, HUD size, remap (keyboard + gamepad),
      hold/toggle push+sprint, settings summaries reachable by Tab
- [ ] Yorùbá (DRAFT) toggle: menus/objectives/prompts/toasts/Live-Ops/
      Feats/Upgrade switch, draft label clear, names/story English
- [ ] First-run setup (fresh profile): flash warning → language/
      difficulty/text/controls → DONE; does not reappear
- [ ] Text Size 90%/140% (+ Subtitle Large): no clipped menu/settings/
      panels/toast/prompt; HUD Size still separate
- [ ] Hold to Attack on/off (touch/key/pad): repeats while held, stops
      on release, no attack after pause/menu hold-through
- [ ] Auto Lock-On on/off: acquires/retargets, manual Lock releases
      briefly, no lock on invisible/fleeing enemies
- [ ] One-hand R/L + LARGE: thumb reach, EXECUTE clears top buttons

### Performance / stability (per device)
- [ ] FPS feel in combat (smooth / playable / slideshow) + quality tier
- [ ] Heat/battery after 15 min; thermal throttling noticed?
- [ ] Memory: play 3+ levels in a row, watch for slowdown/crash
- [ ] Any crash, freeze, softlock, NaN HUD, missing music/art:
      exact level/stage + screenshot/video if possible
- [ ] Realism preview (web only): gate size warning understood,
      Low tier playable on this phone, back link found

### Online (only if invite beta is approved — DECISION-PACK C)
- [ ] Create room → share code → join → start (David co-op)
- [ ] Disconnect/reconnect mid-match: slot held, snapshot sane
- [ ] Host leaves: migration clear, match continues or ends honestly
- [ ] Chat/report/block usable; names cannot impersonate staff
- [ ] Leaderboard score appears once; replay/forgery attempts rejected

## Triage rules

- **P0:** softlock, crash, save loss, security/cheat hole, store-policy
  risk → fix + hotfix version before more beta.
- **P1:** level wall for most players, broken advertised system,
  unreadable controls/story moment → fix before launch.
- **P2:** polish, reuse art/music, minor confusion → backlog unless
  delight promotes it.
- Balance changes only from recorded attempts/deaths data, one
  variable at a time, retest the changed level fresh.

## Exit criteria (launch gate)

- ≥5 humans finish the full 36-chapter campaign on target devices
  (stage it: Book I first, then Books II–III); no P0/P1 open
- Median attempts per level within delight's A5 targets
- Low-end Android: menu interactive on mobile data in agreed budget,
  combat ≥30 FPS feel (measured where possible), no thermal shutdown
- Offline/update/install checks pass on Android + iPhone Safari
- Delight plays the release candidate and approves story/feel

## Books II–III + endless beta script (added 2026-12-23)

Use a fresh save and strict locking for campaign evidence. Do not use
`?bot`, `?online=1`, or QA level jumps in a human beta link. Record chapter,
attempts, deaths, time, objective confusion, boss pattern, and whether the
player understood the prompt without help.

### Objective mechanics to judge
- [ ] Protect chapters (13, 16, 22, 25, 26, 32): enemies visibly pressure
      companions; standing by a fallen companion rallies them; reward feels
      earned, not mandatory grinding.
- [ ] Hold chapters (14, 15, 21, 24, 27, 28, 35, 36): ring is readable;
      progress only inside, slower when contested, decays outside; clearing
      the host also completes the stage.
- [ ] Ambush chapters (17, 20, 30, 31, 33): flankers are readable, reveal
      moment is clear, first-strike pressure is fair on touch controls.
- [ ] Assault chapters (18, 19, 23, 29): momentum (3 kills quickly) is
      noticed and feels rewarding without forcing reckless play.
- [ ] Stephen (34): non-combat is absolute — attack/execute/Spirit do not
      damage enemies, allies witness rather than kill, prayer restores
      composure, prayer ring and timer are understood.
- [ ] Boss patterns: Guard Caller / Shield Wall / Archer Rain / Charger /
      Duelist / Zealot tells are readable; phase 2/3 changes are noticed;
      boss death routing remaining adds feels like a climax, not a skip.

### Endless variants
For Last Stand, Adullam Defence, Valley Waves, Lions' Den, Jericho Breach,
Dagon's House and Daily Trial record: wave reached, time, score, kills,
parries, blessing choices, extraction decision, and “one more run?” yes/no.
- [ ] Blessing choice understood in under 10 seconds.
- [ ] Extraction at champion waves creates a real risk/reward decision.
- [ ] Lions' Den timed endurance is fair without weapons.
- [ ] Daily Trial seed/challenge sharing is understood; no public online
      buttons appear.

### Audio / performance report fields
- [ ] Effort voice layer: helpful, too quiet, too frequent, or annoying?
      Note hero/chapter and whether it sounds like exertion, not speech.
- [ ] Copy Settings → Beta Feedback & Diagnostics after any freeze,
      slideshow, softlock or crash. It now includes frame median/p95/long/
      worst ms plus FPS, quality, DPR, draw calls/tris and CPU ms.
- [ ] Record exact phone model, RAM class if known, browser, network,
      quality tier, heat/battery after 15 minutes, and chapter/wave.
