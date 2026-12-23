# ELAH WARRIOR — beta feedback triage handbook

Date: 2026-12-23 · Base: `8d16885` · Status: **process draft — no
tracker created, nothing sent.** Companions:
`docs/BETA-INVITE-RECRUITMENT.md` (who testers are, consent),
`docs/BETA-READINESS.md` (exact report fields, session script, device
matrix), `docs/BETA-PLAYTEST.md` (per-chapter observations).

Principle: a tester who reports a bug has done the team a favour.
Every report gets an ID, an acknowledgement, a severity, and a closing
reply — including duplicates and "won't fix". Silence is the only
unacceptable outcome.

## 1. Intake

Channels (delight confirms which are live per wave):

- **Primary:** WhatsApp `[FEEDBACK_WHATSAPP]` — tester pastes the
  in-game report (Settings → Beta Feedback & Diagnostics → COPY
  REPORT) or attaches the downloaded `elah-beta-report.txt`, plus
  screenshot/video where possible.
- **Moderated sessions:** facilitator log sheet with the same fields.
- **Creator reports:** same channel; a video timestamp + pasted report
  beats a clip alone.

What the current build's report already contains (v2.0.0-beta.1):
build version, chapter/world, phase/stage, chapters done /36, FPS,
quality tier, DPR, draw calls/tris, CPU ms, frame median/p95/long/
worst ms, load ms, touch/cores/memory/screen, settings snapshot
(difficulty, camera sensitivity, subtitles, language, reduced motion,
touch layout, remap), last captured errors, recent log event types,
and the tester's free-text feedback. It is generated on-device and
sent only when the tester pastes it — triage must never ask a tester
to install trackers or share passwords, codes, or their whole save
unless a save/progress bug genuinely needs the exported save file
(and then explain why, and delete it after diagnosis).

Intake steps, in order:

1. **Acknowledge** with the report ID (§2) — template §8a.
2. **Redact** names/phone numbers/personal details before copying the
   report into any shared tracker; keep the original only in the
   feedback inbox.
3. **Classify**: category + severity (§3) + labels (§5).
4. **Dedupe** (§6): link duplicates to the canonical report; still
   reply to every reporter.
5. **Repro or request info** (§4, §7): one specific ask, not a
   questionnaire.
6. **Decide**: fix now / fix before launch / backlog / won't fix —
   delight owns balance, story-meaning and scope calls.
7. **Verify & close**: retest on the fixed build (ideally the
   reporter's device class), then closing reply (§8d–§8f).

## 2. Report IDs & log

ID format: `ELAH-B<wave>-<nnn>` (e.g. `ELAH-B1-014`), assigned at
acknowledgement, quoted in every reply and fix note. Keep one log
(spreadsheet or issue tracker — delight picks) with one row per
report:

```text
ID | date/time (WAT) | wave | build | reporter (alias) | device class
category | severity | chapter/mode | one-line summary | duplicate-of
status | owner | decision | fixed-in build | verified by/device
```

Statuses: `new → triaged → needs-info / reproducing → accepted →
fixing → fixed-awaiting-verify → closed` (+ `duplicate`, `deferred`,
`wontfix`, each with a reason). No report sits in `new` past its SLA.

## 3. Severity (maps to the P0/P1/P2 rules in BETA-PLAYTEST)

| Severity | Definition | Examples | SLA (WAT) |
|---|---|---|---|
| **S0 / P0 — stop the line** | Crash, freeze, softlock with no recovery; save loss/rollback; locked chapter startable without QA flags; multiplayer/leaderboard visible in a beta build; security/privacy leak; store-policy risk | "Game froze on boss, had to kill app, progress gone" | Acknowledge ≤2 working hours; triage same day; **pause new invites** until delight decides hotfix vs wave stop |
| **S1 / P1 — fix before launch/widening** | Level wall for most players; broken advertised system; unreadable controls/story; repeated performance slideshow on a target device class; accessibility blocker | "Can't read prompts on my phone"; "Chapter boss impossible on touch" (≥2 testers) | Acknowledge ≤1 working day; triage ≤2 working days; fix decision before next wave |
| **S2 / P2 — backlog polish** | Minor confusion, cosmetic/reuse art or music, small text/contrast nits, one-off glitch with recovery | "Card art looks like an earlier chapter" | Acknowledge ≤2 working days; batch-review at wave close |
| **S3 — suggestion / praise** | Feature idea, story/balance opinion without a defect, positive moment | "Add a photo mode"; "The Jericho moment gave me chills" | Acknowledge ≤2 working days; log themes for delight; praise is data too — record the moment |

Rules: severity is about player impact, not reporter tone or follower
count. A creator's S2 is still S2; a quiet tester's S0 stops the
line. Balance/story severity needs evidence (§7) before it becomes
S1. Any report that a tester saw online features, a locked-chapter
bypass, or data leaving the device unexpectedly is S0 until disproven.

## 4. Repro template (what "good" looks like; ask only for what's missing)

```text
ELAH BETA REPORT — ELAH-B<wave>-<nnn> (team adds ID)
Build:            [from pasted report, e.g. 2.0.0-beta.1]
Where:            [chapter/mode + stage/wave/boss; menu/pause/cinema]
What happened:    [1–3 sentences, tester's words]
Steps to repeat:  [numbered; "happened once, can't repeat" is valid]
Expected:         [what should have happened]
Frequency:        [every time | sometimes x/y | once]
Screenshot/video: [attached Y/N]
Device:           [exact model, RAM class if known, OS version]
Browser/shell:    [Chrome tab / installed PWA / Safari / desktop]
Network:          [Wi-Fi | 4G | 3G/throttled | offline; data-saver?]
Input:            [touch standard/large/southpaw | keyboard+mouse |
                   gamepad model]
Pasted diagnostics: [full COPY REPORT text]
Save attached:    [Y/N — required for save/progress/softlock reports]
Contact:          [optional, for follow-up only]
```

The pasted diagnostics already carry version, FPS/frame times,
quality, DPR, settings, errors and recent events — never ask a tester
to retype those. Missing-field asks, in priority order: where →
steps → device → screenshot/video → save file (save bugs only).

## 5. Labels / tags

Apply one from each group where relevant (GitHub labels, spreadsheet
columns, or tracker tags — same vocabulary either way):

- **Category:** `cat:crash-freeze` `cat:softlock` `cat:save-progress`
  `cat:controls` `cat:performance` `cat:visual` `cat:audio`
  `cat:story-text` `cat:balance` `cat:accessibility` `cat:install-pwa`
  `cat:guardrail` (locking/online/privacy breach) `cat:suggestion`
  `cat:praise`
- **Severity:** `sev:S0` `sev:S1` `sev:S2` `sev:S3`
- **Area:** `area:campaign` `area:endless` `area:daily-trial`
  `area:menu-settings` `area:save` `area:diagnostics`
  `chapter:<n>` where a chapter is implicated
- **Device class:** `dev:android-low` `dev:android-mid`
  `dev:android-high` `dev:iphone` `dev:desktop` `dev:tablet`
- **State:** `needs-info` `needs-device` (can't repro without that
  hardware) `duplicate` `regression` `balance-evidence`
  `delight-decision` (story meaning/scope — do not close without
  delight)

## 6. Dedupe & theme counting

- Same root cause = duplicate, even if symptoms differ by device;
  link `duplicate-of` the canonical ID and add the new device/build
  evidence to it. Reply to the duplicate reporter with the canonical
  ID and current status (§8e) — never "already reported" alone.
- Count **testers affected**, not messages: one tester reporting five
  times is one data point; five testers once each is a pattern.
  S1 balance/UX promotion normally needs ≥2 independent testers or
  one moderated-session observation.
- Wave-close theme table: top categories, chapters where players
  stopped, boss verdicts (too easy / fair / wall + why), shareable
  moments, device classes with performance trouble.

## 7. Device matrix & special-case handling

Coverage target per wave is the 10-row matrix in
`docs/BETA-READINESS.md` (low-end Android ×2 shells, mid, high +
gamepad, iPhone recent + older/small, desktop keyboard, desktop
gamepad, tablet if available, throttled network). Triage records the
exact model/OS/browser/network for every report; a fix is not
"verified" until retested on the reporter's device class or the
closest matrix row.

- **Performance reports:** judge from pasted frame median/p95/worst,
  quality tier, DPR and device class — not vibes. Low-end target:
  combat FPS median ≥30 in snapshots, no thermal shutdown in 15 min
  (exit gate). "Slideshow" without diagnostics → needs-info with the
  COPY REPORT ask, kindly.
- **Balance reports:** record attempts/deaths/time, difficulty
  setting, upgrades/spoils state. Change one variable at a time,
  retest fresh; never tune from a single angry message or a single
  creator clip.
- **Story/scripture reports:** log verbatim, tag `delight-decision`.
  Testers judge faithfulness; delight decides meaning. Do not
  "fix" theology in triage.
- **Accessibility reports:** treat unreadable/unreachable controls as
  S1 minimum; note input method, layout, subtitle/reduced-motion
  settings from the diagnostics snapshot.
- **Save/progress reports:** S0 until scoped. Ask for the exported
  save file + exact sequence (update? import? reset? browser data
  cleared?); preserve the file untouched for diagnosis, delete after.
- **Guardrail reports** (online visible, locked chapter playable,
  unexpected data sending): S0, pause invites, verify the exact
  link/build the tester used before anything else.
- **Abuse/impersonation reports** (fake "ELAH team" asking for money
  or codes): warn the beta group same day; delight decides on public
  warning. The real team never asks for passwords/codes/payment.

## 8. Reply templates (WhatsApp-ready; fill brackets, keep the ID)

### 8a. Acknowledgement

> Thank you — received and logged as **ELAH-B[wave]-[nnn]**. [One line
> restating the issue so they know we understood.] We'll update you
> here when it's triaged. Your save backup: Settings → Save Backup →
> EXPORT, if you haven't yet. 🙏

### 8b. Needs-info (one specific ask)

> ELAH-B[wave]-[nnn]: to reproduce this we need [the pasted report
> from Settings → Beta Feedback & Diagnostics → COPY REPORT / a
> screenshot of the frozen screen / your exact phone model]. No rush,
> and "it only happened once" is a fine answer too.

### 8c. S0 holding reply

> ELAH-B[wave]-[nnn]: this one is serious, thank you for catching it.
> Please don't delete the game or clear its data yet — [export your
> save backup if you can]. We've paused new invites while we check
> it, and we'll tell you the outcome either way.

### 8d. Fixed

> ELAH-B[wave]-[nnn] is fixed in build [version]. [One plain line:
> what was wrong.] When you update, please try [the exact steps] and
> tell us if it behaves now — your phone is the real test. Thank you
> for reporting it.

### 8e. Duplicate

> Thank you — this matches ELAH-B[wave]-[nnn], which [status: is being
> fixed / was fixed in build X]. We've added your phone [model] to
> that report; more devices reporting it genuinely helps us prioritise.

### 8f. Deferred / won't fix (honest, with reason)

> ELAH-B[wave]-[nnn]: we've decided [not to change this for launch /
> to revisit after launch] because [plain reason]. Your report stays
> on record and shaped that decision. If it gets worse or blocks you,
> tell us and we'll reopen it.

### 8g. Praise / suggestion

> Logged as ELAH-B[wave]-[nnn] — thank you. [For praise: "May we quote
> that anonymously?" For suggestions: "Delight reviews these at wave
> close; no promise, but it will be read."]

## 9. Wave close & exit checks

- [ ] Every report ID has a status, severity, owner and a closing or
      holding reply sent; zero reports stuck in `new` past SLA.
- [ ] ≥90% of reports arrived with build + device + where + steps
      (target from `BETA-READINESS.md`); if not, fix the ask, not the
      testers.
- [ ] S0/S1 list reviewed with delight; hotfix vs next-wave decision
      recorded; balance changes tied to attempts/deaths evidence.
- [ ] Device-matrix coverage recorded; unverified fixes listed with
      the hardware still needed.
- [ ] Theme summary + "what changed because of testers" note drafted
      for the thank-you message; credit opt-ins collected.
- [ ] Personal data tidy: screening chats/reports past retention
      deleted or archived access-limited per consent; exported save
      files from diagnosis deleted.
- [ ] Launch gate re-checked against `BETA-READINESS.md` /
      `BETA-PLAYTEST.md` exit criteria — triage alone never declares
      launch readiness.


## Tool

`npm run beta:triage -- report.txt [--wave N] [--start N] [--format md|csv|json] [--summary]`
parses in-game reports locally (no network/tracker), redacts contacts,
classifies category/severity, dedupes by fingerprint. IDs restart each
run: pass `--start` past the last issued ID for the wave.

Hardening 2026-12-23 (`scripts/beta_triage.js` + tests): redaction now
also strips labelled secrets (password/token/api-key), Bearer/JWT/long-hex
blobs, room/invite codes (invite credentials — never collect them, §1),
and URL query strings; phone redaction no longer eats ISO dates from
diagnostics. Negated defects ("no crash, love it") no longer page as S0;
flashing-health wording (seizure/migraine) escalates to
accessibility/S0. Fingerprints are Unicode-aware (Yorùbá feedback no
longer false-dupes) and blank reports key on errors+version. Markdown
output escapes HTML/backticks as well as pipes (CSV formula guard
already existed). Input is capped at 200k chars with bounded regexes
(a 500k paste previously backtracked the email pattern); CLI rejects
unknown/missing-value flags, unreadable files and empty input with a
clean usage error (exit 2), never a stack trace.
