# ELAH — Accessibility & Localization Audit + Expansion

> **Update (2026-12-24, boss/Samson/escape/growth-card i18n batch):**
> 92 new keys (636 → 728, EN/Yorùbá DRAFT, ratchet-tested with
> boss-pattern and growth-chapter template families expanded from the
> real `BOSS_PATTERNS`/`GROWTH_CHAPTERS` exports, `tx()` literal sites
> counted at ≥292): boss-pattern names/tells and champion toasts;
> Samson counsel/finale tips and buttons, rage/pillars/shield toasts,
> loadout-aware action aria-labels (jawbone/Spirit/sword/bow/tent
> peg/milk — `applyLanguage()` no longer stomps them to staff/sling,
> remap grids use the same label), Spirit ready/percent status and
> Spirit/Stamina progressbar labels; escape instruction/tips/buttons/
> toasts honouring remapped keys and hold-vs-toggle sprint mode;
> growth-card who/objective (24)/hazard (12)/champion-pattern/tips/
> BEGIN, stage toast, Stephen witness toast and prayer toasts.
> Finale/push prompts honour remapped push key, touch label and
> hold-vs-toggle push mode. English is byte-identical on migrated
> surfaces (toggle-mode instruction copy is new, correcting copy that
> previously said "hold" in toggle mode); names, scripture, story
> prose and places stay English. `docs/YORUBA-REVIEW.md` regenerated
> (728 keys) and its `--check` now runs in `npm test`. Yorùbá remains
> **DRAFT** pending delight/native review; no WCAG claim.
>
> **Update (2026-12-24, i18n/a11y completion batch):** every one of
> the `js/core/i18n.js` keys (499 at §41; count grows with features) is wired to a real surface
> (literal references plus the `goal.*`, `endless.variant.*`, `feat.*.desc` and upgrade `dsKey`
> template families; ratchet test fails if a key becomes
> unreferenced). English copy is byte-identical where it already
> existed; Yorùbá remains **DRAFT**. The `localizePrompt` word-swap
> is retired in favour of templated prompt/objective keys (bespoke
> story/verse/boss-name copy still shows English in Yorùbá mode).
> Added: a once-only persisted first-run flashing-lights warning
> offering Reduce Flashes; bounded serial toast (4), caption (3) and
> screen-reader announcement (4+4) queues with dedupe, so messages
> no longer overwrite each other; caption/announcement completion
> for horn, checkpoint, objective complete, story speaker lines,
> boss phase, angel rescue, Spirit ready, feat unlocked, blessing,
> perfect parry, execute-ready, combo milestones and endless
> run-over; and an in-game `alertdialog` confirm (focus trap,
> Escape cancels, focus restored, safe choice first, localized)
> replacing native `confirm()` for reset/import/erase. Still no
> WCAG conformance claim; real assistive-tech testing and delight's
> Yorùbá review remain outstanding.

> **Update (2026-12-23, §21):** `js/core/i18n.js` is now imported by
> the game (212 EN/Yorùbá-draft keys, 74 referenced, ratchet-tested),
> tests are wired into `package.json`, Reduce Flashes caps bloom/
> lightning, HP/boss are progressbars, and pause has a report
> shortcut. The audit below is the original `8d16885` record. Nothing here changes public
> online or realism. Every Yorùbá string is a **DRAFT needing delight /
> native-speaker review** — see `docs/YORUBA-REVIEW.md`. This doc does
> **not** claim WCAG conformance; statuses below are code-evidence
> judgements, and several need device/screen-reader testing to settle.

## 1. What exists today (evidence)

### Settings model (`js/core/save.js` `normalizeSettings`, `index.html` #settings)

Graphics (auto/low/med/high), music + SFX volume, vibration, narrator
(recorded only, none ships, default off), Reduced Motion, Camera Shake,
Gyro Aim, Subtitles + Subtitle Size (normal/large/XL), Difficulty
(Story/Warrior/Mighty), Camera Sensitivity (40–200%), High Contrast
HUD, keyboard remapping (8 actions), Language EN/YO, Touch Controls
(standard/large/southpaw), save export/import, beta diagnostics.
Settings are normalised defensively, so corrupt values cannot crash boot.

### Accessibility strengths already in place

- **Reduced motion honoured from the OS**: first run seeds
  `reducedMotion`/`shake` from `prefers-reduced-motion`
  (`js/game.js` `_prefersReduced`); CSS kills animation/transition under
  both the media query and `body.reduced-motion`. In-game it softens
  shake (off), hit-stop, slow-mo, flash, bloom, idle/trail motion.
- **Dialog focus management**: 12 screens are `role="dialog"
  aria-modal="true"` with `aria-labelledby`; `show()` traps Tab, focuses
  the primary action on open, restores focus on close; Escape closes
  settings/feats/live-ops/pause. Tab is only hijacked for lock-on
  during play, so menu keyboard navigation survives.
- **Visible focus**: `button/a/input:focus-visible` gets a 3px gold
  outline with offset.
- **Touch targets**: combat buttons are 66–104px (large layout
  58–116px); top buttons, segmented controls, toggles, remap buttons,
  beta actions are ≥44px; coarse-pointer menu buttons ≥48px. Combat
  buttons carry text labels + `aria-label`s, not icon-only.
- **Live regions exist**: `#prompt`, `#toast`, `#next-goal`,
  `#growth-summary`, `#beta-diagnostics` are `aria-live="polite"`;
  update banner is `role="status"`. Canvas has `role="img"` + label.
- **Subtitles**: toggle + 3 sizes, backed panel behind story text;
  gameplay toasts/prompts deliberately stay visible when subs are off.
- **High Contrast HUD** toggle: black/white/gold toast, prompt, HP and
  boss badges.
- **Southpaw + large touch layouts**, camera sensitivity, gyro aim,
  vibration that can be turned off, difficulty that does not gate
  unlocks, next-goal guidance on the menu.
- **Viewport** does not disable pinch zoom (`user-scalable` absent).

### Localization today

- `js/core/growth2.js` `STRINGS`: **59 keys** en/yo, `t(lang,key)`
  falls back yo → en → key. `SETTINGS.lang` is `en|yo`; selecting
  Yorùbá sets `<html lang="yo">` and shows a draft-review note.
- `applyLanguage()` localizes ~30 element ids: main menu buttons,
  settings labels, pause, back aria-label, beta copy/download.
- `localizePrompt()` word-swaps Stage/Wave/Boss/Survive/Protect/
  "Defeat the enemy"/seconds inside English prompt strings.
- `docs/YORUBA-REVIEW.md` already holds a 58-row review sheet.

## 2. Gaps, by severity

### P0 — safety / cannot complete

1. **Flashes are reduced, never off, and there is no flash setting.**
   With Reduced Motion on, hurt flash is still opacity 0.35, lightning
   `uFlash` 0.15 + bloom 1.1, combo flash 0.02. There is no separate
   Reduce Flashes toggle, no photosensitivity warning, and no audit
   against WCAG 2.3.1 (three flashes / flash thresholds) for lightning,
   furnace, boss tells, executions. *Fix:* independent flash toggle
   (copy ready: `a11y.flashReduction*`), default it from Reduced
   Motion, measure worst-case sequences, add a first-run warning.
2. **The 3D game itself is not screen-reader playable.** Canvas is one
   `role="img"`; HP/boss HP/wave/objective/combo have no
   `progressbar`/labelled values, story/verse cards and sequence
   banners are not live regions, and combat state (incoming tell, low
   health, objective done) is never announced. Menus/settings are
   navigable; gameplay is not. This is the honest ceiling to state in
   store copy until an announcement layer exists (copy ready:
   `announce.*`, `hud.health`, `hud.bossHealth`). *Fix:* polite
   objective/wave announcements, assertive-but-throttled critical
   ones (low health, boss phase), labelled HP bars, live story card.
3. **Focus indicator gaps.** `:focus-visible` covers
   button/a/input only — not `select`, `textarea`, `summary`,
   `[tabindex]`. Gold outline on gold `.gold` buttons needs contrast
   verification. Multiplayer and leaderboard modals are not
   `role="dialog"`, are outside the focus trap, and their inputs have
   unassociated `<label>`s (also: several settings `<label for>` point
   at `<button>`s, which is invalid — use `aria-labelledby`).
   *Fix:* widen selector, dialog semantics + trap for mp/lb, fix labels.

### P1 — major barriers

4. **Live-region quality.** Toasts/prompts are polite-only, replaced
   rapidly in combat, and `toast()` writes `innerHTML` (verses with
   markup) into the live region; no `aria-atomic`, no throttling/
   queue, so a screen reader can miss or garble the one prompt that
   matters. Toasts also vanish in ~2.6s with no way to re-read
   (WCAG 2.2.1 timing / cognitive). *Fix:* plain-text announce queue,
   minimum dwell, pause-screen objective recap.
5. **Captions cover story text only.** No sound captions for boss
   tells, incoming attacks, horns, low health — the audio cues a Deaf
   player misses are exactly the combat-critical ones. Subtitle size
   applies only to `#s-text`/cinema verse, not toast/prompt/HUD/menu.
   Narrator has no recordings, so there is no audio alternative either.
   *Fix:* Sound Captions toggle (copy ready: `a11y.captions*`,
   `caption.*`), speaker labels, extend size scaling to prompt/toast.
6. **Contrast is asserted, not measured.** Small gold/cream text
   (10–12px settings/menu summary, 8–9px touch-button labels, muted
   `.tfoot`/banner text) sits on translucent panels over a moving 3D
   scene; High Contrast only restyles toast/prompt/badges + a
   `contrast(1.18)` filter on HUD — menus, settings, cards, level
   tiles unchanged. No `forced-colors` or `prefers-contrast` support.
   Colour alone carries meaning in places (red tell ring, HP colour,
   rarity). *Fix:* measure worst-case (brightest scene) ratios vs
   4.5:1 text / 3:1 large+UI, solid backing panels, forced-colors
   block, icon+text alongside colour tells.
7. **Southpaw and Large cannot combine.** `touchLayout` is one enum
   (`standard|large|left`), so a left-handed player who needs large
   targets must choose. No one-hand mode, no button opacity/size
   slider, no custom positions, no hold-vs-toggle for push, no
   auto-attack/aim-assist setting (lock-on exists but is a button).
   *Fix:* split into `touchSide` + `touchScale`, add one-hand layout
   (all actions one thumb + auto camera), opacity slider.
8. **Remapping is partial.** 8 actions remap (with swap-on-conflict),
   but movement (WASD/arrows), camera (Q/E), and hardcoded
   Enter/C/Shift/L/Tab/F9/Escape cannot change and can collide with a
   remap; no gamepad remap, no touch remap, action names in the grid
   are unlocalized English. *Fix:* remap movement/camera, warn on
   hardcoded collisions, localize action names (`action.*` ready).
9. **Text scaling / reflow unverified.** Fixed-px UI, landscape-locked
   play, menu already needs overflow workarounds at short heights.
   200% browser zoom, Android font-scale, and Yorùbá's longer strings
   have not been tested together (WCAG 1.4.4/1.4.10/1.4.12).
   *Fix:* test matrix in §5; allow settings/menu scroll at all sizes.

### P2 — cognitive / comfort

10. Many simultaneous systems (blessings, relics, covenants, season,
    feats) with timed toasts as the only teaching; no repeatable
    tutorial, no "what do I do now" recap in pause, native `confirm()`
    for reset/import (unlocalized, unstyled), strict level locking
    with no Story-mode skip. Difficulty + next-goal help; a pause
    objective recap and first-fight replay would help more.
11. Camera: auto/cinematic moves and FOV effects have no comfort
    setting beyond shake/reduced-motion; gyro has no calibration or
    sensitivity. Vibration intensity is on/off only.

## 3. Localization gaps

- **Coverage**: `applyLanguage()` touches ~30 ids. Still English in
  Yorùbá mode: endless variant buttons + objectives/hazards, season/
  Adullam buttons, growth summary, next-goal label/detail (from
  `nextGoal()`), mastery titles, HUD + touch `aria-label`s, settings
  notes (reduced-motion/subtitle/difficulty/save/beta), difficulty +
  touch + subtitle-size option labels, remap grid, toasts, prompts
  (beyond 7 word-swaps), story/verse text, win/lose screens, PWA
  banners, `<title>`/meta, reset/import confirms.
- **`localizePrompt()` word-swapping** breaks Yorùbá word order and
  grammar, cannot handle names/numbers/plurals, and silently leaves
  mixed-language prompts. Replace with templated keys
  (`objective.*`, `prompt.*` in the new dictionary).
- **Numbers/dates** use default-locale `toLocaleString()`; Daily Trial
  date handling is not locale-formatted. `formatNumber()` in the new
  helper covers numbers; dates still need a decision.
- **Font**: Georgia/Times/system-ui stack — `ẹ ọ ṣ` + stacked tone
  marks (e.g. `ÌṢẸ́GUN`) are unverified on Android/web; uppercase
  button text compounds it. Test the glyph string in §5 before locking.
- **Review-sheet vs shipped wording conflicts** (delight to settle;
  new dictionary keeps shipped wording for continuity): settings
  `ÈTÒ` vs `Àwọn Ètò`; objective `Èrò` vs `Ète`; subtitles
  `Àkọlé ìsàlẹ̀` vs `Ọ̀rọ̀ ìtìlẹ́yìn`; narrator `Olùròyìn` vs
  `Aláṣàlàyé`; touch `Ìdarí ìfọwọ́kàn` vs `Ìṣàkóso ìfọwọ́kàn`;
  done `Ó DÁRA` vs `Ó parí`; main menu `OJÚ-ÌWÉ ÀKỌ́KỌ́` vs
  `Àkójọpọ̀ Àkọ́kọ́`; win/lose tone (short title vs grace line);
  loanwords `káàdì/kámẹ́rà/fídíò/Beta`.
- No pseudo-localization, key-parity test, or string-length budget
  existed; the new standalone test adds parity/placeholder guards.

## 4. What was added (new files only)

### `js/core/i18n.js` — pure helper, now integrated for accessibility surfaces

- **205 keys** en + yo-draft (parity enforced), grouped:
  menu 39, endless 37 (all 6 variants × name/objective/hazard),
  objective 13, prompt 10, action 10, hud 6, pause 4, win 2, lose 3,
  settings 52, a11y 14, caption 7, announce 8. (Settings count
  includes beta/feedback + remap copy.)
- `normalizeLocale()` — accepts `yo`, `yo-NG`, `YO_ng`, `Yorùbá`,
  `en-US`…; unknown/corrupt → `en`, never throws.
- `translate(locale, key, params)` — fallback yo → en → key (never a
  blank button); `{name}` interpolation, missing params stay visible;
  prototype keys (`__proto__` etc.) treated as unknown.
- `createTranslator()`, `missingKeys()`, `coverage()` (presence only —
  `draft:true` for yo even at 100%), `formatNumber()` (Intl, safe
  fallback), `LOCALE_META` with `draft` flag load-bearing for UI copy.
- Proposed-surface copy included so integration needs no new wording
  decisions: Reduce Flashes, Sound Captions + caption lines,
  screen-reader announcements, HUD health labels.

### `tests/i18n_accessibility.test.mjs` — standalone

12 tests: locale normalisation/fallback, en↔yo key parity, group +
variant coverage, placeholder parity, interpolation edge cases,
prototype-key safety, draft-flag honesty, diacritic retention,
number formatting, frozen dictionaries.
Run: `node --test tests/i18n_accessibility.test.mjs` → 12/12 pass.

## 5. Integration steps (require editing existing files — not done here)

1. `js/game.js`: import `createTranslator` from `core/i18n.js`;
   replace `growth2` `STRINGS`/`t` usage; rewrite `applyLanguage()`
   to walk `data-i18n` / `data-i18n-aria` attributes; localize
   aria-labels, settings notes, option labels, growth summary,
   next-goal (needs `nextGoal()` to return keys+params, in
   `growth2.js`), endless variants (keys exist; `growth.js` data
   stays English source-of-truth for ids/objectives).
2. Replace `localizePrompt()` regex with templated `prompt.*` /
   `objective.*` keys at call sites.
3. `index.html`: add `data-i18n*` attributes; dialog semantics for
   mp/lb modals; fix `label for` → `aria-labelledby`; HP/boss
   `progressbar`s; announce live region.
4. `style.css`: focus-visible for select/textarea/summary/tabindex;
   forced-colors block; subtitle size for toast/prompt; solid panels
   where contrast fails.
5. `js/core/save.js`: split `touchLayout` → side+scale (migrate old
   value), add `flashReduction`, `captions` settings.
6. `package.json`: add the new test to the `test` script.
7. Delight/native review of all Yorùbá (new + conflicts in §3), then
   flip `LOCALE_META.yo.draft` and the in-game draft note.

## 6. Manual test checklist (before claiming any of this works)

- [ ] Keyboard-only: menu → settings → level select → pause → resume;
      focus always visible, never lost behind a modal; Escape sane.
- [ ] Screen readers: NVDA + VoiceOver + TalkBack on menu/settings;
      objective/wave/low-health announcements once integrated.
- [ ] 200% zoom + Android largest font: menu, settings, level select
      usable in landscape; no clipped Yorùbá buttons.
- [ ] Contrast: measure smallest gold text over brightest scene;
      High Contrast on/off; Windows forced-colors.
- [ ] Reduced Motion + Reduce Flashes (setting built; verify): lightning, furnace,
      boss phase, execution, hurt — count flashes, check comfort.
- [ ] Touch: southpaw, large, (proposed) southpaw+large and one-hand;
      accidental-tap rate; safe areas on notched phones.
- [ ] Captions/subtitles: XL size, story + prompt + toast readable at
      arm's length; sound captions for boss tell with sound off.
- [ ] Yorùbá glyphs: `ẹ ọ ṣ Ẹ Ọ Ṣ ì í ẹ́ ọ̀ ṣẹ́ ÌṢẸ́GUN` in every
      font/weight/uppercase used, Android + web; native-speaker pass.
- [ ] Remap every action incl. collisions with Enter/C/Shift/Tab;
      gamepad-only menu + play.

## 7. Decisions for delight

1. Yorùbá terminology conflicts in §3 + full-diacritics-everywhere?
2. Win/lose: short title only, or grace/encouragement line as subtitle?
3. Reduce Flashes: separate toggle (recommended) or fold into
   Reduced Motion? Default on for first run?
4. One-hand mode worth building, or southpaw+large split enough?
5. Store-copy honesty line on screen-reader gameplay until §2.2 lands.

## 8. Batch 2026-12-23 (static surface, no game.js changes)

- `index.html`: leaderboard + multiplayer modals are now
  `role=dialog aria-modal` with labelled titles (both stay hidden;
  public online unchanged); `lb-close` labelled; multiplayer form
  controls have real `label for` / aria-labels; angel-rescue icon
  is `role=img`
  with a label instead of title-only.
- `style.css`: forced-colors completeness merged into the existing
  block (disabled/toggled states, HP/boss fills via
  `Highlight`, bar borders, game canvas exempted); duplicate
  reduced-motion blocks merged. `prefers-contrast: more` was cut
  to fit the shell perf budget (~500B headroom at base) rather
  than raising the ceiling — revisit if budget is re-based.
- `js/core/i18n.js`: +1 en/yo-draft key for the newly labelled
  static surface (`a11y.closeLeaderboard`). English fallback is in
  `index.html`; wiring them through `applyLanguage()` needs a
  `js/game.js` follow-up (not in this batch's ownership). Yorùbá
  remains DRAFT pending delight/native review.
- Limits: dialog semantics without focus-trap changes (game.js
  owns focus), no screen-reader device pass yet — §6 checklist
  still applies before claiming SR support.

## 9. Batch 2026-12-24 (aria labels, live regions, offline post, bundle scan)

- `js/game.js` `applyLanguage()`: settings slider/toggle aria-labels
  (music/sound volume, vibration, narrator, reduced motion, camera
  shake, gyro, subtitles, camera sensitivity, high contrast, flash,
  captions), the angel-rescue icon, and the endless-variants group now
  localize through existing keys + new `menu.endlessVariants`
  (en + Yorùbá **draft**, 222 keys, 91 referenced, ratchet floor 90).
  English fallbacks stay in `index.html`.
- `index.html`: `#prompt`/`#toast` are `aria-atomic="true"` (read whole,
  §2.4); `#endless-variants` gained `role="group"` so its label is not
  ignored. `credits.html`: referrer meta + CSP `frame-src 'none'`
  parity with `index.html`, visible link focus.
- Beta/offline: the post-processing chain (dynamic imports + transitive
  deps, ~27KB) joined the SW optional precache, so install-then-offline
  Medium/High no longer silently loses post/bloom for the session;
  cache bumped to `elah-v7-2.0.0`; an import-graph test guards the list.
- Security: bundle exclusions de-duplicated into
  `scripts/bundle_exclusions.js`; mobile now runs the same full-tree
  final scan + QA-strip assertion as web (see security audit addendum).
- Still open: §2 P1/P2 remainder (remap collisions, one-hand mode,
  contrast measurement on device, SR device pass §6), Yorùbá native
  review (§7), prompt templating replacing `localizePrompt()` swaps.

## 10. Batch 2026-12-24 (P1-2/3/5/6/10 close-out, static surface)

- `style.css`: `prefers-contrast: more` now ships (the §8 budget cut is
  reversed by deleting dead overridden CSS — old FPS-dot rules, dead
  cinema-blink keyframes, duplicate cinema/PWA/gyro overrides — so the
  batch is byte-negative and no perf ceiling was raised). OS
  more-contrast gets solid black/white/gold toast/prompt/caption/
  next-goal backing, undimmed notes/footer/credits/level-card text and
  a 4px white focus ring. Gold buttons get a white+dark double focus
  ring (gold-on-gold was the P1-6 remainder; menu PLAY focus for
  keyboard/gamepad already existed in `js/game.js`).
- P1-2 remainder closed: story-skip, verse-card ref, sequence number,
  level-card arc chip and all hidden-online multiplayer labels/badges
  are now 12px. Remaining sub-12px is deliberate: 10px touch-button
  labels inside fixed circular buttons and the decorative logo
  sub-line clamp.
- `index.html`: save-backup segment is a labelled group like every
  other settings segment; leaderboard close/tabs meet 44px targets;
  decorative PWA icons, the duplicate HP badge (progressbar carries
  the value) and the stale combo counter are `aria-hidden`.
- P1-10 verified: `npm run test:short-height` passes at 640×360,
  740×360, 844×390, 915×412 (PLAY visible/hittable, no scroll).
- Still open (needs `js/game.js`, not static): MP mode cards are
  click-only divs with no keyboard path or pressed state; leaderboard
  tabs don't expose selected state; level cards announce locked (lock
  line is in the button name) but not done; settings toggle labels
  aren't programmatically associated (buttons carry aria-labels).
  Screen-reader/device pass (§6) and Yorùbá native review (§7) remain
  outstanding; Yorùbá stays DRAFT.

## 11. Batch 2026-12-24 (sprint toggle sanity + framing labels)

- Sprint toggle (`js/core/input.js` `nextSprintLatch` /
  `sprintLatchAfterTick`, wired in `js/game.js`): the latch can only
  turn **on** in the escape stage, unpaused, while already moving
  (>0.3 input magnitude, the sprint-engage threshold) — combat/menu/
  cinematic attack presses (touch, key, pad) no longer flip or
  pre-arm it, and a stale latch clears. Tap again, stopping, hiding
  or tiring ends it (no surprise auto-resume draining stamina);
  rolling keeps it. Hold mode and Shift sprint are unchanged.
  Settings note copy now says exactly this (EN + Yorùbá DRAFT).
- Escape touch buttons: visible label and accessible name now swap
  together (SPRINT/HIDE/ROLL + STAMINA, localized via `hud.*` keys);
  previously the aria-labels stayed "Staff attack"/"Sling"/"Dodge"
  and `applyLanguage()` stomped them back. Latched push/sprint
  buttons expose `aria-pressed` in toggle mode (sprint only in the
  escape, where the button is actually a sprint toggle).
- Story/verse/boss framing localizes as templated labels only
  (`story.sequence`/`seqTag`/`verseRef`, `boss.introTell`/`phase`/
  phase tells; 300 dictionary keys, ratchet-tested, English
  byte-identical, Yorùbá DRAFT in `docs/YORUBA-REVIEW.md`). Boss
  names, sequence titles, story prose and scripture stay English.
  Sequence banners are now announced (`announce.sequence`), and the
  verse-card dialog's `aria-describedby` covers text + verse + ref +
  tips instead of text only.
- Audit notes: §10's "still open" list is partly stale — MP mode
  radiogroup semantics, leaderboard tab selected state/keyboard
  pattern, level-card completed/locked/selected names and settings
  toggle `aria-labelledby`/`aria-pressed` are all present in code
  (verified 2026-12-24; MP keyboard handler lives in the hidden
  online code and was not exercised). Still open at that audit:
  boss/HP badge text, wave/goal names and combat button visible
  labels remained English in Yorùbá mode (closed in §38 below,
  titles/names excepted); settings `<label for>` still points at
  toggle `<button>`s (invalid HTML, though `aria-labelledby`
  carries the association); device contrast measurement,
  screen-reader device pass (§6) and Yorùbá native review (§7)
  remain outstanding. Yorùbá stays DRAFT; no WCAG claim.
- Update (2026-12-24, §38): one-hand layouts shipped
  (`one-right`/`one-left`, thumb-arc cluster + tap-to-attack) and
  visible boss/HP badge, combat-button and endless wave-tag labels
  localized EN/Yorùbá DRAFT; wave/story titles and names remain
  English. Real-device thumb-reach/SR passes still outstanding.
- Update (2026-12-24, §39): settings `<label for>` no longer points at
  toggle `<button>`s (invalid and never activated them); labels name
  toggles via `aria-labelledby` and label clicks activate the toggle /
  focus the segmented control. Device contrast measurement,
  screen-reader device pass and Yorùbá native review remain
  outstanding. Yorùbá stays DRAFT; no WCAG claim.

## 12. Batch 2026-12-24 (§41 instruction i18n + controls)

- Prompts/core toasts/Live-Ops/Feats/Upgrade localized EN/Yorùbá DRAFT
  (499 keys, ratchet-tested, English byte-identical on migrated
  surfaces; names/story/scripture English). Yorùbá stays DRAFT.
- Hold to Attack and Auto Lock-On options (both default off);
  settings grouped Play/Accessibility/Controls/Graphics & Sound with
  erase-all last; first-run setup after the flash warning (existing
  users skip via `flashWarningSeen` migration).
- Text Size 90–140% beyond subtitles, combined with Subtitle Size on
  toast/prompt; one-hand+large layouts. Real-device thumb-reach,
  140% clipping, screen-reader and Yorùbá native review outstanding;
  no WCAG claim.
