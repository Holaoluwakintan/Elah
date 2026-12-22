# ELAH Phase 6 — Realism decision brief for delight

Date: 2026-12-22. Status: **recommendation only — delight decides.**
Nothing was integrated or deleted in Phase 6.

## What realism actually is today

A standalone David & Goliath scene (`realism.html` + `js/realism.js`) with its
own renderer, input, HUD, quality settings and audio. It shares no campaign
save, upgrades, settings, combat state or level flow with the 12-level game.
Calling it a "mode" would be marketing, not truth.

## Measured evidence (Chromium, cache disabled, SwiftShader)

Software rendering: timings/FPS are **not device claims**. Encoded bytes are
localhost response bytes (no gzip in the harness server; the production
server gzips text/code, but most realism bytes are already-compressed
GLB/JPG/HDR). Texture GPU estimate = live texture images, RGBA + mipmaps,
half-float where applicable, including PMREM environment and shadow map.

### Before Phase 6

Every tier downloaded the same thing — Low was not low:

| Tier | Requests | Bytes | Draw calls | Triangles | Texture GPU est. |
|---|---:|---:|---:|---:|---:|
| Low | 94 | 11,203,779 | 116 | 817,123 | 126,511,768 B (~121 MiB) |
| Medium | 94 | 11,203,779 | 173 | 1,059,487 | 146,085,185 B (~139 MiB) |
| High | same payload by construction | — | — | — | — |

High (bokeh + bloom + MSAA + half-float at 2560×1440) was still rendering in
SwiftShader after ~13 minutes and the baseline run was stopped; that is
software-rendering evidence only, not a device verdict. Other before-state
facts: the page auto-downloaded ~11 MB on open, TAP TO BEGIN could appear
before 40 textures finished, Low kept 1024px shadows and full-size textures,
music was fully decoded into PCM, multi-primitive models lost parts, and the
mobile bundle omitted the page/CSS while shipping the assets and a broken
link.

### After Phase 6

| Tier | Requests | Bytes | Draw calls | Triangles | Texture GPU est. |
|---|---:|---:|---:|---:|---:|
| Gate (before start) | 3 | 13,326 | — | — | — |
| Low | 65 | 5,244,728 | 93 | 436,074 | 47,912,262 B (~46 MiB) |
| Medium | 84 | 7,603,788 | 179 | 1,032,205 | 106,414,060 B (~101 MiB) |
| High | 94 | 11,215,760 | 210 | 1,539,107 | 146,085,185 B (~139 MiB) |

Low is now genuinely low: 0.75 DPR cap, shadows off, post off, resized
512px-class textures (`assets/realism-low/`, 1.36 MB vs 4.05 MB originals),
LOD models only, no 2.1 MB HDR (image-based light from a downscaled sky),
no post-processing/HDR module downloads, 96-segment terrain, 1,500 grass.
Medium uses 1024px-class derivatives and also skips HDR/bloom/bokeh.
Textures are awaited before TAP TO BEGIN, music streams, all model
primitives instance with cloned materials, and disposal runs on pagehide.
The mobile bundle excludes the preview consistently (132 files /
13.81 MiB kept out, including derivatives) and the menu link hides in the
native shell; the web menu link reads OPTIONAL REALISM PREVIEW.

The dominant remaining Low cost is the 2.25 MB MakeHuman body GLB plus
Three.js/code (~0.96 MB). Further Low cuts need a compressed/decimated
hero with clips, or KTX2 textures — asset-pipeline work, not settings.

## Options

### A. Keep as web-only optional preview (recommended)
- Pros: honest, shareable showcase, zero campaign risk, mobile bundle stays
  lean, already implemented and measured.
- Cons: still a second renderer to maintain; Medium texture estimate
  (~101 MiB) is heavy for low-end phones; no campaign value.
- Cost to finish: real-device check on target phones; decide whether the
  menu link stays at launch.

### B. Integrate as a real mode
- Pros: one product story; realism could become a selling point.
- Cons: large/XL work — shared save/settings/progress, applying it beyond
  one scene, matching main-game performance gates on target phones, KTX2
  textures, compressed hero, mobile inclusion + testing. It would delay
  safe online (Phase 7/8) and release (Phase 9) substantially.
- Only choose this if realism is a launch headline delight is willing to
  fund with time and device testing.

### C. Remove from production
- Pros: smallest bundle, one renderer, no maintenance or honesty risk.
- Cons: loses a genuinely impressive showcase and the work already in it;
  removal is delight's call, so Phase 6 did not delete anything.

## Recommendation

**Keep A for v1**: web-only optional preview, clearly labelled, lazy-loaded,
genuinely tiered. Revisit integration after the campaign, safe online and
release gates pass and real-device numbers exist. Do not market realism as
a main mode, and do not ship it in the Android bundle until it is tested
there deliberately.

## Decision needed from delight

1. Keep web-only optional preview (recommended), integrate as a mode, or
   remove from production?
2. If keeping: should the OPTIONAL REALISM PREVIEW menu link stay in the
   launch build, or move behind a less prominent place?
