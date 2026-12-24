// Growth round 2: original procedural biome kits, chapter card art,
// WebAudio motifs and Yoruba/English key-UI strings for all 36 chapters.
// No external assets. Pure data + builders that receive THREE from game.js,
// so this module stays unit-testable in Node without a WebGL context.

const B = (family, sky, fog, ground, accent, deep, weather, hazard, props, motif, icon, terrain = family) =>
  ({ family, sky, fog, ground, accent, deep, weather, hazard, props, motif, icon, terrain });

// sky/fog/ground/accent/deep are hex colours; motif = [rootHz, bpm, scaleSteps]
export const BIOMES = {
  // Book I (runs 1-12): unique card art, motif and dressing per chapter.
  1: B('elah-valley',0xf2c98a,0xe8d2a8,0x9a7a44,0xffb84a,0x4a3418,'golden-dust','The brook runs between two armies.',['valley','stones','scrub','banners','foam'],[196,76,[0,2,4,7,9]],'🪨','valley'),
  2: B('dagon-house',0x8a6a72,0xa8847c,0x7a5c48,0xd84a3a,0x2c1c22,'temple-smoke','Dagon pillars bear the roof.',['columns','curtains','lamps','rubble','banners'],[146,88,[0,1,5,7,8]],'🏛','street'),
  3: B('dan-night',0x24304e,0x34405e,0x4a4438,0xffc86a,0x121826,'night-wind','Torches mark the kings’ camp at Dan.',['tents','fires','banners','scrub','stones'],[164,92,[0,2,3,7,10]],'🌙','path'),
  4: B('moab-pit',0xd8c49a,0xe4d4ae,0xa8895c,0xb44a2a,0x4a3420,'pit-dust','Snow, stone and a lion in the pit.',['rocks','stones','scrub','banners','rubble'],[174,84,[0,3,5,7,10]],'🦁','pit'),
  5: B('kishon',0x9fc4d8,0xbcd4dc,0x6a7a4a,0x2a7a9a,0x2e3c2a,'river-storm','The Kishon rises against chariots.',['river','willows','foam','banners','stones'],[185,96,[0,2,4,7,11]],'🌧','river'),
  6: B('pasdammim',0xe8c898,0xdcc49c,0x8a6f42,0xe8a83a,0x3c2a14,'barley-wind','Shammah stands in the barley field.',['valley','wheat','banners','stones','fires'],[207,90,[0,2,5,7,9]],'🌾','field'),
  7: B('jericho-wall',0xf0d8a8,0xe8d8b4,0xb09a6c,0xc86a2a,0x4c3820,'wall-dust','Trumpets circle the wall of stone.',['wall','gate','tower','banners','rubble'],[175,72,[0,2,4,5,7]],'🎺','wall'),
  8: B('moreh-night',0x2c3654,0x3c4664,0x54503e,0xffd24a,0x161c2c,'torch-night','Three hundred torches in the night raid.',['tents','fires','lamps','banners','scrub'],[220,100,[0,2,3,7,9]],'🔥','path'),
  9: B('lions-den',0x4c4438,0x5e5648,0x6a5e4c,0xffc86a,0x1c1812,'den-dust','Lions circle in the sealed den.',['cells','chains','torches','rocks','stones'],[138,64,[0,1,5,7,8]],'🦁','den'),
  10: B('carmel',0xb8d4e8,0xcce0e8,0x7a7a52,0xff8a2a,0x36301e,'fire-from-heaven','Water in the trench; fire from heaven.',['peak','stones','lightrays','banners','fires'],[247,80,[0,2,4,7,11]],'⚡','altar'),
  11: B('jerusalem-siege',0xd8c8a8,0xe0d4b8,0x9a8a68,0xb08a4a,0x40341e,'siege-dust','Assyria camps outside Jerusalem’s wall.',['wall','tower','gate','banners','stones'],[155,86,[0,3,5,7,10]],'🛡','wall'),
  12: B('great-fish',0x2e5a6e,0x3e6e7e,0x7a4a52,0x7ad4c8,0x142c36,'deep-sea','Out of the belly of the deep.',['waves','coral','foam','rocks','lightrays'],[131,68,[0,2,3,7,8]],'🐋','sea'),
  13: B('nile',      0x9fd4e8, 0xc8e2d8, 0x8a6a3a, 0x2a8a6a, 0x5a3a1a, 'river-mist', 'Brick kilns flare beside the reed beds.', ['reeds','bricks','kilns','palm','bush'], [196, 72, [0,2,3,7,10]], '🌿'),
  14: B('redsea',    0x7ab8d8, 0xa8d0e0, 0xd8c090, 0x1a6a9a, 0x0a3a5a, 'sea-spray', 'Walls of water tower on both sides.', ['waterwalls','coral','chariot','foam','banner'], [174, 84, [0,3,5,7,10]], '🌊'),
  15: B('sinai',     0x3a3a5a, 0x5a5a7a, 0x6a5a4a, 0xffd24a, 0x2a2018, 'thunder', 'Lightning strikes the mountain crown.', ['peak','tablets','calf','tents','lightning'], [146, 66, [0,1,5,7,8]], '⚡'),
  16: B('jordan',    0xa8d8c8, 0xc0e0d0, 0x7a8a4a, 0x2a7a8a, 0x3a4a2a, 'flood-mist', 'The flood stands in a heap upstream.', ['river','ark','stones','willows','foam'], [185, 76, [0,2,4,7,9]], '🏺'),
  17: B('ai',        0xd8b890, 0xe0c8a8, 0x9a7a52, 0xb44a2a, 0x4a3220, 'dust', 'Ruined streets hide the ambush.', ['ruins','arches','rubble','smoke','banners'], [164, 92, [0,2,3,5,7]], '🏚'),
  18: B('gibeon',    0xffe8a8, 0xf0d898, 0xc8a860, 0xff9a2a, 0x6a4a1a, 'hail', 'Hailstones fall while the sun stands still.', ['sun-disc','hail','vineyard','stones','banners'], [220, 88, [0,2,4,7,11]], '☀'),
  19: B('hebron',    0xb8d0e8, 0xc8d8e0, 0x7a7a5a, 0x8a6a3a, 0x3a3a2a, 'mountain-wind', 'Anakim strongholds crown the ridges.', ['ridges','stronghold','oaks','terraces','watchtower'], [155, 70, [0,3,5,7,10]], '⛰'),
  20: B('michmash',  0xc8d8b8, 0xd0dcbc, 0x6a7a4a, 0x4a7a3a, 0x2e3a22, 'cliff-wind', 'Two sharp rocks guard the pass.', ['cliffs','pass','outpost','scrub','banner'], [207, 96, [0,2,5,7,9]], '🧗'),
  21: B('adullam2',  0xe8c898, 0xd8b888, 0x8a6a44, 0xffa03a, 0x3a2812, 'camp-smoke', 'Four hundred gather at the cave mouth.', ['cave','tents','fires','barrels','banner'], [175, 78, [0,2,3,7,9]], '⛺'),
  22: B('keilah',    0xf0d8a8, 0xe8d0a0, 0xa88a54, 0x9a6a2a, 0x4a3418, 'heat-haze', 'Threshing floors burn under pursuit.', ['town','threshing','gate','wheat','banner'], [196, 90, [0,2,4,5,7]], '🌾'),
  23: B('ziklag',    0x8a5a4a, 0xa87a5e, 0x6a4a32, 0xff5a22, 0x2a1408, 'embers', 'The camp still smoulders.', ['burnt-tents','embers','wagon','ash','banner'], [147, 100, [0,1,3,7,8]], '🔥'),
  24: B('praise',    0xb8e0d8, 0xc8e8dc, 0x7a9a5a, 0xe8c84a, 0x3a4a2e, 'morning-light', 'Singers go before the army.', ['singers','harps','banners','valley','lightrays'], [262, 82, [0,2,4,7,9]], '🎵'),
  25: B('dothan',    0x2a3a6a, 0x3a4a7a, 0x4a5a44, 0xffb84a, 0x141c30, 'fire-chariots', 'Horses and chariots of fire ring the hill.', ['hill','fire-chariots','town','lightrays','banner'], [185, 74, [0,3,7,10,12]], '🐎'),
  26: B('palace',    0xf0d8e8, 0xe8c8d8, 0xb08a6a, 0xc84a7a, 0x4a2438, 'court-dust', 'Palace guards close the court gates.', ['columns','throne','curtains','lamps','garden'], [233, 68, [0,2,4,6,9]], '👑'),
  27: B('wall',      0xd8c8a8, 0xe0d4b4, 0x9a8a68, 0xb08a4a, 0x4a3c24, 'build-dust', 'Raiders strike the unfinished breaches.', ['wall','scaffold','bricks','tower','banner'], [175, 86, [0,2,5,7,10]], '🧱'),
  28: B('furnace',   0x5a2a1a, 0x7a3c22, 0x4a2e1e, 0xff7a22, 0x1c0c06, 'furnace-heat', 'Seven times hotter: the furnace mouth glows.', ['furnace','ziggurat','canals','palm','embers'], [138, 64, [0,1,5,6,10]], '🔥'),
  29: B('bones',     0xd8d4c4, 0xe2dece, 0xb8ac90, 0xf0e8d0, 0x5a5240, 'bone-dust', 'Bone to bone: the valley rattles.', ['bones','ribs','skulls','dust','lightrays'], [164, 60, [0,3,5,8,10]], '🦴'),
  30: B('nineveh',   0x6a8aa8, 0x8aa4bc, 0x8a7a5c, 0x2a7a8a, 0x2e3a44, 'storm-rain', 'Storm gusts bar the great city gate.', ['citygate','walls','ship','rain','banner'], [155, 94, [0,2,3,7,8]], '🌧'),
  31: B('prison',    0x3c4454, 0x4c5464, 0x5c564c, 0xffc86a, 0x181c24, 'torch-smoke', 'Chains fall; the iron gate opens.', ['cells','chains','gate','torches','stairs'], [147, 72, [0,3,5,7,10]], '⛓'),
  32: B('shipwreck', 0x5a7a96, 0x7490a8, 0xc8b088, 0x2a6a8a, 0x24384a, 'storm-sea', 'Waves break the ship on the Malta shore.', ['wreck','waves','rocks','sail','fire'], [138, 80, [0,2,5,7,9]], '⛵'),
  33: B('ephesus',   0xe8d4b0, 0xecdcc0, 0xb09a72, 0x8a5aa8, 0x46324e, 'crowd-dust', 'The theatre crowd surges.', ['theatre','columns','statues','banners','steps'], [196, 98, [0,2,4,7,10]], '🏛'),
  34: B('stephen',   0xf4e4bc, 0xf6eac8, 0xc0aa7c, 0xffe9a8, 0x6a5a38, 'heaven-light', 'Heaven opens above the witness.', ['citywall','stones','lightrays','gate','banner'], [247, 62, [0,2,4,7,11]], '✦'),
  35: B('churches',  0x2e2a4a, 0x3e3a5c, 0x4a4438, 0xffc84a, 0x141226, 'lamp-glow', 'Seven lampstands burn in the dark.', ['lampstands','arches','stars','scrolls','lightrays'], [220, 70, [0,2,4,6,7]], '🕯'),
  36: B('newjerusalem', 0xbfe8f4, 0xd8f2f8, 0xe8e2cc, 0x7ad4e8, 0x5a7a8a, 'crystal-light', 'Gates of pearl; streets of gold.', ['crystal-gates','gold-street','river','tree','lightrays'], [262, 66, [0,2,4,7,9]], '💎'),
};
const TERRAIN_BY_FAMILY = { nile:'river', redsea:'sea', sinai:'mountain', jordan:'river', ai:'street', gibeon:'field', hebron:'mountain', michmash:'pass', adullam2:'cave', keilah:'street', ziklag:'ash', praise:'valley', dothan:'hill', palace:'palace', wall:'wall', furnace:'furnace', bones:'valley', nineveh:'street', prison:'prison', shipwreck:'ship', ephesus:'street', stephen:'street', churches:'lamp', newjerusalem:'gold' };
for (const b of Object.values(BIOMES)) if (!b.terrain || b.terrain === b.family) b.terrain = TERRAIN_BY_FAMILY[b.family] || b.family;
export const biomeFor = run => BIOMES[run] || null;

export function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hex = n => '#' + n.toString(16).padStart(6, '0');

// ---- unique procedural chapter card art (SVG data URI, no external assets)
export function chapterCardArt(run) {
  const b = biomeFor(run); if (!b) return null;
  const r = rng(run * 7919);
  const peaks = Array.from({ length: 7 }, (_, i) => `${i * 60 - 20},${150 - r() * 70}`).join(' ');
  const stars = b.weather.includes('lamp') || b.family === 'dothan' || b.family === 'sinai'
    ? Array.from({ length: 26 }, () => `<circle cx="${(r() * 360).toFixed(0)}" cy="${(r() * 90).toFixed(0)}" r="${(0.8 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`).join('') : '';
  const rays = Array.from({ length: 5 }, (_, i) => `<polygon points="${150 + i * 22},0 ${168 + i * 22},0 ${205 + i * 30},210 ${175 + i * 30},210" fill="${hex(b.accent)}" opacity="0.10"/>`).join('');
  const props = b.props.map((p, i) => {
    const x = 34 + i * 66, h = 34 + ((run * (i + 3)) % 5) * 9;
    const shapes = [
      `<rect x="${x}" y="${196 - h}" width="10" height="${h}" fill="${hex(b.deep)}"/><polygon points="${x - 8},${196 - h} ${x + 18},${196 - h} ${x + 5},${178 - h}" fill="${hex(b.accent)}"/>`,
      `<polygon points="${x - 6},196 ${x + 16},196 ${x + 5},${196 - h - 14}" fill="${hex(b.deep)}" opacity="0.92"/>`,
      `<circle cx="${x + 5}" cy="${190 - h}" r="13" fill="${hex(b.accent)}" opacity="0.9"/><rect x="${x + 2}" y="${190 - h}" width="6" height="${h + 6}" fill="${hex(b.deep)}"/>`,
      `<path d="M${x - 8} 196 Q${x + 5} ${150 - h} ${x + 20} 196 Z" fill="${hex(b.deep)}" opacity="0.85"/>`,
      `<rect x="${x - 4}" y="${188 - h}" width="18" height="${h + 8}" rx="8" fill="${hex(b.deep)}" opacity="0.9"/><circle cx="${x + 5}" cy="${182 - h}" r="6" fill="${hex(b.accent)}"/>`,
    ];
    return shapes[(run + i) % shapes.length];
  }).join('');
  const sil = (() => { const c = hex(b.deep), a = hex(b.accent);
    if (/sea|river|fish|kishon|jordan|nile/.test(b.family)) return `<path d="M0 168 Q45 148 90 168 T180 168 T270 168 T360 168 V210 H0 Z" fill="${a}" opacity="0.55"/><path d="M0 184 Q45 166 90 184 T180 184 T270 184 T360 184 V210 H0 Z" fill="${c}" opacity="0.65"/>`;
    if (/wall|jericho|jerusalem|nehemiah/.test(b.family) || b.terrain === 'wall') return `<g fill="${c}" opacity="0.88">${Array.from({length:9},(_,i)=>`<rect x="${i*42}" y="${150-(i%2)*12}" width="34" height="60"/>`).join('')}</g><rect y="146" width="360" height="8" fill="${a}" opacity="0.8"/>`;
    if (/palace|dagon|theatre|ephesus|churches/.test(b.family)) return `<g fill="${c}" opacity="0.9">${Array.from({length:6},(_,i)=>`<rect x="${28+i*56}" y="92" width="16" height="104"/><rect x="${20+i*56}" y="84" width="32" height="10"/>`).join('')}</g><polygon points="10,84 180,42 350,84" fill="${a}" opacity="0.85"/>`;
    if (/den|prison|cave|adullam/.test(b.family) || b.terrain === 'den') return `<path d="M70 210 V120 Q180 28 290 120 V210 H238 V132 Q180 76 122 132 V210 Z" fill="${c}" opacity="0.92"/>`;
    if (/furnace|ziklag|moreh|gideon/.test(b.family)) return `<g fill="${a}" opacity="0.9">${Array.from({length:7},(_,i)=>`<path d="M${24+i*50} 210 Q${42+i*50} ${138-(i%3)*18} ${58+i*50} 210 Z"/>`).join('')}</g>`;
    if (/ship|nineveh/.test(b.family)) return `<path d="M70 178 H292 L258 208 H104 Z" fill="${c}"/><rect x="176" y="74" width="7" height="104" fill="${c}"/><polygon points="184,78 184,150 248,150" fill="#fff4dc" opacity="0.94"/>`;
    if (/lamp|churches|newjerusalem|stephen/.test(b.family)) return `<g stroke="${a}" stroke-width="5" opacity="0.95">${Array.from({length:7},(_,i)=>`<line x1="${36+i*48}" y1="196" x2="${36+i*48}" y2="128"/><circle cx="${36+i*48}" cy="116" r="11" fill="${a}" stroke="none"/>`).join('')}</g>`;
    return `<polygon points="0,210 74,112 132,168 196,88 268,164 322,118 360,210" fill="${c}" opacity="0.72"/>`;
  })();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 210">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(b.sky)}"/><stop offset="0.62" stop-color="${hex(b.fog)}"/><stop offset="1" stop-color="${hex(b.ground)}"/></linearGradient></defs>`
    + `<rect width="360" height="210" fill="url(#g)"/>${stars}${rays}`
    + `<circle cx="${70 + (run * 37) % 220}" cy="${42 + (run * 13) % 30}" r="${20 + run % 9}" fill="${hex(b.accent)}" opacity="0.92"/>`
    + `<polygon points="-20,210 ${peaks} 380,210" fill="${hex(b.deep)}" opacity="0.55"/>`
    + `<rect y="188" width="360" height="22" fill="${hex(b.ground)}"/>${sil}${props}`
    + `<text x="180" y="112" font-family="Georgia,serif" font-size="44" text-anchor="middle" fill="#fff8e8" opacity="0.95">${b.icon}</text>`
    + `<text x="180" y="204" font-family="Georgia,serif" font-size="15" letter-spacing="4" text-anchor="middle" fill="#fff8e8">${run}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// ---- Yoruba / English key UI (draft translations: delight to review)
export const STRINGS = {
  en: { play:'PLAY CAMPAIGN',lastStand:'MIGHTY MEN · LAST STAND',daily:'DAILY TRIAL',levels:'LEVELS',feats:'FEATS',settings:'SETTINGS',nextGoal:'NEXT GOAL',objective:'Objective',wave:'Wave',score:'Score',chooseBlessing:'CHOOSE A BLESSING',extract:'EXTRACT WITH HONOUR',stand:'STAND AND FIGHT ON',victory:'VICTORY',defeat:'THE SWORD RESTED NOT',language:'Language',firstFight:'Your first fight: move, strike, dodge. David stands with you.',mastery:'Mastery',recordClip:'RECORD CLIP',shareCard:'SHARE RECORD CARD',reviewNote:'',graphics:'Graphics',music:'Music',sound:'Sound',vibration:'Vibration',narrator:'Narrator',reducedMotion:'Reduced Motion',cameraShake:'Camera Shake',subtitles:'Subtitles',touchControls:'Touch Controls',saveBackup:'Save Backup',exportSave:'EXPORT',importSave:'IMPORT',done:'DONE',back:'BACK',continue:'CONTINUE',pause:'Paused',resume:'RESUME',restart:'RESTART',mainMenu:'MAIN MENU',winTitle:'VICTORY',loseTitle:'RISE AGAIN',stage:'Stage',boss:'Boss',challenge:'Challenge',feedback:'Feedback',diagnostics:'Diagnostics',betaChecklist:'Beta Checklist',reportBug:'REPORT A BUG',copyReport:'COPY REPORT',downloadReport:'DOWNLOAD REPORT',objectiveDefeat:'Defeat the enemy',objectiveSurvive:'Survive',objectiveProtect:'Protect them',seconds:'seconds',kills:'Kills',parries:'Parries',personalBest:'Personal best',newRecord:'NEW RECORD' },
  yo: { play:'ṢERÉ ÌTÀN NÁÀ',lastStand:'ÀWỌN AKÍKANJÚ · ÌDÚRÓ ÌKẸYÌN',daily:'ÌDÁNWO OJOJÚMỌ́',levels:'ÀWỌN ÌPELE',feats:'ÀWỌN ÀṢEYỌRÍ',settings:'ÈTÒ',nextGoal:'ÈRÒ TÓ KÀN',objective:'Èrò',wave:'Ìgbì',score:'Àmì',chooseBlessing:'YAN ÌBÙKÚN KAN',extract:'JÁDE PẸ̀LÚ ỌLÁ',stand:'DÚRÓ KÍ O JÀ LỌ',victory:'ÌṢẸ́GUN',defeat:'IDÀ KÒ SINMI',language:'Èdè',firstFight:'Ìjà àkọ́kọ́ rẹ: rìn, lù, yẹ̀. Dáfídì wà pẹ̀lú rẹ.',mastery:'Ìmọ̀ ìjìnlẹ̀',recordClip:'GBÀ FÍDÍÒ SÍLẸ̀',shareCard:'PÍN KÁÀDÌ ÀMÌ',reviewNote:'Yorùbá (DRAFT): àtúnṣe yìí nílò àyẹ̀wò delight.',graphics:'Àwòrán',music:'Orin',sound:'Ohùn',vibration:'Ìgbọ̀n',narrator:'Olùròyìn',reducedMotion:'Dín ìṣípò kù',cameraShake:'Ìmì kámẹ́rà',subtitles:'Àkọlé ìsàlẹ̀',touchControls:'Ìdarí ìfọwọ́kàn',saveBackup:'Àfipamọ́ ìtẹ̀síwájú',exportSave:'KÓ JÁDE',importSave:'KÓ WỌLÉ',done:'Ó DÁRA',back:'PADÀ',continue:'TẸ̀SÍWÁJÚ',pause:'Dúró díẹ̀',resume:'TẸ̀SÍWÁJÚ',restart:'BẸ̀RẸ̀ LẸ́Ẹ̀KAN SÍ',mainMenu:'OJÚ-ÌWÉ ÀKỌ́KỌ́',winTitle:'O ṢẸ́GUN!',loseTitle:'DÌDE LẸ́Ẹ̀KAN SÍ',stage:'Ìpele',boss:'Olórí ọ̀tá',challenge:'Ìpèníjà',feedback:'Èsì',diagnostics:'Àyẹ̀wò ẹ̀rọ',betaChecklist:'Àkójọ ìdánwò Beta',reportBug:'RÒYÌN ÀṢÌṢE',copyReport:'DAKỌ ÌRÒYÌN',downloadReport:'GBÀ ÌRÒYÌN SÍLẸ̀',objectiveDefeat:'Ṣẹ́gun àwọn ọ̀tá',objectiveSurvive:'Dúró ṣinṣin',objectiveProtect:'Dáàbò bo wọ́n',seconds:'ìṣẹ́jú-àáyá',kills:'Àwọn ọ̀tá tí a ṣẹ́gun',parries:'Ìdènà pípé',personalBest:'Àmì tó dára jùlọ rẹ',newRecord:'ÀMÌ TUNTUN!' },
};
// Own-property/string checks (cf. i18n.js translate): prototype keys
// must not leak functions; deliberately empty en reviewNote stays ''.
export const t = (lang, key) => {
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k) && typeof o[k] === 'string';
  if (has(STRINGS[lang], key) && STRINGS[lang][key] !== '') return STRINGS[lang][key];
  if (has(STRINGS.en, key)) return STRINGS.en[key]; // may be deliberately ''
  return has(STRINGS[lang], key) ? STRINGS[lang][key] : key;
};

// ---- retention helpers (pure)
export function nextGoal({ done = {}, bestWave = 0, dailyDone = false, runs = 0 } = {}) {
  // Chapters only (1-36): SAVE.done also carries adullam_forge, which
  // inflated finished/36 and skipped the first-fight goal.
  const src = (done && typeof done === 'object') ? done : {};
  const finished = Object.keys(src).filter(k => src[k] && /^(?:[1-9]|[12]\d|3[0-6])$/.test(k)).length;
  bestWave = Number.isFinite(bestWave) ? bestWave : 0;
  runs = Number.isFinite(runs) ? runs : 0;
  if (!finished) return { finished, id: 'first-fight', label: 'Win Level 1 · David', detail: 'Your first fight teaches move, strike, dodge and sling.' };
  if (finished < 12) return { finished, id: 'campaign', label: `Finish Book I · ${finished}/12 chapters`, detail: 'Strict locking: each victory opens the next battle.' };
  if (runs < 1) return { finished, id: 'laststand', label: 'Enter Mighty Men: Last Stand', detail: 'How long can you stand? Choose blessings each wave.' };
  if (!dailyDone) return { finished, id: 'daily', label: 'Play today’s Daily Trial', detail: 'Same seed for everyone today — challenge a friend.' };
  if (bestWave < 5) return { finished, id: 'wave5', label: 'Reach Wave 5 and face a Champion', detail: 'Extract with honour or risk the run for glory.' };
  if (finished < 36) return { finished, id: 'books', label: `Continue the Chronicles · ${finished}/36 chapters`, detail: 'Books II–III await: Exodus to New Jerusalem.' };
  return { finished, id: 'mastery', label: 'Chase 3-star mastery and a new Last Stand record', detail: 'Share your record card and challenge a friend.' };
}
export function masteryTitle(starsTotal = 0) {
  if (starsTotal >= 90) return 'Champion of the Chronicles';
  if (starsTotal >= 60) return 'Mighty Man of Valour';
  if (starsTotal >= 36) return 'Captain of a Thousand';
  if (starsTotal >= 18) return 'Armour-Bearer of the Host';
  if (starsTotal >= 6) return 'Stripling of Bethlehem';
  return 'Recruit of the Spring of Harod';
}
export function motifFor(run) { const b = biomeFor(run); return b ? { root: b.motif[0], bpm: b.motif[1], scale: b.motif[2], family: b.family } : null; }
