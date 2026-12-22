#!/usr/bin/env python3
"""Build tiered realism texture derivatives (Phase 6).

Low must not download High textures. This creates deterministic resized
copies under assets/realism-low/ and assets/realism-med/, mirroring the
source paths used by js/realism.js. Originals are untouched (High tier).
Run: python3 scripts/build_realism_textures.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCES = [
    *[f"assets/tex/{k}_{s}.jpg" for k in
      ["ground", "slope", "brook", "linen", "wool", "leather", "metal"]
      for s in ["d", "n", "r"]],
    "assets/real/tex/scales_n.png",
    "assets/real/olive_d.jpg",
    "assets/real/olive_a.jpg",
    "assets/real/sky_goegap.jpg",
    *[f"assets/mh/{k}.jpg" for k in
      ["skin_y", "skin_m", "eye", "hair_short_d", "hair_crop_d",
       "hair_curly_d", "brows_d", "lashes_d", "skin_n", "hair_short_a",
       "hair_crop_a", "hair_curly_a", "brows_a", "lashes_a", "beard_m_a"]],
]
# Max dimension per tier; olive atlas keeps 8 views (width is the long axis).
CAPS = {"realism-low": 512, "realism-med": 1024}
SPECIAL = {
    "assets/real/olive_d.jpg": {"realism-low": 1024, "realism-med": 2048},
    "assets/real/olive_a.jpg": {"realism-low": 1024, "realism-med": 2048},
    "assets/real/sky_goegap.jpg": {"realism-low": 1024, "realism-med": 2048},
}

for tier, cap in CAPS.items():
    total = 0
    for rel in SOURCES:
        src = ROOT / rel
        dst = ROOT / "assets" / tier / Path(rel).relative_to("assets")
        dst.parent.mkdir(parents=True, exist_ok=True)
        limit = SPECIAL.get(rel, {}).get(tier, cap)
        with Image.open(src) as im:
            im = im.convert("RGB")
            if max(im.size) > limit:
                scale = limit / max(im.size)
                im = im.resize((max(1, round(im.width * scale)),
                                max(1, round(im.height * scale))),
                               Image.LANCZOS)
            if dst.suffix.lower() == ".png":
                im.save(dst, optimize=True)
            else:
                im.save(dst, quality=72, optimize=True, progressive=False)
        total += dst.stat().st_size
    print(f"{tier}: {len(SOURCES)} textures, {total} bytes")
