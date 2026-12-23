# David / Goliath prototype slice + ELAH character style bible

Status: **in-engine prototype slice built 2026-12-23, awaiting delight's
visual judgement.** Captured by `tests/david_goliath_browser.js` in headless
Chromium (SwiftShader, High quality, `?nomerge=1`): shape/material/costume
judgement only — not device FPS, not photorealism evidence.

- `david-full.png` / `david-face.png` — youthful David in Valley light.
- `goliath-face.png` — Goliath as he appears in campaign (bronze helmet,
  1 Samuel 17:5, seated above the brow line so the face reads close up).
- `goliath-bald-beard.png` — same actor, helmet hidden in the dev capture
  only: bald scalp, full beard, scars, age lines.
- `versus.png` — true in-game scales (David 0.94, Goliath 2.25), David in
  the foreground. The height ratio is the existing boss-gameplay scale,
  exaggerated beyond "six cubits and a span" (~2.9 m); changing it is a
  gameplay/balance decision for delight, not done here.

## Honest verdict

This is **not** reference fidelity and not premium/photoreal. It is the best
achievable slice on the existing licensed base (`assets/hero2.glb`,
Quaternius Universal Base Characters, CC0 — see `CREDITS.md`) with original
shader/material/costume work only: no new assets, no spend, no primitive
toy overlays, no copied likeness, tattoo, clothing or branding. It passes
the character quality gate's "sculpted base only" rule
(`docs/CHARACTER-QUALITY-GATE.md`) so it lives in campaign, but delight's
approval of the *look* is still the gate for rolling the direction out.

What changed in-engine:

- **David (youth morph, `uFaceB.y`)**: head scaled +11% about the neck
  pivot, fuller cheeks, shorter chin, smaller nose, ~30% larger eyes,
  softer/thinner/raised brows, rounder forehead, slimmer torso/arms
  (build 0.20), warm skin, near-zero stubble, gentle default smile.
  Curly hair: the sculpted SimpleParted mesh scaled up and displaced in
  clumps in the vertex shader with cell-noise curl shading and a fringe
  dip — volume from the existing mesh, not ball primitives. Soft cloth:
  warm sand tunic, short sleeves, drape shading, reduced weave contrast.
- **Goliath (rugged morph, `uFaceB.z`)**: bald (Buzzed hair removed;
  scalp stubble shadow in the paint shader), heavier brow/jaw, broken-nose
  bend, age lines, weathered skin mottling, sweat sheen (lower roughness),
  two original pale battle scars (cheek + brow — explicitly **not** the
  reference's red tattoo/marking), full wide beard with strand/grey-fleck
  shading, bulkier torso/arms (negative build) and wider root scale,
  bigger pauldrons/breastplate/shield, wood spear shaft, darker bronze,
  larger bronze scale plates. Helmet raised off the eyes (it previously
  covered them at close range).

## Style bible — one premium stylised-realistic family

References are direction only; every shipped character is original.
Reconciling the set delight supplied:

| Reference | Take | Never take |
|---|---|---|
| David: youthful curly stylised 3D boy, large expressive eyes, warm skin, soft cloth | Youth proportions, curls, eye size/expression, warm palette, soft matte cloth | Modern sweatshirt/shorts/trainers, branding, exact face |
| Goliath: hyper-detailed bald bearded scarred photoreal warrior | Bald + heavy beard, scars, weathered skin detail, intimidation, older/rugged contrast to David | Kratos likeness, red tattoo/marking, photoreal claim |
| Samurai portrait: cinematic wet skin/cloth, disciplined warrior (unlabeled, pending mapping) | Material language: wet/sweat sheen, cloth weave, rim light, disciplined stillness, cinematic contrast | Samurai costume, topknot, swords, crest |
| Exaggerated caricature portrait in a beanie (unlabeled, pending mapping) | Expression range/personality only: side-eye, attitude, skin sheen | Caricature proportions, beanie, modern styling |
| Stylised man in modern Arsenal outfit (unlabeled, pending mapping) | Relaxed personality, expressive half-lidded eyes, clean stylised shading | Arsenal kit/branding, modern clothes, elongated proportions |
| Deborah: felt/clay stop-motion, curly hair, glasses, phone, modern sweater | Expressive joy, curly silhouette, warmth — **default: translated** into a biblical Deborah in the unified family | Literal felt/clay material, glasses, phone, modern sweater — unless delight explicitly chooses a literal felt-style Deborah (ambiguity recorded; delight to choose; not built final) |
| Esther: poised stylised fashion woman, sleek bob, layered oversized knit, wide trousers, jewellery | Regal elegance, sleek dark hair, layered robe volume, gold jewellery, calm authority → biblical queen | Modern fashion literal: knit cardigan, trousers, loafers, bob as modern cut |

Family rules:

1. **One rendering family**: stylised-realistic sculpted base, warm skin
   range, expressive eyes/brows, matte cloth vs sheened skin/metal.
   David younger/softer, Goliath older/rugged/massive, Esther poised/regal,
   Deborah warm/expressive (translated), prophets aged/weathered.
2. **Age/build ladder** via the same morph system (youth ↔ rugged ↔ age),
   not separate art styles per character.
3. **Materials**: skin gets sheen variation (dry youth, sweaty veteran,
   wet cinematic moments); cloth stays matte with weave/drape; bronze is
   dark and worn, never blown-out orange.
4. **Hair** is sculpted mesh + shader clump/strand work until licensed
   hair cards exist; silhouettes differ per hero (David curls, Goliath
   bald+beard, Esther sleek, Deborah curls translated).
5. **No modernity**: no brands, modern clothing, glasses, phones, or
   other-culture costume (samurai) in biblical characters.
6. Strict level locking, public online hidden, realism/procedural
   dev-only, no unlicensed assets, no spend — unchanged.

## Gap list (what code alone cannot close)

1. **Face fidelity**: base sculpt is an adult superhero face; youth/rugged
   morphs bend it but cannot reach the references' appeal/detail. Needs a
   licensed/original sculpt with blendshapes (quality-gate pipeline).
2. **Hair**: displaced cap mesh reads as chunky curls at close range, with
   a residual parting notch on David's hairline; beard is a sculpted mass,
   not strands. Needs hair/beard cards or a groomed sculpt.
3. **Skin**: shader mottling/scars/sheen only; no PBR albedo/normal/
   roughness detail, pores, or subsurface look (samurai/Goliath refs).
4. **Hands/feet, cloth simulation, facial acting**: unchanged base limits.
5. **Armour**: scale texture still reads patterned/pinecone on pauldrons
   close up; helmet/cheek guards are simple forms.
6. **Scale**: Goliath 2.25× is gameplay exaggeration (see above).
7. **Lighting**: Valley sun blows skin/cloth toward orange-white in
   close-ups; a cinematic key/rim pass per cutscene is future work.
8. **Missing references** (unless delight maps the unlabeled ones):
   Moses/Elijah (older prophet), Samson, Philistine soldier, Valley of
   Elah environment. Deborah literal-vs-translated and the three unlabeled
   references' character mapping are delight's calls.
9. **Esther/Deborah builds**: spec only here; not built final in this slice.

Next step: delight judges these captures — approve direction, correct it,
or choose the licensed/commissioned asset path
(`docs/VISUAL-REFERENCE-INTAKE.md` options A–E) before rollout.
