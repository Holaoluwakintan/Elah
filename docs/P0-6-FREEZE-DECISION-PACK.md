# P0-6 — Freeze / version / link decision pack

Prepared 2026-12-24 for delight's decision. **Nothing here is decided,
deployed, merged, signed, submitted or sent.** P0-1…P0-5 are closed in
code (`docs/BETA-READINESS.md`); P0-6 is the only open P0 and is the
entry gate for async/unsupervised (WhatsApp-link) beta. A moderated
beta (facilitator present) may start with P0s open.

## Current facts (HEAD `8c52b87` + this round)

| Surface | Value | Where |
|---|---|---|
| In-game identity (menu, Settings, diagnostics, boot error) | `ELAH WARRIOR v2.0.0-beta.1` | `js/game.js` `BUILD_VERSION`, `index.html` |
| `package.json` | `2.0.0` | `package.json` |
| Android | `versionName "2.0.0"`, `versionCode 1`, `com.blossom.elahwarrior` | `android/app/build.gradle` |
| Changelog | `## 2.0.0 — unreleased`, no beta/RC entry | `CHANGELOG.md` |
| SW cache | `elah-<content-hash>-2.0.0`, hash stamped at bundle build | `sw.js`, `scripts/sw_cache.js` |
| Beta link | **None exists.** Invite copy has `[BETA_LINK]` placeholders; nothing sent/deployed | `docs/BETA-INVITE-RECRUITMENT.md` |
| Preview zip | `elah-local-preview-YYYYMMDD.zip` (date-only name; sha256 distinguishes same-day rebuilds), QA-stripped, realism/dev/prototypes excluded; needs a local terminal server — moderated review, not a WhatsApp channel | `scripts/package_preview.sh`, `docs/PREVIEW-PACKAGE.md` |

`BUILD_VERSION` carries no git SHA: any further build that does not bump
it is indistinguishable from today's in a bug report. That is the main
cost of continuing to build without a version decision.

## What P0-6 requires (acceptance)

One RC, version bumped, changelog entry, link without `?bot`/`?online=1`,
update banner verified. Opening the beta link on a clean profile shows:
menu with version, no multiplayer/leaderboard buttons, Level 2+ locked,
realism labelled optional (currently excluded from public bundles).
Standing rules: one frozen build per wave; no silent mid-beta updates
(SW waits for player-accepted prompt); P0 hotfix only, with version
bump + changelog + re-issued link.

## Options

### Freeze point
1. **Freeze current HEAD as beta.1.** Fastest route to human evidence;
   label already matches beta docs and preview zip. Cost: package/
   Android/changelog `2.0.0` mismatch rides along (bites only if a Play
   build is cut from this RC).
2. **One version-unification commit, then freeze as beta.2.** All
   surfaces agree. Reusing "beta.1" for different bits would corrupt
   report triage, hence beta.2 + re-issued zip/doc quotes.
3. **Keep building, freeze later.** More polish, but human/device
   evidence — the actual launch gate — stays at zero and build drift
   under one label continues. If chosen, name the specific stopping
   point.

### Version scheme (see `docs/ANDROID-VERSION-PACKAGE-DECISION.md`)
- **A (doc recommendation):** `2.0.0-beta.N` on beta tracks, `2.0.0`
  production.
- **B:** `2.0.0` everywhere.
- **C:** restart at `1.0.0-beta.1`.

### Channel for wave 1
- **Moderated zip sessions:** no deploy/hosting decision; does not test
  mobile-data first load, PWA install, or update prompt.
- **Hosted frozen web/PWA link:** enables async WhatsApp beta + full
  device matrix; needs account/domain + public-vs-unlisted decision and
  clean-profile verification of the issued link. (Repo already has
  Vercel config + fail-closed `dist-web` serving; deploying is delight's
  call, not done here.)
- **Play internal/closed track:** most realistic Android path, but pulls
  in signing custody, package-id confirmation, versionCode discipline
  and the GitHub token Actions-permission blocker — bigger than P0-6.

## Risks
- **Freezing** locks known limits for the wave: bot-only balance, no
  real-device FPS/heat, Yorùbá draft, stylised visuals; a tester-found
  P0 forces a hotfix wave. In exchange every report maps to one build.
- **Continuing** risks silent drift, unmappable informal feedback, and
  indefinite deferral of human evidence no code work substitutes for.

## Decision questions for delight
1. Freeze now, freeze after version unification, or keep building —
   and if building, until what specific point?
2. Version scheme A / B / C? Is this RC `beta.1` or `beta.2`?
3. Wave-1 channel: moderated zip, hosted link, or Play closed track?
   If hosted: which account/domain, public or unlisted?
4. Wave shape: moderated first or straight to async? Tester count,
   dates, session-length ask?
5. Invite placeholders: feedback WhatsApp number/group, age floor,
   safeguarding lead (youth groups), data/airtime support, credit name.
6. Confirm hotfix policy: P0-only mid-wave, each with version bump +
   changelog + re-issued link; everything else waits?
7. Scope: all 36 chapters as exit target (or agreed chapter target),
   realism excluded from beta link, online/leaderboard hidden?
8. Where is the frozen SHA recorded/pushed (roadmap branch per standing
   history-reconciliation caution — not merged to remote `main` without
   that separate decision)?

## On approval, the mechanical steps (not done here)
Version bump commit → changelog entry → build bundles → clean-profile
verification of the issued link/zip (version visible, strict locking,
online hidden, update banner) → fill invite placeholders → issue link.
