# ELAH local preview package

This package is for delight's local review only. It is not a public deploy,
store submission, signing artifact, or online launch.

## Contents

- `elah-web/` — allowlisted web/PWA bundle built by `scripts/build_web.js`
  with `build-manifest.json` hashes.
- `README-FIRST.md` — this preview package note.
- `README-FIRST.txt` — plain-language run instructions.
- `BETA-TESTER-PACK.md` — what to test and report.
- `BETA-INVITE-RECRUITMENT.md` — tester invite and recruitment notes.
- `BETA-FEEDBACK-TRIAGE.md` — how beta reports are triaged.
- `PLAY-LISTING-FINAL-DRAFT.md` — draft store listing (not submitted).
- `ANDROID-VERSION-PACKAGE-DECISION.md` — Android version/package decision note.
- `SHA256SUMS.txt` — checksums for files in the zip.

## Run it

Do not open `index.html` directly from the zip/file manager; browsers block
module/service-worker behaviour from `file://` in ways that do not represent
the real game.

1. Unzip the package.
2. Open a terminal in the unzipped folder.
3. Run one local server command:
   - Python: `python3 -m http.server 8080 --directory elah-web`
   - Node: `npx serve elah-web -l 8080`
4. Open `http://localhost:8080/` in Chrome/Edge/Safari.
5. For phone testing on the same Wi-Fi, replace `localhost` with the
   computer's local IP address. Keep the terminal/server running.

## Guardrails in this preview

- Strict chapter locking; no PLAY PREVIEW bypass in normal play.
- Public multiplayer/leaderboard hidden and disabled by default.
- Realism is excluded from this public-safe preview pending asset
  provenance (dev-only in the repo); it is not the main campaign.
- No account is required; progress/analytics stay on the device unless the
  player copies/downloads a beta report themselves.
- Yorùbá strings remain a draft for delight's review.

## Report problems

Use Settings → Beta Feedback & Diagnostics → Copy/Download report, then send
that text with: phone model, browser, chapter/wave, what happened, and a
screenshot/video if possible. Nothing is sent automatically by the game.
