# ELAH original procedural actor pipeline

## What exists now

- `js/core/procedural-actor.js` — original parametric hero/enemy/champion/
  witness presets, Three.js primitive builder, named joint hierarchy,
  12-clip animation library (`idle`, `walk`, `run`, `attack`, `parry`,
  `dodge`, `hit`, `death`, `victory`, `sling`, `prayer`, `stagger`),
  pose sampling/blending and additive breathing/gaze life.
- `scripts/generate_procedural_assets.js` — deterministic original GLB
  generator. It writes:
  - `assets/procedural/hero-prototype.glb`
  - `assets/procedural/enemy-prototype.glb`
  - `assets/procedural/manifest.json` with hashes, triangle counts and
    animation names.
- `procedural-preview.html` + `js/procedural-preview.js` — local/dev
  preview that renders the parametric rigs and parses both GLBs with the
  real Three.js GLTFLoader.
- High/medium/low detail variants and `THREE.LOD` actor builder
  (distances 0/9/18), integrated in `dev-arena.html?dev=1` with actor-count
  and detail controls plus a comparative benchmark.
- `procedural-scene-prototype.html?dev=1` — original generated replacement
  candidate scene: procedural actors, canvas-generated textures, terrain,
  instanced grass/rocks/trees, banners, brook, dust and light rays. No
  external/unlicensed assets. Both pages require `ELAH_DEV_ARENA=1` on the
  Node server and are excluded from public/mobile bundles.

No external model, texture, mocap, font, or licence is used. Geometry,
palette, costume parts, hierarchy and keyframes are authored in code.

## Honest ceiling

This is a stylised pipeline prototype, not photoreal or COD-level human
fidelity. It does not yet replace the campaign hero GLB. Missing for a
premium-human claim: sculpted anatomy, facial blendshapes, eyes/teeth
detail, hair cards, cloth/hair simulation, PBR skin/cloth texture sets,
mocap/authored animation polish, LODs, and target-device FPS evidence.

## Bundle policy

The preview page and generated GLBs are excluded from the default public
web bundle and mobile bundle until delight approves integration and the
visual/device gates pass. Source remains available for local development.

## Next integration steps

1. Human visual review of proportions/costumes in the preview.
2. Measure the built LOD variants on target phones (SwiftShader evidence only so far).
3. Replace one enemy family behind a feature flag; compare combat readability.
4. Author hero-specific faces/costumes and animation variants.
5. Only then decide whether procedural actors replace or supplement the
   current Quaternius-based campaign characters.
