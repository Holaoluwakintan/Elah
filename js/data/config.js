// Pure configuration tables (Phase 4 extraction from game.js).
// Values are unchanged; balance/story decisions stay with delight.
export const QP = { low: { dpr: 1, shadow: 0, bloom: false, post: false, sky: 0 }, med: { dpr: 1.25, shadow: 1024, bloom: false, post: true, sky: 1 }, high: { dpr: 1.75, shadow: 2048, bloom: true, post: true, sky: 1 } };
export const PITH = 10.5, PITD = 3.6;   // Benaiah's pit: half its width, and its depth
export const ARENA_BY = { adullam: { x0: -22, x1: 22, z0: -22, z1: 22 }, elah: { x0: -30, x1: 30, z0: -16, z1: 17 }, lehi: { x0: -26, x1: 26, z0: -20, z1: 18 }, temple: { x0: -8.4, x1: 8.4, z0: -9.5, z1: 10 }, jericho: { x0: -32, x1: 32, z0: -48, z1: 22 }, moreh: { x0: -38, x1: 38, z0: -50, z1: 26 }, dan: { x0: -24, x1: 24, z0: -21, z1: 18 }, wild: { x0: -70, x1: 70, z0: -156, z1: 24 }, moab: { x0: -26, x1: 26, z0: -19, z1: 18 }, kishon: { x0: -28, x1: 28, z0: -19, z1: 18 }, beth: { x0: -28, x1: 28, z0: -23, z1: 18 }, pit: { x0: -PITH + 1.1, x1: PITH - 1.1, z0: -PITH + 1.1, z1: PITH - 1.1 } };
// Later worlds were appended to ARENA_BY beside their builders; they live
// here now so the full arena table is visible in one place.
ARENA_BY.den = { x0: -14, x1: 14, z0: -14, z1: 14 };
ARENA_BY.carmel = { x0: -24, x1: 24, z0: -32, z1: 28 };
ARENA_BY.belly = { x0: -8, x1: 8, z0: -45, z1: 35 };
ARENA_BY.jerusalem = { x0: -22, x1: 22, z0: -30, z1: 26 };

export const MUSIC_CFG = {
  adullam: { bpm: 68, root: 65.41, roots: [0, 0, 1, 0, -2, -4, 1, -2], night: true },
  elah: { bpm: 92, root: 73.42, roots: [0, 0, -4, -2, 0, 0, 1, -2] },   // D, Phrygian-dominant colour (the flat second)
  lehi: { bpm: 100, root: 82.41, roots: [0, 0, 1, 0, -4, -2, 1, -1] },  // E
  temple: { bpm: 112, root: 69.3, roots: [0, 1, 0, 1, -4, -2, 1, 0] },  // C#, darker and faster for the pillars
  wild: { bpm: 120, root: 73.42, roots: [0, 1, 0, 1, -2, -4, -2, 1] },  // D again, faster: the flight from Saul
  dan: { bpm: 86, root: 61.74, roots: [0, 0, 1, 0, -2, -4, -2, 1], night: true },
  moab: { bpm: 104, root: 65.41, roots: [0, 0, -2, 1, 0, -4, -2, 1] },  // C, Benaiah: the border of Moab and the Egyptian
  beth: { bpm: 112, root: 73.42, roots: [0, 0, -2, 1, 0, -4, -2, 1] },  // D, David's mighty men: the harvest battles
  kishon: { bpm: 108, root: 77.78, roots: [0, 0, -2, 1, 0, 1, -4, -2] },  // D#, Deborah and Barak: the charge down from Tabor
  pit: { bpm: 96, root: 58.27, roots: [0, 1, 0, 1, -2, -4, 1, 0], night: true },  // A#, the pit in time of snow: low and close
  moreh: { bpm: 84, root: 55.00, roots: [0, 0, 1, 0, -2, -4, 1, -2], night: true }, // A, Gideon's night raid: low tension, sudden bursts
  jericho: { bpm: 116, root: 65.41, roots: [0, 1, 0, 1, 2, 0, -2, 1] }, // C, Joshua: martial cadence of the seven circuits
  carmel: { bpm: 106, root: 73.42, roots: [0, 0, -2, 1, 0, -4, 1, -2] }, // D, Elijah: prophetic confrontation, fiery drone
  den: { bpm: 74, root: 51.91, roots: [0, 1, 0, 1, -2, -4, 1, 0], night: true }, // G#, Daniel: solemn subterranean acoustic echo
  jerusalem: { bpm: 114, root: 82.41, roots: [0, 0, -2, 1, 0, -2, 1, -4] }, // E, Hezekiah: massive Assyrian siege war drums
  belly: { bpm: 70, root: 43.65, roots: [0, 1, 0, -2, 1, 0, -4, -2], night: true }, // F, Jonah: deep sub-oceanic visceral pulse — enhanced
};
