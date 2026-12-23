# Asset compression audit

Read-only tooling: `scripts/audit_asset_compression.js`
(`npm run audit:assets`, or `--json` / `--top N` for detail).
It measures raw, gzip-6 and brotli-5 sizes, image dimensions,
MP3 bitrate/duration, GLB structure and exact-duplicate bytes.
It never writes, recompresses or deletes an asset. Measured
2026-12-23 at `8d16885`; runtime ~2.3 s, no dependencies.

Scope mirrors `scripts/build_web.js` / `build_mobile.js`:
**public-runtime** is what the public web/PWA/mobile bundle
ships; **realism-dev-only** stays excluded pending provenance
(see `REALISM-ASSET-PROVENANCE.md`); online remains hidden and
disabled by default. Nothing here changes either gate.
Initial-load budgets remain owned by `scripts/check_perf_budget.js`;
this audit prices the whole bundle, including music that streams
per track and vendor addons that load dynamically.

## Measured totals

| Scope | Files | Raw | gzip-6 (all) | Brotli-mix* |
|---|---:|---:|---:|---:|
| public-runtime | 64 | 8,359,090 B | 6,001,193 B | 5,947,362 B |
| realism-dev-only | 140 | 14,868,585 B | 12,118,659 B | 11,911,838 B |
| internal (narrator script, never shipped) | 1 | 8,997 B | 3,646 B | 3,536 B |

\* Brotli-5 for text/GLB/HDR, raw for JPEG/MP3/PNG (already
compressed; another pass gains ~nothing and wastes CPU).

Public bundle composition: MP3 4,572,788 B (music 4,536,078 B
streamed per track, SFX only 36,710 B), hero GLB 1,706,612 B,
JS 1,866,858 B (`js/` 968,118 B + `vendor/` 894,545 B),
everything else under 200 KB combined. The only public images
are `og.jpg` (76,298 B, 1200×675) and the two PNG icons
(43,917 B together).

## Biggest safe win: GLB HTTP compression — implemented

`server.js` now brotli-5/gzip-compresses text, `.glb` and `.hdr`
(Range responses stay raw; ETag varies by encoding), so
`assets/hero2.glb` no longer travels raw from the Node server:

| Public transfer | Bytes |
|---|---:|
| Before (gzip text only) | 6,944,104 |
| + gzip-6 for GLB | 6,075,889 (**−868,215 B**) |
| Brotli-5 for text/GLB instead | 5,947,362 (**−996,742 B** vs today) |

Hero GLB alone: 1,706,612 B raw → 838,397 B gzip-6 →
754,385 B brotli-5 (−51% / −56%). This is lossless, needs no
asset derivative and no loader change. Remaining caveats:

- A CDN/host (e.g. Vercel) may already compress GLB responses;
  verify with a live `curl -H 'Accept-Encoding: br,gzip' -I`
  before assuming the Node-server numbers apply in production.
- Range requests are answered before compression and stay raw.
- ETag includes the selected encoding; `Vary: Accept-Encoding` is sent.
- Service-worker precache stores the decoded response, so
  on-device storage is unchanged; only wire bytes drop.

Text brotli is the smaller second step: `js/game.js`
762,526 B → 223,132 B gzip-6 → 199,916 B brotli-5;
`vendor/three.module.min.js` 670,681 → 167,540 → 153,596 B.
Minifying `game.js` would mostly duplicate what gzip/brotli
already remove; not recommended as a build step for its own sake.

## GLB structure notes

- `assets/hero2.glb`: 20,389 tris, 17 animations / 3,315
  channels, 6 embedded JPEGs (214,596 B), and a 635,552 B JSON
  chunk (37.2% of the file — 3,009 accessors). No
  `EXT_meshopt_compression` / Draco. A meshopt derivative is
  plausible (decoder already vendored, but only the realism
  loader wires `setMeshoptDecoder`; the main game loader does
  not), yet animation/accessor data dominates, so the saving
  must be measured on a derivative and animation-QA'd — HTTP
  compression above is the proven, larger, zero-risk step.
- Realism models (`assets/models/`, 8 files, 1,398,296 B)
  already use meshopt + quantization. `human_m.glb`
  (2,254,432 B → 924,980 B brotli-5) and the procedural
  prototypes have no geometry compression; all dev-only.
- `assets/real/goegap_1k.hdr` (2,097,202 B → 1,175,907 B
  gzip-6) is dev-only and already skipped on Low/Medium.

## Audio: already lean, leave it alone

Every MP3 is 64 kbps (music stereo 44.1 kHz, 37–108 s per
track; largest `music_l3.mp3` 864,592 B). That is already a
mobile-friendly bitrate, tracks stream individually, and
gzip on MP3 saves only ~1.6%. Re-encoding MP3→Opus/AAC would
be a lossy transcode from a lossy source with a Safari-compat
fallback to maintain; only revisit from lossless masters, and
even then the per-track saving is bounded by the 64 kbps start.

## Images

Public: `og.jpg` re-encoded as WebP q82 in a one-off test
measured 34,602 B (−41,696 B, −55%), but social-scraper
WebP support for `og:image` is inconsistent — keep the JPEG
(or ship both) unless that is verified. Icons must stay PNG
for the web app manifest; a lossless WebP of `icon-512.png`
measured 22,494 B vs 33,904 B if an extra format is ever wanted.

Realism-dev-only holds 117 JPEGs totalling 8,180,734 B
(mostly 512²/1024² textures; originals in `assets/tex` +
`assets/mh`, plus low/med derivatives). If realism ever ships,
KTX2/Basis (GPU-native, mipmapped) is the right derivative for
textures — with channel-safe settings for normal/alpha maps —
not WebP, which still decodes to full RGBA in VRAM. Until the
provenance gate clears, this is repo weight, not player weight.

## Duplicates

28 exact-duplicate groups, 931,265 B redundant — almost all
`realism-low` vs `realism-med` textures that resized to
identical bytes (largest: `tex/leather_r.jpg`, 94,571 B ×2).
Repo/clone weight only: a player downloads one tier, one copy.
Dedupe by pointing both tiers at a single path if realism ships;
do not delete originals on the strength of this audit alone.

## Budget gate

`--check` enforces ceilings measured above plus small headroom
(public raw ≤8.6 MB, public gzip ≤6.2 MB, brotli-mix ≤6.15 MB,
largest public file / hero ≤1.8 MB, music ≤4.8 MB, realism
dev-only ≤15.4 MB, duplicate redundancy ≤1.0 MB). It passes on
the current tree. Raise a ceiling only with the measured reason
recorded here; a breach means a new asset needs compression
review before it ships, not a silent budget bump.
