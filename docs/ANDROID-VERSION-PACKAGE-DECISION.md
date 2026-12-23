# ELAH — Android package & version decision pack

Date: 2026-12-23 · Base: `8d16885` · Status: **decision pack only —
nothing changed, signed, uploaded or submitted.** Evidence:
`docs/ANDROID-CI-READINESS.md` (13 pass, 4 warnings, 1 blocker),
`docs/STORE-LAUNCH-PREP.md`, `docs/DECISION-PACK.md` D2.

**Rule: no package id, versionCode or versionName change without
delight's explicit sign-off on this pack.** This file recommends;
delight decides; only then does any file change.

## 1. Current state (verified in repo at `8d16885`)

| Item | Current value | Where |
|---|---|---|
| Package id (`applicationId`) | `com.blossom.elahwarrior` | `android/app/build.gradle` |
| Namespace | `com.blossom.elahwarrior` (matches applicationId) | `android/app/build.gradle` |
| versionCode | `1` | `android/app/build.gradle` |
| versionName | `2.0.0` — matches `package.json` version `2.0.0` (checked by CI audit) | `android/app/build.gradle`, `package.json` |
| In-game build identity | `ELAH WARRIOR v2.0.0-beta.1` (menu footer + Settings) | `index.html`, `js/game.js` `BUILD_VERSION` |
| SDK levels | minSdk 24, compile/target SDK 36 | per `ANDROID-CI-READINESS.md` |
| Permissions | `INTERNET`, `VIBRATE` only | per `ANDROID-CI-READINESS.md` |
| Signing | None in repo; CI can produce debug APK + **unsigned** AAB only | per `ANDROID-CI-READINESS.md` |
| CI dispatch | Blocked: stored GitHub token lacks **Actions: Read and write** | per `ANDROID-CI-READINESS.md` |

Two mismatches to resolve by decision, not by drift:

1. **versionName `2.0.0` vs in-game `2.0.0-beta.1`.** A tester
   quoting the menu and a Play listing quoting the bundle would name
   different versions for the same build. Pick one scheme (§3).
2. **versionCode `1` is fine only until the first Play upload.**
   Every subsequent upload to any track (internal, closed, open,
   production) needs a strictly higher versionCode, even for a
   one-line fix or a re-upload of identical content.

## 2. Package id decision

The package id is **permanent once published on Play**: it cannot be
changed for that listing, ever. Changing it later means a brand-new
listing (new reviews, new installs, old listing stranded). It is also
the identity Android uses for updates — a different package id
installs as a different app and does not inherit the old app's data.

### Option A — Keep `com.blossom.elahwarrior` (recommended)

- Consistent with the Blossom brand and the in-game identity; already
  wired through Gradle namespace, manifest authorities and Capacitor
  config, so zero churn and zero new inconsistency risk.
- Reads clearly in store URLs, support mail and crash reports.
- Preconditions delight confirms: Blossom is the publishing brand
  name for this game long-term, and delight controls the Play Console
  account that will own it (see §4).

### Option B — Change before first publication (only window)

- Legitimate reasons: publishing under a different legal/brand name,
  a trademark concern, or aligning with a future Blossom package
  family scheme delight prefers.
- Cost if done **now** (pre-publication): small — Gradle
  namespace/applicationId, Capacitor config, manifest authorities,
  docs, and any test installs become a separate app (testers
  reinstall; local saves do not carry across package ids).
- Cost if done **after** publication: effectively a relaunch. Treat
  Option B as now-or-never.
- If chosen, delight supplies the exact new id in writing
  (reverse-domain style, lowercase, no hyphens); Kit does not invent
  one. Check it is not already taken on Play before committing.

### Decision needed from delight

- [ ] **A: keep `com.blossom.elahwarrior`** — or — **B: change to
      `[exact id delight supplies]` before any upload.**
- [ ] Publishing brand/legal name that will appear on Play:
      `[delight fills]`
- [ ] Play Console account owner (person/entity + account email held
      by delight; never shared in chat/repo): `[delight confirms]`

## 3. Version scheme decision

Play rules that shape the choice: versionCode is an integer that must
increase on every upload; versionName is free-form text shown to
users. Android/Play do not parse semver — any scheme works if it is
monotonic and humans can map a bug report to a build.

### versionCode options

| Scheme | Example sequence | Pros | Cons |
|---|---|---|---|
| **1. Simple increment (recommended)** | 1, 2, 3, 4… | Impossible to mis-order; obvious in Play Console; no date/ABI encoding to get wrong | Tells you nothing by itself — pair with versionName + a release log |
| 2. Semver-encoded | 2.0.0 → 20000, 2.0.1 → 20001, 2.1.0 → 20100 | versionCode alone hints at release | Beta/hotfix uploads burn codes awkwardly; a 2.0.0 closed test then 2.0.0 production still needs a bump the encoding hides; easy to paint into a corner |
| 3. Date-based | 20261223, 2026122401… | Sortable, self-dating | Ugly, grows fast, same-day uploads need suffix discipline |

Recommendation: **simple increment**, starting at `1` for the first
upload whatever track it lands on, +1 per upload, recorded in a
release log (versionCode ↔ versionName ↔ git SHA ↔ track ↔ date).
Never reuse, never decrease, never upload a build whose code was
already used on any track.

### versionName options (resolve the beta.1 mismatch)

| Option | Beta/closed track | Production | Notes |
|---|---|---|---|
| **A (recommended)** | `2.0.0-beta.1`, `2.0.0-beta.2`… | `2.0.0` | Matches the in-game `BUILD_VERSION` testers already quote; production name stays clean. Requires `package.json`/Gradle sync check to tolerate the beta suffix on beta builds, or a deliberate bump commit per track. |
| B | `2.0.0` everywhere | `2.0.0` | Simplest sync, but beta and production builds are indistinguishable by name; bug reports must quote versionCode/SHA instead. |
| C | Restart at `1.0.0-beta.1` | `1.0.0` | Honest "first public release" numbering, but contradicts the shipped `2.0.0` identity and all beta copy; only if delight wants a public reset. |

Whichever option: the in-game footer, Settings build line,
diagnostics report, `package.json`, Gradle versionName and the Play
listing must all name the same build. A mismatch discovered by a
tester is a triage S1 (`docs/BETA-FEEDBACK-TRIAGE.md`).

### Worked example under the recommendation (illustrative, not approved)

| Upload | Track | versionCode | versionName | In-game |
|---|---|---|---|---|
| 1st | Internal/closed beta | 1 | 2.0.0-beta.1 | v2.0.0-beta.1 |
| Hotfix | Closed beta | 2 | 2.0.0-beta.2 | v2.0.0-beta.2 |
| Launch | Production | 3 | 2.0.0 | v2.0.0 |
| First patch | Production | 4 | 2.0.1 | v2.0.1 |

Note the launch row: identical content to the last beta still needs a
new versionCode (and, under Option A, the name change is a real
rebuild). Plan the beta→production bump; do not discover it at upload.

## 4. Signing & account custody (decisions, not actions)

- **Play App Signing / upload key:** delight owns the Play Console
  account and the keystore. The keystore and its passwords never go
  in the repo, chat, or CI logs. If CI signing is ever wanted, that
  is a separate secrets decision by delight (encrypted CI secrets,
  least-privilege token) — not assumed by this pack.
- **Until then:** CI produces debug APK + unsigned AAB only; a signed
  release bundle is produced under delight's custody. Nothing in this
  pack authorises signing or submission.
- **Token blocker:** dispatching the Android workflow needs
  **Actions: Read and write** on the stored GitHub token, or delight
  dispatches manually. Adding permissions is delight's call.
- **Device evidence gap:** no target-device install/FPS/update proof
  exists yet. A green CI build is not phone evidence; the beta device
  matrix (`docs/BETA-READINESS.md`) is.

## 5. Sign-off checklist (delight)

- [ ] Package id: keep `com.blossom.elahwarrior` / change to
      `[exact id]` (before first upload only)
- [ ] Publishing brand/legal name + Play Console owner confirmed
- [ ] versionCode scheme: simple increment from 1 (or named alternative)
- [ ] versionName option A / B / C; in-game identity aligned to match
- [ ] First upload track (internal vs closed) and who the testers are
- [ ] Signing custody: delight-held keystore; CI signing yes/no
- [ ] GitHub token Actions permission: add / dispatch manually / defer

Until every box is decided: **no change** to `android/app/build.gradle`,
`package.json`, Capacitor config or build identity, and no upload.
