# ELAH character commission / licensed-asset brief

Status: preparation only. No artist has been contacted, no asset bought,
and no spend is authorised by this document. Delight must approve budget,
route, and final visual direction before outreach or purchase.

## Why this brief exists

Scripted/procedural character work has reached an honest ceiling of about
**4/10 against delight's references**. The current David, Goliath, Deborah,
and Esther prototypes prove proportions, rigging, LODs, animation plumbing,
and Three.js loading. They do not provide premium faces, hair, skin, cloth,
or character appeal. More card/ribbon tweaks are not the next step.

The next quality jump requires one of:

1. commissioned original character art;
2. licensed models that explicitly permit ELAH's web/mobile distribution;
3. a hybrid: licensed base bodies plus commissioned heads, hair, costumes,
   textures, and animation polish.

## Visual target

One unified **stylised-realistic** family, not a mixture of unrelated
render styles:

- **David:** youthful, warm, expressive, curly-haired; soft skin and cloth;
  clear eyes and facial appeal; shepherd clothing, sling and staff. He must
  not read as a muscular adult superhero or a toy mannequin.
- **Goliath:** original massive Philistine champion; bald, heavily bearded,
  scarred and weathered; intimidating detailed skin/armour. Do not copy
  Kratos' likeness or red tattoo.
- **Deborah:** adult biblical judge/prophet with expressive joyful authority,
  textured curly hair, woven headband and layered shawl/robe. Delight still
  needs to confirm translated biblical direction versus literal felt style;
  the translated version is the current default. No glasses/phone/modern
  sweater in the default route.
- **Esther:** poised biblical queen; sleek dark hair, calm royal authority,
  layered robe/mantle, gold jewellery/circlet and sceptre. Translate the
  reference's elegance, not its modern fashion literally.
- **Still missing references:** Moses/Elijah, Samson, Philistine soldier,
  and Valley of Elah environment. Do not finalise those characters from
  guesswork if delight intends to supply references.
- **Unlabelled references:** samurai, beanie caricature, and Arsenal-clad
  character are material/expression/personality references only until
  delight maps them. Do not copy modern brands/clothing, samurai costume,
  or caricature proportions into biblical characters.

All characters must share lighting, skin/cloth material quality, camera
treatment, and environment standard. Jesus must not become a hack-and-slash
combat avatar; any future inclusion needs reverent non-combat design.

## Recommended commission structure

### Phase A — paid visual slice, one character

Start with **David only**. This limits risk and establishes the style bible
before paying for a cast.

Deliverables:

- concept sheet: front/side/back, face close-up, costume layers, palette;
- high-poly sculpt and game-ready retopology;
- UVs and PBR maps: base colour, normal, roughness, AO/curvature where used;
- hair cards/groom suitable for real-time rendering;
- eyes, brows, lashes, teeth/tongue if visible in close-ups;
- facial blendshapes: blink, brow raise/furrow, jaw open, smile, grimace,
  shout/prayer expression;
- rig with fingers and twist bones; deformation tests at shoulder, elbow,
  hip, knee, neck, and wrist extremes;
- costume as separate named meshes where practical;
- LOD0/LOD1/LOD2;
- GLB exports plus source files;
- turntable and in-engine captures at face, hands, full-body, and gameplay
  camera distances.

Acceptance gate: delight approves David's face, age, hair, costume, and
overall appeal before Goliath or the wider cast is commissioned.

### Phase B — David + Goliath pair

Add Goliath using the approved David style/lighting standard. Test scale,
silhouette, armour, beard, spear/shield, boss introduction, and versus
staging in the Valley.

### Phase C — Deborah + Esther

Commission after delight confirms Deborah's direction. Both need distinct
female faces/bodies, hair, costume silhouettes, jewellery, and expressions;
they must not be male-base variants.

### Phase D — supporting cast and enemies

Only after references and budget are settled: Moses/Elijah, Samson,
Philistine soldier, Mighty Men variants, and enemy families. Reuse approved
bodies/rigs/costume systems where it does not make characters look cloned.

## Technical specification for quotes

Ask every artist/vendor to quote against the same specification:

- Engine: Three.js WebGL, web/PWA and Capacitor Android.
- Format: binary glTF (`.glb`), metres, Y-up, character facing +Z unless
  the integration test proves another convention is required.
- Hero LOD0 target: 25k–40k triangles; Goliath may justify 38k–52k.
- Enemy LOD0 target: 8k–15k triangles, instancing-friendly.
- LOD1/LOD2 supplied, with silhouette and hair preserved as far as possible.
- Draw calls: ideally no more than 8 per hero before weapons/props.
- Textures: 2K hero atlas maximum unless justified; 1K hair alpha; KTX2
  derivatives after visual QA; no uncompressed texture sprawl.
- Materials: glTF metallic-roughness PBR; named materials; alpha-tested
  hair, not fragile transparent sorting where avoidable.
- Rig: 60+ deform bones preferred, fingers, twist bones, clear bone names,
  no negative-scale tricks, documented rest pose.
- Facial: 18–24 blendshapes preferred; eye meshes and blink/gaze support.
- Animation: quote separately for idle, walk, run, attack, sling, dodge,
  parry, hit, death, victory, and prayer; state whether mocap is licensed
  for commercial game redistribution in compiled form.
- Source files: Blender `.blend` preferred, plus sculpt/texture sources,
  export settings, and a licence/provenance manifest.
- Performance evidence: triangle/draw-call/texture-memory report and a
  low-end Android test plan. SwiftShader screenshots are not device proof.

## Licensed-asset shortlist criteria

Do not shortlist by screenshots alone. A candidate fails unless the licence
and files pass every applicable check:

1. **Commercial game use** on web, PWA, Android, and future iOS.
2. **Compiled redistribution** inside a downloadable game is allowed.
3. **Web GLB exposure:** the licence must tolerate assets being delivered to
   browsers; if it requires non-extractable formats, it is unsuitable for
   the public web build unless a technical/legal solution is approved.
4. **Modification:** resculpting, retexturing, costume changes, retopology,
   LOD generation, compression, and animation retargeting allowed.
5. **No standalone resale/redistribution** of the raw asset by ELAH; ELAH
   must also avoid publishing source files publicly.
6. **Seat/team scope:** who may edit, build, and publish; contractor access;
   transfer if the project changes ownership.
7. **Source provenance:** creator, purchase record, licence version/date,
   included third-party textures/fonts/animations, and AI-generated content
   disclosure where relevant.
8. **Character originality:** no celebrity likeness, copyrighted character,
   modern brand, or reference-image copy.
9. **Technical fit:** rig, blendshapes, UVs, PBR maps, hair, LODs, file
   size, draw calls, and Three.js import test.
10. **Exit risk:** if the vendor disappears, ELAH still has source files and
    perpetual rights for shipped versions.

Prefer CC0/CC-BY with clear provenance, direct written permission, or a
commission contract assigning/licensing all needed rights. Marketplace
licences that only allow use inside a proprietary engine or forbid web
asset delivery need explicit review before purchase.

## Artist/vendor scoring sheet

Score each candidate 0–5 and require evidence, not promises:

| Area | Evidence to request |
|---|---|
| Face appeal | Unlit and lit close-ups, expressions, eyes/teeth |
| Hair/beard | Real-time cards/groom at gameplay distance, alpha sorting |
| Anatomy/hands | Full-body turntable, hands/feet close-ups, deformation poses |
| Costume | Layered cloth/leather/bronze, seams, folds, secondary motion plan |
| PBR | Texture sheets, material breakdown, skin/cloth/metal separation |
| Rig/animation | Bone list, blendshape list, walk/combat/prayer clips |
| Mobile optimisation | LODs, draw calls, texture memory, Android capture |
| Licence/source | Draft terms, source-file list, provenance manifest |
| Process | Milestones, revision count, communication, schedule |
| Price | Fixed quote by phase, kill fee, extra revision/animation rates |

Reject candidates who cannot show real-time game characters, only offline
renders; who will not provide source files; or whose licence leaves web
distribution ambiguous.

## Contract points to settle before work

- exact characters, costumes, props, animations, LODs, and file formats;
- reference images are inspiration only; final characters must be original;
- ownership or perpetual licence, including sequels/updates/marketing;
- source-file delivery and archive format;
- milestone approvals: concept, sculpt, retopo/UV, texture/hair, rig,
  animation, in-engine acceptance;
- revision rounds included at each milestone and cost of extra rounds;
- schedule, delay handling, kill fee, and payment tied to accepted files;
- warranty that assets are original/licensed and do not infringe likeness,
  trademark, or copyright;
- disclosure of subcontractors, stock assets, mocap libraries, and AI tools;
- confidentiality and whether the artist may post work-in-progress;
- final acceptance in ELAH's Three.js build, not only in Blender/Marmoset.

## Budget decision needed from delight

No budget has been approved. Ask for quotes in separable tiers:

- **Tier 1:** David head/hair/texture rescue on an approved base.
- **Tier 2:** complete David visual slice.
- **Tier 3:** David + Goliath pair.
- **Tier 4:** Deborah + Esther.
- **Tier 5:** supporting cast/enemies and animation package.

Each quote should separate modelling, texturing, hair, rigging,
blendshapes, animation, LODs, source files, and revisions. That prevents a
low headline price hiding missing rig/animation/licence rights.

## Acceptance tests in ELAH

Before any commissioned/licensed character enters campaign:

1. GLB loads in the repo's Three.js version with zero console errors.
2. Face/hands/full-body close-ups pass delight's visual approval.
3. Prayer, sling, attack, dodge, parry, hit, death, and victory poses do
   not collapse shoulders, wrists, fingers, hair, or costume.
4. Hair/beard alpha sorting is stable against sky, brook, banners, and
   other characters.
5. LOD switching does not pop face/hair/costume identity.
6. Public/mobile bundles include only approved final assets; prototypes and
   source files stay excluded.
7. Low-end Android and iPhone Safari device tests measure load, FPS, heat,
   and memory. Bot/headless evidence is not a substitute.
8. Licence/provenance record is committed with the asset manifest.

## Licensed-source shortlist order

1. **Commissioned original work on a CC0 base — preferred.** Current bases
   include Quaternius Universal Base Characters for the campaign hero and
   MPFB/MakeHuman CC0 assets for prototypes. Archive the exact licence text
   shown at download for every pack; a later licence-page change must not
   leave provenance ambiguous.
2. **CC0/CC-BY listings only**, checked item by item. CC-BY requires credit,
   licence link, and change note. Editorial, CC BY-NC, and CC BY-ND assets
   fail ELAH's commercial/modification needs; CC BY-SA creates share-alike
   obligations for derivatives.
3. **Mixamo:** animation reference/library candidate only until written
   clarity covers clips shipped inside downloadable web GLBs. Raw files
   must not be redistributed as standalone assets, and AI/ML training use
   is prohibited.
4. **Reallusion, Daz, MetaHuman:** only with written clarification for
   extractable web GLB distribution. Their standard routes generally
   require integrated/non-extractable content or restrict source-format
   distribution; MetaHuman is also heavier and more photoreal than ELAH's
   stylised family/mobile budget.
5. **Avoid for heroes unless CC0/CC-BY or written web-GLB permission:**
   ordinary Fab Standard, Unity Asset Store, CGTrader, and TurboSquid
   royalty-free models. Their standard terms generally bar stand-alone or
   extractable redistribution, or require proprietary/encrypted containment.

The decisive licence question is not merely “commercial use?” Ask in
writing: **“May this asset ship as a downloadable GLB in a free/commercial
web/PWA and Android game, be cached by browsers, and sit in a possibly
public repository?”** Anything short of a written yes is a no. Do not treat
encryption/obfuscation as a workaround without the licensor's agreement.

## Indicative budget questions

Published outsourcing guides vary widely by region and quality; use these
only to frame delight's ceiling, not as quotes:

- marketplace model-only floor: roughly US$100–800 depending on stylised
  versus realistic, before rigging/PBR/animation and with higher IP/quality
  risk;
- rigged mobile/stylised hero: roughly US$1,000–5,000 per character in
  many studio guides, with lower regional ranges possible;
- photoreal hero: roughly US$4,000–20,000+;
- rigging alone: roughly US$500–2,500;
- animation: roughly US$200–1,500 per clip.

Decision framing:

- **Under about US$1,000 total:** one paid David head/hair/texture test on
  a CC0 base; do not promise a finished pair.
- **About US$1,500–4,000 per hero:** David + Goliath vertical slice may be
  realistic with shared rig/animation savings, subject to quotes.
- **Cast-wide budget:** Deborah, Esther, Samson, prophets, soldiers, and
  animation package after the David/Goliath gate passes.

## Decisions still needed

- Budget ceiling and preferred route: commission, licensed assets, hybrid,
  or continue with current stylised campaign characters for beta.
- Deborah translated biblical versus literal felt style.
- Mapping for the unlabelled samurai/beanie/Arsenal references.
- References for Moses/Elijah, Samson, Philistine soldier, and Valley.
- Goliath final gameplay height and David age/appearance approval.
- Device floor for texture/triangle budgets.
