# ELAH WARRIOR — Google Play listing, final draft

Date: 2026-12-23 · Base: `8d16885` · Status: **final draft for
delight's approval — nothing submitted, published or uploaded.**
Supersedes the copy in `docs/STORE-LAUNCH-PREP.md` §1 (kept for
history) and `docs/STORE-COPY-DRAFT.md`. Package/version decisions:
`docs/ANDROID-VERSION-PACKAGE-DECISION.md`. Every claim below must be
re-verified against the exact uploaded build before submission.

## Truth rules applied (do not edit copy past these)

- **36 chapters, strict order** — finish one to open the next; no
  preview entry for locked chapters. Books I–III as listed.
- **Single-player.** Online/multiplayer/leaderboard/co-op are built
  but hidden and disabled; they are **not advertised** anywhere in
  this listing, screenshots or feature graphic.
- **Realism preview is dev/optional-web only and is not advertised**
  in the Play listing at all (it is excluded from the Android
  bundle). No realism, photoreal or graphics-fidelity claims.
- **Offline, honestly:** after install/download, the campaign and
  endless modes play offline; first download and updates need
  internet. No "fully offline forever" wording.
- **Reverent portrayal:** Jesus is not a playable combat character;
  there is no hack-and-slash Jesus. Stephen is non-combat witness;
  Ezekiel, the seven lampstands and the New Jerusalem are symbolic
  trials. Copy must not promise conventional combat there.
- **Yorùbá** is a draft toggle for key menus/objectives pending
  delight's review — not claimed as a full localisation.
- No ads, no in-app purchases, no account, no FPS/device/player-count/
  rating/award claims. Stylised 3D; screenshots must be real captures
  from the shipped build on a real device.

## Listing fields (character counts verified 2026-12-23)

### App title (Play limit 30 characters)

```text
ELAH WARRIOR: Bible Saga
```

24 / 30 characters. Fallback if delight prefers the bare name:
`ELAH WARRIOR` (12 / 30), with "A Bible Combat Saga" carried only in
the description. Delight picks; package id is unaffected either way.

### Short description (Play limit 80 characters)

```text
36-chapter 3D Bible saga — David to the New Jerusalem, plus Daily Trial.
```

72 / 80 characters. Alternative (endless-forward), 71 / 80:
`36 Bible chapters in 3D, plus Mighty Men: Last Stand and a Daily Trial.`

### Full description (Play limit 4,000 characters)

```text
ELAH WARRIOR — A Bible Combat Saga

Step into the battles and trials of Scripture in 3D. Thirty-six chapters, unlocked in order — finish one to open the next — carry you across three books:

Book I — David against Goliath in the valley of Elah · Benaiah and the lion in the pit · David's mighty men at the well of Bethlehem · Gideon's night raid · Deborah and Barak at the Kishon · Samson at Lehi and the house of Dagon · Joshua at Jericho · Abram rescues Lot · Elijah on Mount Carmel · Daniel in the lions' den · Hezekiah and the Assyrian siege · Jonah in the deep.

Book II — Moses at the Nile and the burning bush · the Red Sea · Sinai storm · Jordan flood · Ai ambush · Gibeon, where the sun stood still · Caleb: "Give me this mountain" · Jonathan at Michmash · Adullam Defence · Keilah · Ziklag recovery · Jehoshaphat's valley of praise.

Book III — Elisha at Dothan · Esther: for such a time as this · Nehemiah builds and watches · the fiery furnace · Ezekiel and the dry bones · Jonah to Nineveh · Peter in prison · Paul shipwrecked · Paul at Ephesus · Stephen's witness · the seven lampstands · the New Jerusalem.

Every chapter opens with its scripture (King James Version) and a story card, then plays out in real time: sling, sword, bow and Spirit abilities, parry, posture-break and execution, covenant and relic choices, spoils and upgrades, named elites and bosses. Some chapters are trials, not battles — Stephen endures without weapons, and Ezekiel, the seven churches and the New Jerusalem are symbolic. New Testament chapters honour witness and endurance; Jesus is not a playable fighter.

Mighty Men: Last Stand — endless waves with the Mighty Men: a blessing choice after every wave, champions every fifth wave, and the choice to extract with honour or stand longer. Six endless variants: Last Stand, Adullam Defence, Valley of Elah Waves, Lions' Den Endurance (no weapons — dodge, parry, endure), Jericho Breach and Dagon's House. The Daily Trial rotates the variant by date with the same daily seed for everyone. Personal bests, mastery stars, season objectives with cosmetic titles, a weekly boss, record cards and friend-challenge codes you can share — all kept on your device.

Built for phones first: touch joystick and buttons (standard, left-handed and large layouts), keyboard/mouse and gamepad support, graphics tiers for weaker phones, reduced-motion and subtitle settings, and progress saved on your device with export/import backup. After download, the campaign and endless modes play offline.

A Blossom game. No account needed, no ads, no in-app purchases. Single-player; your progress never leaves your device unless you export or share it yourself.
```

2,685 / 4,000 characters (count includes line breaks inside the
block, excludes the code fences; verified by script 2026-12-23).

### What's new (Play limit 500 characters; first release)

```text
First release: 36 chapters across three books, Mighty Men: Last Stand with six endless variants and a Daily Trial, blessings, mastery, season objectives, shareable record cards and challenge codes. Progress saves on your device; no account needed.
```

247 / 500 characters.

## Store settings draft (delight confirms each)

| Field | Draft | Note |
|---|---|---|
| Category | Games → Action (or Role Playing) | Delight picks; action matches moment-to-moment play |
| Tags/keywords | bible game, david and goliath, old testament, christian game, 3d action, samson, joshua, daniel, moses, scripture, kjv, endless waves | Only where Play tag rules permit; no competitor names |
| Price | Free | No IAP in build; any future monetisation rewrites this + data safety first |
| Contains ads | No | Verify no ads SDK in uploaded bundle |
| In-app purchases | None | Season titles are cosmetic and earned |
| Account required | No | No sign-in anywhere in single-player build |
| Support email | `[delight fills — monitored inbox]` | Required for listing |
| Privacy policy URL | `[delight fills — stable public URL]` | Text draft in `STORE-LAUNCH-PREP.md` §2; host named must match reality |
| Developer name | `[Blossom / legal name delight confirms]` | Must match package decision pack |

## Data safety & permissions (summary; full draft in STORE-LAUNCH-PREP §2)

- Data collected: **none** — no account, analytics, ads or crash SDKs;
  progress/settings/local gameplay record stay on-device and are never
  sent automatically. Player-initiated shares (record card, challenge
  code, save export) happen only when the player taps share/copy.
- Data shared: **none** by the developer. Challenge/group codes
  contain the name the player typed — policy warns against personal
  information in shared names.
- Permissions: `INTERNET` (download/updates, credits links) and
  `VIBRATE` (toggleable haptics) only.
- Deletion: in-game reset, clear app data, or uninstall; no server
  copy exists to delete or recover.
- Re-verify against the final AAB (SDK/endpoint grep, manifest
  permissions, online gates default-off) at submission time. If
  online ever launches, this section and the privacy policy are
  rewritten **before** that release.

## Content rating questionnaire notes

Answer for the submitted build: stylised fantasy/Bible combat against
human and lionlike opponents; no blood or gore; religious (Christian)
themes and KJV scripture text; no gambling, loot boxes or paid
randomness; no user-to-user communication (online hidden/disabled);
player-shared challenge codes/names only if the questionnaire asks
about user-generated content; credits links open external sites.
Do not enrol in any child-directed/Families programme unless delight
deliberately decides to and meets its requirements.

## Graphic assets checklist (candidates exist; delight approves finals)

- [ ] Icon 512×512 PNG rendered from delight's chosen candidate
      (`docs/store-assets/icon-variant-a.svg` "Valley dawn" or
      `icon-variant-b.svg` "Shield & lampstand"), legible at 48 px,
      consistent with in-game/PWA icons or replacing them everywhere.
- [ ] Feature graphic 1024×500 from `docs/store-assets/feature-graphic.svg`
      — title + "36 chapters · Mighty Men: Last Stand · Daily Trial";
      no online/multiplayer/realism claim, no fake gameplay.
- [ ] Phone screenshots: real captures from the shipped build on a
      real device (current SwiftShader/Low captures are candidates
      only). Suggested set, in order: (1) David vs Goliath valley
      combat; (2) chapter select showing strict locking across books;
      (3) story card with KJV scripture; (4) Mighty Men: Last Stand
      blessing choice; (5) Daily Trial / record card; (6) a Book III
      symbolic chapter (lampstands or New Jerusalem); (7) settings
      showing subtitles/reduced-motion/layout options. Captions, if
      added, repeat only claims already in the description.
- [ ] No screenshot shows multiplayer/leaderboard UI, realism preview,
      QA flags, debug HUD, or a locked chapter being played.

## Pre-submission verification

- [ ] "36 chapters" + book lists match `LEVEL_ORDER`; six endless
      variants + Daily Trial match `ENDLESS_VARIANTS`/`dailyVariant`;
      Daily Trial wording promises same seed/plan, not deterministic
      replay.
- [ ] Stephen non-combat + symbolic chapters described honestly;
      no Jesus-as-fighter imagery or copy anywhere in the listing.
- [ ] No multiplayer/leaderboard/co-op/realism mention in text,
      screenshots, feature graphic or icon.
- [ ] Offline wording matches shipped behaviour; Yorùbá not claimed
      as full localisation.
- [ ] Title/short/full/what's-new pasted exactly as counted above
      (re-count after any edit; placeholders replaced).
- [ ] Package id + versionCode/versionName per delight's sign-off in
      `docs/ANDROID-VERSION-PACKAGE-DECISION.md`; signed bundle under
      delight's custody; device evidence recorded.
- [ ] Privacy URL live, support email monitored, data-safety answers
      match the uploaded bundle.
- [ ] Delight has played the release candidate and approved copy,
      icon, screenshots and launch order. This draft authorises none
      of those steps by itself.
