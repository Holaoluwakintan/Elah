# Character reference slice (David / Goliath / Deborah / Esther) + style bible

Status: **in-engine prototype slice built 2026-12-23; character-reference
pass same day (below), awaiting delight's visual judgement.** Captured by `tests/david_goliath_browser.js` in headless
Chromium (SwiftShader, High quality, `?nomerge=1`): shape/material/costume
judgement only — not device FPS, not photorealism evidence.

- `david-full.png` / `david-face.png` — youthful David in Valley light.
- `goliath-face.png` — Goliath as he appears in campaign (bronze helmet,
  1 Samuel 17:5, seated above the brow line so the face reads close up).
- `goliath-bald-beard.png` — same actor, helmet hidden in the dev capture
  only: bald scalp, full beard, scars, age lines.
- `deborah-face.png` / `deborah-full.png` — Deborah translated (delight's
  default): adult biblical prophetess/judge, curly silhouette visible under
  a woven headband, warm layered shawl; no felt, glasses or phone.
- `esther-face.png` / `esther-full.png` — Esther translated: sleek dark
  hair, low gold circlet, layered mantle volume, gold collar/jewellery and
  a golden sceptre (Esther 4:11); no modern fashion, veil cap or weapon.
- `versus.png` — true in-game scales (David 0.94, Goliath 2.25), David in
  the foreground, staged on the flattest nearby patch and seated on the
  footprint-minimum ground so neither floats (foot-bone offsets and patch
  height range are in `report.json`). The height ratio is the existing boss-gameplay scale,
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

## Character-reference pass (2026-12-23, second iteration)

Against the honest flaws of the first slice (David adult/chunky hair;
Goliath beard mass, pinecone armour, orange light, floating pose, spear
scale), within the same CC0 base and with no new assets/draw calls:

- **David younger, finer curls**: head morph +13.5%, larger eyes, shorter
  chin, smaller nose, tapering jaw, softer brows, slimmer build (0.29) and
  root proportions; hair volume reduced and displaced with smooth
  continuous curl waves instead of blocky hash cells, finer fragment curl
  shading, warmer brown hair, deeper sand tunic so cloth stops blowing out.
- **Goliath beard/armour**: beard scale 1.55→1.44 with strand grooves carved
  into the mass, pointed strand tips, high-frequency strand/grey-fleck
  shading; armour plates roughly doubled in size with seams only at the
  lower edge and far lower contrast (paint shader and canvas texture),
  darker worn bronze, smaller pauldrons.
- **Neutral cinematic Valley light**: Elah sun/hemi/fog/grade desaturated
  and exposure lowered (4.55→3.95 sun, 1.17→1.09 exposure, saturation
  1.18→1.08); hero fill light neutralised. Campaign-wide but moderate —
  the Valley is still golden, skin/cloth keep their own colour.
- **Grounded pose + spear scale**: versus staging scans for the flattest
  patch away from the brook and seats each actor on footprint-minimum
  ground; Goliath's spear went from a 5.9 m log to ~3.4 m shaft with a
  smaller dark head, shield 1.8 m→1.5 m across, and the back-javelin cone
  (previously floating detached) now sits on its shaft end. Named heroes
  (David/Goliath/Deborah/Esther) no longer drift with seeded
  build/beard/accessory variation, so their identity is consistent.
- **Deborah/Esther translations applied** to looks/gear (see captures
  above). This also fixed real bugs: Esther previously had a random seeded
  face, default stubble shadow, a tall reed crown, a spear and a tabret;
  Deborah/Esther both wore a veil cap hiding their hair.

Still honest limits: the base sculpt is an adult superhero face, so David
reads young-adult rather than a boy and Deborah/Esther share the same
underlying face family; hair/beard are displaced sculpted masses with
shader strands, not hair cards; the Long hair mesh reads ropey at close
range; armour still scallops on pauldrons; no PBR skin detail. Closing
those needs the licensed/commissioned pipeline in the gap list below.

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
7. **Lighting**: Valley grade neutralised in the reference pass; a true
   per-cutscene key/rim pass is still future work.
8. **Missing references** (unless delight maps the unlabeled ones):
   Moses/Elijah (older prophet), Samson, Philistine soldier, Valley of
   Elah environment. Deborah literal-vs-translated and the three unlabeled
   references' character mapping are delight's calls.
9. **Esther/Deborah builds**: translated defaults now built in-engine
   (captures above); delight can still overrule toward literal readings.

Next step: delight judges these captures — approve direction, correct it,
or choose the licensed/commissioned asset path
(`docs/VISUAL-REFERENCE-INTAKE.md` options A–E) before rollout.
