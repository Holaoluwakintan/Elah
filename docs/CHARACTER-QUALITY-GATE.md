# Character quality gate — honest assessment

Date: 2026-12-23. Evidence: `docs/character-quality/compare-{full,face,hands}.png`
+ `report.json`, captured by `tests/character_compare_browser.js` from the
dev-only `character-compare.html?dev=1` page (same lighting/camera,
SwiftShader — shape/material judgement only, not device FPS).

## Verdict (delight asked: do the procedural images look human?)

**No.** The procedural actors are humanoid toy/mannequin warriors:
primitive spheres/cylinders/cones, dot eyes, cone beard, ball shoulders,
flat colours. They are useful pipeline prototypes (rig/LOD/animation
plumbing, zero licence risk) and nothing more. They must not be integrated
into David or any campaign chapter, even behind a dev flag, as a quality
improvement, and the procedural scene must not be called a "realism
replacement" without the prototype caveat. It stays dev-only and excluded
from public/mobile bundles.

The existing hero GLB (`assets/hero2.glb`, 7 meshes, 20,389 tris, 17
clips) is genuinely human-proportioned with sculpted musculature, hands
with fingers, feet, and textured skin/hair. It is stylised-realistic, not
photoreal/COD, and in-game clothing/armour/attachments dress it; shown
bare here for comparison.

## Gate criteria (all must pass before any new actor enters campaign)

| Criterion | Hero GLB today | Procedural prototype | Premium target |
|---|---|---|---|
| Proportions | Human, ~7.5 heads | Toy, ~5 heads, ball joints | 7.5–8 heads, natural shoulder/hip width |
| Face | Sculpted, textured; limited expression | Dot eyes, cone beard, no nose/lips/ears detail | Eyes with iris/highlight, brows, nose, lips, ears, jaw; blink + gaze |
| Hands | Fingers, knuckles | Mitten/block | 5 digits, nails, grip poses per weapon |
| Skin/material | Textured PBR-ish | Flat colour, plastic specular | PBR albedo/normal/roughness, SSS-look, sweat/dust variation |
| Hair | Textured mesh | Cap + torus band | Hair cards/strands, beard cards, secondary motion |
| Clothing/armour | In-game attachments | Cone skirt, box plates | Layered cloth/leather/bronze, cloth secondary motion |
| Rig | Skinned, 17 clips | Joint groups, 12 procedural clips | 60+ bone rig, fingers, facial blendshapes, IK feet/hands |
| Animation | Authored clips | Keyframed joint rotations | Mocap/authored blend trees, hit reactions, additive life |
| LOD/perf | 20k tris hero | 5.9k tris, 40 meshes | Hero 25–40k + LODs, enemies instanced, KTX2/meshopt |

## Concrete pipeline to premium human (licensed/original only)

1. **Base body**: commission or sculpt original in Blender (or licensed
   base with documented commercial rights + provenance file per asset).
   No unlicensed downloads; every file gets a licence record like
   `REALISM-ASSET-PROVENANCE.md`.
2. **Sculpt**: high-poly sculpt → retopology to 25–40k tris hero /
   8–15k enemy, UVs, bake normal/AO/curvature.
3. **PBR texturing**: Substance/Blender paint — skin albedo with
   variation, roughness, normal detail; cloth weave, leather, bronze.
   Export KTX2 (Basis) textures + meshopt-compressed GLB after QA.
4. **Hair/beard**: alpha hair cards with anisotropic-look shading,
   groomed per hero (David, Benaiah, Deborah, Samson distinct).
5. **Face**: blendshapes (blink, brow, jaw, grimace, shout), eye meshes
   with cornea highlight, teeth/tongue for close-ups.
6. **Rig**: 60+ bones incl. fingers, twist bones, facial rig; skin
   weights painted and deformation-tested (shoulder/hip/elbow extremes).
7. **Animation**: mocap (licensed library or capture) + hand polish;
   blend trees for locomotion/combat, additive breathing/hit reactions,
   foot/hand IK, cloth/hair secondary motion.
8. **Integration QA**: this compare page with new actor vs hero GLB,
   close-ups at face/hands/full, turntable, in-arena lighting, low-end
   Android FPS/load measurement, delight visual approval.
9. **Rollout**: one hero vertical slice (David) → delight approval →
   Mighty Men → enemies → remaining heroes. Procedural prototypes remain
   dev-only throughout.

Budget honesty: steps 1–7 are artist work (commission or many hours of
sculpting), not something code generation can shortcut to premium human.
Kit can build tooling, integration, LOD/compression and QA; the sculpt,
textures, groom and mocap need licensed assets or an artist.
