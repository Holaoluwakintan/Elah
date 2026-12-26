// Pure upgrade/wave data tables (Phase 4 extraction from game.js).
// Values, names and costs are unchanged. Covenant/relic definitions stay in
// game.js for now: their hooks close over game state, and their availability
// is a pending delight decision, so they are not pure data yet.
export const UPG1 = [
  { k: 'staff', ic: '🪵', nm: 'SHEPHERD’S STAFF', ds: '+30% staff damage', dsKey: 'upgrade.desc.staffDamage', cost: { coin: 5 }, max: 3 },
  { k: 'sling', ic: '🪨', nm: 'SMOOTH STONES', ds: '+40% sling damage, faster reload', dsKey: 'upgrade.desc.slingDamage', cost: { coin: 5 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'PHILISTINE BRONZE', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 2 }, max: 3 },
];
export const UPG2 = [
  { k: 'jaw', ic: '🦴', nm: 'THE JAWBONE', ds: '+30% jawbone damage', dsKey: 'upgrade.desc.jawDamage', cost: { coin: 7 }, max: 3 },
  { k: 'spirit', ic: '🔥', nm: 'THE NAZARITE VOW', ds: 'Spirit fills faster, stronger shockwave and heave', dsKey: 'upgrade.desc.spiritShockwave', cost: { coin: 8 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'PHILISTINE BRONZE', ds: '+30 max health, full heal (carries over)', dsKey: 'upgrade.desc.bronzeHealCarry', cost: { armour: 3 }, max: 5 },
];
export const UPG3 = [
  { k: 'sword', ic: '⚔️', nm: 'ABRAM’S SWORD', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'THE BOW', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🔥', nm: 'TRAINED SERVANTS', ds: 'Your servants hit harder and stand longer', dsKey: 'upgrade.desc.servants', cost: { coin: 7 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF ELAM', ds: '+30 max health, full heal (carries over)', dsKey: 'upgrade.desc.bronzeHealCarry', cost: { armour: 3 }, max: 5 },
];
export const UPG5 = [
  { k: 'sword', ic: '⚔️', nm: 'BARAK’S SWORD', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'THE BOW', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'TEN THOUSAND MEN', ds: 'Your men hit harder and stand longer', dsKey: 'upgrade.desc.men', cost: { coin: 7 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF ISRAEL', ds: '+30 max health, full heal (carries over)', dsKey: 'upgrade.desc.bronzeHealCarry', cost: { armour: 3 }, max: 5 },
];
export const UPG7 = [
  { k: 'sword', ic: '⚔️', nm: 'JOSHUA\'S SWORD', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'THE BOW', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'MEN OF ISRAEL', ds: 'Your men hit harder and stand longer', dsKey: 'upgrade.desc.men', cost: { coin: 7 }, max: 3 },
  { k: 'spirit', ic: '🔥', nm: 'THE ARK\'S POWER', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 8 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF CANAAN', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 3 }, max: 5 },
];
export const UPG8 = [
  { k: 'sword', ic: '⚔️', nm: 'GIDEON\'S SWORD', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'THE BOW', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'THE THREE HUNDRED', ds: 'Your men hit harder and stand longer', dsKey: 'upgrade.desc.men', cost: { coin: 7 }, max: 3 },
  { k: 'spirit', ic: '🔥', nm: 'TORCH OF THE LORD', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 8 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF MIDIAN', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 3 }, max: 5 },
];
export const WAVES = [
  { name: 'WAVE 1 · PHILISTINE ADVANCE SCOUTS', list: [['phil', -3, -12], ['phil', 3, -14], ['phil', 0, -20]] },
  { name: 'WAVE 2 · THE VANGUARD & CAPTAIN', list: [['phil', -8, -24], ['phil', 8, -24], ['captain', 0, -28], ['phil', -20, -10], ['phil', 20, -10]] },
  { name: 'WAVE 3 · THE HOST OF GATH', list: [['phil', -8, -30], ['phil', 8, -30], ['captain', -14, -32], ['captain', 14, -32], ['phil', -26, 2], ['phil', 26, 4], ['phil', 0, -36]] },
];
export const WAVES2 = [
  { name: 'LEHI · THE PHILISTINES SHOUT', list: [['phil', -5, -27], ['phil', 4, -28], ['phil', 11, -25], ['phil', -12, -24], ['phil', 0, -32]] },
  { name: 'WAVE 2 · ARCHERS ON THE RIDGE', list: [['phil', -8, -28], ['phil', 8, -28], ['archer', -20, -25], ['archer', 20, -25], ['phil', 0, -31], ['archer', 0, -35], ['captain', -26, -6]] },
  { name: 'WAVE 3 · THE SHIELD WALL', list: [['shield', -6, -27], ['shield', 6, -27], ['captain', 0, -31], ['archer', -22, -22], ['archer', 22, -22], ['phil', -31, 4], ['phil', 31, 6], ['phil', 0, -36], ['shield', 12, -30]] },
];
export const WAVES3 = [
  { name: 'DAN · BY NIGHT, THE CAMP SLEEPS', list: [['phil', -14, -16], ['phil', 13, -17], ['phil', -4, -23], ['phil', 6, -24], ['archer', 0, -27]] },
  { name: 'FREE THE CAPTIVES · 0 / 3', captives: true, list: [['phil', -18, -8], ['phil', 18, -6], ['archer', -8, -24], ['archer', 9, -24], ['phil', 5, -21], ['phil', -2, -25], ['captain', 0, -28]] },
  { name: 'HE DIVIDED HIMSELF AGAINST THEM', divided: true, list: [['shield', -6, -24], ['shield', 7, -24], ['captain', 0, -27], ['archer', -20, -18], ['archer', 20, -17], ['phil', -26, 2], ['phil', 26, 4], ['phil', -26, -8], ['phil', 26, -6], ['shield', -12, -27]] },
];
export const WAVES4 = [
  { name: 'MOAB · RAIDERS ON THE BORDER', list: [['phil', -10, -15], ['phil', 9, -16], ['phil', -2, -20], ['archer', 4, -22], ['phil', -24, 2], ['phil', 24, 0], ['captain', 0, -18], ['archer', -6, -22]] },
  { name: 'THE TWO LIONLIKE MEN OF MOAB', list: [['lionman', -4, -17], ['lionman', 5, -18], ['phil', -14, -12], ['phil', 14, -12], ['archer', -8, -21], ['archer', 9, -21], ['shield', -2, -20], ['phil', -24, 4], ['phil', 24, 2]] },
];
export const WAVES6 = [
  { name: 'THE HOST COMES AGAINST ADINO', horde: true, list: [['phil', -10, -18], ['phil', -6, -20], ['phil', -2, -21], ['phil', 2, -21], ['phil', 6, -20], ['phil', 10, -18], ['phil', -24, -6], ['phil', 24, -6], ['captain', 0, -22], ['phil', -24, 4], ['phil', 24, 4], ['archer', -14, -21]] },
  { name: 'THEY COME ON IN THEIR HUNDREDS', horde: true, list: [['phil', -12, -19], ['phil', -8, -21], ['phil', -4, -22], ['phil', 0, -22], ['phil', 4, -22], ['phil', 8, -21], ['phil', 12, -19], ['captain', -6, -22], ['captain', 6, -22], ['shield', 0, -20], ['phil', -25, -2], ['phil', 25, -2], ['phil', -25, 8], ['phil', 25, 8], ['archer', 14, -21], ['archer', -16, -20]] },
];
export const UPG6 = [
  { k: 'sword', ic: '⚔️', nm: 'DAVID’S SWORD', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'A BOW OF STEEL', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'THE MIGHTY MEN', ds: 'Adino, Eleazar and Shammah hit harder and stand longer', dsKey: 'upgrade.desc.mightyMen', cost: { coin: 7 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF ISRAEL', ds: '+30 max health, full heal (carries over)', dsKey: 'upgrade.desc.bronzeHealCarry', cost: { armour: 3 }, max: 5 },
];
export const WAVES5 = [
  { name: 'THE HOST OF SISERA', list: [['phil', -10, -15], ['phil', 9, -16], ['phil', -2, -18], ['archer', 5, -20], ['phil', -24, 0], ['phil', 24, 2], ['captain', 0, -17]] },
  { name: 'THEY GATHER AT KISHON', list: [['shield', -6, -16], ['shield', 7, -16], ['captain', 0, -18], ['archer', -14, -17], ['archer', 14, -17], ['phil', -24, 4], ['phil', 24, 6], ['phil', -22, -10], ['phil', 22, -10]] },
];
export const UPG9 = [
  { k: 'spirit', ic: '🙏', nm: 'PRAYER OF DANIEL', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 6 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'FAITH OF DANIEL', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 2 }, max: 5 },
];
export const UPG10 = [
  { k: 'spirit', ic: '🔥', nm: 'MANTLE OF THE TISHBITE', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 7 }, max: 3 },
  { k: 'staff', ic: '🪵', nm: 'PROPHETIC STAFF', ds: '+30% staff strike damage', dsKey: 'upgrade.desc.staffStrike', cost: { coin: 6 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'FAITH OF CARMEL', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 3 }, max: 5 },
];
export const UPG12 = [
  { k: 'staff', ic: '🗡️', nm: 'LEVIATHAN BONE BLADE', ds: '+30% bone blade slash damage', dsKey: 'upgrade.desc.boneBlade', cost: { coin: 6 }, max: 3 },
  { k: 'spirit', ic: '🙏', nm: 'CRY FROM THE DEEP', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 7 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'FAITH IN AFFLICTION', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 2 }, max: 5 },
];
export const UPG11 = [
  { k: 'sword', ic: '⚔️', nm: 'SWORD OF THE HOUSE OF DAVID', ds: '+30% sword strike damage', dsKey: 'upgrade.desc.swordStrike', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'BOWMEN OF JUDAH', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'ROYAL GUARD OF ZION', ds: 'Your royal guard hits harder and stands longer', dsKey: 'upgrade.desc.royalGuard', cost: { coin: 7 }, max: 3 },
  { k: 'spirit', ic: '✨', nm: 'ZEAL OF THE LORD OF HOSTS', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 8 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF THE TEMPLE', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 3 }, max: 5 },
];

export const UPG13 = [ /* §104 Books II-III: generic host names, sword/bow/men/spirit tracks STATS reads */
  { k: 'sword', ic: '⚔️', nm: 'SWORD OF THE HOST', ds: '+30% sword damage', dsKey: 'upgrade.desc.swordDamage', cost: { coin: 6 }, max: 3 },
  { k: 'bow', ic: '🏹', nm: 'THE BOW', ds: '+40% arrow damage, faster draw', dsKey: 'upgrade.desc.bowDamage', cost: { coin: 6 }, max: 3 },
  { k: 'men', ic: '🛡️', nm: 'MEN OF THE HOST', ds: 'Your men hit harder and stand longer', dsKey: 'upgrade.desc.men', cost: { coin: 7 }, max: 3 },
  { k: 'spirit', ic: '🔥', nm: 'ZEAL OF THE LORD OF HOSTS', ds: 'Spirit fills 25% faster per level', dsKey: 'upgrade.desc.spiritFaster', cost: { coin: 8 }, max: 3 },
  { k: 'bronze', ic: '🛡️', nm: 'BRONZE OF THE HOST', ds: '+30 max health, full heal', dsKey: 'upgrade.desc.bronzeHeal', cost: { armour: 3 }, max: 5 },
];
// Run -> upgrade table. Run 4 (Benaiah) intentionally falls back to UPG1,
// matching the previous setLevelUI ternary exactly.
export function upgradeTableForRun(run) {
  return run >= 13 ? UPG13 /* §104 Books II-III sell the sword/bow/men tracks their labels and STATS use */
    : run === 11 ? UPG11 : run === 12 ? UPG12 : run === 10 ? UPG10
    : run === 9 ? UPG9 : run === 8 ? UPG8 : run === 7 ? UPG7 : run === 6 ? UPG6
    : run === 5 ? UPG5 : run === 3 ? UPG3 : run === 2 ? UPG2 : UPG1;
}
// Runs 7-12 are flow-driven, never David waves.
export function wavesForRun(run) {
  return run === 6 ? WAVES6 : run === 5 ? WAVES5 : run === 4 ? WAVES4
    : run === 3 ? WAVES3 : run === 2 ? WAVES2 : run === 1 ? WAVES : [];
}
