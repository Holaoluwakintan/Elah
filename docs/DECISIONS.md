# ELAH decision log

## 2026-12-22 — Roadmap approved, Phase 0 started

Delight approved going ahead with the Phase 0–10 roadmap to 10/10.

Locked working decisions (change only by explicit decision recorded here):

1. **Single-player excellence first, online second.** Multiplayer and public leaderboard are off by default in the client (`js/features.js`) and server (`ELAH_ONLINE=1` required for local development only) until Phase 7 security and Phase 8 multiplayer gates pass.
2. **Realism is an optional preview** until Phase 6 decides integration vs preview vs removal. It must not be marketed as a main mode yet.
3. **Feature freeze** until the 12-level campaign is completable (Phase 2 gate). No new heroes/modes/systems before then.
4. **Original baseline preserved.** The uploaded zip `ELAH_MERGED_12_LEVELS_0_4kxx.zip` (SHA-256 `2d7e4845e89c003838f890439c3a54c6c3c7eb2ba72995c9f21eb527f0dd647e`) is the untouched baseline. Working repo baseline commit: `4878739`.
5. **No hardcoded secrets.** The former fallback leaderboard secret is treated as compromised, removed from code, and must be rotated anywhere it was ever used. Server reads `ELAH_HMAC_SECRET` from environment and fails closed without it.
6. **Tests must be honest.** Bots may only click visible UI. A phase is done only with test/playthrough evidence.

Still to decide with delight during the relevant phases:

- Strict level locking vs “PLAY PREVIEW” unlocking (Phase 2).
- Minimum target phone class and FPS/load budgets (Phase 5; provisional targets in `docs/STATUS.md`).
- Web/PWA first vs Android first vs together (Phase 9).
- Production server/database hosting and account ownership (Phase 7).
- Realism final status (Phase 6).
