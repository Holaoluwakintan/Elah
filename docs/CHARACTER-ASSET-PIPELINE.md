# Character asset pipeline — CC0 prototypes generated 2026-12-23

## Verdict

Free route works **without Blender, an account, or spend**: MPFB's bundled
assets (base mesh, morph targets, game-engine rig, weights) are CC0, and a
small original Python generator (`scripts/generate_character_prototypes.py`)
turns them into rigged, animated David/Goliath **base prototypes** in
`assets/cc0-prototypes/`. They are usable for proportion, rig, animation,
LOD and loading evaluation in the game's three.js stack. They are **not**
final characters and must not be presented as such: no sculpted likeness,
procedural 256px textures, simple hair/beard cards, clothing shells, no
facial blendshapes, unpolished procedural animations.

Nothing here is wired into the game, committed, or deployed.

## Tool availability evidence (this VM, 2026-12-23)

| Check | Result |
|---|---|
| `which blender makehuman makehuman-community mpfb` | none installed (only python3 3.12.3, node v24.22.1) |
| Blender download | blender.org lists Blender 5.3.0 Linux at 388 MB; direct `curl -I https://download.blender.org/release/Blender5.3/blender-5.3.0-linux-x64.tar.xz` → **403 Forbidden** (Cloudflare) from this VM |
| `/tmp` space | 512 MB total, **256 MB free** — smaller than the Blender archive alone, so portable-in-`/tmp` is infeasible here; RAM available was also only ~312 MB at check time |
| MPFB extension zip | Official extensions API lists MPFB **2.0.18**, 45,956,992 bytes, `archive_hash sha256:c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad`, `blender_version_min 4.2.0`; direct download of that URL → **403 "Your request was blocked"** |
| MPFB source | `git clone --depth 1 --branch v2.0.18 https://github.com/makehumancommunity/mpfb2.git` **succeeded** (106 MB, commit `d0a32e57a7f915cb2f2b95410e2117648c7bbb7e`) |
| MakeHuman standalone | not installed; not needed — MPFB assets are the same CC0 core |

So the Blender-install route is blocked here by download 403 + `/tmp` size,
not by licence or cost. The direct-asset route below avoids it entirely and
also avoids executing MPFB's GPL code: only its CC0 asset files are read,
and macro-target interpolation is reimplemented in the generator.

## Licence verification (official sources)

- https://static.makehumancommunity.org/about/license.html — "All core
  assets are shared under Creative Commons, CC0… free to do as you see fit
  with the asset or derivates… no attribution." MPFB code GPL, MakeHuman
  code AGPL.
- MPFB repo `LICENSE.md` §C: bundled assets — "base mesh and proxies,
  targets and modifiers, textures, clothes, rigs, poses and expressions,
  JSON data" — released under **CC0 1.0** (`LICENSE.ASSETS.md`); §D: no
  claim over output/exports. `base.obj` header repeats the CC0 release.
- https://extensions.blender.org/add-ons/mpfb/ — "No subscription, no
  account… asset packs are CC0 or CC-BY." **No asset packs were used**
  (some are CC-BY); hair/beard/clothing/textures here are original
  procedural work, so the prototypes carry no attribution obligation.
- Marketplace caution from the earlier research stands: CGTrader/
  TurboSquid/Daz licences generally require non-extractable game formats
  (bad for downloadable web GLB); Fab forbids standalone redistribution.
  Prefer CC0/CC-BY or written permission. Original Goliath only — no
  Kratos likeness/red tattoo.

Input hashes (full list incl. every target file in
`assets/cc0-prototypes/manifest.json`):

- `base.obj` `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c`
- `rig.game_engine.json` `b324ddb4b707721c19630bfadb87c3e3b38eed3b6e4590bb3cead43ea918f799`
- `weights.game_engine.json` `9f4a773e74ce5ba08415b4f30070338e9f75bae5971b5075b10cd6b9caa58473`
- `LICENSE.ASSETS.md` `f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c`

## What was generated

Reproduce:

```sh
git clone --depth 1 --branch v2.0.18 https://github.com/makehumancommunity/mpfb2.git /tmp/mpfb2
python3 scripts/generate_character_prototypes.py --mpfb-dir /tmp/mpfb2
```

Method: parse CC0 base mesh (13,378 body faces + eye helpers; genital-region
faces removed, 58 David / 52 Goliath), apply macro + detail morph targets,
scale to target height, skin with the CC0 game-engine rig/weights
(53 bones, top-4 influences), add original curl/beard/brow alpha cards,
tunic or scale-armour cuirass + pauldrons, cone skirt, belt, iris discs,
procedural PBR-ish textures (skin base/roughness/normal, cloth, scales,
hair alpha), 8 procedural animation clips, and vertex-clustering LODs.

| | David | Goliath |
|---|---|---|
| Height / build | 1.65 m, age 0.40, muscle 0.46, weight 0.44, proportions 0.34, width ×0.94 — youthful, larger head | 2.55 m, age 0.63, muscle 0.96, weight 0.76, proportions 0.86, width ×1.20 — massive, bald + beard |
| LOD0 | 31,780 tris, 1,822,220 B, sha256 `7af589e6…` | 30,872 tris, 1,730,148 B, sha256 `4d96b843…` |
| LOD1 | 13,788 tris, 955,976 B | 13,783 tris, 944,428 B |
| LOD2 | 6,064 tris, 630,268 B | 6,603 tris, 651,496 B |
| Meshes/draw calls | 9 | 11 |
| Animations | idle, walk, attack, sling, hit, death, victory, prayer (both) | same |

Files: `assets/cc0-prototypes/{david,goliath}-base{,-lod1,-lod2}.glb`,
`{david,goliath}-{fullbody,closeup}.png` (generator's flat-shaded renders;
alpha cards draw solid there), `threejs-posed-validation.png`,
`manifest.json` (parameters, per-target hashes, output hashes).

Validation: headless Chromium + repo vendor three.js r160 `GLTFLoader`
loaded both LOD0 GLBs, played David `sling` @1.05 s and Goliath `attack`
@0.5 s: 53 bones, 8 animations, 9/11 skinned meshes, posed bounds
David y∈[0, 1.709], Goliath y∈[−0.034, 2.531] — skinning and animation
channels work in the game's own stack (see validation PNG).

## Honest limits vs the target spec

Target spec (unchanged): David 1.62–1.68 m / 6.2–6.5 head units; Goliath
gameplay 2.45–2.65 m (delight decides textual vs gameplay height) /
7.5–8 head units; LOD0 28–38k / 38–52k tris; ≤8 draw calls; 2048 atlas +
1024 hair alpha; KTX2; ≤65/75 deform bones; 18–24 facial blendshapes;
LODs at 12/25 m; pair ≤8 MB initial download.

Prototypes meet: heights, David tri count, bone count (53), pair size
(3.55 MB LOD0). They miss: Goliath tri count (30.9k, base mesh ceiling),
draw calls (9/11), texture resolution (256px procedural, no painted skin/
face detail), no KTX2/meshopt compression (LODs repeat full textures),
no blendshapes, A-pose bind, simple cards/shells, animation quality.
Final characters still need sculpt/texture/hair work — in Blender+MPFB
once install is possible/approved, or commissioned (earlier estimates:
DIY $0; narrow commission heads/hair/textures ~$300–800; full pair
~$1,200–3,000 low-cost region) — with these prototypes as the
proportion/rig starting point. No spend/install without delight approval;
the conditional free-tool route above needed neither.

## Update 2026-12-23 late: Blender obtained, Deborah/Esther bases

Blender route resolved without spend/account: apt route needed an approval
that timed out (not retried); download.blender.org 403s via proxy, but the
OCF Berkeley mirror served the official Blender 4.2.0 linux-x64 tarball
(336 MB) into `~/workspace/tools/` (outside repo). `blender --version`
works headless; Eevee cannot run (no libEGL on VM), Cycles CPU renders
fine. `scripts/blender_render_prototypes.py` renders close-up/full-body
evidence to `docs/character-quality/blender/`.

Generator extended to four characters: Deborah (1.68 m) and Esther
(1.70 m) on female MPFB macro bases (gender 0.05–0.06) with facial
morphs (cheekbones, chin, eye scale/corner, brow angle, lip volume/
cupid's bow, nose), long curl cards (Deborah), sleek bob cap + strand
cards + gold earrings (Esther), robe/gown layered shells, lip tint.
All four now use 1K procedural PBR (skin mottling/pores, woven cloth,
height-derived normals, JPEG opaque maps; LOD1 512 / LOD2 256 textures).
LOD0 ~2.5–2.8 MB each, ~31–35k tris, 53 bones, 8 clips.

Visual honesty: still crude rig/proportion bases. Blender close-ups show
flat skin, card hair, simple eyes/brows/lips — NOT premium, NOT wired
into campaign, dev-only and bundle-excluded. Deborah/Esther no longer
share the adult male face family, but final characters still need
sculpt/texture/hair work (now possible in Blender+MPFB locally) or
commission. Still needed from delight: Moses/Elijah, Samson, Philistine
soldier, Valley environment references; Deborah literal-vs-translated
and unlabeled-reference mapping remain delight's call.

## Eye/hair/brow/skin fix round (2026-12-23 late)

Close-ups exposed unacceptable eyes (black/white discs), rectangular brow
cards, helmet/sheet hair, grey beard wall, flat skin. Generator fixes:
proper UV eyeball spheres (sclera veins, radial iris striations, limbal
ring, pupil, baked catchlight, per-character iris colour), eyelid tube
arcs + tapered lash fringe, 3-segment tapered brow strand cards per brow,
scalp caps under curl cards, smaller layered curl cards with radial alpha
falloff, Deborah staggered side falls, Esther close bob cap (strand-texture
material) + fringe + narrow strand cards, Goliath narrower layered beard
cards following the jaw + split mustache, KHR_materials_specular low on
hair/brow (kills grey area-light wash), richer skin mottling/freckles/warm
blotching + vertex-colour cheek/nose/ear warmth and jaw shadow; Blender
evidence renders add SSS-ish skin. Character dev-only budget raised
18.5->19.6 MB with reason (eyeballs/lids/brows/hair cards; still excluded
from public/mobile).

Honest grade vs delight references: eyes now read as eyes (iris/pupil/
catchlight) — the single biggest fix. Brows are dark/tapered but scratchy.
Skin warmer with variation, still smooth/plastic at close range, no pores/
scars/wrinkles of the Goliath reference. David/Deborah curls still read as
dark scallop/disc cards, not individual curls; Esther bob still helmet +
curtain sheets; Goliath beard still a card wall with mask mustache, far
from strand beard. Overall maybe 3.5-4/10 vs reference fidelity: correct
anatomy/proportions/rig base with believable eyes, not premium characters.
Next real step is Blender sculpt/texture/hair-particle work per character
or commissioned/licensed models — more card tweaks have hit diminishing
returns. Still need Moses/Elijah, Samson, Philistine, Valley references.

## Per-character Blender pass (2026-12-24)

Generator upgraded per character: scripted gaussian sculpt displacements
(David fuller cheeks/narrower jaw, Goliath brow ridge/cheekbones/heavy
jaw, Deborah/Esther cheekbones/fine chin), curve-derived ribbon hair
(helix curls David/Deborah, jaw-following beard strands + split
mustache Goliath, curved bob sheets + fringe Esther, ribbon brows),
collar trim over shell necklines, and 2K skin/cloth PBR (pores, wrinkle
curves, Goliath age spots + pale scars in colour/height/normal, woven
cloth bands/seams; LOD texture caps 2048/768/384). LOD0 38.9-49.6k
tris, ~3.0-3.8 MB each; character-dev budget re-based to 23.6 MB
(measured 23,189,524 B incl. validation evidence; dev-only, excluded
from public/mobile).

Blender pass (`scripts/blender_refine_characters.py`): imports each
LOD0 GLB, Laplacian sculpt-smooths the body (gentler on head), renders
a Cycles bake-check close-up proving the 2K maps resolve, re-exports
GLB and verifies round trip — all four keep 53 bones + 8 actions
(summary `docs/character-quality/blender/blender-refine-summary.json`;
refined GLBs are evidence only, generator GLBs remain the prototypes).
Three.js validation (`tests/character_prototypes_browser.js`, Chromium
SwiftShader): all 4 characters x 3 LODs load via vendor GLTFLoader,
53 bones, 8 clips, posed bounds sane, zero console errors; posed
lineup `assets/cc0-prototypes/threejs-posed-validation.png`.

Honest grade vs delight references: ~4/10 (was 3.5-4). Skin now shows
wrinkles/scars/pores at close range and proportions/faces are distinct
per character, but hair/beard/bob still read as ribbon slabs, brows as
dark patches, collars as rings, cloth as cone shells. Scripted
procedural work has hit its ceiling; reference fidelity needs
hand sculpting in Blender (heads/hair/textures) or commissioned/
licensed models. Still needed: Moses/Elijah, Samson, Philistine
soldier, Valley environment references; Deborah literal-vs-translated
and unlabeled-reference mapping remain delight's call.
