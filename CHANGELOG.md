# ELAH WARRIOR changelog

Versioning: `package.json` is the source of truth. Android `versionName`
must match it (checked in tests); Android `versionCode` increments on
every store upload and never decreases. The service-worker cache name
embeds the version so PWA updates cannot be trapped on a stale build.

## 2.0.0 — unreleased (roadmap Phases 0–9, local)
- 12-level campaign completable end-to-end (bot/QA evidence; human
  playtest still required), strict level locking, no preview entry.
- Parry/execution/lock-on wired; covenant/relic effects truthful;
  accessibility: dialog focus, reduced motion, gamepad menus.
- Performance: lazy post/art/narration/SFX, measured budgets, gzip/ETag.
- Realism: honest lazy optional preview, web-only (pending decision).
- Online: secure server foundation + server-authoritative multiplayer,
  still disabled by default pending hosting/moderation decisions.
- Release: PWA update prompt, allowlisted web/mobile bundles with hash
  manifests, hardened Capacitor/Android config. Not yet signed/submitted.
