// Pure campaign navigation over LEVEL_ORDER (Phase 4 extraction).
// Strict locking (delight, 2026-12-22): finish a level to open the next.
// SAVE.open is kept in the save shape for compatibility but never grants
// access here; only the previous level being in `done` opens a level.
export function createLevelNav(levelOrder) {
  const PLAYABLE = levelOrder.filter(x => !x.soon);
  const ORD = (run) => PLAYABLE.find(x => x.run === run);
  const NUM = (run) => PLAYABLE.findIndex(x => x.run === run) + 1;   // the level number the player sees
  const NEXT_RUN = (run) => { const i = PLAYABLE.findIndex(x => x.run === run); return i >= 0 && PLAYABLE[i + 1] ? PLAYABLE[i + 1].run : 0; };
  const PREV = (run) => { const i = PLAYABLE.findIndex(x => x.run === run); return i > 0 ? PLAYABLE[i - 1] : null; };
  // Unknown runs (corrupt save, soon card, bad QA jump) are never open:
  // i === -1 must not fall through the first-level exemption.
  const isOpen = (done, run) => { const i = PLAYABLE.findIndex(x => x.run === run); return i === 0 || (i > 0 && !!(done && done[PLAYABLE[i - 1].run])); };
  // QA direct level jump target (?bot&l=<display|key>); caller gates on ?bot.
  const qaLevel = (l) => l ? (/^\d+$/.test(l) ? PLAYABLE[+l - 1] : PLAYABLE.find(x => x.key === l)) : null;
  return { PLAYABLE, ORD, NUM, NEXT_RUN, PREV, isOpen, qaLevel };
}
// Must match GROWTH_CHAPTERS[].world: WORLD_OF previews, ch.world plays.
const GROWTH_WORLD={13:'kishon',14:'kishon',15:'carmel',16:'kishon',17:'jericho',18:'elah',19:'moab',20:'dan',21:'wild',22:'beth',23:'lehi',24:'moreh',25:'moreh',26:'jerusalem',27:'jericho',28:'jerusalem',29:'moreh',30:'kishon',31:'jerusalem',32:'kishon',33:'beth',34:'jerusalem',35:'jerusalem',36:'jerusalem'};
export const WORLD_OF = (l) => GROWTH_WORLD[l] || (l === 11 ? 'jerusalem' : l === 12 ? 'belly' : l === 10 ? 'carmel' : l === 9 ? 'den' : l === 8 ? 'moreh' : l === 7 ? 'jericho' : l === 6 ? 'beth' : l === 5 ? 'kishon' : l === 4 ? 'moab' : l === 3 ? 'dan' : l === 2 ? 'lehi' : 'elah');
