# Character asset pipeline options (researched 2026-12-23)

Recommendation: MPFB2/MakeHuman CC0 base in Blender, spend only on original
head sculpt, hair/beard cards, skin/armour texturing and rig polish if
commissioning. Marketplace sculpts are risky for open web GLB: CGTrader,
TurboSquid and Daz licences generally require proprietary/non-extractable
game formats; Fab forbids standalone redistribution. Prefer CC0/CC-BY or
written seller permission for downloadable GLB.

Sources: https://extensions.blender.org/add-ons/mpfb/ ·
https://static.makehumancommunity.org/about/license.html ·
https://www.blender.org/about/license/ ·
https://help.cgtrader.com/hc/en-us/articles/360015124437-Royalty-Free-License ·
https://www.daz3d.com/blog/daz-3d-interactive-license ·
https://support.fab.com/s/article/license-and-pricing ·
https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html ·
https://gltf-transform.dev/

## Target spec
David 1.62–1.68m, 6.2–6.5 head units, eyes ~1.15x; Goliath gameplay
2.45–2.65m recommended (delight decides textual vs gameplay height),
7.5–8 head units. LOD0 David 28–38k tris, Goliath 38–52k; ≤8 draw calls;
2048 main atlas + 1024 hair/beard alpha; KTX2; ≤65/75 deform bones;
ship 18–24 facial blendshapes; LODs at 12/25m; p95 ≤33ms on delight's
named mid-range Android, 60fps desktop. Pair initial download ≤8MB.

## Options (estimates, not quotes)
| Route | Cost | Licence/risk |
|---|---:|---|
| MPFB2 + Blender DIY | $0 | CC0 core; skill bottleneck |
| DIY + narrow commission heads/hair/textures | ~$300–800 | IP assignment + source .blend required |
| Full commission pair | ~$1,200–3,000 low-cost region; $3–8k studio | milestones/originality warranty |
| Character Creator 5 | $299 perpetual / $99yr + packs | verify pack GLB terms |
| MetaHuman decimate | $0 under $1M revenue | photoreal mismatch, pipeline heavy |
| Fab CC0/CC-BY only | $0–150 | rig/blendshapes often missing |
| CGTrader/TurboSquid/Daz | avoid | non-extractable clauses vs web GLB |

Mixamo animations royalty-free commercial; Cascadeur Indie $19/mo optional.
No spend/install without delight approval. Original Goliath: no Kratos
likeness/red tattoo. Deborah translated default; Esther translated regal.
