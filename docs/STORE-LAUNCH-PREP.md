# ELAH — store / launch preparation (prep only, nothing published)

Date: 2026-12-23. Base: local `30db845` (growth build). Status: **prep
only — no deploy, no signing, no store submission, no spending, no merge.**
Public online stays hidden/disabled; realism stays an optional web-only
preview. This file supersedes the 12-level copy in
`docs/STORE-COPY-DRAFT.md` (kept for history); every claim below must be
re-verified against the exact shipped build before any listing goes live.
Delight approves final copy, icon, screenshots, privacy text and launch
order.

Truth rules applied: 36 chapters in strict order (finish one to open the
next, no preview entry for locked chapters); single-player v1; **no
multiplayer / leaderboard / co-op advertised** (built but hidden behind
`ELAH_ONLINE=1` server + `?online=1` client, invite/dev only); realism
only as an explicitly labelled optional standalone web preview (excluded
from the Android bundle — never in Android copy); offline wording limited
to downloaded content; no FPS/device/photoreal claims (stylised 3D, shared
base rig/animation — not COD/photoreal humans); no fake screenshots;
Yorùbá is a draft key-menu/objective toggle pending delight's review, not
a full localisation claim; Stephen (ch. 34) is non-combat endurance and
Ezekiel / Seven Churches / New Jerusalem are symbolic trials — copy must
not promise conventional combat there.

---

## 1. Updated store copy (36 chapters + endless variants / Daily Trial)

### App name / subtitle options (delight picks; package id unchanged)

- Name: **ELAH WARRIOR** (consistent everywhere; README's "Rise of the
  Shepherd" is a subtitle only, per `docs/DECISION-PACK.md` F1)
- Subtitle option A: *A Bible Combat Saga*
- Subtitle option B: *36 Chapters of Scripture in 3D*

### Short description (≤80 characters — count before submitting)

> ELAH WARRIOR: 36-chapter 3D Bible saga. David to the New Jerusalem.

(67 characters. Alternative, endless-forward: "36 Bible chapters in 3D,
plus Mighty Men: Last Stand and a Daily Trial." — 71 characters.)

### Full description (draft)

**ELAH WARRIOR — A Bible Combat Saga**

Step into the battles and trials of Scripture in 3D. Thirty-six chapters,
unlocked in order — finish one to open the next — carry you across three
books:

**Book I** — David against Goliath in the valley of Elah · Benaiah and the
lion in the pit · David's mighty men at the well of Bethlehem · Gideon's
night raid · Deborah and Barak at the Kishon · Samson at Lehi and the
house of Dagon · Joshua at Jericho · Abram rescues Lot · Elijah on Mount
Carmel · Daniel in the lions' den · Hezekiah and the Assyrian siege ·
Jonah in the deep.

**Book II** — Moses at the Nile and the burning bush · the Red Sea ·
Sinai storm · Jordan flood · Ai ambush · Gibeon, where the sun stood
still · Caleb: "Give me this mountain" · Jonathan at Michmash · Adullam
Defence · Keilah · Ziklag recovery · Jehoshaphat's valley of praise.

**Book III** — Elisha at Dothan · Esther: for such a time as this ·
Nehemiah builds and watches · the fiery furnace · Ezekiel and the dry
bones · Jonah to Nineveh · Peter in prison · Paul shipwrecked · Paul at
Ephesus · Stephen's witness · the seven lampstands · the New Jerusalem.

Every chapter opens with its scripture (King James Version) and a story
card, then plays out in real time: sling, sword, bow and Spirit
abilities, parry, posture-break and execution, covenant and relic
choices, spoils and upgrades, named elites and bosses. Some chapters are
trials, not battles — Stephen endures without weapons; Ezekiel, the
seven churches and the New Jerusalem are symbolic. Chapters 13–36 each
have their own procedural biome, card art and music motif.

**Mighty Men: Last Stand** — endless waves with the Mighty Men: a
blessing choice after every wave, champions every fifth wave, and the
choice to extract with honour or stand longer. Six endless variants:
Last Stand, Adullam Defence, Valley of Elah Waves, Lions' Den Endurance
(no weapons — dodge, parry, endure), Jericho Breach and Dagon's House.
The **Daily Trial** rotates the variant by UTC date with the same daily
seed for everyone. Personal bests, mastery stars, season objectives with
cosmetic titles, weekly boss, record cards and friend-challenge codes
you can share — all kept on your device.

Built for phones first: touch joystick and buttons (standard,
left-handed and large layouts), keyboard/mouse and gamepad support,
graphics tiers for weaker phones, reduced-motion and subtitle settings,
and progress saved on your device with export/import backup. Install it
to your home screen; content you have downloaded keeps working offline.

A Blossom game. No account needed. Single-player; your progress never
leaves your device unless you export or share it yourself.

### Web-only extra line (never in Android copy)

> On the web, an optional standalone realism preview of David & Goliath
> is available from the menu. It is a preview, not a main mode; campaign
> progress does not carry over, and nothing heavy downloads until you
> choose a quality and press START PREVIEW.

### Keywords / tags (draft, store rules permitting)

bible game, david and goliath, old testament, christian game, 3d action,
samson, joshua, daniel, moses, scripture, kjv, endless waves

### What's-new template (first release)

> First release: 36 chapters across three books, Mighty Men: Last Stand
> with six endless variants and a Daily Trial, blessings, mastery,
> season objectives, shareable record cards and challenge codes.
> Progress saves on your device; no account needed.

### Claims checklist (re-verify against the shipped build)

- [ ] "36 chapters" + book lists match `LEVEL_ORDER` in
      `js/data/levels.js` (runs 1–36, strict locking, no PLAY PREVIEW)
- [ ] Six endless variants + Daily Trial rotation match
      `ENDLESS_VARIANTS` / `dailyVariant` in `js/core/growth.js`
- [ ] Daily Trial wording says same seed/plan, **not** deterministic
      replay (enemy micro-behaviour still uses runtime randomness)
- [ ] Stephen non-combat + symbolic chapters described honestly
- [ ] No multiplayer/leaderboard/co-op mention anywhere in listing,
      screenshots or feature graphic while online is hidden
- [ ] No realism mention in Android listing; web wording = optional
      standalone preview only; realism asset provenance complete before
      the preview ships publicly (launch blocker, DECISION-PACK B3)
- [ ] Yorùbá not claimed as full localisation (draft toggle only) until
      delight reviews the strings
- [ ] Offline wording matches service-worker behaviour (downloaded
      content / offline shell, not "fully offline forever")
- [ ] Screenshots/feature graphic are real captures from the shipped
      build on a real device (current captures are SwiftShader/Low QA —
      candidates only); icon chosen by delight (see §4)
- [ ] No FPS, device, "photoreal", player-count, rating or award claims
- [ ] Age-rating questionnaire answered for stylised combat (no blood/
      gore in finisher), religious themes, and user-shared challenge
      codes/names if the store asks about user-generated content
- [ ] Privacy policy URL live and matching §2; support contact set
- [ ] Version name/code bumped for the upload (package.json is source of
      truth; versionCode must increase on every store upload)

---

## 2. Privacy policy + data-safety draft (accurate for current build)

Scope of this draft: the **single-player build as it stands** — public
online hidden/disabled, no account, local save, local-only analytics.
If online ever launches, this text and every store declaration must be
rewritten first (guest sessions, display names, chat, leaderboard,
moderation, retention/deletion — DECISION-PACK C1–C5). This is a draft
for delight's approval, not legal advice; delight supplies the contact
address and hosts the final policy at a stable URL before submission.

### 2.1 What the game stores, and where (evidence)

All on the player's device, in browser/WebView `localStorage`:

| Key | Contents |
|---|---|
| `elah-save-v2` | Progress: unlocked/finished chapters, spoils, upgrades, feats, endless bests/records, mastery, season/group data, challenge data, and the local analytics events (below). A `-quarantine` / `-backup-before-import` copy may be kept locally for corruption/import safety. |
| `elah-save-v1` | Legacy save, read once for migration. |
| `elah-settings` | Graphics quality, music/sound, vibration, layout, subtitles, reduced motion, language toggle. |
| `elah-mute`, `elah-pwa-dismissed(-at)`, `elah-rt-q`, `elah-rt-auto` | Mute state, install-banner dismissal, realism-preview quality choice (web only). |
| `elah_mp_name`, `elah_mp_blocked`, `elah-player-name` | Only relevant to the hidden online/dev path and to names the player types for record cards/challenge codes; stored locally, not sent in the single-player build. |

- **Local analytics:** gameplay events (e.g. chapter clear, endless
  start/finish/extract, share/challenge actions) are recorded in the
  save, capped at the last 100 events, each a short type, timestamp and
  small numeric/string fields. They power the on-device funnel summary
  in the Season panel. **They are never sent automatically** — there is
  no analytics SDK, no telemetry endpoint, no ads SDK, no crash-reporting
  SDK in the build (verify again at submission: grep for SDKs/endpoints).
- **No account, no sign-in, no email/phone collection, no location,
  camera, microphone, contacts or files access.** Android permissions
  are only `INTERNET` (credits links today; online only if delight
  enables it later) and `VIBRATE` (haptics, toggleable). No wake-lock,
  location, camera or mic permission.
- **Network use in single-player:** downloading the game/assets and
  updates from the host (web/PWA), and external links the player taps
  (e.g. credits). The host/CDN may log standard request data (IP,
  user-agent) under its own policy — name the actual host in the final
  policy. The multiplayer/leaderboard server is off by default and
  fails closed; the shipped client does not connect to it.
- **Player-initiated sharing only:** record-card image, short clip
  (where the device supports recording), challenge code/link, group
  code and save export leave the device **only when the player taps
  share/copy/download** and chooses a destination. Challenge/group codes
  contain what the player put in them (mode, seed, score, wave, kills,
  time, and the warrior/group name they typed) — the policy should warn
  players not to put personal information in names/codes they share.
- **Deletion:** resetting progress in-game clears the save keys;
  uninstalling the app / clearing site data removes everything, because
  nothing is held server-side for single-player. Exported/shared copies
  are under the player's control.
- **Children:** no data is collected from anyone, including children;
  content rating still applies (stylised combat, religious themes).
  Do not claim a child-directed/Families programme unless delight
  deliberately enrols and meets its requirements.

### 2.2 Privacy policy draft (player-facing, fill brackets)

> **ELAH WARRIOR — Privacy Policy** (last updated: [date])
>
> ELAH WARRIOR is a single-player game by [Blossom / legal name].
> **We do not collect personal data.** The game has no account, no ads
> and no analytics or tracking SDKs.
>
> Your progress, settings, records and gameplay statistics are stored
> only on your device (in local storage). A small local record of
> gameplay events (for example, chapters finished and endless runs) is
> kept on your device to show your own statistics; it is never sent to
> us automatically.
>
> When you download or update the game, our hosting provider [name]
> processes standard technical request data (such as IP address and
> browser type) to deliver the files, under its own privacy policy.
> Links in the credits open external sites with their own policies.
>
> Anything you share — a record card, clip, challenge code, group code
> or exported save — is shared by you, to a destination you choose.
> Challenge and group codes include the name you typed, so please do
> not put personal information in names you share.
>
> To delete your data, reset progress in the game, clear the site/app
> data, or uninstall. Because we hold no copy, we cannot recover a lost
> save; use the in-game export to back it up.
>
> If a future version adds online features, this policy and the store
> data declarations will be updated before those features launch.
>
> Contact: [support email]. [Governing details delight chooses.]

### 2.3 Store data-safety / privacy-label draft answers

Answer for the **submitted build only**; re-check every SDK and
permission in the final AAB/IPA/web bundle before submitting.

- Data collected: **None** (no data leaves the device automatically).
- Data shared: **None** by the developer. (Player-initiated share-sheet
  exports are user action; disclose per the store's current guidance if
  it asks about user-generated/shared content.)
- Personal info / location / contacts / messages / photos / audio /
  files / app activity / diagnostics / identifiers: **not collected**.
  Local gameplay statistics stay on-device and are not transmitted —
  confirm the store's current definition of "collected" (transmission
  off device) at submission time and answer accordingly.
- Encryption in transit: not applicable to game data (none sent);
  downloads/links use HTTPS; Android cleartext is disabled.
- Data deletion: in-game reset + uninstall/clear data; no server copy.
- Account creation: none. Ads: none. In-app purchases: none (no paid
  randomness; season titles are cosmetic and earned). If any of these
  change, update the listing before release, not after.
- Permissions to declare/explain: `INTERNET`, `VIBRATE` only.
- Target audience / content rating: stylised fantasy/Bible combat, no
  blood or gore; religious themes; no gambling, no loot boxes, no
  unrestricted web access in-game (credits links only — verify).

### 2.4 Pre-submission privacy verification

- [ ] Grep shipped bundle for analytics/ads/crash SDKs and unexpected
      endpoints; confirm `js/features.js` online gates still default off
      and online UI hidden in the release build
- [ ] Confirm Android manifest permissions = INTERNET + VIBRATE only;
      `allowBackup=false`, cleartext/mixed-content/WebView-debug off
- [ ] Host named in policy matches actual web/Android delivery chain
- [ ] Policy URL stable, public, no login wall; support email monitored
- [ ] If realism preview ships on web: provenance/licence list complete
      (B3) and preview quality keys covered by the policy wording above

---

## 3. History reconciliation plan — unrelated `main` vs `roadmap/phase-0-10`

### Facts (verify fresh before acting; do not rely on this snapshot)

- The roadmap/growth history (Phases 0–10 + growth, head `30db845`
  locally) is **unrelated** to the existing remote `main` on GitHub
  (`Holaoluwakintan/Elah`): no common ancestor, so a normal merge would
  be an `--allow-unrelated-histories` merge of two full trees.
- `roadmap/phase-0-10` was pushed at `9e0c26d` with CI green; remote
  `main` was left unchanged. Growth commits after `9e0c26d` are local
  until delight approves pushing them (to the roadmap branch first).
- Live site (`elah-warrior.vercel.app`) and any deployment tied to
  remote `main` must be treated as **newer-or-different until proven
  otherwise** — never roll live back by pointing production at an
  unreconciled tree.
- This local checkout's branch is named `main` but carries the roadmap
  history; do not confuse local `main` with remote `main` in any command.

### Options

**Option A — Promote roadmap history to `main` by branch replacement
(recommended, non-destructive).** Keep remote `main` preserved forever
as an archive branch/tag, then fast-forward-style replace `main`'s
pointer with the roadmap head (a force-push of the ref, but only after
archiving, with delight's explicit approval). History stays clean and
linear; nothing is deleted; rollback = point `main` back at the archive.
Risks: force-push needs repo permission and breaks any clone/PR based on
old `main`; branch protection may block it; Vercel/hosting tied to
`main` would deploy the new tree on the next push — so deployment
settings must be checked/paused first, and the allowlisted `dist-web/`
build (never repo root) confirmed as the output.

**Option B — Unrelated-histories merge commit.** Merge roadmap into
remote `main` with `--allow-unrelated-histories`, resolving every file
conflict in favour of the roadmap tree. Preserves both ancestries in one
graph. Risks: huge conflict surface, easy to silently resurrect deleted
files (server/docs/tests into the published tree), messy blame/history,
and the merge tree still needs the same full verification as Option A.
Benefit is only genealogical; no content benefit if roadmap wins
everywhere.

**Option C — Keep both branches permanently; make roadmap the default
branch.** Rename/protect: set `roadmap/phase-0-10` (or a cleaned
successor, e.g. `release/elah-36`) as the GitHub default branch, archive
old `main` as `archive/pre-roadmap-main`, and leave the `main` ref
untouched. Zero force-push, zero merge. Risks: tooling/hosting that
hard-codes `main` (Vercel production branch, workflows, badges) must be
repointed deliberately; contributors may still push to the wrong branch
unless `main` is protected/read-only.

**Option D — New repository.** Publish roadmap history as a fresh repo
and archive the old one. Cleanest graph, worst continuity: loses
issues/stars/URLs, breaks existing links and any connected deployments,
and splits the project's public identity. Only if delight wants a
rebrand/relaunch anyway.

### Recommended non-destructive path (Option A, with C as fallback)

No step runs without delight's explicit go-ahead for that step; **no
merge is performed by this prep**.

1. **Freeze + snapshot.** Record exact SHAs: remote `main`, remote
   `roadmap/phase-0-10`, local head. Tag/archive remote `main` as
   `archive/pre-roadmap-main-2026-12-23` (branch + annotated tag) and
   push the archive before touching anything else. Verify the archive
   ref resolves to the old `main` SHA on GitHub.
2. **Diff the trees, not just the histories.** `git diff` old-main tree
   vs roadmap tree; list anything that exists only on old `main`
   (assets, workflows, deployment config, live-only content). Decide
   per item: carry over as a normal commit on the roadmap branch, or
   consciously drop. Check what production actually serves today and
   whether live is newer than either tree.
3. **Green the candidate.** Push growth commits to
   `roadmap/phase-0-10`; CI (tests, bundle builds + manifest check,
   browser smoke, debug APK / unsigned AAB) must pass on that exact
   SHA. Human playtest/balance and device pass remain separate gates.
4. **Decouple deployment before the ref move.** In Vercel/hosting:
   confirm production branch, build command
   (`node scripts/build_web.js`) and output (`dist-web`) — or pause
   auto-deploy — so replacing `main` cannot publish an unverified tree
   or the repo root. Same check for GitHub Pages workflow.
5. **Replace the ref (delight approves this exact action).** With
   branch protection temporarily adjusted by delight if needed,
   force-push roadmap head to `main` with `--force-with-lease` against
   the recorded old SHA (never bare `--force`). Immediately verify:
   `main` SHA, archive SHA unchanged, default branch = `main`, CI runs
   on the new `main`.
6. **Controlled first deploy.** Deploy from new `main` to a preview,
   verify as players will see it (menu, strict locking, 36 cards,
   endless variants, offline shell, online hidden, realism labelled
   optional), then promote to production only on delight's approval.
   Rollback plan: repoint production to the previous deployment;
   git rollback = restore `main` from the archive tag.
7. **Tidy without deleting.** Keep `roadmap/phase-0-10` until the first
   release is proven, then archive it as a tag. Keep
   `archive/pre-roadmap-main-*` permanently. Update README/docs links
   that mention branches. Never delete the old history.

Fallback: if force-push is blocked or delight prefers no ref rewrite,
use Option C (default-branch switch + protect old `main`) — same
snapshot/diff/CI/deploy-decoupling steps, no history surgery.

Explicitly not recommended: Option B merge (conflict/resurrection risk
for no content gain) and any direct push to remote `main` before steps
1–4. Also never commit signing keys, tokens or `.env` during
reconciliation; CI secrets are a separate delight-owned decision.

---

## 4. Store assets prepared here (original, procedural SVG)

In `docs/store-assets/` — original shapes/text only, no external assets,
no fonts embedded (generic serif/sans stacks), no scripture quotation
beyond short public-domain-style phrases already used as chapter
subtitles in-game. These are **candidates for delight to approve**, not
final store uploads: stores require raster exports (e.g. Play icon
512×512 PNG, feature graphic 1024×500 PNG/JPG) rendered from the chosen
SVG, plus real gameplay screenshots from the shipped build.

- `icon-variant-a.svg` — "Valley dawn": sun over the valley of Elah,
  sling-stone arc, five smooth stones. Warm gold on deep brown.
- `icon-variant-b.svg` — "Shield & lampstand": bronze shield with a
  seven-branch lampstand mark and chapter-star. Cooler, emblem-first.
- `feature-graphic.svg` — 1024×500: valley, walls, lampstands and the
  title lockup "ELAH WARRIOR — 36 chapters · Mighty Men: Last Stand ·
  Daily Trial". No online/multiplayer claim, no fake gameplay.

Before use: delight picks A or B (or neither), check legibility at
48 px, maskable safe-zone cropping (keep the mark inside the central
80%), colour contrast, and that the icon matches the in-game/PWA icon
set (`assets/icon-192.png`, `icon-512.png`, `icon.svg`) or replaces them
consistently everywhere. Export PNGs only after approval.

## 5. Launch gates still delight's (unchanged by this prep)

Human playthrough/balance + real-device FPS/load evidence; realism
keep/integrate/remove + asset provenance; hosting/accounts/privacy/
moderation before any public online; package id confirmation
(`com.blossom.elahwarrior` is permanent once published), Play Console
ownership and signing-keystore custody; support email + policy hosting;
screenshot capture on device; Yorùbá string review; history
reconciliation approval (§3); push/deploy/submit approvals, in that
order. Nothing in this file authorises any of those steps.
