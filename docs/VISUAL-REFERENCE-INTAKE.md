# Visual reference intake — ELAH art direction

Status: **references received 2026-12-23; David/Goliath prototype slice
built, awaiting delight's visual judgement** (`docs/david-goliath/README.md`
— style bible, captures, honest gap list). Delight supplied: David
(youthful curly stylised), Goliath (bald bearded scarred photoreal),
Deborah (felt/clay expressive — default translated biblical, literal felt
only if delight chooses), Esther (poised sleek layered regal — translated
biblical queen), plus three unlabeled references (samurai cinematic
material, caricature expression, modern-outfit personality) treated as
material/expression/personality range only, mapping pending. Still needed
unless mapped otherwise: Moses/Elijah, Samson, Philistine soldier, Valley
environment. Original characters only: no copied likeness, tattoo,
branding, modern clothing, samurai costume, or caricature proportions.
The slice is stylised-realistic polish on the existing CC0 base, **not**
reference fidelity; the premium ceiling still needs the licensed/
commissioned pipeline below and delight's approval before rollout.

## Where the visuals honestly stand today

- Campaign characters use the existing sculpted hero GLB
  (`assets/hero2.glb`) dressed with procedural costume layers. It is
  **stylised-realistic, not photoreal** and not premium-human fidelity
  (see `docs/CHARACTER-QUALITY-GATE.md`).
- Procedural actors are dev-only prototypes. Delight's judgement stands:
  they do not look human, and they never enter campaign.
- Environments are procedural terrain/props with instanced scatter.
  Grounding, silhouette and material polish can improve them, but code
  alone cannot turn them into hand-authored premium scenes.
- The ceiling is set by assets (sculpt, textures, hair, animation), not
  by effort or by more shader tweaks. That is exactly what a reference
  helps decide: how far to raise the ceiling, and in which direction.

## What to send as a reference (any of these work)

Screenshots, a short video clip, a game/film name + timestamp, or a link.
One strong example beats ten vague ones. If sending several, say which
part of each one matters ("this face", "this lighting", "this camera").

For each reference, delight's call on these questions sets the target:

### Character
- Realism level: stylised (animated-film), realistic, or photoreal?
- Proportions: heroic, natural, or exaggerated? Age/build for David?
- Face: how close will the camera get? Expression range needed?
- Hair/beard: sculpted mesh, hair cards, or strand look?
- Costume: historical accuracy vs readable game silhouette? Colour palette?
- Skin/material finish: matte, sweaty/dusty, subsurface-look?

### Environment
- Terrain: real Valley of Elah geography, or dramatic stylised hills?
- Density: sparse arena vs dense camp/hosts/vegetation?
- Palette and light: golden-hour warmth, harsh noon, dawn, night scenes?
- Props: tents, banners, trees, rocks — stylised shapes or detailed models?
- Atmosphere: dust, haze, god rays, distance fog — how cinematic?

### Camera
- Gameplay distance/angle (close over-shoulder, classic third-person, wide)?
- Cutscene framing: face close-ups, full-body, sweeping wides?
- FOV feel: intimate/telephoto or wide/action? Camera shake tolerance?

### UI
- HUD style: minimal, ornate biblical, modern mobile-game?
- Typography: carved/serif display vs clean sans? Yoruba diacritics must render.
- Menus/cards: parchment, dark cinematic, bright store-friendly?
- Iconography and colour coding for health/spirit/objectives.

### Animation
- Weight: snappy arcade combat or heavy, grounded swings?
- Locomotion: run cycle style, turning, stopping, climbing?
- Combat readability: telegraphs, hit reactions, slow-motion moments?
- Idle life: breathing, cloth/hair secondary motion, facial acting?
- Reverence constraints stay: Jesus is never hack-and-slash; symbolic
  chapters (Stephen, Ezekiel, Revelation) keep their non-combat treatment.

## How Kit will use a reference (not copy it)

1. Extract measurable targets: palette, proportions, silhouette language,
   material roughness, lighting direction/contrast, camera FOV/distance,
   UI layout/typography, animation timing/weight.
2. Build a one-page moodboard/spec from those targets for delight's approval.
3. Produce **one vertical slice**: David + Valley of Elah camp edge, at
   gameplay camera and face close-up, before touching the other 35 chapters.
4. Delight approves, corrects, or redirects the slice. Only then roll out.
5. References guide direction only. No copied assets, characters, or IP;
   everything shipped is original or licensed with a provenance record
   (`docs/REALISM-ASSET-PROVENANCE.md` pattern).

## Asset pipeline options (pick after reference)

| Option | What it means | Quality ceiling | Cost/time | Risk |
|---|---|---|---|---|
| A. Polish current GLB | Repaint textures, better hair mesh/cards, costume remodel, lighting/camera pass | Stylised-realistic, cleaner | Low–medium, Kit-led | Still recognisably the same base |
| B. Licensed base + original costume | Buy/licence a quality human base + animation library, dress per hero | Realistic | Medium (licence fees) | Licence terms, style mismatch, provenance paperwork |
| C. Commissioned original sculpt | Artist sculpts David + variants, PBR, hair cards, blendshapes, mocap polish | Premium, closest to reference | High, artist-led | Cost, schedule, integration QA |
| D. Deliberate stylised look | Commit to a strong stylised art direction (shape language, palette, toon/painterly shading) | Stylised but intentional and cohesive | Medium, Kit-led | Must be chosen, not drifted into; delight approval essential |
| E. Environment kit upgrade | Hand-authored tent/tree/rock/camp kits, terrain sculpting, texture sets | Scene reads premium even with stylised heroes | Medium | Perf budget on low-end Android |

Animation options, independently: retargeted licensed mocap library,
hand-keyframed polish of current clips, or commissioned mocap. Cloth/hair
secondary motion and facial blendshapes only pay off if the reference
camera gets close enough to see them.

## Constraints any option must respect

- Web/PWA + Android performance: hero/enemy tri budgets, instancing,
  KTX2/meshopt, LODs (see quality gate table).
- Strict level locking, public online hidden, realism/procedural dev-only.
- No unlicensed assets; every asset gets a licence/provenance record.
- No merge/deploy/sign/submit/spend without delight's explicit decision.
- Yoruba text and accessibility (contrast, subtitle size, reduced motion,
  flash reduction) survive any UI restyle.

## Decision needed from delight

1. A reference example (image/video/link/name), or "you choose" with a
   realism-level pick from Character above.
2. Which matters most first: face, full-body costume, environment, camera,
   UI, or animation.
3. Budget appetite for licensed/commissioned assets (none / small / serious),
   which decides between options A/D and B/C/E.
