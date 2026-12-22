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

- ≥5 humans finish the full campaign on target devices; no P0/P1 open
- Median attempts per level within delight's A5 targets
- Low-end Android: menu interactive on mobile data in agreed budget,
  combat ≥30 FPS feel (measured where possible), no thermal shutdown
- Offline/update/install checks pass on Android + iPhone Safari
- Delight plays the release candidate and approves story/feel
