# ELAH architecture map (Phase 4, 2026-12-22)

Gradual refactor only: no build step, native ES modules, behaviour first.
`js/game.js` went from 10,291 to ~10,087 lines in this slice; it is still
the monolith for rendering, worlds, actors/AI, combat, audio, UI and level
flows. What moved out is everything pure or low-coupling enough to unit-test
in Node without a browser.

## Module map

| Module | Owns | Depends on |
|---|---|---|
| `js/game.js` | Renderer/scene, worlds, character factory, AI, combat, audio, UI/screens, level flows, multiplayer client hooks, boot | everything below + three |
| `js/core/save.js` | Save/settings normalisation, UP0, save text codec, storage keys | nothing |
| `js/core/level-nav.js` | Campaign order navigation, strict-locking `isOpen`, QA level lookup, `WORLD_OF` | level order passed in |
| `js/core/math.js` | Deterministic hash/value-noise/fbm, angle helpers, arena clamp (radial den) | nothing |
| `js/core/text.js` | `stripTags`, FNV hash, narration id | nothing |
| `js/core/input.js` | Typing-target guard, buffered press queue | injected clock |
| `js/core/timers.js` | Flow-scoped pause-aware `sleep`/`until`/`after` factory | injected flow/held/clock |
| `js/data/levels.js` | `LEVEL_ORDER`, story data per level | nothing |
| `js/data/feats.js` | Feat definitions | nothing |
| `js/data/config.js` | Quality presets `QP`, pit dims, `ARENA_BY`, `MUSIC_CFG` | nothing |
| `js/data/tables.js` | Upgrade tables UPG1–UPG12, wave tables, run→table/waves mapping | nothing |
| `js/features.js` | Feature gates (online off by default, realism preview) | nothing |
| `js/net.js` | Multiplayer/leaderboard client (disabled by default) | server |
| `js/realism.js` | Optional realism preview page | three |
| `server.js` | Static/API/WebSocket server (online fail-closed) | Node |
| `server/multiplayer.js` | Phase 8 fairness rules: damage/cooldown/range/movement tables, enemy sim tick | nothing |
| `server/security.js` / `server/store.js` | Phase 7 validation/sessions/tokens; atomic leaderboard store | Node crypto/fs |

Rules that keep this safe:

- `js/core/*` and `js/data/*` must not import `game.js`, touch the DOM, or
  read/write storage. Callers own persistence and device detection.
- New pure logic goes in `js/core/` with a unit test in
  `tests/unit_core.mjs`; new tables go in `js/data/`.
- `sw.js` PRECACHE must list every runtime module except `js/realism.js`
  (enforced by `tests/check_project.js`), or offline play breaks silently.
- `scripts/archive/*` are history, never build steps.

## Remaining refactor debt (in safe order)

1. Covenant/relic definitions: hooks close over `G`/`P`/`SFX`/`THREE`, and
   availability is a pending delight decision. Extract only after that
   decision, behind an injected context object.
2. `STATS()` per-run table: pure given `LEVEL`/`G.up`, but balance-adjacent;
   extract with golden-value tests per run, no value changes.
3. Audio synth/music engine: self-contained except `SETTINGS`/`AU` state;
   needs a small state object first.
4. UI/screens + dialog focus: DOM-coupled; extract after a screen registry
   exists, keep visible-click browser evidence.
5. Worlds/terrain builders and character factory: large, THREE-coupled;
   split per world only with screenshot/state evidence per level.
6. Level flows: the biggest win and the biggest risk. One flow at a time,
   each proven by a fresh-save bot win before/after.
7. Multiplayer client inside `game.js`: Phase 7/8 protocol is now
   server-authoritative; extract only behind the fairness tests.
8. Global mutable state (`G`, `P`, `LEVEL`, `WORLD`, `SAVE`, `SETTINGS`,
   `CAM`, `IN`) and inconsistent `G.phase` names: introduce a state module
   incrementally; renaming phases is behaviour-adjacent and needs the full
   browser gate.

Phase 4 gate status: partial. Pure slices extracted and unit-tested, patch
scripts archived, precache coverage enforced. `game.js` is still a single
point of failure for gameplay changes; items 1–8 above are the path, spread
across later phases as the roadmap allows.
