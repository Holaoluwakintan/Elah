# ELAH decision pack — everything delight must decide before launch

Date: 2026-12-22 (Phase 10). Nothing here is decided by Kit. Each item
has a recommended default so delight can approve the whole pack, or
change individual items. Until decided, the safe defaults in the code
stand: online disabled/hidden, realism an optional web-only preview,
strict locking, no push/deploy/submission.

How to use: reply with item numbers to change; everything else takes
the recommended default.

## A. Gameplay / campaign design

### A1. Upgrade panels for levels 7–12
Tables UPG7–UPG12, spoils and STATS plumbing exist, but no panel is
shown in runs 7–12, so spoils accumulate unspent there.
- **Recommended:** show the panel at a natural stage break — Joshua
  after the march/before breach, Gideon after patrol/before raid,
  Elijah after defend-altar/before sprint, Hezekiah after
  conduit/before midnight, Jonah at ambush/before sanctuary, Daniel
  before survival only (or explicit exclusion: survival purity).
- Note: shared upgrade tracks may be mostly MAX by run 7, so panels
  may need level-specific tracks or a spoils sink. Benaiah has no UPG4
  table and falls back to David table names — fix names either way.
- Alternative: keep as-is (spend only in hub/earlier levels).

### A2. Covenant / relic availability
Covenant panel appears only in David/endless/Adullam; relic panel after
wave levels/endless; neither is saved; the Adullam shrine choice is
wiped on level start; Goliath's Helmet is unreachable in campaign.
- **Recommended:** covenant + relic choice in every campaign level at
  the same stage break as A1, choices saved per run, Helmet reachable.
- Alternative: keep as-is and trim any text implying otherwise.

### A3. Level-card art and music reuse
12 cards share 6 unique images (runs 1/7, 4/9, 6/11, 8/3/12, 5/10);
music for runs 7–12 reuses earlier tracks (credited as reuse now).
- **Recommended:** unique card art per level before store launch
  (screenshots/cards are the shop window); unique scores optional —
  reuse is honest if credited, but six more tracks would lift identity.
- Alternative: accept reuse for v1, commission art/music post-launch.

### A4. Story-mechanic identity (delight approves meaning)
Current abstractions that may not match the intended story feel:
- Moses model delivers counsel in every era (advisor across centuries).
- Daniel: sword/bow UI + attack systems in a no-weapons survival
  level; lions behave like human captains.
- Jonah: human archers/shields stand in as "fish"; bone blade.
- Joshua: seven circuits/Ark compressed to sortie + mandatory
  King of Jericho boss kill (1450 HP).
- Gideon: stealth/friendly-fire promised in text, not implemented;
  mandatory Zebah/Zalmunna kills (980 HP each).
- Elijah: altar/barrel/chariot abstractions; fighting Baal prophets.
- Hezekiah: Rabshakeh (1500 HP) killed by player vs angel-only in text.
- Mighty Men: David-supporting vs become-each-man fantasy.
- Jael milk posture-break; Samson spirit heave/rage.
- Covenant/relic verses attached to buffs; execution quotes.
- **Recommended:** delight reviews this list against the intended
  teaching; Kit changes mechanics/text only where delight directs.
  Minimum honesty fix if unchanged: trim any in-game text that
  promises a mechanic that is not implemented (Gideon stealth first).

### A5. Balance targets
No human has finished the campaign. Bot wins exist (Phase 2 + Phase 10
rerun), but boss HP, Joshua march/breach without campaign upgrades
(bot used angel rescue), Daniel survival fairness, and parry/execution
strength are unproven for humans.
- **Recommended:** beta playtest (docs/BETA-PLAYTEST.md) sets targets:
  e.g. first-time player finishes David in ≤3 attempts, no level
  needs >10 attempts on normal, deaths feel fair. Tune after data.

## B. Realism preview

### B1. Keep / integrate / remove
Evidence: docs/PHASE6-REALISM-DECISION.md. Gate ~13 KB until tapped;
Low ~5.24 MB/~46 MiB texture estimate; High ~11.2 MB/~139 MiB;
web-only, excluded from Android bundle.
- **Recommended:** keep as web-only optional preview for v1.
- Integrate = rewrite-scale; remove = lose the showcase.

### B2. Menu prominence
- **Recommended:** keep OPTIONAL REALISM PREVIEW on the menu for web
  v1 (it is honestly labelled); revisit if beta players confuse it
  with the campaign.

### B3. Asset provenance (launch blocker if preview ships)
Realism textures/models/HDR have no complete per-file licence list
(only code comments: MakeHuman CC0, Poly Haven). See CREDITS.md.
- **Required before public launch shipping the preview:** delight
  confirms sources/licences, or Kit replaces/removes unverifiable
  assets. No default can waive this.

## C. Online (multiplayer + leaderboard)

All of C gates any public online. Until then: disabled by default,
hidden in client, `ELAH_ONLINE=1` + `?online=1` local-dev only.

### C1. Launch scope
- **Recommended:** v1 launches single-player; online stays hidden.
  Then invite-only co-op (David only, as built) → public after
  moderation + real-network playtest. PvP public last.
- Co-op beyond David needs per-level server wave/boss data (design +
  balance per level).

### C2. Hosting / database / account ownership
Static hosts (Vercel/Pages) cannot run the Node server. Same-origin
Node host recommended. Who owns the hosting account, domain, and
database? Atomic JSON store (single instance) vs SQLite/Postgres.
- **Recommended:** one small Node instance + atomic JSON for invite
  beta; move to SQLite/Postgres before public scale.

### C3. Identity
Guest sessions (built) vs real accounts for ranked prestige; display
name uniqueness/impersonation policy; ban enforcement.
- **Recommended:** guests for invite beta; accounts before any
  public ranked leaderboard.

### C4. Privacy / moderation / UGC compliance
Privacy policy URL, data retention/deletion, name/chat filtering,
block/report/mute tooling and who moderates, store UGC requirements.
Reports are recorded, not actioned, today.
- **Required before public chat/leaderboard.** No default waives it.

### C5. Secrets
Former fallback leaderboard secret is compromised: rotate anywhere it
was ever used. Production `ELAH_HMAC_SECRET` (≥32 chars) lives only in
the host environment, never in repo/chat.

## D. Release / store

### D1. Launch order
- **Recommended:** web/PWA first (provable today: install, offline
  shell, update prompt), Android after first CI APK/AAB build +
  real-device pass. iOS via PWA install for now (no iOS project).

### D2. Package id, store account, signing
`com.blossom.elahwarrior` is permanent once published. Who owns the
Play Console account and the signing keystore? (Keystore never goes
in repo/chat; CI needs a secrets decision.)
- **Recommended:** delight owns both; Kit prepares unsigned artifacts
  and checklists only.

### D3. Privacy / data-safety declarations
Today: progress local-only, online disabled. Enabling online changes
every answer. Policy URL + support contact needed for store listing.

### D4. Store assets
Real gameplay screenshots (Phase 10 captures are SwiftShader/Low —
candidates only, recapture on device/Medium-High), feature graphic,
launch icon (current generic diamond?), short/full description
(draft in docs/STORE-COPY-DRAFT.md), content rating questionnaire.

### D5. Push / deploy
Standing instruction: push everything at once when delight says so.
First push must compare remote history (Holaoluwakintan/Elah) and go
to a roadmap branch for review unless delight directs main; never
force-push main. CI (tests, bundles, browser smoke, APK/AAB) runs
first time on that push — expect first-run fixes.

## E. Performance / devices

### E1. Target phone class + FPS/load budgets
Provisional: low/mid Android common in Nigeria + iPhone Safari +
desktop Chrome; 30 FPS min combat on low target, 60 mid/high.
- **Recommended:** confirm the cheapest phone delight wants supported
  (name a model class), then beta measures against it. No FPS claim
  until then — all current numbers are SwiftShader software rendering.

### E2. Menu-before-hero loading
Hero GLB (1.71 MB) + code dominate first load. Showing menu before
hero finishes is a UX change.
- **Recommended:** decide after device first-load timings on mobile data.

## F. Naming / presentation

### F1. Title consistency
README "ELAH: Rise of the Shepherd" vs "ELAH WARRIOR" everywhere else;
Android app name "Elah Warrior"; background colours differ slightly
between Capacitor/manifest.
- **Recommended:** ELAH WARRIOR everywhere; subtitle only in store copy.

## Launch gate (all must be true to claim 10/10)

- [ ] Human beta: campaign finished by target players, no P0/P1 open
- [ ] A1–A5 decided and implemented/trimmed honestly
- [ ] B1–B3 decided; provenance complete if preview ships
- [ ] Online either hidden (v1) or C1–C5 complete with staging proof
- [ ] D1–D5 complete: signed/versioned artifacts, store listing truthful
- [ ] E1 device budgets pass with recorded evidence
- [ ] CI green on pushed branch; update-from-previous-version tested
- [ ] Delight has played the release candidate and approved story,
      feel and presentation
