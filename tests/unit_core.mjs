// Phase 4 unit tests for extracted pure modules (js/core/*).
// Run: node --test tests/unit_core.mjs  (also wired into npm test)
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSave, migrateSaveV1toV2, normalizeSettings, swapRemap, UP0, DEFAULT_REMAP, DEFAULT_PAD_REMAP, DIFFICULTY, encodeSaveText, decodeSaveText, classifySaveRaw, summarizePreservedSave, planRestore, quarantineKey, SAVE_BACKUP_KEY, classifySettingsRaw, planImport, economyCheckpoint, restoreEconomyCheckpoint, mergeSave, mergeSettings } from '../js/core/save.js';
import { createLevelNav, WORLD_OF } from '../js/core/level-nav.js';
import { LEVEL_ORDER } from '../js/data/levels.js';
import { hash, vnoise, fbm, angDiff, turnTo, clamp, clampArenaPoint, segmentCylinderHitT, earliestCoverT } from '../js/core/math.js';
import { stripTags, fnv, narrId } from '../js/core/text.js';
import { isTypingTarget, createPressQueue, nextSprintLatch, sprintLatchAfterTick, gyroYawRate, selectActiveGamepad } from '../js/core/input.js';
import { createFlowTimers } from '../js/core/timers.js';
import { QP, ARENA_BY, PITH, MUSIC_CFG } from '../js/data/config.js';
import { UPG1, UPG7, WAVES, upgradeTableForRun, wavesForRun } from '../js/data/tables.js';
import { BIOMES, biomeFor, chapterCardArt, motifFor, STRINGS, t, nextGoal, masteryTitle } from '../js/core/growth2.js';
import { STRINGS as I18N_STRINGS } from '../js/core/i18n.js';
import { FEATS } from '../js/data/feats.js';

test('normalizeSave coerces malformed saves to safe shape', () => {
  const bad = normalizeSave({ _v: 99, open: 'yes', done: [1, 2], coins: NaN, armour: -5, up: { staff: 'x', bronze: 999 }, level: 999, unlocked: 'x', feats: null, relics: ['ok_id', 42, 'BAD ID!'], activeHero: '<script>' });
  assert.equal(typeof bad.open, 'object'); assert.ok(!Array.isArray(bad.done));
  assert.equal(bad.coins, 0); assert.equal(bad.armour, 0);
  assert.equal(bad.up.staff, 0); assert.equal(bad.up.bronze, 5);
  assert.equal(bad.level, 36); assert.equal(bad.growth.bestScore,0); assert.deepEqual(bad.growth.groupScores,[]); assert.equal(bad.unlocked, 1);
  assert.deepEqual(bad.relics, ['ok_id']); assert.equal(bad.activeHero, 'david');
  const empty = normalizeSave(null);
  assert.equal(empty._v, 2); assert.equal(empty.level, 1); assert.deepEqual(empty.up, UP0());
  assert.deepEqual(migrateSaveV1toV2({ coins: 7 }).coins, 7);
});

test('v1 migration translates unlocked-only progress; boolMap filters before slicing', () => {
  const runs = LEVEL_ORDER.map(l => l.run);
  const migrated = migrateSaveV1toV2({ unlocked: 4 }, runs);
  assert.deepEqual(Object.keys(migrated.done).map(Number).sort((a, b) => a - b), runs.slice(0, 3).sort((a, b) => a - b));
  assert.deepEqual(migrateSaveV1toV2({ unlocked: 1 }, runs).done, {});
  const junk = {}; for (let i = 0; i < 80; i++) junk['bad key ' + i] = true; junk.goliath = true;
  assert.equal(normalizeSave({ feats: junk }).feats.goliath, true);
});

test('save migration: legacy/future/corrupt shapes stay strict-lock safe', () => {
  const runs=LEVEL_ORDER.map(l=>l.run);
  assert.equal(Object.keys(migrateSaveV1toV2({unlocked:99},runs).done).length,36);
  assert.deepEqual(migrateSaveV1toV2({unlocked:1,done:{1:true}},runs).done,{1:true});
  const future=normalizeSave({_v:99,level:36,done:{36:true,evil:true},growth:{bestScore:'x',analytics:[{type:'ok',at:1,data:{a:1,b:{}}} ]}});
  assert.equal(future._v,2);assert.equal(future.done[36],true);assert.equal(future.growth.bestScore,0);
  assert.deepEqual(normalizeSettings({difficulty:'easy',cameraSens:NaN,remap:null},{}).difficulty,'warrior');
});
test('§71 normalizeSave preserves bounded unknown fields', () => {
  const s=normalizeSave({_v:2,futureField:{x:1},growth:{futureGrowth:2},__proto__:{polluted:true}});
  assert.deepEqual(s.futureField,{x:1}); assert.equal(s.growth.futureGrowth,2); assert.equal({}.polluted,undefined);
});
test('save text codec round-trips unicode', () => {
  const save = normalizeSave({ coins: 42, activeHero: 'david' });
  assert.deepEqual(decodeSaveText(encodeSaveText(save)), save);
});

test('normalizeSettings validates and clamps', () => {
  const s = normalizeSettings({ q: 'ultra', music: 5, sfx: -1, vib: 'yes', auto: 'low', touchLayout: 'weird' }, { shake: true, reducedMotion: false });
  assert.equal(s.q, 'auto'); assert.equal(s.music, 1); assert.equal(s.sfx, 0);
  assert.equal(s.vib, true); assert.equal(s.auto, 'low'); assert.equal(s.touchLayout, 'standard');
  assert.equal(normalizeSettings({touchLayout:'one-right'},{}).touchLayout,'one-right');
  assert.equal(normalizeSettings({touchLayout:'one-left'},{}).touchLayout,'one-left');
  assert.equal(normalizeSettings(null, { shake: false, reducedMotion: true }).reducedMotion, true);
  assert.equal(normalizeSettings([], {}).q, 'auto');
  const custom=normalizeSettings({difficulty:'mighty',cameraSens:9,subtitleSize:'xlarge',highContrast:true,remap:{attack:'KeyU',sling:'KeyU',parry:'bad'}},{});
  assert.equal(custom.difficulty,'mighty');assert.equal(custom.cameraSens,2);assert.equal(custom.subtitleSize,'xlarge');assert.equal(custom.highContrast,true);
  assert.equal(normalizeSettings({remap:{attack:'KeyW',sling:'KeyC'}},{}).remap.attack,DEFAULT_REMAP.attack);
  assert.equal(normalizeSettings({remap:{attack:'ShiftLeft'}},{}).remap.attack,DEFAULT_REMAP.attack);assert.equal(normalizeSettings({remap:{interact:'KeyE'}},{}).remap.interact,'KeyE');assert.equal(custom.remap.attack,'KeyU');assert.notEqual(custom.remap.sling,'KeyU');assert.equal(custom.remap.parry,DEFAULT_REMAP.parry);
  assert.ok(DIFFICULTY.story.taken<1&&DIFFICULTY.mighty.taken>1);
  // HUD size clamps to the slider range; junk falls back to 100%.
  assert.equal(normalizeSettings({hudScale:9},{}).hudScale,1.5);
  assert.equal(normalizeSettings({hudScale:0.1},{}).hudScale,0.8);
  assert.equal(normalizeSettings({hudScale:'big'},{}).hudScale,1);
  assert.equal(normalizeSettings({hudScale:1.25},{}).hudScale,1.25);
  // Gamepad remap: valid buttons kept, duplicates/D-pad/junk repaired to a
  // unique map so no two actions share a button and menus keep the D-pad.
  const pad=normalizeSettings({padRemap:{attack:7,dodge:7,sling:14,parry:'x',pause:8}},{}).padRemap;
  assert.equal(pad.attack,7); assert.notEqual(pad.dodge,7);
  assert.equal(pad.sling,DEFAULT_PAD_REMAP.sling); assert.equal(pad.parry,DEFAULT_PAD_REMAP.parry);
  assert.equal(pad.pause,8);
  assert.equal(new Set(Object.values(pad)).size,Object.keys(DEFAULT_PAD_REMAP).length);
  assert.deepEqual(normalizeSettings({},{}).padRemap,{...DEFAULT_PAD_REMAP});
  assert.equal(normalizeSettings({},{}).invertY,false);
  assert.equal(normalizeSettings({invertY:true,leftStickCamera:'yes'},{}).invertY,true);
  assert.equal(normalizeSettings({invertY:true,leftStickCamera:'yes'},{}).leftStickCamera,false);
});

test('controls batch: movement/camera remap, touch opacity, hold/toggle, gyro sens', () => {
  // Existing save (no movement keys stored) keeps WASD + Q/E, and the
  // shared cameraRight/interact E pair exactly as before.
  const legacy=normalizeSettings({remap:{attack:'KeyU',push:'KeyR'}},{}).remap;
  assert.deepEqual([legacy.forward,legacy.back,legacy.left,legacy.right,legacy.cameraLeft,legacy.cameraRight],
    ['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE']);
  assert.equal(legacy.interact,'KeyE'); assert.equal(legacy.attack,'KeyU');
  assert.deepEqual(normalizeSettings({},{}).remap,{...DEFAULT_REMAP});
  // Custom movement/camera bindings persist; a swapped pair (attack on W,
  // forward on J) survives normalisation instead of being rejected.
  const swapped=normalizeSettings({remap:{forward:'KeyJ',attack:'KeyW',cameraLeft:'ArrowLeft'}},{}).remap;
  assert.equal(swapped.forward,'KeyJ'); assert.equal(swapped.attack,'KeyW'); assert.equal(swapped.cameraLeft,'ArrowLeft');
  // Junk duplicates repair to a unique map except the one shared E pair;
  // fixed keys C/L/Enter/Escape can never be assigned.
  const junk=normalizeSettings({remap:{forward:'KeyC',back:'KeyL',left:'Enter',attack:'KeyE',sling:'KeyE'}},{}).remap;
  assert.equal(junk.forward,'KeyW'); assert.equal(junk.back,'KeyS'); assert.equal(junk.left,'KeyA');
  const counts={}; for(const c of Object.values(junk))counts[c]=(counts[c]||0)+1;
  assert.deepEqual(Object.entries(counts).filter(([,n])=>n>1),[['KeyE',2]],'only cameraRight/interact share');
  // Touch opacity clamps to 30-100%, modes validate, gyro sens clamps.
  assert.equal(normalizeSettings({touchOpacity:0},{}).touchOpacity,.3);
  assert.equal(normalizeSettings({touchOpacity:5},{}).touchOpacity,1);
  assert.equal(normalizeSettings({touchOpacity:'x'},{}).touchOpacity,1);
  assert.equal(normalizeSettings({pushMode:'toggle',sprintMode:'toggle'},{}).pushMode,'toggle');
  assert.equal(normalizeSettings({pushMode:'x',sprintMode:1},{}).sprintMode,'hold');
  assert.equal(normalizeSettings({gyroSens:9},{}).gyroSens,2);
  assert.equal(normalizeSettings({gyroSens:0},{}).gyroSens,.4);
});

test('sprint toggle: escape-only, moving to start, stop/hide/tire clears', () => {
  const on = { mode: 'toggle', latch: false, active: true, moving: true };
  assert.equal(nextSprintLatch(on), true, 'moving in escape latches on');
  assert.equal(nextSprintLatch({ ...on, latch: true, moving: false }), false, 'tap again turns off even stationary');
  assert.equal(nextSprintLatch({ ...on, moving: false }), false, 'stationary tap does not pre-arm');
  assert.equal(nextSprintLatch({ ...on, active: false }), false, 'combat/menu attack press never latches');
  assert.equal(nextSprintLatch({ ...on, active: false, latch: true }), false, 'stale latch cleared outside escape');
  assert.equal(nextSprintLatch({ ...on, mode: 'hold' }), false, 'hold mode ignores latch');
  assert.equal(nextSprintLatch(), false); assert.equal(nextSprintLatch(null), false);
  assert.equal(sprintLatchAfterTick(true, { moving: true }), true, 'keeps sprinting while moving');
  assert.equal(sprintLatchAfterTick(true, { moving: false }), false, 'stop clears');
  assert.equal(sprintLatchAfterTick(true, { moving: true, hiding: true }), false, 'hide clears');
  assert.equal(sprintLatchAfterTick(true, { moving: true, tired: true }), false, 'tire clears, no auto-resume');
  assert.equal(sprintLatchAfterTick(false, { moving: true }), false);
  // Wiring: all press paths funnel through the gated helper, escape tick clears.
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /IN\.sprintLatch = nextSprintLatch\(\{ mode: SETTINGS\.sprintMode/);
  assert.match(game, /G\.stage === 'escape', moving: Math\.hypot\(IN\.x \+ IN\.kx, IN\.y \+ IN\.ky\) > 0\.3/);
  assert.match(game, /sprintLatchAfterTick\(true, \{ moving: iv\.m > 0, hiding: E\.hiding, tired: E\.tired \}\)/);
  assert.ok(!/IN\.sprintLatch = !IN\.sprintLatch/.test(game), 'no ungated flip remains');
});

test('strict locking: previous level done only, SAVE.open grants nothing', () => {
  const nav = createLevelNav(LEVEL_ORDER);
  assert.equal(nav.PLAYABLE.length, 36);
  assert.equal(nav.NUM(1), 1); assert.equal(nav.ORD(1).key, LEVEL_ORDER[0].key);
  assert.equal(nav.isOpen({}, nav.PLAYABLE[0].run), true);
  assert.equal(nav.isOpen({}, nav.PLAYABLE[1].run), false);
  assert.equal(nav.isOpen({ [nav.PLAYABLE[0].run]: true }, nav.PLAYABLE[1].run), true);
  assert.equal(nav.isOpen({ open: true }, nav.PLAYABLE[5].run), false);
  assert.equal(nav.NEXT_RUN(nav.PLAYABLE[35].run), 0);
  // Unknown/soon runs are never open and have no next (i===-1 must not
  // fall through the first-level exemption or wrap to level 1).
  assert.equal(nav.isOpen({}, 99), false); assert.equal(nav.isOpen({36:true}, 0), false);
  assert.equal(nav.NEXT_RUN(99), 0); assert.equal(nav.NEXT_RUN(0), 0);
  assert.equal(nav.PREV(nav.PLAYABLE[0].run), null);
  assert.equal(nav.qaLevel('7').run, nav.PLAYABLE[6].run);
  assert.equal(nav.qaLevel('nope'), undefined);
  assert.equal(WORLD_OF(12), 'belly'); assert.equal(nav.isOpen({12:true},13),true); assert.equal(nav.isOpen({},13),false); assert.equal(WORLD_OF(99), 'elah');
});

test('noise/math are deterministic and arena clamp is radial in den', () => {
  assert.equal(hash(3, 4), hash(3, 4)); assert.ok(hash(3, 4) >= 0 && hash(3, 4) < 1);
  assert.equal(fbm(1.5, -2.5), fbm(1.5, -2.5)); assert.ok(Math.abs(vnoise(0, 0)) <= 1);
  assert.ok(Math.abs(angDiff(3, -3) - (Math.PI * 2 - 6)) < 1e-9);
  assert.equal(turnTo(0, 1, 5), 1);
  const p = { x: 13.5, z: 13.5 };
  clampArenaPoint(p, { x0: -14, x1: 14, z0: -14, z1: 14 }, 'den', 0.5);
  assert.ok(Math.hypot(p.x, p.z) <= 12.5 + 1e-9);
  const q = { x: 99, z: -99 };
  clampArenaPoint(q, { x0: -30, x1: 30, z0: -16, z1: 17 }, 'elah', 1);
  assert.deepEqual(q, { x: 29, z: -15 });
});

test('text helpers strip tags and make stable narration ids', () => {
  assert.equal(stripTags('<b>“Hi”</b>  there'), 'Hi there');
  assert.equal(fnv('elah'), fnv('elah')); assert.notEqual(fnv('elah'), fnv('lehi'));
  assert.match(narrId('Moses!', 'Text', 'Verse'), /^moses_[a-z0-9]+$/);
  assert.equal(narrId('Moses', 'Text', 'Verse'), narrId('Moses', 'Text', 'Verse'));
});

test('input helpers: typing targets and buffered press queue', () => {
  assert.equal(isTypingTarget({ target: { isContentEditable: true } }), true);
  assert.equal(isTypingTarget({ target: { closest: (s) => s.includes('input') ? {} : null } }), true);
  assert.equal(isTypingTarget({ target: { closest: () => null } }), false);
  assert.equal(isTypingTarget(null), false);
  let t = 10;
  const pq = createPressQueue(() => t);
  pq.press('attack'); t = 10.2; assert.equal(pq.take('attack'), true);
  assert.equal(pq.take('attack'), false);
  pq.press('dodge'); t = 11; assert.equal(pq.take('dodge'), false);
  pq.press('interact'); t = 11.1; assert.equal(pq.take('interact'), true);
  assert.equal(pq.q.execute, -9);
});

test('flow timers: pause holds, flow bump cancels, after fires once', async () => {
  let flow = 1, held = false, clock = 0;
  const timers = createFlowTimers({
    getFlow: () => flow,
    isHeld: () => held,
    nowMs: () => clock,
    schedule: (fn, ms) => { clock += ms; queueMicrotask(fn); },
    interval: (fn) => { queueMicrotask(fn); return 1; },
    clearIntervalFn: () => {},
  });
  await timers.sleep(50);
  let fired = 0;
  timers.after(10, () => fired++);
  await new Promise(r => setImmediate(r));
  assert.equal(fired, 1);
  // Cancelled sleep never resolves: race it against a sentinel.
  const stale = timers.sleep(10).then(() => 'resolved');
  flow = 2;
  const winner = await Promise.race([stale, Promise.resolve('pending')]);
  assert.equal(winner, 'pending');
  // until() resolves when predicate turns true in the same flow.
  let ready = false; queueMicrotask(() => { ready = true; });
  await timers.until(() => ready);
});

test('config tables keep quality/arena/music shape', () => {
  assert.deepEqual(Object.keys(QP), ['low', 'med', 'high']);
  assert.equal(QP.low.post, false); assert.equal(QP.high.bloom, true);
  for (const [name, a] of Object.entries(ARENA_BY)) {
    assert.ok(a.x0 < a.x1 && a.z0 < a.z1, name);
  }
  assert.equal(ARENA_BY.pit.x1, PITH - 1.1);
  assert.ok(ARENA_BY.den && ARENA_BY.carmel && ARENA_BY.belly && ARENA_BY.jerusalem);
  for (const cfg of Object.values(MUSIC_CFG)) assert.ok(cfg.bpm > 0 && cfg.roots.length === 8);
});

test('upgrade/wave tables: run mapping preserved, runs 7-12 have no waves', () => {
  for (let run = 1; run <= 12; run++) {
    const t = upgradeTableForRun(run);
    assert.ok(Array.isArray(t) && t.length >= 2, `run ${run}`);
    for (const u of t) { assert.ok(u.k && u.nm && u.cost && (u.max || 3) >= 1); }
  }
  assert.equal(upgradeTableForRun(4), UPG1); // Benaiah fallback, as before
  assert.equal(upgradeTableForRun(7), UPG7);
  // §104 Books II-III sell sword/bow/men/spirit, the tracks STATS reads there.
  for (const run of [13, 20, 26, 36]) assert.deepEqual(upgradeTableForRun(run).map(u => u.k), ['sword', 'bow', 'men', 'spirit', 'bronze'], `run ${run}`);
  assert.equal(wavesForRun(1), WAVES);
  for (let run = 7; run <= 12; run++) assert.deepEqual(wavesForRun(run), []);
  for (let run = 1; run <= 6; run++) assert.ok(wavesForRun(run).length >= 2);
});

import { blessingChoices, dailySeed, endlessWavePlan, runScore, masteryStars, encodeChallenge, decodeChallenge, weeklyBoss, weeklyBossForWeek, ENDLESS_MODIFIERS, seasonFor, sortGroupScores, analyticsEvent, BOOK2_CHAPTERS, BOOK3_CHAPTERS, GROWTH_CHAPTERS, ENDLESS_VARIANTS, dailyVariant, endlessVariant, seasonObjectives, cosmeticTitle, canonicalChallengeVariant, finishedChapterCount, encodeGroup, decodeGroup, mergeGroupScores, analyticsFunnel, OBJECTIVE_SPECS, objectiveSpec, objectiveTick, bossPatternFor, effortProfile, perfSummary } from '../js/core/growth.js';
test('growth: deterministic daily/endless/blessings and scoring', () => {
  assert.equal(dailySeed(new Date('2026-12-23T12:00:00Z')), 'elah-daily-2026-12-23');
  assert.deepEqual(endlessWavePlan('seed',5), endlessWavePlan('seed',5));
  assert.equal(endlessWavePlan('seed',5).boss, true); assert.equal(endlessWavePlan('seed',5,'captain').list[0][0],'captain'); assert.equal(endlessWavePlan('seed',3).elite, true);
  assert.equal(blessingChoices('seed',1).length,3); assert.deepEqual(blessingChoices('seed',1),blessingChoices('seed',1));
  assert.ok(runScore({kills:10,wave:5,seconds:60,parries:2,extracted:true}) > runScore({kills:10,wave:5,seconds:60,parries:2}));
  assert.equal(masteryStars({done:true,seconds:300,kills:25,deaths:0}),3); assert.equal(masteryStars({done:false}),0);
});
test('growth: challenge/social/season/analytics/book2 data', () => {
  const code=encodeChallenge({mode:'daily',seed:'elah-daily-2026-12-23',score:1234,wave:5,kills:40,seconds:300,name:'Tester'});
  assert.equal(decodeChallenge(code).score,1234); assert.equal(ENDLESS_VARIANTS.length,6); assert.equal(endlessVariant('lions').nonCombat,true); assert.ok(dailyVariant(new Date('2026-12-23')).id); assert.equal(decodeChallenge(encodeChallenge({mode:'daily',variant:'jericho',seed:'x',score:1})).mode,'laststand'); // §66 invalid daily seed cannot keep daily identity assert.equal(decodeChallenge('bad'),null);const crafted='ELAH1.'+Buffer.from(JSON.stringify({v:1,mode:'evil',variant:{x:1},seed:'s',score:1e308,wave:1e9,kills:-5,seconds:'x',name:'<b>A</b>'})).toString('base64url');const dec=decodeChallenge(crafted);assert.equal(dec.score,100000000);assert.equal(dec.wave,100000);assert.equal(dec.mode,'laststand');assert.equal(dec.variant,'laststand');assert.ok(!dec.name.includes('<'));assert.equal(sortGroupScores([{name:'x',score:1e308,wave:1e9}])[0].score,100000000);
  assert.ok(weeklyBoss(new Date('2026-12-23')).variant); assert.equal(seasonObjectives({chapters:12})[0].done,true); assert.equal(cosmeticTitle({chapters:12}),'Keeper of the Chronicles'); const grp=decodeGroup(encodeGroup({groupName:'Blossom',groupCode:'B-1',groupScores:[{name:'A',score:5,wave:2}]})); assert.equal(grp.groupScores[0].score,5); assert.equal(mergeGroupScores([{name:'A',score:3,wave:9}],grp.groupScores)[0].wave,2); assert.equal(analyticsFunnel([{type:'endless_start'},{type:'endless_extract'},{type:'share_record'}]).shareRate,100); assert.equal(seasonFor(new Date('2026-12-23')).id,1);
  assert.deepEqual(sortGroupScores([{name:'b',score:2},{name:'a',score:9}]).map(r=>r.name),['a','b']);
  assert.equal(sortGroupScores([...Array.from({length:500},(_,i)=>({name:'p'+i,score:1,wave:1})),{name:'champion',score:99,wave:7}])[0].name,'champion');
  assert.equal(analyticsEvent('share_record',{score:3,evil:{}}).data.score,3);
  assert.equal(BOOK2_CHAPTERS.length,12); assert.deepEqual(BOOK2_CHAPTERS.map(c=>c.run),[13,14,15,16,17,18,19,20,21,22,23,24]); assert.equal(BOOK3_CHAPTERS.length,12); assert.deepEqual(BOOK3_CHAPTERS.map(c=>c.run),[25,26,27,28,29,30,31,32,33,34,35,36]); assert.equal(GROWTH_CHAPTERS.length,24); assert.equal(BOOK3_CHAPTERS.find(c=>c.run===34).nonCombat,true); const nav=createLevelNav(LEVEL_ORDER); assert.equal(nav.isOpen({24:true},25),true); assert.equal(nav.isOpen({},25),false); assert.equal(nav.isOpen({35:true},36),true);
});

test('growth objectives, boss patterns, effort audio and perf summary', () => {
  assert.deepEqual(Object.keys(OBJECTIVE_SPECS).sort(), ['ambush','assault','endurance','hold','protect']);
  assert.ok(objectiveSpec('protect').allyBias > 2);
  let hold={type:'hold',progress:31.8}; hold=objectiveTick(hold,{inZone:true,contested:false},.35); assert.equal(hold.complete,true);
  let protect={type:'protect',rally:3.8}; protect=objectiveTick(protect,{nearDownAlly:true},.35); assert.equal(protect.rallyReady,true);
  let endure=objectiveTick({type:'endurance',composure:50},{inZone:true},1); assert.ok(endure.composure>50&&endure.timerRate>1);
  let assault=objectiveTick({type:'assault',momentum:2},{kill:true},.1); assert.equal(assault.momentumReady,true);
  const patterns=new Set(GROWTH_CHAPTERS.map(c=>bossPatternFor(c).id)); assert.ok(patterns.size>=5);
  assert.ok(effortProfile('boss',1).gain>effortProfile('swing',.2).gain);
  assert.deepEqual(perfSummary([10,16,40,20]),{count:4,medianMs:20,p95Ms:40,longFrames:1,worstMs:40});
});

test('growth2: 36 bespoke biomes, unique card art, motifs, i18n, next goal', () => {
  const runs = Object.keys(BIOMES).map(Number).sort((a, b) => a - b);
  assert.deepEqual(runs, Array.from({ length: 36 }, (_, i) => i + 1));
  assert.equal(new Set(runs.map(r => BIOMES[r].family)).size, 36);
  assert.ok(runs.every(r => BIOMES[r].terrain));
  for (const r of runs) {
    assert.ok(BIOMES[r].props.length >= 4, `biome ${r} props`);
    assert.ok(BIOMES[r].hazard.length > 8);
    assert.ok(motifFor(r).root > 80 && motifFor(r).scale.length >= 5);
  }
  const arts = runs.map(r => chapterCardArt(r));
  assert.equal(new Set(arts).size, 36);
  assert.ok(arts.every(a => a.startsWith('data:image/svg+xml')));
  assert.ok(biomeFor(12)); assert.ok(chapterCardArt(12).startsWith('data:image/svg+xml')); assert.equal(biomeFor(37), null);
  assert.equal(t('yo', 'levels'), STRINGS.yo.levels);
  assert.equal(t('xx', 'levels'), STRINGS.en.levels); assert.ok(STRINGS.yo.diagnostics && STRINGS.yo.objectiveSurvive && STRINGS.yo.winTitle); assert.deepEqual(Object.keys(STRINGS.yo).sort(), Object.keys(STRINGS.en).sort());
  assert.equal(nextGoal({}).id, 'first-fight');
  assert.equal(nextGoal({ done: { 1: true }, runs: 1, dailyDone: true, bestWave: 6 }).id, 'campaign');
  assert.ok(masteryTitle(90).includes('Champion'));
});


import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import crypto from 'node:crypto';
import { ACTOR_PRESETS, ANIMATION_CLIPS, JOINTS, sampleClip, blendPoses, additiveLife, actorSpec } from '../js/core/procedural-actor.js';
test('procedural actor presets, animation library, blending and GLB manifest', () => {
  assert.deepEqual(Object.keys(ACTOR_PRESETS).sort(), ['champion','enemy','hero','witness']);
  assert.equal(Object.keys(ANIMATION_CLIPS).length, 12);
  for (const name of Object.keys(ANIMATION_CLIPS)) {
    const pose = sampleClip(name, 0.37);
    assert.deepEqual(Object.keys(pose).sort(), [...JOINTS].sort(), name);
    assert.ok(Object.values(pose).every(v => v.length === 3 && v.every(Number.isFinite)), name);
  }
  assert.deepEqual(sampleClip('idle', 0), sampleClip('idle', ANIMATION_CLIPS.idle.duration));
  const blended = blendPoses(sampleClip('idle', 0), sampleClip('attack', 0.2), 0.5);
  assert.ok(Number.isFinite(blended.upperArmR[0]));
  assert.deepEqual(additiveLife(sampleClip('idle', 0), 1, 1, true), sampleClip('idle', 0));
  assert.equal(actorSpec('enemy').weapon, 'spear');
  const manifest = JSON.parse(fs.readFileSync(new URL('../assets/procedural/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.entries.length, 2);
  for (const entry of manifest.entries) {
    const bytes = fs.readFileSync(new URL('../' + entry.path, import.meta.url));
    assert.equal(bytes.length, entry.bytes);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), entry.sha256);
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'glTF');
    assert.equal(bytes.readUInt32LE(4), 2);
    assert.equal(bytes.readUInt32LE(8), bytes.length);
    const jsonLen = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
    assert.equal(gltf.animations.length, 12);
    assert.match(gltf.extras.provenance, /Original procedural/);
  }
});

test('imported save: junk done/mastery/analytics/names cannot poison progress', () => {
  const s = normalizeSave({ done: { 1: true, 36: true, 37: true, evil: true, adullam_forge: true },
    growth: { playerName: 'A\nB\u202eC', groupName: '<x>\u0007y',
      mastery: { 1: 99, 36: 2, 99: 3, laststand: 3, evil: 3 },
      dailyBest: { '2026-12-23': 500, yesterday: 999 },
      variantBest: { lions: 700, evil: 999 },
      groupScores: [{ name: ' Eve\u202e ', score: 10, wave: 2 }, { name: '\n', score: 999, wave: 9 }],
      analytics: [{ type: 'ok', at: 1, data: { good: 'x'.repeat(500), 'bad key': 1, nan: NaN, inf: Infinity, n: 3 } }] } });
  assert.deepEqual(Object.keys(s.done).sort(), ['1', '36', 'adullam_forge']);
  assert.deepEqual(s.growth.mastery, { 1: 3, 36: 2, laststand: 3 });
  assert.deepEqual(s.growth.dailyBest, { '2026-12-23': 500 });
  assert.deepEqual(s.growth.variantBest, { lions: 700 });
  assert.equal(s.growth.playerName, 'A BC'); assert.equal(s.growth.groupName, 'x y');
  assert.deepEqual(s.growth.groupScores, [{ name: 'Eve', score: 10, wave: 2 }]);
  assert.equal(s.growth.analytics[0].data.good.length, 64);
  assert.deepEqual(Object.keys(s.growth.analytics[0].data).sort(), ['good', 'n']);
  const many={}; for(let i=0;i<100;i++){const d=new Date(Date.UTC(2026,0,1+i)); many[d.toISOString().slice(0,10)]=i;}
  const capped=normalizeSave({growth:{dailyBest:many}}).growth.dailyBest;
  assert.equal(Object.keys(capped).length,90); assert.ok(capped['2026-04-10']!==undefined,'newest daily best kept'); assert.equal(capped['2026-01-01'],undefined,'oldest evicted');
});

test('growth helpers survive non-finite/hostile inputs', () => {
  assert.equal(runScore({ kills: NaN, wave: Infinity, seconds: -5, parries: 'x' }), 0);
  assert.ok(runScore({ kills: 1e9, wave: 1e9, seconds: 1e9 }) <= 100000000);
  assert.equal(masteryStars({ done: true, seconds: NaN, kills: NaN, deaths: NaN }), 1);
  assert.equal(decodeGroup('ELAHG1.' + 'A'.repeat(20000)), null);
  assert.equal(decodeGroup(encodeGroup({ groupName: 'A\nB', groupScores: [{ name: 'Eve', score: Infinity, wave: NaN }] })).groupName, 'A B');
  assert.deepEqual(mergeGroupScores([{ name: 'Eve', score: 5, wave: 2 }, null, { name: 7 }],
    [{ name: 'Eve', score: 9, wave: 1 }]), [{ name: 'Eve', score: 9, wave: 1 }]);
  assert.deepEqual(analyticsEvent('x', null).data, {});
  assert.deepEqual(analyticsEvent('x', { a: NaN, b: 'y'.repeat(99) }).data, { b: 'y'.repeat(64) });
  const hold = objectiveTick({ type: 'hold', progress: NaN }, { inZone: true }, Infinity);
  assert.ok(Number.isFinite(hold.progress) && hold.progress <= 1 && !hold.complete);
  assert.equal(objectiveTick({ type: 'hold', progress: 31.9 }, { inZone: true }, 999).complete, true); // dt clamped to 1s
  assert.ok(seasonObjectives({ chapters: NaN, runs: -3 }).every(o => o.progress >= 0 && Number.isFinite(o.progress)));
  assert.equal(blessingChoices('seed', 1, 'not-an-array').length, 3);
  const ch = decodeChallenge(encodeChallenge({ seed: 's', score: Infinity, name: 'A\nB' }));
  assert.equal(ch.score, 0); assert.equal(ch.name, 'A B');
});

test('math/timers/input: non-finite values cannot hang or lose the actor', async () => {
  assert.equal(angDiff(0, Math.PI), Math.PI); assert.equal(angDiff(0, -Math.PI), -Math.PI);
  assert.ok(Math.abs(angDiff(0, 3 * Math.PI) - Math.PI) < 1e-12);
  assert.equal(angDiff(0, Infinity), 0); assert.equal(angDiff(NaN, 1), 0);
  assert.ok(Number.isFinite(angDiff(0, 1e308)));
  assert.equal(turnTo(NaN, 1, 0.5), 0); assert.equal(clamp(NaN, 2, 5), 2);
  const p = clampArenaPoint({ x: NaN, z: Infinity }, null, 'elah');
  assert.deepEqual(p, { x: 0, z: 0 });
  let flow = 1, clock = 0;
  let live = true;
  const timers = createFlowTimers({ getFlow: () => flow, isHeld: () => false,
    nowMs: () => clock, schedule: (fn, ms) => { clock += ms; queueMicrotask(fn); },
    interval: (fn) => { const tick = () => { if (live) { fn(); queueMicrotask(tick); } }; queueMicrotask(tick); return 1; },
    clearIntervalFn: () => { live = false; } });
  await timers.sleep(NaN); await timers.sleep(Infinity); // resolve, never hang
  await timers.until(() => { throw new Error('boom'); }); // gives up, resolves
  let t = 10; const pq = createPressQueue(() => t);
  pq.press('__proto__'); pq.press('nope'); assert.equal(pq.take('nope'), false);
  pq.press('attack'); t = 9; assert.equal(pq.take('attack'), false); // clock went backwards
});

test('touch multi-pointer + facilitator session summary wiring (P1-8/P1-12)', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Buttons/stick/camera each own their pointerIds; cancel + capture-loss
  // release holds, and no pointerleave can cancel a held sprint/push.
  assert.match(game, /const holdBtn = \(id, onDown, sync\)/);
  assert.match(game, /ids\.delete\(e\.pointerId\)/);
  assert.match(game, /lostpointercapture', release/);
  assert.match(game, /lostpointercapture', endStick/);
  assert.match(game, /canvas\.addEventListener\('pointercancel', endDrag\(false\)\)/);
  assert.match(game, /if \(did !== null \|\| \(e\.pointerType === 'mouse' && e\.button === 1\)\) return;/);
  assert.ok(!game.includes("addEventListener('pointerleave'"), 'pointerleave must not cancel held touch buttons');
  // Gamepad push (LT by default, remappable) writes its own source, never
  // overwriting touch push.
  assert.match(game, /const pushBtn = gp\.buttons\[padMap\.push\];\s*\n\s*IN\.pushPad = !!\(pushBtn/);
  assert.ok(!/IN\.push = gp\.buttons/.test(game));
  // Blur/backgrounding clears stuck inputs.
  assert.match(game, /addEventListener\('blur', resetTouch\)/);
  // Session summary: attempted/won/deaths/endless hooks + export line.
  for (const hook of ['SESSION.tried.add(LEVEL); SESSION.attempts++', 'SESSION.won.add(LEVEL)', 'SESSION.deaths++', 'SESSION.endless++'])
    assert.ok(game.includes(hook), `missing session hook ${hook}`);
  assert.match(game, /chapters attempted \$\{list\(SESSION\.tried\)\}/);
  assert.match(game, /`session: \$\{sessionLine\(true\)\}`/); // in betaDiagnostics export/copy
  assert.match(game, /sessionSummary', `Progress:[^`]*`, \{[^}]*\}\) \+ ' · ' \+ sessionLine\(\)/s); // visible in Settings, English fallback before dictionary load
  assert.match(game, /title\.hintTouch/); // §40 generated hint incl. sprint mode
});

test('imported save: junk keys/rows cannot evict real progress at the caps', () => {
  const junk = {}; for (let i = 0; i < 80; i++) junk[`junk${i}`] = true;
  const s = normalizeSave({ done: { ...junk, 1: true, 36: true },
    growth: { dailyBest: { '2026-99-99': 5, '2026-02-31': 6, '2025-02-29': 6, '2024-02-29': 8, '2026-12-23': 7 },
      groupScores: [{ name: 'Eve', score: 5, wave: 9 }, { name: 'Eve', score: 9, wave: 2 }, { name: 'Adam', score: 7, wave: 3 }],
      analytics: [{ type: '!!!', at: 1 }, { type: 'ok', at: 2 }] } });
  assert.deepEqual(s.done, { 1: true, 36: true }); // filtered before the 64-key cap
  assert.deepEqual(s.growth.dailyBest, { '2024-02-29': 8, '2026-12-23': 7 }); // Feb 31 / non-leap Feb 29 dropped
  assert.deepEqual(s.growth.groupScores, [{ name: 'Eve', score: 9, wave: 2 }, { name: 'Adam', score: 7, wave: 3 }]);
  assert.deepEqual(s.growth.analytics.map(a => a.type), ['ok']);
});

test('colour-vision cues: tell shape/motion, not hue alone', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // 0=dashed melee/parry ring, 1=3/4 archer arc, 2=square vulnerable ring,
  // all shared geometry on the existing tell mesh/material (no new draw call).
  assert.match(game, /function tellGeo\(k\)/);
  assert.match(game, /k>1\?4:28,1,0,k===1\?4\.71:6\.29/);
  assert.match(game, /i\+=12\)b\.push\(\.\.\.a\.slice\(i,i\+6\)\)/); // alternate quads = dashes
  assert.match(game, /tellGeo\(kind==='archer'\?1:0\)/);
  assert.match(game, /e\.tell\.geometry=tellGeo\(vuln\?2:aiming\?1:0\)/);
  // Reduced motion / Reduce Flashes: no breathing pulse or rotation.
  assert.match(game, /calm=reducedMotion\(\)\|\|SETTINGS\.flashReduction/);
  assert.match(game, /vuln\?1\.45\+\(calm\?0:/);
  assert.match(game, /e\.tell\.rotation\.y=calm\?\.78:/);
  assert.ok(game.includes('Watch the dashed ring close'), 'boss intro names the shape, not the colour');
  assert.ok(!game.includes('Watch the red tell ring'));
});

import { buildBiomeKit, updateBiomeKit, disposeBiomeKit } from '../js/core/biome-kit.js';
import { cleanName } from '../js/core/growth.js';

// Minimal THREE stub: just enough surface for buildBiomeKit/updateBiomeKit
// so environment behaviour is unit-testable without WebGL.
function fakeTHREE() {
  class Obj {
    constructor(geo, mat) {
      this.geometry = geo; this.material = mat; this.children = []; this.userData = {};
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
      this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    }
    add(c) { this.children.push(c); return this; }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); }
  }
  class Geo { constructor() { this.attributes = { position: { count: 3, getY: () => 1, setY() {} } }; this.disposed = 0; } rotateX() { return this; } setAttribute(name, attr) { this.attributes[name] = attr; } dispose() { this.disposed++; } }
  class Mat { constructor(o = {}) { Object.assign(this, o); this.disposed = 0; } dispose() { this.disposed++; } }
  class Inst extends Obj { constructor(geo, mat, n) { super(geo, mat); this.isInstancedMesh = true; this.count = n; this.instanceMatrix = {}; } setMatrixAt() {} setColorAt() {} }
  class Pts extends Obj { constructor(geo, mat) { super(geo, mat); this.isPoints = true; } }
  const geo = class extends Geo {};
  return {
    Group: class extends Obj {}, Mesh: class extends Obj { constructor(g, m) { super(g, m); this.isMesh = true; } },
    InstancedMesh: Inst, Points: Pts, PointLight: class extends Obj { constructor(c, i) { super(null, null); this.intensity = i || 0; } },
    MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, PointsMaterial: Mat,
    CircleGeometry: geo, RingGeometry: geo, BoxGeometry: geo, PlaneGeometry: geo, ConeGeometry: geo,
    CylinderGeometry: geo, SphereGeometry: geo, TorusGeometry: geo, CapsuleGeometry: geo,
    DodecahedronGeometry: geo, IcosahedronGeometry: geo, OctahedronGeometry: geo, BufferGeometry: Geo,
    BufferAttribute: class { constructor(a, itemSize = 3) { this.array = a; this.count = a.length / itemSize; } getY(i) { return this.array[i * 3 + 1]; } setY(i, y) { this.array[i * 3 + 1] = y; } },
    Matrix4: class { compose() {} }, Quaternion: class { setFromEuler() {} },
    Euler: class { set() {} }, Vector3: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    Color: class { set() { return this; } multiplyScalar() { return this; } },
    DoubleSide: 2, FrontSide: 0,
  };
}

test('environment: dressing-only kits add no gameplay hazards; growth kits keep them', () => {
  const THREE = fakeTHREE();
  // Run 5 (Kishon, river terrain) as Book I dressing vs run 28 (furnace).
  const dressing = buildBiomeKit(THREE, { run: 5 }, { dressingOnly: true, colliders: null });
  assert.deepEqual(dressing.userData.hazardZones, []);
  const growth = buildBiomeKit(THREE, { run: 28 }, { colliders: [] });
  assert.ok(growth.userData.hazardZones.length >= 2);
  assert.ok(growth.userData.hazardZones.every(z => z.type === 'heat'));
  const ship = buildBiomeKit(THREE, { run: 32 }, { colliders: [] });
  assert.ok(ship.userData.hazardZones.some(z => z.type === 'water'));
});

test('environment: every biome prop has a builder (no silent missing dressing)', () => {
  const src = fs.readFileSync(new URL('../js/core/biome-kit.js', import.meta.url), 'utf8');
  const builders = new Set([...src.matchAll(/^\s{4}(?:'([^']+)'|([A-Za-z][\w-]*)):\s*\(\)\s*=>/gm)].map(m => m[1] || m[2]));
  for (const [run, b] of Object.entries(BIOMES))
    for (const prop of b.props) assert.ok(builders.has(prop), `run ${run} prop ${prop} has no builder`);
});

test('environment: biome animation is frame-rate independent and flash-safe', () => {
  const THREE = fakeTHREE();
  const kit = buildBiomeKit(THREE, { run: 14 }, { colliders: [] }); // red sea: water walls
  const water = kit.userData.water[0];
  const baseY = water.position.y;
  // Same wall-clock time reached at 30Hz vs 120Hz must give the same Y.
  for (let i = 0; i <= 30; i++) updateBiomeKit(kit, i / 30, 1 / 30, false, false);
  const y30 = water.position.y;
  water.position.y = baseY; delete water.userData._baseY;
  for (let i = 0; i <= 120; i++) updateBiomeKit(kit, i / 120, 1 / 120, false, false);
  assert.ok(Math.abs(water.position.y - y30) < 1e-9, `30Hz ${y30} vs 120Hz ${water.position.y}`);
  assert.ok(Math.abs(water.position.y - baseY) <= 0.045 + 1e-9);
  // Sinai lightning: suppressed by Reduce Flashes alone, and by Reduced Motion.
  const sinai = buildBiomeKit(THREE, { run: 15 }, { colliders: [] });
  const tFlash = Math.asin(0.99) / 0.7; // sin(t*0.7) > 0.985
  updateBiomeKit(sinai, tFlash, 0.016, false, true);
  assert.equal(sinai.userData.lightning.intensity, 0);
  updateBiomeKit(sinai, tFlash, 0.016, true, false);
  assert.equal(sinai.userData.lightning.intensity, 0);
  updateBiomeKit(sinai, tFlash, 0.016, false, false);
  assert.equal(sinai.userData.lightning.intensity, 160);
  // Non-finite clock/dt cannot poison positions.
  updateBiomeKit(kit, NaN, Infinity, false, false);
  assert.ok(Number.isFinite(water.position.y));
});

test('environment: disposeBiomeKit frees shared resources once', () => {
  const THREE = fakeTHREE();
  const kit = buildBiomeKit(THREE, { run: 28 }, { colliders: [] });
  const geos = new Set(), mats = new Set();
  kit.traverse(o => { if (o.geometry) geos.add(o.geometry); if (o.material) mats.add(o.material); });
  disposeBiomeKit(kit);
  assert.ok([...geos].every(g => g.disposed === 1));
  assert.ok([...mats].every(m => m.disposed === 1));
  assert.deepEqual(kit.userData.hazardZones.length >= 0, true);
  disposeBiomeKit(null); // no throw
});

test('environment: kit colliders do not accumulate across retry/chapter switch', () => {
  const THREE = fakeTHREE();
  const host = [{ x: 0, z: 0, r: 1 }]; // base-world collider must survive
  const a = buildBiomeKit(THREE, { run: 13 }, { colliders: host });
  const n = host.length;
  assert.ok(n > 1, 'kit adds colliders');
  disposeBiomeKit(a);
  assert.equal(host.length, 1, 'dispose removes only kit colliders');
  const b = buildBiomeKit(THREE, { run: 13 }, { colliders: host });
  assert.equal(host.length, n, 'retry rebuild restores same count, no duplication');
  disposeBiomeKit(b); disposeBiomeKit(b); // idempotent
  assert.equal(host.length, 1);
  const c = buildBiomeKit(THREE, { run: 14 }, { colliders: host });
  assert.ok(host.length > 1);
  disposeBiomeKit(c);
  assert.equal(host.length, 1, 'same-world chapter switch leaves no phantom colliders');
});

test('retention/i18n/world: chapter counting, prototype-safe t, world parity', () => {
  // Adullam forge flag is not a chapter.
  assert.equal(nextGoal({ done: { adullam_forge: true } }).id, 'first-fight');
  assert.equal(nextGoal({ done: { adullam_forge: true } }).finished, 0);
  const all = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, true]));
  assert.equal(nextGoal({ done: { ...all, adullam_forge: true }, runs: 3, dailyDone: true, bestWave: 9 }).finished, 36);
  assert.equal(nextGoal({ done: null, bestWave: NaN, runs: NaN }).id, 'first-fight');
  // Legacy dictionary lookup: no prototype leakage, empty stays empty.
  assert.equal(t('en', 'constructor'), 'constructor');
  assert.equal(t('en', 'toString'), 'toString');
  assert.equal(t('en', 'reviewNote'), '');
  assert.ok(t('yo', 'reviewNote').includes('DRAFT'));
  assert.equal(t('__proto__', 'levels'), STRINGS.en.levels);
  // Title/preview world matches the gameplay chapter world for 13-36.
  for (const ch of GROWTH_CHAPTERS) assert.equal(WORLD_OF(ch.run), ch.world, `run ${ch.run}`);
  assert.equal(WORLD_OF(13), 'kishon');
});

test('shared names: zero-width/bidi spoof characters are stripped', () => {
  assert.equal(cleanName('Ev\u200be\u2060 \ufeffX'), 'Eve X');
  assert.equal(cleanName('A\u200fB\u202eC'), 'ABC');
  const grp = decodeGroup(encodeGroup({ groupName: 'Blossom', groupCode: 'b-1!<x>', groupScores: [] }));
  assert.equal(grp.groupCode, 'B-1X');
  // Non-finite audio/perf/boss helpers stay finite.
  assert.ok(Number.isFinite(effortProfile('swing', NaN, NaN).f0));
  assert.deepEqual(perfSummary(null), { count: 0, medianMs: 0, p95Ms: 0, longFrames: 0, worstMs: 0 });
  assert.ok(bossPatternFor(null).id && bossPatternFor({ run: NaN }).id);
});

test('net client: close-before-open rejects (no hung connect), corrupt storage sanitised', async () => {
  const store = (init) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _map: m }; };
  const keptKey = 'A'.repeat(43);
  globalThis.localStorage = store({
    elah_mp_blocked: '["p1_oldplayerid"]', elah_mp_muted: '["p2_oldplayerid"]',
    elah_mp_blocked_v2: JSON.stringify([keptKey, 'not-a-key', keptKey, 42]),
    elah_mp_muted_v2: '"abc"',
  });
  globalThis.sessionStorage = store({ elah_mp_seq: '1e999' });
  globalThis.location = { protocol: 'http:', host: 'elah.test' };
  const storageHandlers = [];
  globalThis.window = { addEventListener: (type, cb) => { if (type === 'storage') storageHandlers.push(cb); } };
  globalThis.fetch = async () => ({ ok: true });
  let mode = 'close';
  globalThis.WebSocket = class {
    static OPEN = 1;
    constructor() { this.readyState = 0; queueMicrotask(() => {
      if (mode === 'close') { this.readyState = 3; this.onclose && this.onclose(); }
      else { this.readyState = 1; this.onopen && this.onopen(); }
    }); }
    close() { this.readyState = 3; this.onclose && this.onclose(); }
    send() {}
  };
  try {
    const { NET } = await import('../js/net.js?net-test=1');
    assert.equal(NET.seq, 0, 'Infinity seq from corrupt storage is reset, not pinned');
    // Legacy playerId lists cannot map to pairwise keys: pruned, not kept.
    assert.deepEqual([...NET.blocked], [keptKey], 'v2 keys validated/deduped, legacy playerIds pruned');
    assert.deepEqual([...NET.muted], [], 'non-array muted list is not a char set');
    assert.equal(globalThis.localStorage.getItem('elah_mp_blocked'), null, 'legacy key removed');
    assert.deepEqual(JSON.parse(globalThis.localStorage.getItem('elah_mp_blocked_v2')), [keptKey], 'pruned list rewritten');
    // Pairwise-key block flow: self/unknown refused, delivered key stored,
    // chat from a blocked key hidden, unblock restores.
    NET.playerId = 'pSelf';
    assert.equal(NET.blockPlayer('pSelf'), false, 'cannot block self');
    assert.equal(NET.blockPlayer('pUnknown'), false, 'no key delivered yet: nothing stored');
    const bobKey = 'B'.repeat(43);
    NET.handleMessage({ type: 'peer_block_keys', keys: { pBob: bobKey, pSelf: 'C'.repeat(43) } });
    assert.equal(NET.peerBlockKeys.has('pSelf'), false, 'own key never stored');
    assert.equal(NET.blockPlayer('pBob'), true);
    assert.ok(NET.blocked.has(bobKey) && !NET.blocked.has('pBob'), 'key stored, not playerId');
    const chats = [];
    NET.on('chat', m => chats.push(m.text));
    NET.handleMessage({ type: 'chat', senderId: 'pBob', name: 'Bob', text: 'hidden' });
    NET.handleMessage({ type: 'chat', senderId: 'pOther', name: 'Cy', text: 'shown' });
    assert.deepEqual(chats, ['shown']);
    assert.equal(NET.unblockPlayer('pBob'), true);
    NET.handleMessage({ type: 'chat', senderId: 'pBob', name: 'Bob', text: 'back' });
    assert.deepEqual(chats, ['shown', 'back']);
    // §110 another tab's block/mute writes are adopted, with validation.
    assert.equal(storageHandlers.length, 1, 'storage adoption listener registered');
    const fireStorage = (key, newValue) => storageHandlers.forEach(cb => cb({ key, newValue }));
    fireStorage('elah_mp_blocked_v2', JSON.stringify([bobKey, 'junk', bobKey]));
    assert.deepEqual([...NET.blocked], [bobKey], 'cross-tab block adopted and validated');
    NET.handleMessage({ type: 'chat', senderId: 'pBob', name: 'Bob', text: 'hidden again' });
    assert.deepEqual(chats, ['shown', 'back'], 'adopted block hides chat in the stale tab');
    fireStorage('elah_mp_blocked_v2', '[]');
    assert.equal(NET.blocked.size, 0, 'cross-tab unblock adopted');
    fireStorage('elah_mp_muted_v2', JSON.stringify([bobKey]));
    assert.ok(NET.muted.has(bobKey), 'cross-tab mute adopted');
    fireStorage(null, null);
    assert.equal(NET.blocked.size + NET.muted.size, 0, 'storage clear clears both lists');
    // Fresh-room seq baseline adopts exactly; resume only raises.
    NET.seq = 500000;
    NET.handleMessage({ type: 'room_joined', playerId: 'pSelf', lastSeq: 500000, room: { code: 'ABCD2345', players: [], revision: 1 } });
    assert.equal(NET.seq, 500000);
    NET.seq = 500000;
    NET.adoptFreshSeq(-1);
    assert.equal(NET.seq, 0, 'fresh slot baseline resets a stale persisted seq');
    NET.seq = 50;
    NET.adoptSeq(10);
    assert.equal(NET.seq, 50, 'resume adoption never lowers seq (replay stays duplicate)');
    await assert.rejects(NET.connect(), /closed/, 'socket closing before open settles the attempt');
    mode = 'open';
    await NET.connect(); // retry is a fresh attempt, not the hung promise
    assert.equal(NET.connected, true);
  } finally {
    delete globalThis.localStorage; delete globalThis.sessionStorage;
    delete globalThis.location; delete globalThis.fetch; delete globalThis.WebSocket;
  }
});

test('§41 settings: text scale, hold/auto-lock, setup migration, one-hand+large', () => {
  const d = normalizeSettings({}, {});
  assert.equal(d.textScale, 1); assert.equal(d.holdAttack, false); assert.equal(d.autoLock, false); assert.equal(d.setupDone, false);
  assert.equal(normalizeSettings({ textScale: 9 }, {}).textScale, 1.4);
  assert.equal(normalizeSettings({ textScale: 0.1 }, {}).textScale, 0.9);
  assert.equal(normalizeSettings({ textScale: 'big' }, {}).textScale, 1);
  assert.equal(normalizeSettings({ textScale: NaN }, {}).textScale, 1);
  assert.equal(normalizeSettings({ holdAttack: true, autoLock: true }, {}).holdAttack, true);
  assert.equal(normalizeSettings({ holdAttack: 'yes', autoLock: 1 }, {}).autoLock, false);
  assert.equal(normalizeSettings({ touchLayout: 'one-right-large' }, {}).touchLayout, 'one-right-large');
  assert.equal(normalizeSettings({ touchLayout: 'one-left-large' }, {}).touchLayout, 'one-left-large');
  // Existing users (flash warning already seen) skip setup; explicit
  // false (interrupted setup) resumes; corrupt values cannot skip it.
  assert.equal(normalizeSettings({ flashWarningSeen: true }, {}).setupDone, true);
  assert.equal(normalizeSettings({ flashWarningSeen: true, setupDone: false }, {}).setupDone, false);
  assert.equal(normalizeSettings({ setupDone: true }, {}).setupDone, true);
  assert.equal(normalizeSettings({ setupDone: 'yes', flashWarningSeen: 'yes' }, {}).setupDone, false);
});

test('§41 upgrade/feat descriptions: dsKey wired, dictionary EN byte-identical', () => {
  const rows = [];
  for (let run = 1; run <= 12; run++) rows.push(...upgradeTableForRun(run));
  assert.ok(rows.length >= 41, `upgrade rows ${rows.length}`);
  for (const u of rows) {
    assert.ok(u.dsKey, `dsKey for ${u.k}`);
    assert.equal(I18N_STRINGS.en[u.dsKey], u.ds, u.dsKey);
    assert.ok(I18N_STRINGS.yo[u.dsKey] && I18N_STRINGS.yo[u.dsKey] !== u.ds, `${u.dsKey} yo draft`);
  }
  for (const f of FEATS) {
    assert.equal(I18N_STRINGS.en[`feat.${f.id}.desc`], f.desc, f.id);
    assert.ok(I18N_STRINGS.yo[`feat.${f.id}.desc`] !== f.desc, `${f.id} yo draft`);
  }
});

test('classifySaveRaw: corrupt/future v2 never falls back to stale v1',()=>{
  assert.equal(classifySaveRaw(null).kind,'absent');
  assert.equal(classifySaveRaw('').kind,'absent');
  assert.equal(classifySaveRaw('{"_v":2,"coins":3}').kind,'v2');
  assert.equal(classifySaveRaw('{"_v":3,"futureField":1}').kind,'future');
  assert.equal(classifySaveRaw('{"_v":"2"}').kind,'corrupt');
  assert.equal(classifySaveRaw('{"_v":1}').kind,'corrupt');
  assert.equal(classifySaveRaw('{broken').kind,'corrupt');
  assert.equal(classifySaveRaw('[1,2]').kind,'corrupt');
  const game=fs.readFileSync(new URL('../js/game.js',import.meta.url),'utf8');
  assert.match(game,/SAVE_READ_ONLY = true/,'future save read-only');
  assert.match(game,/quarantine.*-quarantine.*i === 1/s,'quarantine slots beyond first');
  assert.match(game,/prev\.coins/,'cross-tab preserves unbanked delta'); assert.match(game,/elah-erase-epoch.*Math\.random/,'import/restore reloads other tabs');
  assert.match(game,/elah-erase-epoch/,'erase broadcast to other tabs');
  assert.match(game,/newer version of ELAH/,'future import refused');
});

test('preserved-save recovery: future/unreadable never restorable, salvageable migrates',()=>{
  const order=[1,4,6,8];
  const v2=summarizePreservedSave('{"_v":2,"done":{"1":true,"99":true},"level":6,"coins":5}',order);
  assert.deepEqual([v2.kind,v2.restorable,v2.doneCount,v2.level,v2.coins],['v2',true,1,6,5]);
  const future=summarizePreservedSave('{"_v":3,"done":{"1":true},"coins":9}',order);
  assert.equal(future.kind,'future'); assert.equal(future.restorable,false);
  assert.equal(planRestore('{"_v":3,"done":{"1":true}}',order).ok,false);
  for(const raw of ['{broken','[1,2]','{}','{"coins":"x"}','null','42']){
    const s=summarizePreservedSave(raw,order);
    assert.equal(s.kind,'unreadable',raw); assert.equal(s.restorable,false,raw);
    assert.equal(planRestore(raw,order).ok,false,raw);
  }
  const salv=planRestore('{"_v":1,"done":{"1":true},"coins":7}',order);
  assert.equal(salv.ok,true); assert.equal(salv.summary.kind,'salvageable');
  assert.equal(salv.save._v,2); assert.equal(salv.save.coins,7); assert.equal(salv.save.done[1],true);
  const noVer=planRestore('{"unlocked":3,"coins":2}',order);
  assert.equal(noVer.ok,true); assert.equal(noVer.save.done[1],true); assert.equal(noVer.save.done[4],true);
  assert.equal(quarantineKey(1),'elah-save-v2-quarantine');
  assert.equal(quarantineKey(20),'elah-save-v2-quarantine-20');
  assert.equal(SAVE_BACKUP_KEY,'elah-save-v2-backup-before-import');
  const game=fs.readFileSync(new URL('../js/game.js',import.meta.url),'utf8');
  assert.match(game,/snapshotCurrentRaw/,'raw snapshot before replace');
  assert.match(game,/replaceSaveTransaction/,'verified replace transaction');
  assert.match(game,/renderRecovery/,'recovery UI rendered');
  assert.ok(!/innerHTML[^\n]*recoverySummaryText/.test(game),'recovery rows never innerHTML');
});

test('swapRemap: shared cameraRight/interact pair never cascades on reload', () => {
  const codes = [...new Set([...Object.values(DEFAULT_REMAP), 'Digit1', 'KeyU', 'ArrowUp'])];
  for (const action of Object.keys(DEFAULT_REMAP)) {
    for (const code of codes) {
      const swapped = swapRemap({ ...DEFAULT_REMAP }, action, code);
      assert.equal(swapped[action], code, `${action} -> ${code}`);
      assert.deepEqual(normalizeSettings({ remap: swapped }).remap, swapped, `reload idempotent ${action} -> ${code}`);
    }
  }
  const moved = swapRemap({ ...DEFAULT_REMAP }, 'cameraRight', 'KeyJ');
  assert.equal(moved.interact, 'KeyE'); // shared partner untouched
  assert.notEqual(moved.attack, 'KeyE'); // displaced holder takes a spare, not the shared key
});

test('projectile LOS: cylinder cover respects height, earliest entry wins', () => {
  const boulder = { x: 0, z: 0, r: 1 };
  assert.equal(segmentCylinderHitT({x:-3,y:1.3,z:0},{x:3,y:1.3,z:0},boulder,1.0), null, 'chest shot over low boulder');
  assert.ok(segmentCylinderHitT({x:-3,y:0.8,z:0},{x:3,y:0.8,z:0},boulder,1.0) !== null, 'low shot blocked');
  assert.equal(segmentCylinderHitT({x:-3,y:1.3,z:1.5},{x:3,y:1.3,z:1.5},boulder,2.6), null, 'grazing outside radius passes');
  assert.ok(segmentCylinderHitT({x:-3,y:1.3,z:0},{x:3,y:1.3,z:0},boulder,2.6) !== null, 'tall tent/wall blocks chest shot');
  const cover = [{x:2,z:0,r:1,top:2.6},{x:-1,z:0,r:1,top:2.6}];
  const t = earliestCoverT({x:-4,y:1.3,z:0},{x:4,y:1.3,z:0},cover,c=>c.top);
  assert.ok(t < 0.5, 'earliest cover entry, not list order');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /projectileCoverT\(prev, p\)/, 'stones/arrows swept against cover');
  assert.match(game, /pickTarget\(32, 1\.9, true\)/, 'sling aim assist requires line of sight');
});

test('segmentCylinderHitT: exact interval when height enters span mid-crossing', () => {
  const cover = { x: 0, z: 0, r: 1 };
  // Descending shot: above the 1.0 top at horizontal entry (t=1/3,
  // y=1.53), reaches y=1.0 at t=0.6 while still inside the radius.
  const t = segmentCylinderHitT({x:-3,y:2.2,z:0},{x:3,y:0.2,z:0},cover,1.0);
  assert.ok(Math.abs(t - 0.6) < 1e-9, `entry at height crossing, got ${t}`);
  // Descending shot that only reaches cover height after exiting the
  // radius: no hit (old code returned the horizontal entry).
  assert.equal(segmentCylinderHitT({x:-3,y:3,z:0},{x:3,y:0.9,z:0},cover,1.0), null);
  // Ascending shot leaving the span before horizontal entry: no hit.
  assert.equal(segmentCylinderHitT({x:-3,y:0.2,z:0},{x:3,y:3,z:0},cover,1.0), null);
  // Start inside the cylinder within span: t=0.
  assert.equal(segmentCylinderHitT({x:0,y:0.5,z:0},{x:3,y:0.5,z:0},cover,1.0), 0);
  // Horizontal at exactly top height counts as blocked.
  assert.ok(segmentCylinderHitT({x:-3,y:1,z:0},{x:3,y:1,z:0},cover,1.0) !== null);
});

test('press queue clear discards buffered gameplay presses', () => {
  const q = createPressQueue(() => 10, ['attack', 'dodge']);
  q.press('attack'); q.press('dodge');
  q.clear();
  assert.equal(q.take('attack', 1), false);
  assert.equal(q.take('dodge', 1), false);
  q.press('attack');
  assert.equal(q.take('attack', 1), true, 'fresh press after clear still works');
});

test('endless modifiers: forced weekly modifier and Archers rain composition', () => {
  for (const m of ENDLESS_MODIFIERS) {
    assert.equal(endlessWavePlan('seed', 4, null, m).modifier, m, `forced ${m}`);
  }
  assert.equal(endlessWavePlan('seed', 4, null, 'bogus').modifier !== 'bogus', true, 'invalid forced modifier ignored');
  const rain = endlessWavePlan('seed', 4, null, 'Archers’ rain');
  const archers = rain.list.filter(([k]) => k === 'archer').length;
  assert.ok(archers >= Math.floor(rain.list.length / 2) - 1, `archers reshaped list: ${archers}/${rain.list.length}`);
  const plain = endlessWavePlan('seed', 4, null, 'None');
  assert.ok(archers > plain.list.filter(([k]) => k === 'archer').length, 'rain has more archers than None');
});

test('weekly boss derives from its own week (past-week challenge seeds)', () => {
  const wb = weeklyBossForWeek(123);
  assert.equal(wb.week, 123);
  assert.equal(wb.seed, 'elah-week-123');
  assert.ok(ENDLESS_MODIFIERS.includes(wb.modifier) && wb.modifier !== 'None');
  assert.deepEqual(weeklyBossForWeek(123), wb, 'deterministic per week');
  const now = weeklyBoss(new Date('2026-12-23T12:00:00Z'));
  assert.deepEqual(weeklyBossForWeek(now.week), now, 'weeklyBoss delegates to its week');
});

test('client batch: modal/input/endless/MP/leaderboard/clip invariants', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Modal hold + Enter/Space/Escape ownership
  assert.match(game, /function modalHoldOpen\(\)/, 'modal simulation hold exists');
  assert.match(game, /const modalHold = typeof modalHoldOpen/, 'frame holds simulation behind panels');
  assert.match(game, /anyUiScreenOpen\(\)\) \{ _suppressedKeys\.add/, 'dialog owns keyboard, presses suppressed');
  assert.match(game, /Escape belongs to the topmost dialog alone/, 'Escape cannot stack pause');
  assert.match(game, /const _dialogStack = \[\]/, 'open-order dialog stack');
  // Endless reset leaks
  assert.match(game, /G\.blessings=\[\];G\.blessingMods=\{dmg:1/, 'exitEndless clears blessings/mods');
  assert.match(game, /G\.isEndless\?G\.blessingMods:null/, 'blessing mods only apply inside endless');
  assert.match(game, /P\._rage=false;P\._rageFx=false;P\.parryWindow=0\.24/, 'rage cleared on transitions');
  // MP authority
  assert.match(game, /Multiplayer: intent only/, 'staffHit sends intent only in MP');
  assert.match(game, /Net stones \(own optimistic \+ peers'\) are visual-only/, 'net stones visual-only');
  assert.match(game, /function killServerBoss\(\)/, 'server boss death reconciliation');
  assert.match(game, /msg\.enemyId === 'boss'/, 'enemy_died boss handled');
  assert.match(game, /killEnemy\(e, \{ server: true \}\)/, 'server corpse without local economy');
  assert.match(game, /EXTRACT WITH HONOUR/, 'MP extract offered');
  assert.match(game, /window\._renderMpBlessing=renderMpBlessing/, 'resume renders blessing panel');
  // Invite first render: section created before wiring copy handler
  const inviteSection = game.indexOf("let inviteSection = $('mp-invite-section')");
  const inviteWire = game.indexOf("const inviteLinkEl = $('mp-invite-link')");
  assert.ok(inviteSection > 0 && inviteWire > inviteSection, 'invite section exists before wiring');
  // Preserved exact-copy race
  assert.match(game, /if \(raw !== confirmedRaw \|\| currentAfter !== currentBefore\)/, 'restore verifies exact confirmed copy and current save (§77)');
  assert.match(game, /if \(nowRaw !== raw\)/, 'delete verifies exact confirmed copy');
  // Dynamic import retry
  assert.match(game, /netLoadPromise=null;throw e/, 'net import failure clears cached rejection');
  assert.match(game, /_mpUiInitDone/, 'MP UI init retry guard');
  // Clip cap/error
  assert.match(game, /videoBitsPerSecond:2500000/, 'clip bitrate capped');
  assert.match(game, /rec\.onerror/, 'clip recorder error handled');
  assert.match(game, /capHit\|\|!chunks\.length/, 'oversize/empty clip never shared');
  // Leaderboard
  assert.match(game, /FOR THIS CHAPTER IN THE HALL OF VALOR/, 'rank wording is per-chapter');
  assert.match(game, /Promise\.allSettled\(\[board\('kills'\), board\('speed'\)\]\)/, 'partial leaderboard failure renders');
  assert.match(game, /Competition ranking: tied primary metric/, 'tied ranks share medal');
  assert.match(game, /for \(const l of LEVEL_ORDER\) if \(!LEVEL_NAMES\[l\.run\]\)/, 'all 36 level names');
  // Spoils pool merge
  assert.match(game, /merge the value into a live spoil/, 'spoils pool exhaustion preserves economy');
});

test('§49 audit: Adullam movement/teardown, audio/WebGL, flash/SR, erase/invite', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(game, /G\.phase === 'play' \|\| G\.phase === 'adullam'/, 'hub movement input allowed');
  assert.match(game, /Full combat teardown: abandoned enemies/, 'enterAdullam tears down combat');
  assert.match(game, /webgl-create-failed/, 'WebGL creation failure has UI/report path');
  assert.match(game, /AU\.ctx\.state === 'suspended' \|\| AU\.ctx\.state === 'interrupted'\)\) AU\.ctx\.resume/, 'audioInit resumes suspended ctx');
  assert.match(game, /KISHON\.lightning\.intensity = SETTINGS\.flashReduction/, 'Kishon honours flash reduction');
  assert.match(game, /_lastPromptAnnounceAt/, 'volatile prompt SR announcements throttled');
  assert.match(game, /fetch\('\/api\/session',\{method:'DELETE'/, 'erase-all deletes session cookie server-side');
  assert.match(game, /caches\.delete\(k\)/, 'erase-all clears SW caches');
  assert.match(css, /#prompt\{[^}]*max-width:92vw[^}]*white-space:normal/, 'prompt wraps within viewport');
  assert.match(css, /#sound-caption\{[^}]*bottom:calc\(18% \+ 84px\)/, 'caption clears toast');
});

test('§50 audit: erase/WebGL/pause/resize/Joshua/non-combat', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Erase epoch precedes deletion and repeats after bounded waits.
  assert.match(game, /epoch\(\);eraseAllElahData\(\);epoch\(\);/, 'erase epoch first');
  assert.match(game, /AbortController/, 'session delete bounded');
  assert.match(game, /eraseAllElahData\(\);if\(elahDataRemains\(\)\)\{[\s\S]{0,600}?return;\}epoch\(\);location\.href/, 'final re-erase + verify + epoch'); /* §92 */
  // Early error capture is TDZ-safe and boot report needs no G.
  assert.match(game, /try\{phase=G\.phase\}catch/, 'phase read guarded');
  assert.match(game, /function earlyBootReport/, 'early boot report exists');
  assert.match(game, /report:\(\)=>bootReportText\(\)/, 'WebGL copy uses boot report');
  // Portrait cover + window blur pause; resume blocked under prompt.
  assert.match(game, /portraitCoverMq\.addEventListener\('change'/, 'portrait pause listener');
  assert.match(game, /addEventListener\('blur', pauseForCover\)/, 'blur pause listener');
  assert.match(game, /never resume under the rotate prompt/, 'resume guard');
  // Pause binding unpauses keyboard + remapped gamepad.
  assert.match(game, /e\.code === SETTINGS\.remap\.pause/, 'keyboard pause unpause');
  assert.match(game, /root\.id === 'paused' && SETTINGS\.padRemap\.pause !== 0 && SETTINGS\.padRemap\.pause !== 1 && uiPressed\[SETTINGS\.padRemap\.pause\]/, 'pad pause unpause');
  // Resize redraws once while paused and recomputes DPR.
  assert.match(game, /_resizeRenderPending/, 'resize render pending flag');
  assert.match(game, /_lastDeviceDpr/, 'DPR recomputed on resize');
  // Joshua coins: run-start only, unspent bonus never banked.
  assert.match(game, /grantRunCoins: false/, 'shrine grants no coins');
  assert.match(game, /SAVE\.coins = Math\.max\(0, G\.coins - \(G\._joshuaBonus/, 'bonus excluded from save');
  assert.match(game, /function expireJoshuaBonus/, 'bonus expires at run end');
  // Non-combat pools/copy/feedback.
  assert.match(game, /LEVEL>=7\|\|\(G\.isEndless&&G\.nonCombat\)/, 'panel-less/filtered chapters exclude dead Joshua covenant (§84)');
  assert.match(game, /toast\.nonCombatDaniel/, 'Daniel named in Lions Den');
  assert.match(game, /if \(G\.nonCombat\) \{ trySpirit\(\); break; \}/, 'sling press gives prayer feedback');
  for (let wave = 1; wave <= 12; wave++) {
    const picks = blessingChoices('lions-seed', wave, [], true);
    assert.equal(picks.length, 3);
    assert.ok(picks.every(b => !['might', 'swift'].includes(b.id)), `wave ${wave} no dead blessings`);
  }
});


test('§51 audit: flash, boss HUD, non-combat pools, execution, env, focus', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // Reduce Flashes alone caps size/duration/opacity and suppresses sparks.
  assert.match(game, /const calm=SETTINGS\.flashReduction/);
  assert.match(game, /f\.opacity = calm \? \.22 : 1/);
  assert.match(game, /if \(!calm && size >= 0\.6\) sparks/);
  assert.match(game, /f\.s\.material\.opacity = k \* \(f\.opacity \?\? 1\)/);
  // Growth/endless boss HUD is shown, named, badged, hidden on death;
  // Samson finale bar is pillar progress, diagnostics name growth boss.
  assert.match(game, /\$\('boss-wrap'\)\.classList\.remove\('hidden','house'\)/);
  assert.match(game, /else if \(bossBadge && _hb\)/);
  assert.match(game, /hud\.pillarProgress/);
  assert.match(game, /hud\.pillarBadge/);
  assert.match(game, /G\.growthBossRef=null;\$\('boss-wrap'\)\.classList\.add\('hidden'\)/);
  assert.match(game, /if\(!B2UI\)\$\('bname'\)\.textContent/);
  assert.match(game, /const bossRef=\[G\.boss,G\.growthBossRef,\.\.\.\(G\.extraBosses\|\|\[\]\)\]\.find\(b=>b&&b\.alive&&b\.obj&&b\.obj\.visible\)/);
  // Non-combat relics cannot damage/kill or be wholly dead picks.
  assert.match(game, /\['goliath_helm','armor_light','samuels_oil'\]/); assert.ok(!game.includes("['goliath_helm','armor_light','samuels_oil','ten_strings']"));
  assert.ok(!game.includes("['goliath_helm','armor_light','samuels_oil','ten_strings','elijah_chariot']"));
  // Execution/kill idempotence and environment restore.
  assert.match(game, /if\(!e\|\|!e\.alive\)return;/);
  assert.match(game, /if\(!e\.alive\)\{restoreExecution\(\);return;\}/); /* §92/§102 flow+ownership-guarded */
  assert.match(game, /kit\.userData\.envChanged=true/);
  assert.match(game, /if\(u\.envChanged&&typeof WORLD!=='undefined'&&ENV\[WORLD\]\)setEnv\(WORLD\)/);
  // Pointer mute/pause blur, focused HUD button keeps native Enter/Space,
  // mute/angel ARIA state stays in sync.
  assert.match(game, /btn-pause'\)\.onclick = e => \{ togglePause\(\); if\(e&&e\.detail>0\)e\.currentTarget\.blur\(\); \}/);
  assert.match(game, /btn-mute'\)\.setAttribute\('aria-pressed',String\(AU\.on\)\)/); /* §109 Sound name: pressed = sound on */
  assert.match(html, /id="btn-mute"[^>]*aria-pressed="false"/);
  assert.match(game, /e\.code==='Enter'&&\(G\.phase==='play'\|\|G\.phase==='adullam'\)&&!G\.paused\)e\.preventDefault\(\)/);
  assert.match(game, /function syncAngelIcon\(\)/);
  assert.match(game, /hud\.angelUsed/);
  // Visible level label and session summary fallback; boot copy feedback.
  assert.match(game, /strong\.textContent=`\$\{tx\('level\.level','LEVEL'\)\} \$\{NUM\(l\)\}`/);
  assert.match(game, /tx\('settings\.sessionSummary', `Progress:/);
  assert.match(game, /REPORT COPIED/);
  assert.match(game, /COPY BLOCKED — REPORT DOWNLOADED/);
  // Erase asks worker to repopulate instead of deleting pinned shell.
  assert.match(game, /type:'ELAH_REPRECACHE'/);
});


test('§52 enclosed endless spawns, Stephen alone, urgent prompts, visible focus', () => {
  for (const wave of [1, 5, 9, 10, 20]) {
    for (const [, x, z] of endlessWavePlan('seed', wave, null, null, 'lions').list) {
      assert.ok(Math.hypot(x, z) < 14, `lions wave ${wave} spawn ${x},${z} inside den`);
    }
    for (const [, x, z] of endlessWavePlan('seed', wave, null, null, 'dagon').list) {
      assert.ok(Math.abs(x) <= 7 && z >= -8 && z <= 8, `dagon wave ${wave} spawn ${x},${z} inside temple`);
      assert.ok(Math.hypot(x - 1.15, z + 2.5) > 1 && Math.hypot(x + 1.15, z + 2.5) > 1, 'clear of middle pillars');
    }
  }
  assert.deepEqual(endlessWavePlan('seed', 5), endlessWavePlan('seed', 5, null, null, 'laststand'));
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(game, /LEVEL>=13&&!growthChapter\(LEVEL\)\?\.nonCombat\) spawnAllies\(3\)/);
  assert.match(game, /endlessWavePlan\([^)]*G\.endlessVariant\)/);
  assert.match(game, /function prompt\(text,urgent=false,silent=false,keepSpec=false\)/);
  assert.match(game, /announceSrText\(text,true\)/);
  for (const key of ['prompt.heCharges', 'prompt.slingForehead', 'prompt.dodgeNow']) {
    assert.ok(game.includes(`promptKey('${key}'`) && game.includes(`,true)`), `${key} urgent`);
  }
  assert.match(game, /function focusVisible\(el\)/);
  assert.match(game, /scrollIntoView\(\{block:'nearest',inline:'nearest'\}\)/);
  assert.match(game, /focusVisible\(next\)/);
  assert.equal((html.match(/<option value="" data-beta-i18n="beta\.choose">Choose…<\/option>/g) || []).length, 3);
  assert.match(css, /@media \(max-width:520px\)\{\.srow\{flex-wrap:wrap\}/);
});

test('§53 Daniel non-combat, display levels, labels, teardown, endless', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /async function danielSurvivalSeq\(\) \{\s*G\.nonCombat=true; syncCombatLabels\(\);/);
  assert.match(game, /\(LEVEL===9 \|\| \(G\.isEndless && G\.endlessVariant==='lions'\)\) && G\.nonCombat[\s\S]*?spiritDanielPrayer\(\); return true;/);
  assert.match(game, /const daniel=LEVEL===9\|\|\(G\.isEndless&&G\.endlessVariant==='lions'\)/);
  assert.match(game, /announceSr\('announce\.victory',\{level:NUM\(LEVEL\)\}\)/);
  assert.match(game, /announceSr\('announce\.levelUnlocked',\{level:NUM\(NX\)\}\)/);
  assert.match(game, /const displayLevel = \(typeof NUM==='function' && NUM\(s\.level\)\) \|\| s\.level;/);
  assert.match(game, /level: displayLevel/);
  assert.match(game, /const nonCombat = typeof G !== 'undefined' && !!G\.nonCombat;/);
  assert.match(game, /set\('b-sling', 'hud\.btnPrayer', 'PRAYER'\)/);
  assert.match(game, /const choices = G\.nonCombat \? UPG\.filter\(u => !\['staff','sling','sword','bow','jaw','men'\]\.includes\(u\.k\)\) : UPG;/);
  assert.match(game, /function disposeOwned\(root\)/);
  assert.match(game, /o\.skeleton\.dispose\(\)/);
  assert.match(game, /this\.mixer\.uncacheRoot\(this\.root\)/);
  assert.match(game, /disposeOwned\(this\.bar\); disposeOwned\(this\.marker\)/);
  assert.match(game, /!o\.isSprite/);
  assert.match(game, /G\.phase=extracted\?'won':'lost';expireJoshuaBonus\(\);/);
  for (const variant of [null, 'laststand', 'valley']) {
    for (let wave = 1; wave <= 30; wave++) {
      for (const [, , z] of endlessWavePlan('seed', wave, null, null, variant).list) {
        assert.ok(z >= -40, `${variant} wave ${wave} spawn z ${z} bounded`);
      }
    }
  }
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /function ejectBlockedPlayers/);
  assert.match(server, /body\.action === 'block' && out\.status < 300\) ejectBlockedPlayers\(\)/);
  assert.match(server, /ejectBlockedPlayers\(room\);/);
  assert.match(server, /function eraseOriginAllowed/);
  assert.match(server, /st\.size !== entry\.bytes/);
  const bundleExclusions = fs.readFileSync(new URL('../scripts/bundle_exclusions.js', import.meta.url), 'utf8');
  assert.ok(bundleExclusions.indexOf('st.size !== entry.bytes') < bundleExclusions.indexOf('hashFileBounded(full'), 'size checked before hash (§69 shared verifier)');
});


test('§54 invisible spawn, Jericho/Adullam spawns, results spoils, dialog guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /if \(e\.alive && !\(e\.state === 'spawn' && e\.st < 0\)\) \{ if \(e\._mergePending\) \{ e\._mergePending = false; mergeGear\(e\); \} e\.obj\.visible = true; \}/);
  assert.match(game, /function updateSpoils\(dt\) \{\s*if \(G\.phase !== 'play'\) return;/);
  assert.match(game, /if \(G\.phase === 'play' && e\.st > 0\.7 && !e\.dropped\)/);
  assert.match(game, /G\.paused && root\.id === 'paused'/);
  assert.match(game, /const token=\{\}; _confirmToken=token;/);
  assert.match(game, /ensureI18n\(\)\.then\(\(\)=>\{if\(_confirmToken===token\)render\(\);\}\)/);
  assert.match(game, /const finish=v=>\{if\(_confirmToken!==token\)return;/);
  for (let wave = 1; wave <= 30; wave++) {
    for (const [, , z] of endlessWavePlan('seed', wave, null, null, 'jericho').list) {
      assert.ok(z >= -24, `jericho wave ${wave} spawn z ${z} breach-side`);
    }
    for (const [, , z] of endlessWavePlan('seed', wave, null, null, 'adullam').list) {
      assert.ok(z >= -40, `adullam wave ${wave} spawn z ${z} bounded`);
    }
  }
});

test('§56 world reset, boss phases, flee bound, save/backup, remap/PWA guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(game, /function buildWorld\(name, force = false\)/);
  assert.match(game, /buildWorld\(WORLD_OF\(LEVEL\), true\)/);
  assert.match(game, /buildWorld\(variant\.world,true\)/);
  assert.match(game, /\(e\.growthBoss\|\|e\.bossPattern\)&&e\.hp>0/);
  assert.doesNotMatch(game, /e\.maxHp>=420&&e\.hp>0/);
  assert.match(game, /o\.fleeZ=\(WORLD==='den'\|\|WORLD==='temple'\)\?Math\.max\(ARENA\.z0\+1,o\.pos\.z-6\):Math\.max\(ARENA\.z0-16,o\.pos\.z-30\)/); // §68 enclosed rout
  assert.match(game, /e\.fleeT > \(\(WORLD==='den'\|\|WORLD==='temple'\)\?2\.5:7\)/);
  assert.match(game, /WORLD==='jericho'\?Math\.max\(z,-24\):z/);
  assert.match(game, /restoreBackupSlot\(snap\.prev\)/);
  assert.match(game, /G\.coins=Math\.max\(bonus,/);
  assert.match(game, /SETTINGS\.padRemap\.pause !== 0/);
  assert.match(game, /_editable/);
  assert.match(pwa, /elahBannerToken/);
  assert.match(pwa, /dismissedWorker/);
  assert.match(sw, /CACHE_SCOPE/);
  assert.match(sw, /pinned miss stays network-only/);
  assert.match(server, /Directory\+extension allowlist parity/);
  assert.match(server, /room-create/);
  assert.match(server, /finishedRoomTtlMs/);
});


test('§57 death/panel, boss adds, momentum, gyro, biome, back/PWA guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(game, /G\.deathSeq===deathSeq && G\.phase!=='won'/);
  assert.match(game, /await sleep\(650\);if\(P\.state==='dead'/);
  assert.match(game, /function winGame\(\) \{\s*if \(playerDown\(\) \|\| \(P && P\.hp<=0\)\) return;/);
  assert.match(game, /Math\.max\(ARENA\.z0\+1,Math\.min\(ARENA\.z1-1/);
  assert.match(game, /if\(G\.isEndless\)\{let scale=1\+\(\(G\.hordeWave\|\|1\)-1\)\*\.08/);
  assert.match(game, /if \(ALLIES\.length && e\.alive\)/);
  assert.match(game, /G\.isEndless && P\.look === 'samson'/);
  assert.match(game, /\['play','adullam','cine','upgrade','won','lost'\]\.includes\(G\.phase\)/);
  assert.match(pwa, /screen\.show:not\(#menu\):not\(#title\)/);
  assert.match(server, /function abuseIpKey/);
  assert.match(server, /if \(!standing\.length \|\| waiting\.length/);
  let assault = { type: 'assault', momentum: 0 };
  for (let i = 0; i < 4; i++) assault = objectiveTick(assault, { kill: true }, 0);
  assert.equal(assault.momentumReady, true); assert.equal(assault.momentum, 1); assert.equal(assault.momentumCycles, 1);
  for (let i = 0; i < 2; i++) assault = objectiveTick(assault, { kill: true }, 0);
  assert.equal(assault.momentumCycles, 2);
  assert.ok(gyroYawRate({ gamma: 2, baseGamma: 0, angle: 0 }) === 0);
  assert.ok(Math.abs(gyroYawRate({ gamma: 12.5, baseGamma: 0, angle: 0 }) - 1.2) < 1e-9);
  assert.ok(gyroYawRate({ beta: -12.5, baseBeta: 0, angle: 90 }) > 0);
  assert.ok(gyroYawRate({ beta: 12.5, baseBeta: 0, angle: 270 }) > 0);
  assert.ok(Math.abs(gyroYawRate({ gamma: 90, baseGamma: 0, angle: 0 })) <= 2.4);
  const THREE = fakeTHREE();
  for (const run of [27, 31]) {
    const colliders = [];
    buildBiomeKit(THREE, { run }, { colliders });
    assert.ok(colliders.some(c => Math.abs(c.x) <= 9 && c.z <= -24), `run ${run} centre collider`);
  }
  const churches = buildBiomeKit(THREE, { run: 35 }, { colliders: [] });
  assert.ok(churches.userData.hazardZones.every(z => z.type === 'glory'));
  let instancedDisposed = 0;
  churches.traverse(o => { if (o.isInstancedMesh) o.dispose = () => instancedDisposed++; });
  disposeBiomeKit(churches);
  assert.ok(instancedDisposed > 0);
});

test('§58 dense biome rows block midpoints; Jericho/Carmel/remap/reduced-motion guards', () => {
  const THREE = fakeTHREE();
  const collide = (p, cols) => {
    for (const c of cols) {
      const dx = p.x - c.x, dz = p.z - c.z, rr = c.r + 0.35, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-9) { const d = Math.sqrt(d2); p.x = c.x + dx / d * rr; p.z = c.z + dz / d * rr; }
    }
    return p;
  };
  const runPath = (cols, start, vx, vz, speed) => {
    const p = { ...start };
    for (let i = 0; i < 60 * 6; i++) { p.x += vx * speed / 60; p.z += vz * speed / 60; collide(p, cols); }
    return p;
  };
  const cases = [
    [27, { x: -17.4, z: -18 }, 0, -1, p => p.z > -24.5, 'wall terrain'],
    [31, { x: -11.2, z: -18 }, 0, -1, p => p.z > -24, 'prison bars'],
    [32, { x: 5, z: 9.75 }, 1, 0, p => p.x < 10.4, 'ship rail'],
  ];
  for (const [run, start, vx, vz, ok, label] of cases) {
    const cols = [];
    buildBiomeKit(THREE, { run }, { colliders: cols });
    for (const speed of [2.4, 6, 9.5]) assert.ok(ok(runPath(cols, start, vx, vz, speed)), `${label} at ${speed}`);
  }
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(game, /g\.traverse\(o=>\{if\(o\.isInstancedMesh\)o\.dispose\?\.\(\)/);
  assert.match(game, /for \(const sx of \[-32\.2, -29\.4, -26\.6, -23\.8, 23\.8, 26\.6, 29\.4, 32\.2\]\) COL\.push\(\{ x: sx, z: -28, r: 1\.4, isWall: true \}\)/);
  assert.match(game, /furthestZ = Math\.min\(furthestZ, P\.pos\.z\)/);
  assert.doesNotMatch(game, /distRun \+= 7/);
  assert.match(game, /orientationchange/);
  assert.match(css, /body\.reduced-motion #seq\.on\{animation:none!important;opacity:1\}/);
  assert.match(game, /\$\('seq'\)\?\.classList\.remove\('on'\)/);
  assert.match(index, /id="btn-realism" class="ghost hidden"/);
  const remapped = normalizeSettings({ remap: { attack: 'Semicolon', dodge: 'Numpad1' } }, {}).remap;
  assert.equal(remapped.attack, 'Semicolon');
  assert.equal(remapped.dodge, 'Numpad1');
  assert.deepEqual(normalizeSettings({ remap: remapped }, {}).remap, remapped);
  assert.match(game, /Semicolon\|Comma\|Period\|Slash\|BracketLeft\|BracketRight\|Quote\|Backquote\|Minus\|Equal\|Backslash\|Numpad\[0-9\]/);
});

test('§59 panel teardown, dummy, ship adds, heat, diagnostics, back, export, reset, input, upgrade guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /function hideRunDialogs\(\) \{[\s\S]*'blessing-screen','covenant-screen','relic-screen','horde-over-screen','lose'/);
  assert.match(game, /async function enterAdullam[\s\S]{0,400}hideRunDialogs\(\);/);
  assert.match(game, /function goTitle\(\) \{[\s\S]{0,300}hideRunDialogs\(\);/);
  assert.match(game, /play: \(\) => \{\},\s*headPos:/);
  assert.match(game, /if \(d\.poise <= 0\) triggerPostureBreak\(d\); \/\/ window stays open \(§74\)/);
  assert.match(game, /if \(e\.play\) e\.play\('Death01'/);
  assert.match(game, /LEVEL===32\?Math\.max\(-9\.5,Math\.min\(9\.5,x\)\)/);
  assert.match(game, /damagePlayer\(3, P\.pos\.clone\(\)\.add\(new THREE\.Vector3\(0, 0, 1\)\), \{ environment: true \}\)/);
  assert.match(game, /function damagePlayer\(dmg, from, opts = \{\}\)/);
  assert.match(game, /!opts\.environment && P\.state === 'parry'/);
  assert.match(game, /const uiScreens=\[\.\.\.new Set/); assert.match(game, /_dialogStack\.filter\(_dialogVisible\)/);
  assert.match(game, /`ui: \$\{uiScreens\.join\('>'\) \|\| '-'\}`/);
  assert.match(game, /function armBackSentinel\(\)/);
  assert.match(game, /function startLevel\(\) \{\s*_pendingAdoptedLevel = null;.*\n\s*bumpFlow\(\); armBackSentinel\(\); hideRunDialogs\(\);/);
  assert.match(game, /_backSentinelArmed = false; \/\/ this Back consumed the sentinel/);
  assert.match(game, /const exportData = cls && cls\.data \? cls\.data : SAVE;/);
  assert.match(game, /elah-preserved-save-future-version-export-only/); assert.match(game, /elah-preserved-save-quarantine-raw/);
  const future = classifySaveRaw(JSON.stringify({ _v: 3, done: { 1: true }, coins: 50, level: 2, newField: { keep: 'me' } }));
  assert.equal(future.kind, 'future');
  assert.deepEqual(decodeSaveText(encodeSaveText(future.data)).newField, { keep: 'me' });
  assert.match(game, /localStorage\.setItem\('elah-erase-epoch'[\s\S]{0,300}localStorage\.removeItem\(k\)/);
  assert.match(game, /menu\.resetFailed/);
  assert.match(game, /b\.addEventListener\('click', \(e\) => \{ if \(e\.detail !== 0\) return; onDown\(1\);/);
  assert.match(game, /bLock\.addEventListener\('click', \(e\) => \{ if \(e\.detail !== 0\) return; toggleLockOn\(\);/);
  assert.match(game, /c\.setAttribute\('aria-disabled', String\(!affordable\)\)/);
  assert.match(game, /upgrade\.costCoins/);
  assert.match(game, /announceSrText\(reason, true\)/);
  for (const key of ['menu.resetFailed','upgrade.costCoins','upgrade.costArmour','upgrade.notEnoughCoins','upgrade.notEnoughArmour','upgrade.alreadyMax']) {
    assert.ok(I18N_STRINGS.en[key], `en ${key}`);
    assert.ok(I18N_STRINGS.yo[key], `yo ${key}`);
  }
});

test('§60 cover heights, melee cover, telegraphs, ally targets, cross-tab/import/settings/gamepad', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const biome = fs.readFileSync(new URL('../js/core/biome-kit.js', import.meta.url), 'utf8');
  assert.match(biome, /rowColliders\(-12\.8, -24, 12\.8, -24, 0\.8, 0\.35, 4\.6\)/);
  assert.match(biome, /rowColliders\(14, 12, 14, -24/);
  assert.match(biome, /0\.8, 8\.6\)/); // columns top
  assert.match(biome, /1\.6, 1\.3, 1\.15\)/); // low wall terrain top
  assert.match(game, /const meleeBlocked=/);
  assert.match(game, /meleeBlocked\(P,e\)/); assert.match(game, /meleeBlocked\(e,T\)/); assert.match(game, /meleeBlocked\(a,e\)/);
  assert.match(game, /FX\.slamRingFor/); assert.match(game, /FX\.hideSlamRing\(b\)/);
  assert.match(game, /for \(const e of targets\(\)\) \{ if \(!isLockable\(e\)/);
  assert.match(game, /_pendingAdoptedLevel/); assert.match(game, /\(P\.cords\|\|\[\]\)\.forEach/);
  assert.match(game, /quarantineSettings/); assert.match(game, /settingsPreservedNotice/);
  assert.equal(classifySettingsRaw('{bad').kind,'corrupt');
  assert.equal(classifySettingsRaw('[1]').kind,'corrupt');
  assert.equal(classifySettingsRaw('{"_v":9,"future":1}').kind,'future');
  assert.equal(normalizeSettings({futureKnob:{x:1}},{}).futureKnob.x,1);
  assert.equal(planImport({_v:2},{}).ok,false);
  assert.equal(planImport({coins:'x'},{}).ok,false);
  assert.equal(planImport({_v:'3',done:{1:true},coins:5,level:2},{}).ok,false);
  const plan=planImport({_v:2,done:{1:true},coins:5,armour:1,level:2,up:{staff:1},highWave:3},{_v:2,done:{1:true,2:true},coins:9,level:3});
  assert.equal(plan.ok,true); assert.equal(plan.downgrade,true); assert.equal(plan.summary.doneCount,1);
  const pad=(pressed=[],axes=[],mapping='standard')=>({connected:true,mapping,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)})),axes});
  assert.equal(selectActiveGamepad([pad(),pad([0])],0,{}).index,1);
  assert.equal(selectActiveGamepad([pad([0]),pad()],0,{0:[true]}).index,0);
  assert.equal(selectActiveGamepad([null,pad()],-1,{}).index,1);
  for(const k of ['settings.importSummaryConfirm','settings.importDowngradeWarning','settings.importReadOnlyWarning','settings.settingsPreservedNotice']){
    assert.ok(I18N_STRINGS.en[k],k); assert.ok(I18N_STRINGS.yo[k],k);}
});

test('§61 angel/sling/rally/relic teardown, gamepad steal, future settings, ui stack', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /LEVEL===2\|\|G\.phase!=='play'\)return false/);
  assert.match(game, /e\.stun = Math\.max\(e\.stun \|\| 0, 1\.0\); releaseAttackToken\(e\); e\.state = 'hit'/);
  assert.match(game, /en\.obj\.visible && en\.state !== 'spawn'/);
  assert.match(game, /targets = G\.enemies\.filter\(e => e\.alive && e\.obj\.visible && e\.state !== 'spawn'\)/);
  assert.match(game, /G\.angel=null;if\(typeof ANGEL/);
  assert.match(game, /_dialogStack\.filter\(_dialogVisible\)/);
  const pad=(pressed=[],axes=[],mapping='standard')=>({connected:true,mapping,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)})),axes});
  // Held/drifting second pad never steals; fresh crossing does.
  assert.equal(selectActiveGamepad([pad([0,1,2,3],[0.9]),pad()],1,{0:[true,true,true,true]},{0:[0.9]}).index,1);
  assert.equal(selectActiveGamepad([pad([],[0.9]),pad()],1,{},{0:[0]}).index,0);
  assert.equal(selectActiveGamepad([pad([0]),pad()],1,{0:[false]}).index,0);
  const future=normalizeSettings({_v:2,futureMode:'x',futureBlob:'y'.repeat(5000)},{});
  assert.equal(future._v,2); assert.equal(future.futureBlob.length,5000);
});

test('§62 champions, scout, focus, relocalize, settings adoption, report toast', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /!parryAttacker\.isBoss && !parryAttacker\.growthBoss/); // §99 identity supersedes §62 proximity
  assert.match(game, /function triggerPostureBreak\(e\) \{ if \(!e \|\| e\.isBoss \|\| e\.growthBoss\) return;/);
  assert.match(game, /!e\.isBoss && !e\.growthBoss && e\.vulnerable/);
  assert.match(game, /!e\.isBoss && !e\.growthBoss && e\.hp \/ e\.maxHp < 0\.20/);
  assert.match(game, /!G\.isEndless && WORLD === 'elah' && LEVEL === 1/);
  assert.match(game, /G\._skirmishCount=0;window\._skirmishT=0;\$\('boss-wrap'\)\.classList\.add\('hidden'\)/);
  assert.match(game, /G\.growthBossRef=null;\$\('boss-wrap'\)\.classList\.add\('hidden'\);/);
  assert.equal((game.match(/show\('title'\); b\.focus\(\{preventScroll:true\}\)/g) || []).length, 2);
  assert.match(game, /_confirmRender=render/);
  assert.match(game, /_cardRender=render/);
  assert.match(game, /_blessingRender=render/);
  assert.match(game, /_promptSpec=spec/);
  assert.match(game, /prompt\(tx\(_promptSpec\.key,_promptSpec\.fallback,_promptSpec\.params\),_promptSpec\.urgent,true,true\)/);
  assert.match(game, /for\(const k of Object\.keys\(SETTINGS\)\)if\(!Object\.hasOwn\(next,k\)\)delete SETTINGS\[k\]/);
  assert.match(game, /settingsCrossTabNotice/);
  assert.match(game, /SETTINGS_BOOT_UNPRESERVED/);
  assert.match(game, /report: `Report sent for \$\{target\.name\}\.`/);
  for (const k of ['menu.skip','settings.settingsUnpreservedNotice','settings.settingsCrossTabNotice','settings.settingsCrossTabUnpreservedNotice']) {
    assert.ok(I18N_STRINGS.en[k], k); assert.ok(I18N_STRINGS.yo[k], k);
  }
});

test('§63 farming caps, parry target, chariot reset, cover/hub/toast, future settings', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(game, /L6\.spawning && inside/);
  assert.match(game, /alive < 5 && F\.pulse < 12/);
  assert.match(game, /parryAttacker && parryAttacker\.alive/); // §99 identity supersedes §63 proximity
  assert.match(game, /P\.pos\.z = startZ; ground\(P\); \/\/ §63/);
  assert.match(game, /portraitCoverMq\.matches\) togglePause\(true\); \/\/ §63/);
  assert.match(game, /hp\.classList\.add\('hidden'\);hp\.onclick=null;/);
  assert.match(game, /G\.phase !== 'adullam' \|\| \(typeof anyUiScreenOpen/);
  assert.match(css, /#toast\{[^}]*z-index:3300/);
  assert.match(css, /#sound-caption\{[^}]*z-index:3300/);
  assert.match(game, /SETTINGS_FUTURE \|\| \(typeof SETTINGS\._v==='number'/);
  assert.match(game, /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 3000\)/);
  assert.match(game, /loading\.style\.zIndex='4000'/);
  assert.match(game, /peer\.actor\.curName !== peer\.targetAnim/);
  assert.match(game, /_allow\.includes\(P\.curName\)/);
  assert.match(game, /multiset merge: identical tied rows/);
  assert.equal(classifySettingsRaw(JSON.stringify({_v:2,lang:'ha'})).kind, 'future');
});

test('§64 future-settings notice, standalone Back, aria/remap, Spirit/boss/rally/growth', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /SETTINGS_FUTURE_NOTICE/);
  assert.match(game, /settingsFuture=\$\{!!SETTINGS_FUTURE\}/);
  assert.match(game, /!SETTINGS\.setupDone && !SETTINGS_FUTURE/);
  assert.ok(I18N_STRINGS.en['settings.settingsFutureNotice']);
  assert.ok(I18N_STRINGS.yo['settings.settingsFutureNotice']);
  assert.match(game, /display-mode: standalone/);
  assert.match(game, /function backSentinelEnabled/);
  assert.match(game, /ariaTx\('b-exec', nonCombat \? 'objective\.endurance' : 'action\.execute'/);
  assert.match(game, /ariaTx\('b-parry', 'action\.parry'/);
  assert.match(game, /remapListening=remapListening===action\?null:action/);
  assert.match(game, /closest\('#remap-grid,#pad-remap-grid'\)/);
  assert.match(game, /phase===3&&\(e\._phaseShown\|\|1\)<2\)bossPhase\(e,2,name\)/);
  assert.match(game, /\(a\.rallyBuff\|\|0\)>0\?1\.35:1/);
  assert.match(game, /\(a\.rallyBuff\|\|0\)>0\?0\.65:1/);
  assert.match(game, /cvOnWaveStart\(\); prompt\(`\$\{ch\.name\}/);
  assert.match(game, /spoilWait<9/);
  assert.match(game, /G\.growthBossRef=null;\$\('boss-wrap'\)\.classList\.add\('hidden'\);prompt\(''\);\}else await until/);
  // Spirit abilities use canonical targets (bosses included), boss-safe.
  assert.ok((game.match(/for \(const e of targets\(\)\)/g) || []).length >= 8);
  assert.match(game, /const all = targets\(\);/);
});

test('§65 economy checkpoint, fullscreen Back, flash guards, export/banner honesty', () => {
  const state={coins:80,armour:9,up:{bronze:2,staff:1},kills:7,parries:3,covenant:'joshua',relics:['brook'],_joshuaBonus:30,_joshuaCoins:true,_jawKills:4,_chariotT:2,_brookStoneReady:true};
  const cp=economyCheckpoint(state,{coins:50,armour:4,up:{bronze:1}},'L1:wave0');
  state.relics.push('late'); state.up.bronze=5;
  assert.deepEqual(cp.relics,['brook']); assert.equal(cp.up.bronze,2);
  const restored=restoreEconomyCheckpoint(cp,{coins:60,armour:6,up:{bronze:3,sword:1}});
  assert.equal(restored.coins,90); // cross-tab banked +10 preserved, Joshua bonus once
  assert.equal(restored.armour,11); assert.equal(restored.up.bronze,3); assert.equal(restored.up.sword,1);
  assert.equal(restored.kills,7); assert.equal(restored.parries,3); assert.equal(restored.covenant,'joshua');
  const game=fs.readFileSync(new URL('../js/game.js',import.meta.url),'utf8');
  const pwa=fs.readFileSync(new URL('../js/pwa.js',import.meta.url),'utf8');
  assert.match(game,/DISPLAY_MODE_AT_BOOT/); assert.match(game,/display-mode: fullscreen/);
  assert.match(pwa,/display-mode: fullscreen/); assert.match(game,/displayMode=\$\{DISPLAY_MODE_AT_BOOT\}/);
  assert.match(game,/if \(SETTINGS\.flashReduction\) return; \/\/ §65 direct/);
  assert.match(game,/godRayPulse[\s\S]*?flashReduction\?0\.03/);
  assert.match(game,/uFlash\.value = this\.flash\*\(SETTINGS\.flashReduction\?0\.2:1\)/);
  assert.match(game,/BLM\.target=Math\.min\(BLM\.target,BLM\.base\+0\.08\)/);
  assert.match(game,/snapshotEconomy\(`L\$\{LEVEL\}:wave\$\{i\}`\)/);
  assert.match(game,/if\(full\)clearEconomyCheckpoint\(\);else restoreEconomy\(\);/);
  assert.match(game,/if\(!retry\)snapshotEconomy\(`L\$\{LEVEL\}:chapter`,true\)/);
  assert.match(game,/e\.dropped=true;releaseAttackToken\(e\);\}\);toastText/);
  assert.match(game,/elah-save-future-version-export-only\.txt/);
  assert.match(game,/elah-save-quarantine-raw\.txt/);
  assert.match(game,/saveExportUnavailable/);
  assert.match(game,/function syncSettingsBanner/);
  assert.ok((game.match(/syncSettingsBanner\(\)/g)||[]).length>=4);
  assert.match(game,/if\(setFrom==='paused'\)renderPauseRecap\(\);/);
  for(const k of ['settings.saveExportFuture','settings.saveExportRaw','settings.saveExportUnavailable']){
    assert.ok(I18N_STRINGS.en[k],k); assert.ok(I18N_STRINGS.yo[k],k);
  }
});


test('§66 challenge canonicalisation, season count, shrine/boss/panel/recovery wiring', () => {
  const craft = obj => 'ELAH1.' + Buffer.from(JSON.stringify(obj)).toString('base64url');
  const daily = decodeChallenge(craft({v:1,mode:'daily',variant:'lions',seed:'elah-daily-2020-01-01',score:1}));
  assert.equal(daily.variant, dailyVariant(new Date(Date.UTC(2020,0,1))).id);
  assert.notEqual(daily.variant, 'lions');
  const weekly = decodeChallenge(craft({v:1,mode:'weekly',variant:'lions',seed:'elah-week-2900',score:1}));
  assert.equal(weekly.variant, weeklyBossForWeek(2900).variant);
  assert.equal(decodeChallenge(craft({v:1,mode:'daily',variant:'lions',seed:'elah-daily-2999-01-01'})), null);
  assert.equal(decodeChallenge(craft({v:1,mode:'weekly',variant:'lions',seed:'elah-week-999999'})), null);
  assert.equal(decodeChallenge(craft({v:1,mode:'daily',variant:'lions',seed:'elah-daily-2020-02-31'})), null);
  assert.equal(canonicalChallengeVariant('laststand','s','nope'), 'laststand');
  const done11 = {}; for (let i=1;i<=11;i++) done11[i]=true; done11.adullam_forge=true;
  assert.equal(finishedChapterCount(done11), 11);
  assert.equal(seasonObjectives({chapters:finishedChapterCount(done11)})[0].done, false);
  done11[12]=true; assert.equal(finishedChapterCount(done11), 12);
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /shrineCovenant/);
  assert.match(game, /covenantPanel\(\{ grantRunCoins: false, shrine: true \}\)/);
  assert.match(game, /resetRun\(true,true\)/);
  assert.match(game, /_phaseSpeedMult/); assert.match(game, /_phaseDmgMult/);
  assert.match(game, /function showRecovery/); assert.match(game, /_graphicsLost/);
  assert.match(game, /alertdialog/); assert.match(game, /_covenantRender/);
  assert.match(game, /_relicRender/); assert.match(game, /_upgradeRender/);
  assert.match(game, /finishedChapterCount\(SAVE\.done/);
});

test('§69 boss phases execute once; portrait inert, watchdog, AQE DPR', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Behavioural: extract bossPhase and drive it with stubs. The §64
  // comment once swallowed the whole executable body on its line.
  const start = game.indexOf('function bossPhase(e,phase,name){');
  const end = game.indexOf('function bossIntro(e,name){', start);
  assert.ok(start > 0 && end > start);
  const patterns = [], logs = [];
  const bossPhase = new Function('bossPatternTrigger','SFX','shake','reducedMotion','flashAt','toast','tx','LOG','announceSr','soundCaption',
    game.slice(start, end) + '; return bossPhase;')(
    (e, phase) => patterns.push(phase), {}, () => {}, () => true, () => {}, () => {},
    (k, fallback) => fallback, (type, data) => logs.push([type, data.phase]), () => {}, () => {});
  const boss = { kind: 'champion', speed: 3, dmg: 10, pos: { y: 0, clone() { return { setY() { return this; } }; } } };
  bossPhase(boss, 3, 'Champion'); // burst: phase 2 then 3, exactly once each
  assert.equal(boss._phaseShown, 3);
  assert.deepEqual(patterns, [2, 3]);
  assert.deepEqual(logs, [['boss_phase', 2], ['boss_phase', 3]]);
  assert.ok(Math.abs(boss.speed - 3 * 1.07 * 1.12) < 1e-9);
  assert.ok(Math.abs(boss.dmg - 10 * 1.08 * 1.14) < 1e-9);
  assert.ok(Math.abs(boss._phaseSpeedMult - 1.07 * 1.12) < 1e-9);
  bossPhase(boss, 3, 'Champion'); bossPhase(boss, 2, 'Champion'); // later hits: no re-fire
  assert.deepEqual(patterns, [2, 3]); assert.equal(logs.length, 2);
  // Portrait/dialog inert agreement + late-boot watchdog removal + AQE cap.
  assert.match(game, /if\(_portraitCoverReady\)syncPortraitCover\(\);/);
  assert.match(game, /el\.inert=covered\|\|dialogOpen/);
  assert.match(game, /getElementById\('elah-boot-recovery'\)\?\.remove\(\)/);
  assert.match(game, /DPR < Math\.min\(QP\[QUALITY\]\.dpr, window\.devicePixelRatio \|\| 1\) - 0\.01/);
  const mod = fs.readFileSync(new URL('../js/moderation-dev.js', import.meta.url), 'utf8');
  assert.ok(mod.indexOf('function sanctionMinutes') < mod.indexOf('function render()'), 'manual sanction handler can reach sanctionMinutes');
});

test('§70 stagger/stun concurrent, champion hard-control, Joshua/Goliath/input/client guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const net = fs.readFileSync(new URL('../js/net.js', import.meta.url), 'utf8');
  // Behavioural timer model matching updateEnemy: st advances during
  // stagger, so 3+3 controls for ~3s (max), not ~6s (sum).
  const control = (stagger, stun) => { let t = 0, st = 0, sg = stagger; const dt = 0.01;
    while (t < 10) { t += dt; if (sg > 0) { sg -= dt; st += dt; if (sg > 0) continue; }
      else st += dt; if (st > stun) break; } return t; };
  assert.ok(Math.abs(control(3, 3) - 3) < 0.05);
  assert.ok(Math.abs(control(2, 2) - 2) < 0.05);
  assert.match(game, /e\.stagger -= dt[\s\S]*?e\.st \+= dt; e\.atkCd -= dt;/);
  // Champions take Spirit damage but no Spirit/relic hard lock.
  assert.match(game, /e\.isBoss\|\|e\.growthBoss\)\{hurtEnemy\(e,STATS\(\)\.staff\*0\.8/);
  assert.match(game, /!en\.isBoss && !en\.growthBoss[\s\S]*?en\.stagger = 2\.0/);
  assert.match(game, /e\.growthBoss && src === 'spirit'\) \? 0/);
  assert.ok((game.match(/growthBoss/g) || []).length >= 20);
  // Dead covenant + Goliath retry/singular prompt.
  assert.match(game, /G\.isEndless&&G\.nonCombat/);
  assert.match(game, /if \(!st\) \{ b\.stoneHolding = true; b\.stoneThrowCd = 0\.5; \}/);
  assert.doesNotMatch(game, /stoneThrowCd = 4\.5 \+ Math\.random/);
  assert.match(game, /DODGE HIS THROW!/);
  assert.doesNotMatch(game, /DODGE HIS THROWS/);
  // Input: hybrid mouse-first, mouse ignored by touch controls,
  // suppressed keys cleared on blur/hide reset.
  assert.match(game, /let isTouch = matchMedia\('\(pointer:coarse\)'\)\.matches;/);
  assert.doesNotMatch(game, /'ontouchstart' in window/);
  assert.match(game, /e\.pointerType==='touch'&&!isTouch/);
  assert.match(game, /zone\.addEventListener\('pointerdown', \(e\) => \{ if \(e\.pointerType==='mouse'/);
  assert.match(game, /const resetTouch = \(\) => \{ _suppressedKeys\.clear\(\);/);
  // Portrait covered dialog inert + keyboard/gamepad guards + alert.
  assert.match(game, /_portraitInertEl/);
  assert.match(game, /coveredTop\.inert=true/);
  assert.match(game, /covered dialog\/menu is not gamepad-operable/);
  assert.match(game, /covered dialog is inert to keyboard/);
  assert.match(html, /id="rotate" role="alert" aria-live="assertive"/);
  // Storage ring, flash focus, title hints, iOS zoom, PWA heal, seq cap.
  assert.match(game, /const _storageWarned=new Set\(\)/);
  assert.match(game, /if\(_storageWarned\.has\(kind\)\)return;/);
  assert.match(game, /initialFocus:'ok'/);
  assert.match(game, /const nonCombatHint = LEVEL === 9/);
  assert.match(game, /LEVEL !== 9 && LEVEL !== 10 && LEVEL !== 12/);
  assert.match(game, /witness: tx\('hud\.btnWitness'/);
  assert.match(css, /font-size:max\(16px,calc\(13px\*var\(--text-scale\)\)\)/);
  assert.match(pwa, /reg\.update\(\)\.then\(function \(\) \{[\s\S]*?maybeHealPrecache\(reg\)/); // §96 heal helper after update recheck
  assert.ok(pwa.indexOf("addEventListener('updatefound'") < pwa.lastIndexOf('maybeHealPrecache(reg)')); // §96 heal call site after watcher
  assert.doesNotMatch(net, /1999000000/);
  assert.match(net, /storedSeq <= 1900000000/);
});

test('§72 rout/shield/joshua/continue/upgrade/ephod + client guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Routed host breaks completion; Hobah chase spawns are not routed.
  assert.match(game, /o\.state='flee';o\.fleeing=true;o\.routed=true;/);
  assert.match(game, /e\.routed \|\| \(!e\.alive/);
  assert.match(game, /G\.enemies\.some\(e=>e\.alive&&!e\.routed\)/);
  assert.doesNotMatch(game, /spots\.forEach\(\(\[x, z\], j\) => \{ const e = spawnEnemy\(j === 2 \? 'archer' : 'phil', x, z, 0\); e\.state = 'flee'; e\.fleeing = true; e\.routed/);
  // Shield panel pick heals the max-HP delta; Joshua dead picks filtered.
  assert.match(game, /P\.hp=Math\.min\(_newMax,P\.hp\+Math\.max\(0,_newMax-_oldMax\)\)/);
  assert.match(game, /c\.id==='joshua'&&!shrine&&\(LEVEL>=7/); /* §84 */
  assert.match(game, /LEVEL>=2&&LEVEL<=6\)\{G\.coins\+=30/); /* §84 grant only where a panel can spend it */
  // Continue restores campaign level; endless upgrade survives all relics.
  assert.match(game, /!G\.isEndless&&!\['play','cine','adullam','upgrade','blessing'\]\.includes\(G\.phase\)&&ORD\(SAVE\.level\)&&isOpen\(SAVE\.level\)\)LEVEL=SAVE\.level;/);
  assert.match(game, /if\(G\.hordeWave%3===0\)\{if\(G\.relics\.length<RELIC_DEFS\.length\)/);
  assert.match(game, /e\.isBoss \|\| e\.growthBoss \|\| e\.kind === 'captain'/);
  // Client: caption name, rotate exemption, covered-open focus, beta ID,
  // fullscreen entries, cine controls inert to touch.
  assert.match(game, /soundCaption\('caption\.bossTell',\{name\}\)/);
  assert.match(game, /'sound-caption','rotate'\]\.includes\(el\.id\)/);
  assert.match(game, /if\(el\.inert\)\{const r=\$\('rotate'\)/);
  assert.match(game, /d\.reportId===_betaReportId&&typeof d\.exportedHash==='string'&&!_betaExportedHash\)_betaExportedHash=d\.exportedHash;/);
  assert.match(game, /\$\('btn-retry'\)\.onclick = \(\) => \{ requestPlayDisplay\(\);/);
  assert.match(game, /ho-btn-again'\)\.onclick=\(\)=>\{requestPlayDisplay\(\);/);
  assert.match(game, /if\(!document\.fullscreenElement\)await document\.documentElement\.requestFullscreen/);
  assert.match(css, /body\.cine #hud \*,body\.cine #touch \*\{pointer-events:none!important\}/);
  assert.match(css, /body\.cine #touch,body\.cine #topbtns\{visibility:hidden\}/);
  // Gyro wrap: tiny movement across the boundary is near-zero rate.
  assert.ok(gyroYawRate({ beta: 179, baseBeta: -179, angle: 90 }) === 0);
  assert.ok(gyroYawRate({ beta: -179, baseBeta: 179, angle: 90 }) === 0);
  assert.ok(gyroYawRate({ gamma: 89, baseGamma: -89, angle: 0 }) === 0);
  assert.ok(gyroYawRate({ gamma: -89, baseGamma: 89, angle: 0 }) === 0);
  assert.ok(Math.abs(gyroYawRate({ gamma: 12.5, baseGamma: 0, angle: 0 }) - 1.2) < 1e-9);
});

test('§73 routed sequences, Brook segments, boss scaling + client guards', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // A routed host is broken everywhere except Hobah, where catching the
  // fleeing host is the objective itself.
  assert.match(game, /const hostStillFighting = \(\) => G\.enemies\.some\(e => e\.alive && !e\.routed\);/);
  assert.ok((game.match(/hostStillFighting\(\)/g) || []).length >= 11, 'all Book I sequence waits + bot adds use it');
  assert.match(game, /async function chaseToHobah\(\) \{[\s\S]*?await until\(\(\) => fleeing\.every\(e => !e\.alive\)/);
  assert.match(game, /e\.alive && !e\.routed && e\.raid/, 'routed raiders no longer trample lentils');
  // Brook arms at flow-segment starts without a Helm heal; finale uses
  // the full wave hook exactly once.
  assert.match(game, /function covenantOnSegmentStart\(\) \{ const cv = activeCovenant\(\); if \(cv && cv\.onWaveStart\) cv\.onWaveStart\(\); \}/);
  assert.match(game, /function cvOnWaveStart\(\) \{ covenantOnSegmentStart\(\); relicOnWaveStart\(\); \}/);
  for (const fn of ['jerichoMarchSeq','gideonInfiltrationSeq','carmelDefendAltarSeq','carmelWaterTrenchSeq','hezekiahConduitDefenseSeq'])
    assert.match(game, new RegExp(`async function ${fn}\\(\\) \\{ covenantOnSegmentStart\\(\\);`), fn);
  assert.match(game, /cvOnWaveStart\(\); \/\/ §73 finale/);
  // Non-L1 boss head hits take difficulty dealt scaling like body hits.
  assert.match(game, /hurtBoss\(b, s\.dmg \* difficultyProfile\(\)\.dealt \*/);
  // PWA banners are gamepad-reachable on menu/title; B dismisses banner.
  assert.match(game, /\['menu','title'\]\.includes\(root\.id\)[\s\S]*?\.pwa-banner:not\(\.hidden\)/);
  assert.match(game, /banner\.querySelector\('\[id\$="-dismiss-btn"\]'\)\?\.click\(\); return;/);
  assert.match(html, /id="pwa-banner" class="pwa-banner hidden" role="status"/);
  assert.match(html, /id="dmg-layer" aria-hidden="true"/);
  // Downloads use an in-document anchor; beta exported only after success.
  assert.match(game, /function downloadBlob\(blob,filename,revokeMs=2000\)\{[^}]*document\.body\.appendChild\(a\);try\{a\.click\(\);\}finally\{a\.remove\(\);/);
  assert.ok((game.match(/downloadBlob\(/g) || []).length >= 3, 'record card, beta report and clip share the helper'); // §79 card/clip via shareFileOrDownload
  assert.match(game, /downloadBlob\(new Blob\(\[betaDiagnostics\(\)\][\s\S]*?markBetaExported\(\); \/\/ §73 only after/);
  assert.match(game, /toast\.betaDownloadBlocked/);
  // Level carousel: one Tab stop, arrows move focus only.
  assert.match(game, /§73 roving tabindex/);
  assert.match(game, /'ArrowRight':1,'ArrowDown':1,'ArrowLeft':-1,'ArrowUp':-1,'PageDown':6,'PageUp':-6/);
  assert.match(game, /levelCards\[j\]\.focus\(\{preventScroll:true\}\);/);
  assert.match(game, /cards\.forEach\(c=>c\.tabIndex=c===sel\?0:-1\)/);
  // Vibration row follows pad connect/disconnect with focus rescue.
  assert.match(game, /vibration availability follows the pad/);
  assert.match(game, /vibFocused&&\$\('set-vib'\)\.disabled\)\$\('set-done'\)\.focus/);
  // Escape goal label localises on entry and language change.
  assert.match(game, /\$\('goal'\)\.querySelector\('span'\)\.textContent=tx\('goal\.cave'/);
  assert.match(game, /goal\.querySelector\('span'\)\.textContent=i18n\(lang,'goal\.cave'\)/);
});

test('§74 dummy training, iOS guidance, cross-tab panels, invite ack', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  const net = fs.readFileSync(new URL('../js/net.js', import.meta.url), 'utf8');
  // Dummy: hits build combo/poise off G.enemies, posture window stays
  // open, training execution resets in-hub, prompt timing is honest.
  assert.match(game, /§74 Adullam training dummy: dedicated target path/);
  assert.match(game, /d\.poise = Math\.max\(0, \(d\.poise \?\? d\.maxPoise\) - \(strong \? 40 : 25\) \* critMult\)/);
  assert.match(game, /if \(d\.poise <= 0\) triggerPostureBreak\(d\); \/\/ window stays open/);
  assert.ok(!game.includes('triggerPostureBreak(d); d.poise = d.maxPoise; d.vulnerable = false'),
    'posture break no longer self-cancels the same frame');
  assert.match(game, /function tryTrainingExecute\(\)/);
  assert.match(game, /if \(G\.phase === 'adullam'\) return \(P\.state === 'idle' \|\| P\.state === 'move'\) && tryTrainingExecute\(\);/); // §80
  assert.match(game, /if \(d\.st >= 3\.6 && !d\.warned\)/);
  assert.match(game, /P\.st <= \(P\.parryWindow \|\| 0\.24\)/);
  assert.match(game, /never spend Spirit on a hub Execute press/);
  assert.match(game, /no Spirit leak from dodge buffer in the hub/);
  assert.match(game, /pad swings at the dummy, interacts elsewhere/);
  // iOS manual install guidance on the shared banner.
  assert.match(pwa, /elahInstallMode = isIosSafari \? 'ios-safari' : 'ios-other'/);
  assert.match(pwa, /MacIntel' && navigator\.maxTouchPoints > 1/);
  assert.match(pwa, /CriOS\|FxiOS\|EdgiOS\|OPiOS/);
  assert.match(game, /menu\.installIosOther/);
  assert.match(game, /menu\.installGotIt/);
  // Cross-tab/language dynamic panels rerender; summaries use specs.
  assert.match(game, /function renderFeats\(\)/);
  assert.match(game, /function renderLiveOps\(\)/);
  assert.match(game, /function renderHordeSummary\(\)/);
  assert.match(game, /function renderWinSummary\(\)/);
  assert.match(game, /open panels follow adopted save/);
  assert.match(game, /stale group inputs cannot overwrite newer tab data/);
  assert.match(game, /prevInputs\[id\]!==\(prevSeeds\[id\]\|\|''\)/);
  assert.match(game, /dynamic panels follow language/);
  // Invite reconnect + acknowledgement-settled join/resume.
  assert.match(game, /const installReconnect = \(\) => \{/);
  assert.equal((game.match(/installReconnect\(\);/g) || []).length, 2, 'button and invite paths install reconnect');
  assert.match(game, /await NET\.resumeRoom\(NET\.room\.code, NET\.name, mpSelectedHero\);/);
  assert.match(game, /if \(codeInput\) codeInput\.value = hashJoin;/);
  assert.match(net, /_awaitAck\('room_joined'/);
  assert.match(net, /_awaitAck\('room_resumed'/);
  assert.match(net, /serverRefusal: true/);
  assert.match(net, /Online acknowledgement timed out/);
});

test('§75 waveCleared conditions, counterCrit, win/back/delete, ack alias, card/rotate CSS', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const net = fs.readFileSync(new URL('../js/net.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  // Behavioural extraction of the real waveCleared body.
  const m = game.match(/function waveCleared\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'waveCleared found');
  const make = (G, spoils, captives) => new Function('G', 'spoils', 'captivesLeft', m[0] + '; return waveCleared();')(G, spoils, () => captives);
  const dead = [{ alive: false, state: 'dead', dropped: true }];
  assert.equal(make({ waveSpawned: 3, enemies: dead }, [], 3), false, 'bound captives block wave clear');
  assert.equal(make({ waveSpawned: 3, enemies: dead }, [{ live: true, t: 1 }], 0), false, 'fresh spoils block');
  assert.equal(make({ waveSpawned: 3, enemies: dead }, [{ live: true, t: 7 }], 0), false, '§79 magnet window: 7s spoil still collecting');
  assert.equal(make({ waveSpawned: 3, enemies: dead }, [{ live: true, t: 9 }], 0), true, 'aged spoils clear');
  assert.equal(make({ waveSpawned: 3, enemies: [{ alive: true, routed: true }] }, [], 0), true, 'routed host does not block');
  assert.equal(make({ waveSpawned: 0, enemies: [] }, [], 0), false, 'unspawned wave never clears');
  assert.match(game, /P\.parryWindow=0\.24;P\.counterCrit=null;\/\* §76 dummy parry/); // §76: §75 // comment swallowed spawnAllies/toast/announceSr
  assert.match(game, /later wins restore ghost\/RETURN so focus stays on Next/);
  assert.match(game, /menu Back must not strand the next dialog/);
  assert.match(game, /verify before claiming success/);
  assert.match(net, /server aliases join\/resume/);
  assert.match(css, /§75 level-select cards at phone-landscape heights/);
  assert.match(css, /#liveops-modal \{[^}]*z-index: 49/);
  assert.match(css, /#mp-modal \{\s*position: fixed; inset: 0; z-index: 49;/);
  assert.match(html, /id="lb-modal"[^>]*z-index:49;/);
});

test('§76 endless allies executable, cinema/rotate, erase inert, execute label, copy race, SW parser', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // Endless start: spawnAllies/toast/announceSr must be executable code,
  // not behind a // comment on the same physical line (third instance).
  const line = game.split('\n').find(l => l.includes('spawnAllies(variant.allies)'));
  assert.ok(line, 'endless spawnAllies line found');
  const codeOnly = line.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!codeOnly.includes('//'), 'no // comment swallowing endless start calls');
  assert.match(codeOnly, /spawnAllies\(variant\.allies\);toast\(/);
  assert.match(codeOnly, /announceSr\('announce\.objective'/);
  assert.match(css, /\.cinema-overlay \{[\s\S]*?z-index: 49; \/\* §76 below #rotate/);
  assert.match(game, /prompt\.pressAnyKeySkip/);
  assert.match(game, /document\.body\.inert=true;document\.body\.setAttribute\('aria-busy','true'\);\/\* §76 whole UI inert during async erase/);
  assert.match(game, /dmg\.vulnerableExecute/);
  assert.ok(!game.includes("'VULNERABLE · [X] EXECUTE'"), 'no hard-coded [X] execute prompt');
  // Builder copy race + SW precache parser, behavioural.
  const be = require('../scripts/bundle_exclusions.js');
  const { precachePaths } = require('../scripts/sw_cache.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah76-'));
  try {
    const src = path.join(dir, 'src.js'); fs.writeFileSync(src, 'hello');
    const dest = path.join(dir, 'dest.js');
    be.copyPlannedFile(src, dest, 5, 'src.js');
    assert.equal(fs.readFileSync(dest, 'utf8'), 'hello');
    assert.throws(() => be.copyPlannedFile(src, path.join(dir, 'd2.js'), 4, 'src.js'), /changed since planning/);
    const outside = path.join(dir, 'outside.txt'); fs.writeFileSync(outside, 'SECRET');
    const link = path.join(dir, 'link.js'); fs.symlinkSync(outside, link);
    assert.throws(() => be.copyPlannedFile(link, path.join(dir, 'd3.js'), 6, 'link.js'), /changed since planning/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(precachePaths('const PRECACHE = ["./a.js", \'./b.js\', `./c.js`]; const PRECACHE_OPTIONAL = [];'), ['a.js', 'b.js', 'c.js']);
  assert.throws(() => precachePaths('const PRECACHE = ["https://evil.example/x.js"]; const PRECACHE_OPTIONAL = [];'), /not a \.\/ path/);
  assert.throws(() => precachePaths('const PRECACHE = [SOME_VAR]; const PRECACHE_OPTIONAL = [];'), /unparseable/);
});

test('§78 endless hero loadouts and panel scroll guards', () => {
  // Dagon Samson: no Swift blessing (sling cooldown), Might still offered pool.
  for (let wave = 1; wave <= 12; wave++) {
    const picks = blessingChoices('dagon-seed', wave, [], false, true);
    assert.equal(picks.length, 3);
    assert.ok(picks.every(b => b.id !== 'swift'), `wave ${wave} no dead Swift for Samson`);
  }
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /const dagonSamson = /);
  assert.match(game, /dagonSamson\(\)\n  \? \(\{[^}]*sling: 0/);
  assert.match(game, /UPG = dagonSamson\(\) \? UPG2 : jerichoJoshua\(\) \? UPG7/);
  assert.match(game, /for \(const e of targets\(\)\) \{ \/\* §78 Rabshakeh/);
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.screen\{[^}]*overflow-y:auto/);
  assert.match(css, /justify-content:safe center/);
});

test('§79 Continue hero restore, Lions Daniel loadout, spoil banking', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Continue after endless/Adullam Jael restores campaign hero/table/HUD.
  assert.match(game, /exitEndless\(\); makeHero\(\); setLevelUI\(\); \/\* §79 Continue/); // §80 block comment (// swallowed first-fight toast)
  assert.match(game, /makeHero\(\); setLevelUI\(\); \/\/ §79 hub labels/);
  // Lions' Den Daniel: own stats and UPG9, not David/UPG1.
  assert.match(game, /const lionsDaniel = /);
  assert.match(game, /lionsDaniel\(\)\n  \? \(\{ maxHp: 100 \+ 30 \* G\.up\.bronze, staff: 18, sling: 0, slingCd: 1, spiritGain: 1\.2, wave: 35 \}\)/);
  assert.match(game, /lionsDaniel\(\) \? UPG9/);
  // Aged spoils get a magnet collect window; win banks fresh spoils.
  assert.match(game, /spoils\.every\(s => !s\.live \|\| s\.t > 8\)/);
  assert.match(game, /§79 fresh spoils from adds killed beside the boss are banked/);
});

test('§80 dead player cannot execute/Spirit-resurrect; first-fight toast executable; nonCombat labels reset', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Behavioural extraction of tryExecute/trySpirit guards.
  const execSrc = game.match(/function tryExecute\(\) \{[\s\S]*?\n\}/)[0];
  const makeExec = (G, P, vuln) => new Function('G', 'P', 'targets', 'tryTrainingExecute', 'triggerExecution',
    execSrc + '; return tryExecute();')(G, P, () => vuln ? [{ alive: true, vulnerable: true, pos: { distanceTo: () => 1 } }] : [], () => true, () => {});
  assert.equal(makeExec({ phase: 'play', nonCombat: false }, { hp: 0, state: 'dead', bound: false, pos: {} }, true), false, 'dead cannot execute');
  assert.equal(makeExec({ phase: 'play', nonCombat: false }, { hp: 50, state: 'attack', bound: false, pos: {} }, true), false, 'gamepad cannot cancel attack into execute');
  assert.equal(makeExec({ phase: 'play', nonCombat: false }, { hp: 50, state: 'idle', bound: false, pos: {} }, true), true, 'idle execute still works');
  assert.equal(makeExec({ phase: 'adullam', nonCombat: false }, { hp: 50, state: 'idle', bound: false, pos: {} }, false), true, 'training execute still works');
  const spiritSrc = game.match(/function trySpirit\(\) \{[\s\S]*?\n\}/)[0];
  const makeSpirit = (G, P) => new Function('G', 'P', 'LEVEL', 'spiritCost', 'spendSpirit', 'spiritDanielPrayer', 'tx', 'toastText', 'STATS', 'arrows', 'flashAt', 'effortVoice', 'LOG', 'tryJaelMilk', 'now', 'dmgText', 'SFX', 'ring', 'POWERS', 'camShake', 'flashSky', 'pushPlayer',
    spiritSrc + '; return trySpirit();')(G, P, 9, () => 100, () => true, () => { P.hp += 30; }, (k, f) => f, () => {}, () => ({ maxHp: 100 }), [], () => {}, () => {}, () => {}, () => true, () => 0, () => {}, { spirit: () => {} }, () => {}, {}, () => {}, () => {}, () => {});
  const deadDaniel = { hp: 0, state: 'dead', bound: false, pos: { clone: () => ({ setY: () => ({}) }) } };
  assert.equal(makeSpirit({ phase: 'play', nonCombat: true, isEndless: false, spirit: 100 }, deadDaniel), false, 'Daniel prayer cannot revive');
  assert.equal(deadDaniel.hp, 0);
  const boundSamson = { hp: 50, state: 'bound', bound: true, look: 'samson', pos: { clone: () => ({ setY: () => ({}) }) }, dur: () => 1, play: () => {} };
  // Bound Samson Spirit path reaches spend (generic branch sets state spirit).
  assert.equal(makeSpirit({ phase: 'play', nonCombat: false, isEndless: false, spirit: 100, covenant: null }, boundSamson), true, 'bound Samson Spirit still works');
  // First-fight toast executable, not behind //.
  const line = game.split('\n').find(l => l.includes('objective.firstFight'));
  assert.ok(line && !line.replace(/\/\*[\s\S]*?\*\//g, '').includes('//'), 'first-fight toast not comment-swallowed');
  assert.match(game, /G\.isEndless=false;G\.nonCombat=false;/);
  assert.match(game, /resetRun cleared nonCombat after setLevelUI/);
});

test('§81 death-window transitions, Spirit state/cinema guard, Jael hub milk', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /until\(\(\) => waveCleared\(\) \|\| G\.phase === 'lost' \|\| P\.state === 'dead'\)/);
  assert.match(game, /if \(G\.phase === 'lost' \|\| P\.state === 'dead'\) return; await upgradePanel/);
  assert.match(game, /P\.state !== 'dead'\) chaseToHobah/);
  assert.match(game, /no VICTORY card to dead player/);
  assert.match(game, /btn-retry'\)\.onclick = \(\) => \{ requestPlayDisplay\(\); bumpFlow\(\); hideRunDialogs\(\);/);
  const spiritSrc = game.match(/function trySpirit\(\) \{[\s\S]*?\n\}/)[0];
  const makeSpirit = (G, P) => new Function('G', 'P', 'LEVEL', 'spiritCost', 'spendSpirit', 'spiritDanielPrayer', 'tx', 'toastText', 'STATS', 'arrows', 'flashAt', 'effortVoice', 'LOG', 'tryJaelMilk', 'now', 'dmgText', 'SFX',
    spiritSrc + '; return trySpirit();')(G, P, 9, () => 100, () => true, () => { P.hp += 30; }, (k, f) => f, () => {}, () => ({ maxHp: 100 }), [], () => {}, () => {}, () => {}, () => true, () => 0, () => {}, { spirit: () => {} });
  const base = { hp: 50, bound: false, pos: { clone: () => ({ setY: () => ({}) }) }, dur: () => 1, play: () => {} };
  for (const state of ['attack', 'hit', 'parry', 'sling']) {
    assert.equal(makeSpirit({ phase: 'play', nonCombat: true, spirit: 100 }, { ...base, state }), false, state + ' cannot cancel into Spirit');
  }
  assert.equal(makeSpirit({ phase: 'play', nonCombat: true, spirit: 100, cine: {} }, { ...base, state: 'idle' }), false, 'cinema Spirit refused');
  assert.equal(makeSpirit({ phase: 'play', nonCombat: true, spirit: 100 }, { ...base, state: 'idle' }), true, 'idle Spirit still works');
  assert.equal(makeSpirit({ phase: 'adullam', spirit: 0 }, { ...base, state: 'idle', look: 'jael' }), true, 'Jael milk reachable in hub');
  assert.match(game, /hubTraining = G\.phase === 'adullam'/);
  assert.match(game, /foes\.push\(ADULLAM\.dummy\)/);
});

test('§82 old chapter death window cannot resurrect or bank completion', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const helper = game.match(/function playerDown\(\)\{[^}]+\}/)[0];
  const down = (G,P) => new Function('G','P', helper + '; return playerDown();')(G,P);
  assert.equal(down({phase:'play'},{state:'dead'}), true);
  assert.equal(down({phase:'lost'},{state:'idle'}), true);
  assert.equal(down({phase:'play'},{state:'idle'}), false);
  // Daniel timer, Hezekiah/Jonah/Carmel direct completion, lentils->well,
  // Jericho/Gideon prelims all route through the same guard.
  for (const re of [/while \(!playerDown\(\) && survived < SURVIVE_TIME\)/,
    /while \(rabshakeh\.alive && !playerDown\(\)\)/,
    /while \(P\.pos\.z < 26 && !playerDown\(\)\)/,
    /while \(furthestZ > TARGET_Z && !playerDown\(\)\)/,
    /await sleep\(2600\); if \(playerDown\(\)\) return;/,
    /async function danielAngelSeq\(\) \{ if \(playerDown\(\)\) return;/,
    /async function hezekiahAngelMidnightSeq\(\) \{ if \(playerDown\(\)\) return;/,
    /async function jonahSanctuarySeq\(\) \{ if \(playerDown\(\)\) return;/,
    /gd < 3\.4 && P\.state !== 'dead'/,
    /inside && P\.state !== 'dead'\) L6\.hold -= dt/]) assert.match(game, re);
  assert.doesNotMatch(game, /SAVE\.done\[(?:10|11|12)\] = true/, 'guarded winGame owns completion');
  assert.doesNotMatch(game, /while \([^)]*G\.phase !== 'lost'\)/, 'no old sequence loop tests lost only');
});

test('§83 SW precache entries cannot escape or name directories', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { precachePaths, stampSwCache } = require('../scripts/sw_cache.js');
  for (const bad of ['./../outside.txt', './js/../index.html', './assets//app.js', './app.js?x=1', './app.js#x', './app\\js'])
    assert.throws(() => precachePaths(`const PRECACHE = ["${bad.replace(/\\/g, '\\\\')}"]; const PRECACHE_OPTIONAL = [];`), /safe bundle path/, bad);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah83-sw-'));
  try {
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'sw.js'), "const CACHE='elah-__ELAH_CACHE_HASH__'; const PRECACHE = ['./assets']; const PRECACHE_OPTIONAL = [];");
    assert.throws(() => stampSwCache(dir), /not precached|precache file missing/); // §96 required-shell coverage refuses first
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('§84 pad hold sprint, Horn shrine preservation, Daniel evade Spirit', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Sprint: extract and table-test hold/toggle x pad/touch/key.
  const sprintSrc = game.match(/const sprintHeld = [^\n]+/)[0];
  const sprint = (SETTINGS, IN) => new Function('SETTINGS', 'IN', 'BOT', 'BOTI', sprintSrc + '; return sprintHeld();')(SETTINGS, IN, false, {});
  const hold = { sprintMode: 'hold', remap: { attack: 'KeyJ' } };
  assert.equal(sprint(hold, { attackPad: true, keys: {} }), true, 'pad hold sprints');
  assert.equal(sprint(hold, { sprintBtn: true, keys: {} }), true, 'touch hold sprints');
  assert.equal(sprint(hold, { keys: { KeyJ: true } }), true, 'key hold sprints');
  assert.equal(sprint(hold, { keys: {} }), false);
  assert.equal(sprint({ sprintMode: 'toggle', remap: { attack: 'KeyJ' } }, { sprintLatch: true, keys: {} }), true, 'toggle latch still works');
  // Horn: grant only where an upgrade panel can spend it; vow preserved
  // in panel-less/filtered chapters and unusable endless variants.
  assert.match(game, /G\.covenant==='joshua'&&LEVEL>=2&&LEVEL<=6/);
  assert.match(game, /_shrineUsable = consumeShrine && G\.shrineCovenant && !\(G\.shrineCovenant==='joshua'&&LEVEL>=7\)/);
  assert.match(game, /LEVEL===34&&!\[.elijah.,.shield.\]\.includes\(G\.shrineCovenant\)/);
  assert.match(game, /variant\.nonCombat&&!\[.elijah.,.shield.\]\.includes\(G\.shrineCovenant\)/);
  assert.match(game, /variant\.id==='dagon'&&\[.abraham.,.david.\]\.includes\(G\.shrineCovenant\)/);
  assert.match(game, /c\.id==='joshua'&&!shrine&&\(LEVEL>=7\|\|\(G\.isEndless&&G\.nonCombat\)\)/);
  // Daniel: no dodge-spam poll; Spirit only on an actual evaded strike.
  assert.doesNotMatch(game, /if \(P\.state === 'dodge'\) gainSpirit\(8\);/);
  assert.match(game, /'DODGED', 'heal'\); if \(\(LEVEL === 9 \|\| lionsDaniel\(\)\) && G\.nonCombat\) gainSpirit\(8\);/); /* §85 Lions' Den parity */
});

test('§85 shrine dead-vow preservation, panel tap-through, BFCache, beta tombstone, share analytics', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /\[2,9,12\]\.includes\(LEVEL\)&&\['abraham','david'\]\.includes\(G\.shrineCovenant\)/);
  assert.match(game, /LEVEL===9&&G\.shrineCovenant==='samson'/);
  for (const handler of [/btn\.onclick=\(e\)=>\{if\(\(G\.flowId\|\|0\)!==flow\|\|panelTapThrough\(e\)\)/,
    /\$\('btn-extract'\)\.onclick=\(e\)=>\{if\(\(G\.flowId\|\|0\)!==flow\|\|panelTapThrough\(e\)\)/,
    /\$\('relic-skip'\)\.onclick = \(e\) => \{ if \(\(G\.flowId \|\| 0\) !== flow \|\| panelTapThrough\(e\)\)/,
    /c\.onclick = async \(e\) => \{ if \(\(G\.flowId \|\| 0\) !== flow \|\| panelTapThrough\(e\)\)/])
    assert.match(game, handler);
  assert.match(game, /addEventListener\('pageshow', e=>\{ if\(e&&e\.persisted\)\{location\.reload\(\);return;\}/);
  assert.match(game, /Number\.isFinite\(d\.clearedAt\)\)_betaClearedAt=d\.clearedAt/);
  assert.match(game, /_shareResult==='shared'\|\|_shareResult==='downloaded'\)trackGrowth\('share_record'/);
  assert.match(game, /_clipResult==='shared'\|\|_clipResult==='downloaded'\)trackGrowth\('record_clip'/);
  assert.doesNotMatch(game, /trackGrowth\('share_record',\{score\}\);\s*await shareFileOrDownload/);
  assert.match(game, /LEVEL !== 9 && LEVEL !== 10 && LEVEL !== 34/); // §104 Elijah staff/sling labels too
});

test('§86 rollover AGAIN, confirm tap-through, escape stamina, precache contract, Android branding', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /const currentSeed=mode==='daily'\?dailySeed\(\):mode==='weekly'\?weeklyBoss\(\)\.seed:null/);
  assert.match(game, /const reuseSeed=!!G\.challengeTarget\|\|\(currentSeed!==null&&G\.endlessSeed===currentSeed\)/);
  assert.match(game, /const fresh=weeklyBoss\(\);startEndlessHorde\('weekly',fresh\.seed,null,fresh\.variant\)/);
  assert.match(game, /\$\('confirm-ok'\)\.onclick=e=>\{if\(!tapThrough\(e\)\)finish\(true\);\}/);
  assert.match(game, /\$\('confirm-cancel'\)\.onclick=e=>\{if\(!tapThrough\(e\)\)finish\(false\);\}/);
  assert.match(game, /const escStamina = G\.stage==='escape'&&ESC/);
  assert.match(game, /_pb\('sp-bar', escStamina, tx\('hud\.staminaBar','Stamina'\)\)/);
  assert.doesNotMatch(game, /_pb\('sp-bar', G\.spirit, G\.stage==='escape'/);
  assert.match(game, /report:\(\)=>bootReportText\(\)/);
  const { precacheLists, precachePaths } = require('../scripts/sw_cache.js');
  assert.deepEqual(
    precacheLists('const PRECACHE = ["./a.js", \'./b.js\']; const PRECACHE_OPTIONAL = [`./c.js`];'),
    { critical: ['a.js', 'b.js'], optional: ['c.js'] });
  for (const mutation of ["PRECACHE.push('./js/missing.js');", "PRECACHE[0] = './js/missing.js';", "PRECACHE_OPTIONAL.length = 0;"])
    assert.throws(() => precachePaths(`const PRECACHE = ['./index.html']; const PRECACHE_OPTIONAL = []; ${mutation}`), /must not be mutated/, mutation);
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /Object\.freeze\(PRECACHE\); Object\.freeze\(PRECACHE_OPTIONAL\);/);
  const perf = fs.readFileSync(new URL('../scripts/check_perf_budget.js', import.meta.url), 'utf8');
  assert.match(perf, /require\('\.\/sw_cache\.js'\)\.precacheLists\(sw\)/);
  assert.match(perf, /precache file missing/);
  const { audit } = require('../scripts/audit_android_ci.js');
  const checks = Object.fromEntries(audit().checks.map(c => [c.id, c.status]));
  assert.equal(checks['launcher-splash-branding'], 'pass');
  assert.equal(checks['instrumented-test-package'], 'pass');
});

test('§87 counter-crit, card guard, left touch mirror, native honesty, Android resources', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(game, /hurtEnemy\(e, dmg, new THREE\.Vector3\(dx, 0, dz\)\.normalize\(\), 'staff', isCrit\)/);
  assert.match(game, /const openedAt=performance\.now\(\); const tapThrough=e=>/);
  assert.match(css, /touch-one\.touch-left #b-lock\{left:calc\(max\(14px,env\(safe-area-inset-left\)\) \+ 190px\)/);
  assert.match(css, /touch-one-large\.touch-left #b-push\{left:calc\(max\(14px,env\(safe-area-inset-left\)\) \+ 167px\)/);
  assert.match(game, /function isNativeShell\(\)/);
  assert.match(game, /Challenge code: '\+code/);
  assert.match(game, /Sharing is not available in this app build yet\. Nothing was downloaded\./);
  assert.match(game, /if\(isNativeShell\(\)\)\{copyBetaReport\(\);return;\}/);
  assert.match(game, /await navigator\.clipboard\.writeText\(body\)/);
  const { audit } = require('../scripts/audit_android_ci.js');
  const checks = Object.fromEntries(audit().checks.map(c => [c.id, c.status]));
  assert.equal(checks['resource-references'], 'pass');
  assert.equal(checks['splash-api31'], 'pass');
  const main = fs.readFileSync(new URL('../android/app/src/main/java/com/blossom/elahwarrior/MainActivity.java', import.meta.url), 'utf8');
  assert.match(main, /FLAG_KEEP_SCREEN_ON/);
});

test('§88 native preserved/boot honesty, exact extraction gain, Android audit truth', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const preserved = game.slice(game.indexOf('async function exportPreserved'), game.indexOf('async function deletePreserved'));
  assert.match(preserved, /if \(isNativeShell\(\)\)/);
  assert.ok(preserved.indexOf('isNativeShell') < preserved.indexOf('createObjectURL'), 'native branch before blob download');
  assert.match(preserved, /await navigator\.clipboard\.writeText\(body\)/);
  const boot = game.slice(game.indexOf('async function copyBootReport'), game.indexOf('// §66'));
  assert.ok(boot.indexOf('isNativeShell') < boot.indexOf("recoveryState='downloaded'"), 'native boot report never claims download');
  assert.match(game, /const bonus=endlessScore\(true\)-endlessScore\(false\)/);
  assert.doesNotMatch(game, /1500\+G\.hordeWave\*250/);
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /@\(color\|drawable\|mipmap\|string\|style\|layout\|xml\|dimen/);
  assert.doesNotMatch(auditSrc, /false && cap\.appId/);
  const { audit } = require('../scripts/audit_android_ci.js');
  const checks = Object.fromEntries(audit().checks.map(c => [c.id, c.status]));
  assert.equal(checks['package-id'], 'warning', 'consistent package id still warns for delight confirmation');
  assert.equal(checks['resource-references'], 'pass');
  assert.equal(checks['splash-api31'], 'pass');
  const styles = fs.readFileSync(new URL('../android/app/src/main/res/values/styles.xml', import.meta.url), 'utf8');
  assert.match(styles, /android:windowBackground">#120A04/);
  assert.match(styles, /android:windowLightStatusBar">false/);
  assert.match(styles, /android:windowLightNavigationBar">false/);
});

test('§89 escape buffering, slam telegraph, boss badge, win upgrades, save/settings honesty', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /const esc = G\.stage === 'escape' && ESC; \/\/ §89 escape never fights back/);
  assert.match(game, /take\('attack'\); take\('parry'\); take\('execute'\);/);
  assert.ok((game.match(/hideSlamRing\(b\)/g) || []).length >= 4, 'kill/catch/angel/impact hide ring');
  assert.match(game, /for \(const r of FX\.slamRings/);
  assert.doesNotMatch(game, /stumbleT|state === 'stumble'/);
  assert.match(game, /bossWindow\(b\) \|\| b\.state === 'reel'/);
  assert.match(game, /ups = Object\.values\(G\.up \|\| \{\}\)\.reduce/);
  assert.match(game, /nativeMessage \|\| tx\('settings\.saveCopiedNative'/);
  assert.match(game, /if\(!SETTINGS_BOOT_UNPRESERVED&&!SETTINGS_READ_FAILED\)saveSettings\(\);/); // §93 unread settings also preserved
  assert.match(game, /menu\/title focus survives rotation/);
  assert.ok((game.match(/_pendingAdoptedLevel = null; \/\/ §89 explicit/g) || []).length >= 2);
  const order = LEVEL_ORDER.map(l => l.run);
  for (const raw of ['{"_v":1,"done":{"1":true},"level":2}', '{"_v":2,"done":{"1":true},"covenants":["shield"],"relics":["ephod"]}']) {
    const restore = planRestore(raw, order);
    assert.equal(restore.ok, true, raw);
    assert.equal(planImport(restore.save, {}, order).ok, true, 'normalized export round-trips Import');
  }
  assert.equal(summarizePreservedSave('{"_v":1,"covenants":["shield"],"relics":["ephod"]}', order).kind, 'salvageable');
  assert.equal(planImport({ _v: 2 }, {}, order).ok, false);
  assert.equal(planImport({ coins: 'x' }, {}, order).ok, false);
  const many = {}; for (let i = 0; i < 200; i++) many['unknown' + i] = 'x'.repeat(4000);
  assert.ok(JSON.stringify(normalizeSettings(many, {})).length < 40000, 'unknown settings aggregate capped');
  const futureMany = { _v: 2 }; for (let i = 0; i < 50; i++) futureMany['future' + i] = 'x'.repeat(60000);
  assert.ok(JSON.stringify(normalizeSettings(futureMany, {})).length < 200000, 'future unknown aggregate capped');
  assert.equal(normalizeSettings({ _v: 2, modestFuture: 'ok' }, {}).modestFuture, 'ok');
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /trigger allowlist/); // §94
  assert.match(auditSrc, /maxOutputLength/);
  assert.match(auditSrc, /dimen\|bool\|integer\|array\|plurals\|font/);
  assert.match(auditSrc, /hardcodedSecret/);
  const { audit } = require('../scripts/audit_android_ci.js');
  const checks = Object.fromEntries(audit().checks.map(c => [c.id, c.status]));
  assert.equal(checks['workflow-trigger'], 'pass');
  assert.equal(checks['workflow-permissions'], 'pass');
  assert.equal(checks['android-hardening'], 'pass');
  assert.equal(checks['resource-references'], 'pass');
});

test('§90 touch keyboard, hub focus, chase count, save cap, backup honesty, AQE/clip/PWA', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /ae\.closest\?\.\('#touch,#topbtns'\)/);
  assert.doesNotMatch(game, /\.offsetParent/);
  assert.match(game, /const fleeing = spots\.map/);
  assert.match(game, /fleeing\.every\(e => !e\.alive\)/);
  assert.match(game, /const caught = fleeing\.filter/);
  const many = { growth: {} };
  for (let i = 0; i < 32; i++) { many['unknown' + i] = 'x'.repeat(4000); many.growth['gunknown' + i] = 'y'.repeat(4000); }
  assert.ok(JSON.stringify(normalizeSave(many)).length < 40000, 'save unknown aggregate capped across top+growth');
  assert.match(game, /settings\.backupReplacedWarning/);
  assert.match(game, /settings\.restoreSwapNote/);
  assert.match(game, /QP\[QUALITY\]\.post && composer && !Q\.has\('nopost'\)/);
  const clip = game.slice(game.indexOf('async function recordClip'), game.indexOf('function renderGrowthSummary'));
  assert.ok(clip.indexOf('isNativeShell') < clip.indexOf('captureStream'), 'native clip fails before recording');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /bytes=0- 206/);
  assert.match(sw, /elah-repair-probe/);
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /elah-repair-probe=/);
  assert.match(pwa, /elahInstallMode = 'manual'/);
  const excl = fs.readFileSync(new URL('../scripts/bundle_exclusions.js', import.meta.url), 'utf8');
  for (const f of ['meshopt_decoder', 'RGBELoader', 'BokehPass', 'OutputPass']) assert.ok(excl.includes(f), f);
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /persist-credentials:\\s\*false/);
  assert.match(auditSrc, /cap\.webDir === 'www'/);
  assert.match(auditSrc, /manifestCode\.matchAll/);
  const perf = fs.readFileSync(new URL('../scripts/check_perf_budget.js', import.meta.url), 'utf8');
  assert.match(perf, /'js\/pwa\.js', 'js\/core\/i18n\.js'/);
  assert.match(perf, /CanvasTexture\|DataTexture/);
});

test('§91 completed runs, non-combat prayer, horde feat, muted track, SW/Android honesty', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.equal(normalizeSave({ growth: { runs: 10, completedRuns: 3 } }).growth.completedRuns, 3);
  assert.match(game, /SAVE\.growth\.completedRuns=\(SAVE\.growth\.completedRuns\|\|0\)\+1/);
  assert.match(game, /runs:g\.completedRuns\|\|0/);
  assert.equal(seasonObjectives({ runs: 10 })[1].done, true, 'objective reads the completed counter fed to it');
  const prayer = game.slice(game.indexOf('function spiritDanielPrayer'), game.indexOf('function breakBonds'));
  assert.match(prayer, /\(e\.isBoss\|\|e\.growthBoss\)&&!G\.nonCombat/);
  const finish = game.slice(game.indexOf('function finishEndless'), game.indexOf('function handleEndlessDefeat'));
  assert.match(finish, /if\(G\.kills>=100\)unlockFeat\('horde_100'\)/);
  const track = game.slice(game.indexOf('function trackTick'), game.indexOf('// ---- recorded hit sounds'));
  assert.ok(track.indexOf('SETTINGS.music > 0') < track.indexOf('new Audio()'), 'muted/music-0 never creates a track element');
  assert.match(game, /beta-download'\)\)\$\('beta-download'\)\.hidden=true/);
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.doesNotMatch(sw, /cache: 'reload'/);
  assert.match(sw, /cache: 'no-cache'/);
  assert.match(sw, /url\.pathname === SCOPE_PATH \+ path\.slice\(2\)/);
  assert.match(sw, /SCOPE_PATH \+ 'api\/'/);
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /stepDisabled/);
  assert.match(auditSrc, /exact exported set/);
  assert.match(auditSrc, /debuggable\\s\+true/);
  assert.match(auditSrc, /ciCode/);
  const { audit } = require('../scripts/audit_android_ci.js');
  const checks = Object.fromEntries(audit().checks.map(c => [c.id, c.status]));
  assert.equal(checks['install-test-bundle'], 'pass');
  assert.equal(checks['workflow-permissions'], 'pass');
  assert.equal(checks['android-hardening'], 'pass');
});

test('§92 execution win guard, comment-swallowed code, durable shares, relic skip, beta pending, erase verify', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Execution cinematic must not overwrite won/lost after its sleep.
  const execFn = game.slice(game.indexOf('async function triggerExecution'), game.indexOf('async function triggerExecution') + 4000);
  assert.match(execFn, /const flow = G\.flowId/);
  assert.match(execFn, /if \(G\.phase === 'cine'\) G\.phase = 'play'/);
  assert.doesNotMatch(execFn, /^\s*G\.phase = 'play';/m);
  // Comment-swallowed statements are executable again.
  assert.match(game, /prompt\(''\); if \(b\.marker\) b\.marker\.visible = false; finisher\(b, true\);/);
  const prayer = game.slice(game.indexOf('function spiritDanielPrayer'), game.indexOf('function breakBonds'));
  assert.match(prayer, /e\.vel\.addScaledVector\(dir, 14/);
  assert.doesNotMatch(game, /\/\/[^\n]*finisher\(b, true\)/);
  assert.doesNotMatch(game, /\/\/[^\n]*addScaledVector\(dir, 14/);
  // Durable share counter survives analytics eviction and migrates.
  assert.equal(normalizeSave({ growth: { shares: 3, analytics: [] } }).growth.shares, 3);
  assert.equal(normalizeSave({ growth: { analytics: [{ type: 'share_record' }, { type: 'copy_challenge' }, { type: 'x' }] } }).growth.shares, 2, 'migration from retained analytics');
  assert.match(game, /SAVE\.growth\.shares=\(SAVE\.growth\.shares\|\|0\)\+1/);
  assert.match(game, /shares:Math\.max\(g\.shares\|\|0,funnel\.shares\)/);
  assert.equal(seasonObjectives({ shares: 3 }).find(o => o.id === 'share').done, true);
  // Skipping a relic must not unlock relic_keeper; claiming still does.
  assert.doesNotMatch(game, /await relicPanel\(\);unlockFeat\('relic_keeper'\)/);
  assert.match(game, /unlockFeat\('relic_keeper'\)/);
  // Beta draft pending focused-field guard.
  assert.match(game, /_betaPendingFocused\[id\]=\{value:storedVal,stale:el\.value\}/);
  assert.match(game, /if\(i!==id&&pend\)\{out\[i\]=pend\.value/);
  assert.match(game, /pend&&el\.value===pend\.stale/);
  // Erase-all verifies before reloading.
  assert.match(game, /const elahDataRemains=/);
  assert.match(game, /if\(elahDataRemains\(\)\)\{_erasing=false/);
  assert.match(game, /settings\.eraseFailed/);
});

test('§94 endless summary exits and recorded-track retry/save-data', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Escape, gamepad B and Back all treat horde-over like win/lose, and
  // MAIN MENU resets phase through goMainMenu without economy rollback.
  assert.equal((game.match(/horde-over-screen'\) \{ goMainMenu\(/g) || []).length, 3);
  assert.ok(game.includes("$('ho-btn-menu').onclick=()=>{goMainMenu(true);renderGrowthSummary();}"));
  assert.match(game, /TRACK\.failed\[want\] = Date\.now\(\)/);
  assert.match(game, /conn\.saveData/);
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /blob\.slice\(start, end \+ 1\)/);
  assert.match(sw, /connection\.saveData/);
});

test('§95 transactional buy, manual export fallback, execute prayer, AQE sub-DPR, unsupported browser, safe area', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const buyFn = game.slice(game.indexOf('function reconcileStoredEconomy'), game.indexOf('function upgradePanel'));
  assert.match(buyFn, /classifySaveRaw\(raw\)/);
  assert.match(buyFn, /reconcileStoredEconomy\(\);\s*\n\s*if \(!canBuy\(u\)\) return false;/, 're-read + reconcile before affordability re-check');
  assert.match(buyFn, /SAVE\.coins = Math\.max\(0, \(SAVE\.coins \|\| 0\) - bankedCoinCost\)/);
  assert.match(buyFn, /writeSave\(\);/, 'purchase persisted immediately, other tab re-read sees it');
  // Manual-copy fallback on both native export paths.
  assert.equal((game.match(/!showManualSaveExport\(body\)/g) || []).length, 2);
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="save-export-text"[^>]*readonly/);
  // Keyboard Execute falls back to prayer in non-combat, damage stays gated.
  const execFn = game.slice(game.indexOf('function tryExecute'), game.indexOf('async function triggerExecution'));
  assert.match(execFn, /if \(G\.phase === 'play' && G\.nonCombat\) return trySpirit\(\);/);
  // AQE sub-1.0 ladder for Low, restored before post/shadow/bloom.
  assert.match(game, /steps: \['bloom', 'dpr', 'shadows', 'post', 'subdpr'\]/);
  assert.match(game, /DPR = Math\.max\(0\.65, DPR - 0\.15\)/);
  const upFn = game.slice(game.indexOf('  upgrade() {'), game.indexOf('  renderHud()'));
  assert.ok(upFn.indexOf("step: 'subdpr'") < upFn.indexOf("step: 'post_on'"), 'sub-DPR restored before post');
  // Old browser: immediate unsupported message, no repair loop.
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /HTMLScriptElement\.supports\('importmap'\)/);
  assert.match(pwa, /elah-unsupported/);
  assert.ok(pwa.indexOf('elah-unsupported') < pwa.indexOf('elah-boot-recovery'), 'unsupported check precedes watchdog');
  // Safe-area insets move the actual controls, not just container padding.
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /--sat:env\(safe-area-inset-top/);
  assert.match(css, /#b-attack\{[^}]*bottom:calc\(22px \+ var\(--sab\)\)/);
  assert.match(css, /#topbtns\{[^}]*top:calc\(8px \+ var\(--sat\)\)/);
});

test('§96 Adullam touch, War Map leak, AUTO redetect, AQE refresh/hitch, Android effective config, gate dynamic members, precache contract', async () => {
  const fs = await import('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Touch entry to Adullam shows controls; War Map hides hub layers and
  // restores the saved chapter instead of resetting selection to Level 1.
  const hub = game.slice(game.indexOf("G.phase = 'adullam';"), game.indexOf("G.phase = 'adullam';") + 300);
  assert.match(hub, /if \(isTouch \|\| BOT\) \$\('touch'\)\.classList\.remove\('hidden'\)/);
  assert.match(game, /WAR MAP OF CANAAN[\s\S]{0,600}\$\('hud'\)\.classList\.add\('hidden'\); \$\('touch'\)\.classList\.add\('hidden'\); if \(ORD\(SAVE\.level\) && isOpen\(SAVE\.level\)\) LEVEL = SAVE\.level;/);
  // AUTO quality re-detected each boot while q=auto.
  assert.match(game, /const _autoPick = detectQuality\(\); if \(SETTINGS\.q === 'auto' \|\| !SETTINGS\.auto\)/);
  // AQE: refresh-capped thresholds + capped long frames counted.
  assert.match(game, /downThresh\(\) \{ return AQE\.refreshHz \? Math\.min\(AQE\.DOWN_THRESH, AQE\.refreshHz \* 0\.83\)/);
  assert.match(game, /const cappedDt = Math\.min\(rawDt, 0\.5\);/);
  assert.doesNotMatch(game, /fpsSampling && rawDt <= 0\.5/);
  // Android audit reads effective (last-assignment) config.
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /sdkVals\('minSdkVersion'\)/);
  assert.match(auditSrc, /androidScheme === 'https'/);
  assert.ok(auditSrc.includes("proguardFiles[^\\n]*'proguard-rules\\.pro'"));
  const { audit } = require('../scripts/audit_android_ci.js');
  const res = audit();
  assert.equal(res.summary.blocker, 1, 'only the Actions-permission blocker remains');
  // Gate scan refuses dynamically constructed member names.
  const { assertNoQa } = require('../scripts/strip_qa.js');
  for (const bad of [
    "const s = window[String.fromCharCode(108,111,99,97,116,105,111,110)].search;",
    "const s = window[atob('bG9jYXRpb24=')].search;",
    "const s = Reflect.get(window, k).search;",
  ]) assert.throws(() => assertNoQa('js/game.js', bad), /QA gate|forbidden|gate/i, bad);
  // Precache contract: duplicates and missing required entries throw.
  const { precacheLists, assertPrecacheCoverage } = require('../scripts/sw_cache.js');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.throws(() => precacheLists(sw.replace("'./js/game.js',", "'./js/game.js', './js/game.js',")), /duplicate precache/);
  assert.throws(() => assertPrecacheCoverage(sw.replace("'./js/game.js',", '')), /not precached/);
  // Perf budget scans biome-kit too.
  const perf = fs.readFileSync(new URL('../scripts/check_perf_budget.js', import.meta.url), 'utf8');
  assert.match(perf, /MESH_BUDGETS = \[\['js\/game\.js'.*\['js\/core\/biome-kit\.js', 70\]/);
});

test('§97 mergeSave: stale tab cannot overwrite newer stored save', () => {
  const base = normalizeSave({ coins: 50, armour: 5, done: { 1: true }, level: 2, up: { staff: 1 }, growth: { runs: 1, bestScore: 100 } });
  const local = normalizeSave({ coins: 60, armour: 5, done: { 1: true }, level: 2, up: { staff: 1 }, growth: { runs: 2, bestScore: 100, playerName: 'StaleTab', analytics: [{ type: 'share_record', at: 5, data: {} }] } });
  const stored = normalizeSave({ coins: 999, armour: 77, done: { 1: true, 2: true, 3: true }, level: 4, up: { staff: 3, bronze: 2 }, feats: { goliath: true }, highKills: 500, growth: { runs: 5, bestScore: 4242 } });
  const m = mergeSave(local, stored, base);
  assert.equal(m.coins, 1009, 'local +10 delta replayed on stored, not replaced');
  assert.equal(m.armour, 77); assert.deepEqual(Object.keys(m.done).sort(), ['1', '2', '3']);
  assert.equal(m.level, 4, 'unchanged local level keeps stored');
  assert.equal(m.up.staff, 3); assert.equal(m.up.bronze, 2); assert.equal(m.feats.goliath, true);
  assert.equal(m.growth.bestScore, 4242); assert.equal(m.growth.runs, 6, 'counter delta adds once');
  assert.equal(m.growth.playerName, 'StaleTab', 'locally changed name wins');
  assert.equal(m.growth.analytics.length, 1);
  const again = mergeSave(m, m, m);
  assert.equal(again.coins, 1009); assert.equal(again.growth.runs, 6, 'second merge does not double-count');
  const spent = mergeSave(normalizeSave({ coins: 40 }), normalizeSave({ coins: 999 }), normalizeSave({ coins: 50 }));
  assert.equal(spent.coins, 989, 'local spend delta subtracts from stored');
});
test('§97 mergeSettings: changed fields win, others adopt stored', () => {
  const base = normalizeSettings({ lang: 'en', music: 0.7 });
  const local = normalizeSettings({ lang: 'yo', music: 0.7 });
  const stored = normalizeSettings({ lang: 'en', music: 0.2, difficulty: 'mighty' });
  const m = mergeSettings(local, stored, base);
  assert.equal(m.lang, 'yo'); assert.equal(m.music, 0.2); assert.equal(m.difficulty, 'mighty');
});
test('§98 chip floors never heal, HUD key carries HP numbers, probe context released, LiveOps rollback keeps cross-tab progress', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /b\.hp = Math\.max\(b\.hp > 30 \? 30 : b\.hp, b\.hp - 6\)/);
  assert.match(game, /e\.hp = Math\.max\(e\.hp > 1 \? 1 : e\.hp, e\.hp - dmg \* 0\.12\)/);
  assert.match(game, /const key = hpP \+ '\|' \+ Math\.round\(P\.hp\) \+ '\|' \+ st\.maxHp/);
  assert.match(game, /WEBGL_lose_context/);
  assert.match(game, /mergeSave\(JSON\.parse\(before\), _saveBaseline, beforeBaseline/);
  // Rollback arithmetic: pre-transaction local vs old baseline replayed
  // onto the other tab's stored save keeps its coins/done.
  const before = normalizeSave({ coins: 100 });
  const stored = normalizeSave({ coins: 500, done: { 1: true } });
  const rolled = mergeSave(before, stored, normalizeSave({ coins: 100 }));
  assert.equal(rolled.coins, 500); assert.equal(rolled.done[1], true);
});
test('§99 remap merge conflict keeps stored map; parry identity; boss HUD key; buy locks; pwa update gate', () => {
  const base = normalizeSettings({ remap: { sling: 'KeyJ', attack: 'KeyK', dodge: 'Space' } });
  const local = normalizeSettings({ remap: { sling: 'KeyJ', attack: 'KeyK', dodge: 'KeyU' } });
  const stored = normalizeSettings({ remap: { sling: 'KeyU', attack: 'KeyK', dodge: 'Space' } });
  const m = mergeSettings(local, stored, base);
  const codes = Object.entries(m.remap).filter(([a]) => a !== 'interact').map(([, v]) => v);
  assert.equal(new Set(codes).size, codes.length, 'no duplicated binding invented by merge');
  assert.equal(m.remap.sling, 'KeyU'); assert.equal(m.remap.dodge, 'Space', 'conflicting merge keeps stored map whole, no invented fallback');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /damagePlayer\(e\.dmg, e\.pos, \{ parryAttacker: e \}\)/);
  assert.match(game, /handlePerfectParry\(from, opts\.parryAttacker\)/);
  assert.ok(!game.includes("e.state === 'attack' && from && e.pos.distanceTo(from)"), 'proximity parry inference removed');
  assert.match(game, /Math\.round\(_hb\.hp\) \+ '\/' \+ _hb\.maxHp/);
  assert.match(game, /navigator\.locks\.request\('elah-economy'/);
  assert.match(game, /await buy\(u\)/);
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /conn\.saveData/);
  assert.match(pwa, /bannerObserver\.disconnect\(\)/);
});

test('§100 routed vulnerable expiry, muted synth, wake-lock generation', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /e\.state === 'hit' \|\| e\.fleeing\) e\.state = e\.fleeing \? 'flee' : 'chase'; \/\/ §100 routed/);
  assert.match(game, /if \(!AU\.on \|\| !\(SETTINGS\.music > 0\)\) return; \/\/ §100 muted/);
  assert.match(game, /const gen=\+\+_wakeGen/);
  assert.match(game, /if\(gen!==_wakeGen\|\|!_wakeWanted\|\|w\.released\)/);
});
test('§101 import sync, SR pending prompt, stun never shortens, interact remap conflict', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /if \(!SAVE_READ_ONLY && !syncSaveFromStorage\(\) && _saveReloadPending\) return false;/);
  assert.match(game, /epochAfter!==epochBefore/);
  assert.match(game, /_pendingPrompt=\{text,norm\}/);
  assert.match(game, /pend\.norm!==_lastAnnouncedPrompt/);
  assert.ok(!/\b(?:e|best|en|attacker)\.stun = [1-9]/.test(game), 'no stun assignment shortens an existing stun');
  assert.match(game, /e\.st > \(e\.stun \|\| 0\.5\) && !\(e\.vulnerableT > 0\)/);
  const base = normalizeSettings({});
  const tabA = normalizeSettings({ remap: swapRemap(DEFAULT_REMAP, 'interact', 'KeyJ') });
  const tabB = normalizeSettings({ remap: swapRemap(DEFAULT_REMAP, 'sling', 'KeyJ') });
  const m = mergeSettings(tabA, tabB, base);
  assert.deepEqual(m.remap, tabB.remap, 'conflicting interact merge keeps stored map whole, no invented fallback');
});
test('§102 execution ownership, Spirit-ready raw gains, AQE probe, modal cap, SFX gate, Android audit mutations', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const execFn = game.slice(game.indexOf('async function triggerExecution'), game.indexOf('function updateCombatOverhaul'));
  assert.match(execFn, /G\._executionActive = \(G\._executionActive \|\| 0\) \+ 1/);
  assert.match(execFn, /if \(\(G\.flowId \|\| 0\) !== flow \|\| G\.cine !== cine\) return;/, 'restore only execution-owned camera/state');
  assert.match(game, /\(G\._executionActive\|\|0\)>0\|\|\(G\.phase==='play'/, 'growth spoil wait survives execution cinematic');
  assert.match(game, /function gainSpirit\(v, raw = false\)/);
  assert.match(game, /gainSpirit\(dt\*4,true\)/, 'glory channel announces Spirit-ready');
  assert.match(game, /gainSpirit\(40,true\)/, 'endure blessing announces Spirit-ready');
  assert.equal((game.match(/G\.spirit = Math\.min\(100, G\.spirit \+/g) || []).length, 1, 'only gainSpirit itself assigns Spirit gain');
  assert.match(game, /_lastFrameWorkMs < iv \* 0\.5/, 'AQE probe rejects work-bound menu intervals');
  assert.match(game, /hz >= 55 \|\| hz === 48 \|\| hz === 30/, 'AQE probe only accepts known caps below 60');
  assert.match(game, /_lastModalRenderAt/, 'modal hold render cap');
  assert.match(game, /function samplesWanted\(\)/);
  assert.match(game, /SETTINGS\.sfx > 0 && !\(conn && \(conn\.saveData/, 'muted/zero-SFX/Save-Data SFX gate');
  assert.match(game, /SMP\.loaded = rs\.every/, 'once-only successful SFX load latch');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /function updateCheckEligible\(\)/);
  assert.match(pwa, /navigator\.serviceWorker\.controller && updateCheckEligible\(\)/, 'initial update check shares guards');
  const auditSrc = fs.readFileSync(new URL('../scripts/audit_android_ci.js', import.meta.url), 'utf8');
  assert.match(auditSrc, /bound to each checkout step/);
  assert.match(auditSrc, /sdkVals\('minSdk'\)/);
  assert.match(auditSrc, /a second release block silently overrides/);
  assert.match(auditSrc, /\(?:if\|continue-on-error\)/);
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const chatFn = server.slice(server.indexOf("case 'chat':"), server.indexOf("case 'report_player':"));
  assert.ok(chatFn.indexOf('isMuted') < chatFn.indexOf("ipLimited('chat'"), 'muted chat checked before shared bucket');
  assert.ok(chatFn.indexOf('Repeated chat') < chatFn.indexOf("ipLimited('chat'"), 'repeat chat checked before shared bucket');
  const reportFn = server.slice(server.indexOf("case 'report_player':"), server.indexOf("case 'state':"));
  assert.ok(reportFn.indexOf('hasOpenReport') < reportFn.indexOf("ipLimited('report'"), 'deduped report checked before shared bucket');
  assert.match(server, /recentDeparted/, 'report-after-leave roster');
  assert.match(server, /next\.visibility !== room\.visibility\) resetAllReady = true/);
});

test('§103 lite clips for rank-and-file, PMREM single-entry cache', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /CLIPS_LITE\[c\.name\] = lite/, 'pruned clip variants built at load');
  assert.match(game, /\(thumb\|index\|middle\|ring\|pinky\|_leaf\)/, 'finger/leaf tracks pruned');
  assert.match(game, /lite && CLIPS_LITE\[name\]/, 'lite kinds use pruned clips, heroes keep full');
  assert.match(game, /_envCacheName = name \|\| null/, 'PMREM cached per env name');
  assert.match(game, /makeEnv\(name\)/, 'setEnv passes its name to the cache');
});

test('§104 execution softlock guard, growth sword/bow stats, undropped spoil banking', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.match(game, /while\(\(G\.flowId\|\|0\)===flow&&G\.phase!=='lost'&&P\.state!=='dead'&&\(G\._executionActive\|\|0\)>0\)await sleep\(120\);/);
  assert.match(game, /if\(!reducedMotion\(\)&&G\.phase!=='cine'\)/);
  assert.match(game, /if\(G\.cine===introCine\)G\.cine=null;/);
  assert.match(game, /LEVEL >= 13[\s\S]{0,400}G\.up\.sword[\s\S]{0,200}G\.up\.bow[\s\S]{0,300}allyHp: 120/);
  assert.match(game, /for \(const e of G\.enemies\) \{ if \(e\.alive \|\| e\.state !== 'dead' \|\| e\.dropped/);
});


test('§105 Books II-III spirit upgrade applied once, not squared', () => {
  const fs = require('node:fs');
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  // Base branch carries no spirit factor; applyCovenantStats wrapper adds
  // 25% per level exactly once (UPG13 promise), so lvl3 = 0.7 * 1.75.
  assert.match(game, /LEVEL >= 13[\s\S]{0,400}?spiritGain: 0\.7, wave: 38/);
  assert.doesNotMatch(game, /spiritGain: 0\.7 \* \(1 \+ 0\.25/);
  assert.match(game, /LEVEL !== 2 && !dagonSamson\(\) && G\.up && G\.up\.spirit\) S\.spiritGain = \(S\.spiritGain \|\| 1\) \* \(1 \+ 0\.25 \* G\.up\.spirit\)/);
});

test('§106 name caps never split a surrogate pair', () => {
  const fire = 'A'.repeat(23) + '\u{1F525}';
  assert.equal(cleanName(fire), 'A'.repeat(23));
  const s = normalizeSave({ growth: { playerName: fire, groupName: 'B'.repeat(31) + '\u{1F525}' } });
  assert.equal(s.growth.playerName, 'A'.repeat(23));
  assert.equal(s.growth.groupName, 'B'.repeat(31));
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  for (const n of ["king.bossName = 'King of Jericho'", "zebah.bossName = 'Zebah'", "zalmunna.bossName = 'Zalmunna'", "rabshakeh.bossName = 'Rabshakeh'", 'bossPhase(b,3,b.bossName||b.kind)'])
    assert.ok(game.includes(n), n);
  assert.ok(game.includes("s.setAttribute('aria-label',cv.name)") && game.includes("s.setAttribute('aria-label',r.name)"), 'relic HUD accessible names');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.ok(pwa.includes('registerDeferStarted') && pwa.includes('initialRegisterEligible'), 'initial SW registration defers off safe surface');
});

test('§107 deferred merge, unit-scale prune, portrait skip inert', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.ok(game.includes('{ deferMerge: delay > 0 }'), 'delayed spawns defer mergeGear');
  assert.ok(game.includes("t.name.endsWith('.scale')"), 'unit-scale tracks pruned at boot');
  assert.ok(game.includes("'story','cinema-overlay'"), 'story/cinema inert under portrait cover');
});

test('§108 dialog inert covers story/cinema; strict script flags; docker health port', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.ok(game.includes("['menu','title','hud','touch','story','cinema-overlay']"), 'story/cinema inert under cover or dialog');
  assert.ok((game.match(/G\.skipStory && !portraitCoverMq\.matches && !anyDialogOpen\(\)/g) || []).length >= 4, 'every story skip path checks modal');
  assert.ok(game.includes("anyDialogOpen()) return; _cinemaSkipped = true"), 'cinema skip checks modal');
  for (const rel of ['scripts/generate_yoruba_review.mjs', 'scripts/audit_asset_compression.js', 'scripts/audit_realism_assets.js', 'scripts/history_reconciliation_dry_run.js']) {
    const src = fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
    assert.ok(src.includes('§108 strict flags'), rel + ' rejects mistyped flags');
  }
  const docker = fs.readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  assert.ok(docker.includes('${PORT:-8791}/healthz'), 'healthcheck probes assigned PORT');
});

test('§110 touch hint thumb, PWA guard paths, Android configChanges', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  assert.ok(game.includes("layout.startsWith('left') ? tx('title.thumbRight', 'Right') : tx('title.thumbLeft', 'Left')"), 'hint names the movement thumb side');
  const pwa = fs.readFileSync(new URL('../js/pwa.js', import.meta.url), 'utf8');
  assert.match(pwa, /function initialRegisterEligible\(\)/);
  assert.match(pwa, /if \(!initialRegisterEligible\(\)\) return;/, 'checkOrRegister gated');
  assert.match(pwa, /if \(initialRegisterEligible\(\)\) register\(\);/, 'online handler gated');
  const manifest = fs.readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  for (const c of ['fontScale', 'colorMode', 'layoutDirection'])
    assert.ok(manifest.includes(c), 'configChanges covers ' + c);
});
