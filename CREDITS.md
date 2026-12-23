# ELAH WARRIOR · Credits

Twelve levels in display/unlock order: 1 David, 2 Benaiah, 3 David's mighty men, 4 Gideon, 5 Deborah and Barak, 6 Samson, 7 Joshua, 8 Abram rescues Lot, 9 Elijah, 10 Daniel, 11 Hezekiah, 12 Jonah.

## Characters and animation
- Universal Base Characters by Quaternius (https://quaternius.com), CC0.
- Universal Animation Library by Quaternius, CC0.
- Costumes, armour, weapons, worlds, sky, weather, effects and colour grade: made in code for this game.
- Phase 2 (made in code, no new asset files): face shapes per character, blinking eyelids, moving brows and jaw (anger, pain), army helmets and headdresses (Philistine feathered crowns, Moabite and Canaanite helmets, Israelite leather helmets, Egyptian striped nemes and collar), bronze scale armour, the slow-motion finishing blow, batched gear and fires.

## Narrator
- Settings › Narrator plays a recorded voice for each story card when its file is in audio/narration/ (listed in audio/narration/manifest.json). No voice files ship yet: the script for Michael's own recording is narrator_script.txt. No AI voices.

## Music (CC0, OpenGameArt.org)
| Track file | First used for | Track | Author | Source |
|---|---|---|---|---|
| music_menu.mp3 | Main menu | A Legend Will Rise (Orchestral) | CodeManu | https://opengameart.org/content/a-legend-will-rise-orchestral |
| music_l1.mp3 | David (run 1) | Desert calmness and fighting (orchestral), Negev Fight Loop | Dizzy Crow | https://opengameart.org/content/desert-calmness-and-fighting-orchestral-141 |
| music_l2.mp3 | Samson (run 2) | Desert Mystic (dynastic Egyptian theme) | PolygonDan | https://opengameart.org/content/desertmystic-dynastic-egyptian-theme-cc0 |
| music_l3.mp3 | Abram (run 3) | Determined Pursuit (epic orchestra loop) | Emma_MA | https://opengameart.org/content/determined-pursuit-epic-orchestra-loop |
| music_l4.mp3 | Benaiah (run 4) | The Final Battle | skrjablin | https://opengameart.org/content/the-final-battle |
| music_l5.mp3 | Deborah (run 5) | War Theme | Spring Spring | https://opengameart.org/content/war-theme |
| music_l6.mp3 | Mighty men (run 6) | Battle Theme A | cynicmusic | https://opengameart.org/content/battle-theme-a |

Files: audio/music_menu.mp3 and music_l1..l6.mp3 (l = internal run number of the level the track was made for). Later levels intentionally reuse tracks for now (Joshua→l1, Gideon→l2, Daniel→l4, Elijah→l3, Hezekiah→l6, Jonah→l5; see MUSIC_BY_RUN in js/game.js) — unique scores are a pending decision. Trimmed, loudness-matched (-17 LUFS), 64 kbps MP3.

## Sound effects
- Impact Sounds and RPG Audio by Kenney (https://kenney.nl), CC0: audio/sfx_*.mp3.
- Other effects are synthesised in the browser. Short non-verbal effort sounds are procedural WebAudio (filtered oscillator + breath noise); no voice samples and no synthetic speech/narration.

## Engine
- three.js r160 (MIT).

## Scripture
King James Version (public domain).

## Realism preview assets — provenance audit complete; public gate in force
The optional realism preview (realism.html) uses additional textures,
models and an HDR environment under assets/tex, assets/mh, assets/models,
assets/real and the resized derivatives in assets/realism-low|med.
`docs/REALISM-ASSET-PROVENANCE.md` now audits every file with size and
SHA-256. Broad comments note MakeHuman (CC0) and Poly Haven material, but
no complete per-file source/author/licence record exists, so every file is
classified unverifiable. The default public web bundle and the mobile
bundle therefore exclude the realism preview and all realism-only assets.
Local development can explicitly reveal/build it; it must not ship
publicly until each file is verified or replaced with an original
procedural equivalent.
