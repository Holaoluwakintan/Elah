# Archived one-off patch scripts — do not run

These 36 scripts are historical records of how earlier changes were applied
to `js/game.js` / `index.html` / `server.js` by exact-string replacement.
They are **not** build steps and must not be re-run: their anchors no longer
match the current code, several are CWD- or machine-path-dependent, and
re-running one could silently corrupt the game.

Kept only so the project's history stays readable. The reproducible scripts
that remain supported live one level up:

- `scripts/verify_boot.js` — parse gate for server, service worker and every `js/**` module
- `scripts/check_perf_budget.js` — performance heuristic budget
- `scripts/build_mobile.js` — copies client runtime into `www/` for Capacitor

Archived in Phase 4 (2026-12-22) per `docs/ROADMAP.md`.
