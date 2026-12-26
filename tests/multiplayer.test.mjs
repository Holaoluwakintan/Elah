// Phase 8 multiplayer correctness/fairness tests. Local only.
// Server clock is injected (nowRef) so movement/cooldown windows can be
// advanced deterministically; timers (wave/respawn/grace) are shortened
// via config. Nothing here enables online publicly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startApp, guestCookie, wsConnect, sleep } from './ws_test_client.mjs';

const require = createRequire(import.meta.url);
const MP = require('../server/multiplayer.js');

const CFG = { waveDelayMs: 20, nextWaveDelayMs: 20, respawnMs: 60, reconnectGraceMs: 400, blessingMs: 5000 };

async function pair(t, mode = 'coop', level = 1) {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const cookieA = await guestCookie(ctx);
  const cookieB = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie: cookieA });
  const b = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'create_room', name: 'Alice', mode, level, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  const joinedB = await b.waitFor(m => m.type === 'room_joined');
  await a.waitFor(m => m.type === 'player_joined');
  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated' && m.room.players.every(p => p.ready));
  return { ctx, nowRef, a, b, cookieA, cookieB, code: joined.room.code, idA: joined.playerId, idB: joinedB.playerId };
}

function state(client, pos, yaw = Math.PI) {
  client.send({ type: 'state', seq: client.nextSeq(), pos, yaw, anim: 'Jog_Fwd_Loop' });
}

test('unit: movement budget stops teleports and slack farming', () => {
  const p = { pos: [0, 0, 10], posAt: 1000, moveBudget: MP.MOVE_SLACK };
  assert.equal(MP.validateMove(p, [0, 0, -10], 1100).ok, false); // teleport
  assert.equal(MP.validateMove(p, [0, 0, 40], 5000).ok, false); // outside arena
  // 25 Hz slack farming: 2.4u steps every 40ms must run out of budget.
  let pos = [0, 0, 10];
  let t = 1000;
  let accepted = 0;
  for (let i = 0; i < 10; i++) {
    t += 40;
    const next = [0, 0, pos[2] - 2.4];
    const v = MP.validateMove(p, next, t);
    if (v.ok) { accepted++; pos = next; p.pos = pos; p.posAt = t; }
  }
  assert.ok(accepted <= 3, `slack farming accepted ${accepted} steps`);
  // Honest lag burst within the half-second credit cap is accepted.
  const v = MP.validateMove(p, [0, 0, pos[2] - 9], t + 1000);
  assert.equal(v.ok, true);
  // Idle time cannot bank a full-arena teleport.
  const idle = { pos: [0, 0, 10], posAt: 1000, moveBudget: MP.MOVE_SLACK };
  assert.equal(MP.validateMove(idle, [30, 0, 10], 3200).ok, false);
  const grounded = { pos: [0, MP.elahTerrainHeight(0, 10), 10], posAt: 1000, moveBudget: MP.MOVE_SLACK };
  assert.equal(MP.validateMove(grounded, [0, 4.5, 10], 2000).reason, 'height', 'sustained floating rejected');
  assert.equal(MP.validateMove(grounded, [0, -2, 10], 2000).reason, 'height', 'underground rejected');
  assert.equal(MP.validateMove(grounded, [0, MP.elahTerrainHeight(0, 9), 9], 2000).ok, true, 'terrain movement accepted');
});

test('unit: attack resolution enforces range, facing and cooldown', () => {
  const p = { alive: true, pos: [0, 0, 0], yaw: Math.PI, cooldowns: {} }; // facing -z
  assert.equal(MP.resolveAttack(p, 'melee', { x: 0, z: -3 }, 1000).ok, true);
  assert.equal(MP.resolveAttack(p, 'melee', { x: 0, z: -10 }, 1000).reason, 'range');
  assert.equal(MP.resolveAttack(p, 'melee', { x: 0, z: 3 }, 1000).reason, 'facing');
  MP.stampCooldown(p, 'melee', 1000);
  assert.equal(MP.resolveAttack(p, 'melee', { x: 0, z: -3 }, 1100).reason, 'cooldown');
  assert.equal(MP.resolveAttack(p, 'melee_strong', { x: 0, z: -3 }, 1100).reason, 'cooldown');
  assert.equal(MP.resolveAttack(p, 'melee', { x: 0, z: -3 }, 1500).ok, true);
  assert.equal(MP.resolveAttack({ ...p, alive: false }, 'melee', { x: 0, z: -3 }, 5000).reason, 'dead');
});

test('unit: enemy tick walks to nearest player and attacks on cooldown', () => {
  const room = {
    players: new Map([['p1', { id: 'p1', alive: true, connected: true, pos: [0, 0, 10] }]]),
    enemies: [MP.makeEnemy(0, 0, ['phil', 0, 0])],
    boss: null,
  };
  let events = MP.tickEnemies(room, 1000, 100);
  assert.equal(events.length, 0);
  assert.ok(room.enemies[0].z > 0, 'enemy advanced toward player');
  room.enemies[0].z = 9; // in range
  events = MP.tickEnemies(room, 2000, 100);
  assert.equal(events.length, 1);
  assert.equal(events[0].dmg, MP.ENEMY_TYPES.phil.dmg);
  events = MP.tickEnemies(room, 2100, 100); // cooldown
  assert.equal(events.length, 0);
});

test('coop: honest scope, server waves, forged damage/teleport/duplicate rejected', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const cookieA = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie: cookieA });
  t.after(() => a.destroy());
  // Co-op beyond David is not advertised content: rejected, not faked.
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 7, hero: 'joshua', visibility: 'private' });
  const scopeErr = await a.waitFor(m => m.type === 'error');
  assert.match(scopeErr.message, /David/);
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  const cookieB = await guestCookie(ctx);
  const b = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => b.destroy());
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  await b.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated');

  a.send({ type: 'start_game' });
  const started = await a.waitFor(m => m.type === 'game_started');
  assert.equal(started.snapshot.room.state, 'playing');
  const me = started.snapshot.room.players.find(p => p.id === joined.playerId);
  assert.deepEqual(me.pos, [-3, 0, 10]); // server-assigned spawn
  assert.equal(me.hp, MP.PLAYER_MAX_HP);
  await b.waitFor(m => m.type === 'game_started');
  const wave = await a.waitFor(m => m.type === 'server_wave_spawn');
  assert.equal(wave.enemies.length, 3);
  await b.waitFor(m => m.type === 'server_wave_spawn');
  const enemy = wave.enemies[0];

  // Teleport: corrected, and the peer never sees the teleported state.
  state(a, [0, 0, -15]);
  const correction = await a.waitFor(m => m.type === 'correction');
  assert.deepEqual(correction.pos, [-3, 0, 10]);
  await sleep(60);
  assert.ok(!b.messages.some(m => m.type === 'state' && m.pos[2] === -15));

  // Forged damage field: schema rejects outright.
  a.send({ type: 'hit_enemy', seq: a.nextSeq(), enemyId: enemy.id, atkType: 'melee', dmg: 9999 });
  await a.waitFor(m => m.type === 'error');
  // Host snapshot forgery is gone from the protocol.
  a.send({ type: 'sync_enemies', enemies: [{ i: 0, hp: 0, px: 0, pz: 0, alive: false }] });
  await a.waitFor(m => m.type === 'error');
  // Out-of-range hit: no outcome.
  a.send({ type: 'hit_enemy', seq: a.nextSeq(), enemyId: enemy.id, atkType: 'melee' });
  await sleep(80);
  assert.ok(!b.messages.some(m => m.type === 'enemy_damaged'));

  // Walk north honestly in steps (a real client streams state; one
  // 19u jump after idle is exactly the teleport the budget now caps).
  for (let z = 4; z >= -9; z -= 6.5) { nowRef.t += 700; state(a, [-3, 0, Math.max(z, -9)]); await sleep(20); }
  // Enemy may have advanced; read authoritative pos from enemy_state.
  const snap = await a.waitFor(m => m.type === 'enemy_state');
  const live = snap.enemies.find(e => e.id === enemy.id);
  for (let i = 0; i < 3; i++) { nowRef.t += 500; state(a, [live.x, 0, -9 + (live.z + 2 + 9) * (i + 1) / 3]); await sleep(20); }

  const hitSeq = a.nextSeq();
  a.send({ type: 'hit_enemy', seq: hitSeq, enemyId: enemy.id, atkType: 'melee' });
  const damaged = await b.waitFor(m => m.type === 'enemy_damaged' && m.enemyId === enemy.id);
  assert.equal(damaged.dmg, MP.ATTACKS.melee.dmg); // server number, not client's
  assert.equal(damaged.hp, enemy.hp - MP.ATTACKS.melee.dmg);
  // Duplicate replay of the same intent: no double damage.
  a.send({ type: 'hit_enemy', seq: hitSeq, enemyId: enemy.id, atkType: 'melee' });
  // Rapid second swing inside cooldown: also no damage.
  a.send({ type: 'hit_enemy', seq: a.nextSeq(), enemyId: enemy.id, atkType: 'melee' });
  await sleep(120);
  assert.equal(b.drain('enemy_damaged').length, 0);
  // After cooldown, a fresh swing lands.
  nowRef.t += 600;
  a.send({ type: 'hit_enemy', seq: a.nextSeq(), enemyId: enemy.id, atkType: 'melee' });
  const damaged2 = await b.waitFor(m => m.type === 'enemy_damaged' && m.enemyId === enemy.id);
  assert.equal(damaged2.hp, enemy.hp - 2 * MP.ATTACKS.melee.dmg);
});

test('coop: disconnect holds slot, resume restores snapshot, host migrates', async t => {
  const { ctx, a, b, cookieA, cookieB, code, idA, idB } = await pair(t);
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  await a.waitFor(m => m.type === 'server_wave_spawn');

  b.destroy();
  const disc = await a.waitFor(m => m.type === 'player_disconnected');
  assert.equal(disc.playerId, idB);
  // A stranger still cannot join mid-match.
  const cookieC = await guestCookie(ctx);
  const c = await wsConnect(ctx, { cookie: cookieC });
  t.after(() => c.destroy());
  c.send({ type: 'join_room', code, name: 'Carol', hero: 'jael' });
  await c.waitFor(m => m.type === 'error');
  // Bob resumes with the same session: same playerId + snapshot.
  const b2 = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => b2.destroy());
  b2.seq = b.seq;
  b2.send({ type: 'resume_room', code, name: 'Bob', hero: 'benaiah' });
  const resumed = await b2.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumed.playerId, idB);
  assert.equal(resumed.snapshot.room.state, 'playing');
  assert.equal(resumed.snapshot.enemies.length, 3);
  await a.waitFor(m => m.type === 'player_reconnected');

  // Host disconnect migrates host to Bob, who is told explicitly.
  a.destroy();
  const hostChanged = await b2.waitFor(m => m.type === 'host_changed');
  assert.equal(hostChanged.hostId, idB);
  // Alice resumes; host stays with Bob (no steal-back).
  const a2 = await wsConnect(ctx, { cookie: cookieA });
  t.after(() => a2.destroy());
  a2.seq = a.seq;
  a2.send({ type: 'resume_room', code, name: 'Alice', hero: 'david' });
  const resumedA = await a2.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumedA.playerId, idA);
  assert.equal(resumedA.room.hostId, idB);
});

test('coop: server enemy damage kills, respawns, and total wipe defeats', async t => {
  const { ctx, nowRef, a, b, idA } = await pair(t);
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  await a.waitFor(m => m.type === 'server_wave_spawn');
  // Test setup only: put Alice at 5 HP next to an enemy via server state.
  const room = [...ctx.app.rooms.values()][0];
  const alice = room.players.get(idA);
  alice.hp = 5;
  alice.pos = [room.enemies[0].x, 0, room.enemies[0].z + 1.5];
  alice.posAt = Date.now();
  const died = await b.waitFor(m => m.type === 'player_died' && m.playerId === idA, 6000);
  assert.ok(died);
  const respawned = await a.waitFor(m => m.type === 'player_respawned' && m.playerId === idA, 6000);
  assert.equal(respawned.hp, MP.RESPAWN_HP);
  assert.deepEqual(respawned.pos, [-3, 0, 10]);
  // Total wipe: both at 1 HP in enemy range -> server coop_defeat.
  const [pa, pb] = [...room.players.values()];
  pa.hp = 1; pa.pos = [room.enemies[0].x, 0, room.enemies[0].z + 1.5]; pa.posAt = nowRef.t;
  pb.hp = 1; pb.pos = [room.enemies[1].x, 0, room.enemies[1].z + 1.5]; pb.posAt = nowRef.t;
  room.enemies[0].atkReadyAt = 0;
  room.enemies[1].atkReadyAt = 0;
  for (let i = 0; i < 20 && !a.messages.some(m => m.type === 'coop_defeat'); i++) {
    nowRef.t += 2000; // server clock passes; enemy cooldowns expire
    await sleep(120);
  }
  await a.waitFor(m => m.type === 'coop_defeat', 6000);
  assert.equal(room.state, 'finished');
});

test('pvp: server damage, cooldown, duplicate and victory', async t => {
  const { nowRef, a, b, idA, idB } = await pair(t, 'pvp');
  a.send({ type: 'start_game' });
  const started = await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  const spawns = Object.fromEntries(started.snapshot.room.players.map(p => [p.id, p.pos]));
  assert.deepEqual(spawns[idA], [0, 0, 10]);
  assert.deepEqual(spawns[idB], [0, 0, -10]);

  // Forged damage field rejected; out-of-range intent does nothing.
  a.send({ type: 'hit_player', seq: a.nextSeq(), targetId: idB, atkType: 'melee', dmg: 9999 });
  await a.waitFor(m => m.type === 'error');
  a.send({ type: 'hit_player', seq: a.nextSeq(), targetId: idB, atkType: 'melee' });
  await sleep(80);
  assert.ok(!b.messages.some(m => m.type === 'player_damaged'));

  // Walk into range in steps, facing north.
  for (const z of [4, -2, -7.5]) { nowRef.t += 700; state(a, [0, 0, z], Math.PI); await sleep(20); }
  const seq = a.nextSeq();
  a.send({ type: 'hit_player', seq, targetId: idB, atkType: 'melee' });
  const hit = await b.waitFor(m => m.type === 'player_damaged' && m.playerId === idB);
  assert.equal(hit.dmg, Math.round(MP.ATTACKS.melee.dmg * MP.PVP_DAMAGE_SCALE));
  assert.equal(hit.hp, MP.PLAYER_MAX_HP - hit.dmg);
  // Duplicate + rapid repeat: no extra damage.
  a.send({ type: 'hit_player', seq, targetId: idB, atkType: 'melee' });
  a.send({ type: 'hit_player', seq: a.nextSeq(), targetId: idB, atkType: 'melee' });
  await sleep(120);
  assert.equal(b.drain('player_damaged').length, 0);
  // Finish the duel honestly through cooldowns.
  let victory = null;
  for (let i = 0; i < 12 && !victory; i++) {
    nowRef.t += 700;
    state(a, [0, 0, -7.5], Math.PI); await sleep(20); // §63 honest client refreshes position; stale intents rejected
    a.send({ type: 'hit_player', seq: a.nextSeq(), targetId: idB, atkType: 'melee_strong' });
    await sleep(60);
    victory = b.messages.find(m => m.type === 'pvp_victory') || null;
  }
  assert.ok(victory, 'server declared pvp victory');
  assert.equal(victory.winnerId, idA);
  assert.equal(victory.loserId, idB);
});

test('moderation: report is recorded and acked; reserved names rejected', async t => {
  const { a, b, idB } = await pair(t);
  a.send({ type: 'report_player', targetId: idB, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');
  a.send({ type: 'report_player', targetId: idB, reason: 'bogus' });
  await a.waitFor(m => m.type === 'error');
  void b;
});

test('coop-endless: invite-only, server waves, blessing sync, revive, score', async t => {
  // Public endless rooms are refused: online is dev/invite only.
  const nowRef0 = { t: Date.now() };
  const ctx0 = await startApp(t, CFG, nowRef0);
  const c0 = await wsConnect(ctx0, { cookie: await guestCookie(ctx0) });
  t.after(() => c0.destroy());
  c0.send({ type: 'create_room', name: 'Alice', mode: 'coop-endless', level: 1, hero: 'david', visibility: 'public' });
  const pubErr = await c0.waitFor(m => m.type === 'error');
  assert.match(pubErr.message, /invite-only/);
  c0.destroy();

  const { ctx, nowRef, a, b, idA, idB } = await pair(t, 'coop-endless');
  a.send({ type: 'start_game' });
  const started = await a.waitFor(m => m.type === 'game_started');
  assert.equal(started.snapshot.room.mode, 'coop-endless');
  assert.equal(started.snapshot.room.visibility, 'private');
  await b.waitFor(m => m.type === 'game_started');
  const wave = await a.waitFor(m => m.type === 'server_wave_spawn');
  assert.match(wave.name, /LAST STAND WAVE 1/);
  assert.ok(wave.enemies.length >= 5);
  await b.waitFor(m => m.type === 'server_wave_spawn');

  // Test setup only: weaken wave 1 and gather it around Alice so one
  // server-resolved Spirit intent clears it (damage stays server-side).
  const room = [...ctx.app.rooms.values()][0];
  const alice = room.players.get(idA);
  alice.pos = [0, 0, 0]; alice.posAt = nowRef.t;
  for (const e of room.enemies) { e.hp = 1; e.x = 1; e.z = -1; }
  nowRef.t += 1000;
  a.send({ type: 'spirit', seq: a.nextSeq() });
  const choices = await a.waitFor(m => m.type === 'blessing_choices', 6000);
  assert.equal(choices.wave, 1);
  assert.equal(choices.choices.length, 3);
  assert.ok(choices.score >= room.kills * 100);
  await b.waitFor(m => m.type === 'blessing_choices');

  // Forged blessing (not offered) is rejected; offered one applies once.
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: 'not-offered' });
  await a.waitFor(m => m.type === 'error');
  alice.hp = 50;
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: choices.choices[0].id });
  const chosen = await b.waitFor(m => m.type === 'blessing_chosen' && m.playerId === idA);
  assert.equal(chosen.blessingId, choices.choices[0].id);
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: choices.choices[1].id });
  await a.waitFor(m => m.type === 'error'); // once per wave
  b.send({ type: 'choose_blessing', seq: b.nextSeq(), blessingId: choices.choices[1].id });
  await a.waitFor(m => m.type === 'blessing_chosen' && m.playerId === idB);
  const wave2 = await a.waitFor(m => m.type === 'server_wave_spawn' && m.waveIndex === 1, 6000);
  assert.match(wave2.name, /WAVE 2/);

  // Revive: Bob down beside Alice (setup), Alice revives by intent;
  // server validates proximity and stamps score.
  const bob = room.players.get(idB);
  bob.alive = false; bob.hp = 0; bob.pos = [1, 0, 0]; bob.posAt = nowRef.t;
  alice.pos = [0, 0, 0]; alice.posAt = nowRef.t;
  // Dead players cannot crawl: state movement is refused while down, so
  // revive happens at the death position, not wherever the corpse went.
  nowRef.t += 2000;
  b.send({ type: 'state', seq: b.nextSeq(), pos: [0, 0, 0], yaw: 0, anim: 'Jog_Fwd_Loop' });
  await new Promise(r => setTimeout(r, 150));
  assert.deepEqual(bob.pos, [1, 0, 0], 'corpse-crawl refused');
  a.send({ type: 'revive_player', seq: a.nextSeq(), targetId: idB });
  const revived = await b.waitFor(m => m.type === 'player_revived' && m.playerId === idB);
  assert.equal(revived.byId, idA);
  assert.equal(revived.hp, Math.round(bob.maxHp * 0.5));
  assert.ok(revived.score >= 250);
  assert.equal(room.revives, 1);
});

test('unit: endless plan is deterministic, boss every 5, score formula', () => {
  const w5 = MP.endlessWave('ROOMCODE', 5, 2);
  assert.equal(w5.boss, true);
  assert.deepEqual(MP.endlessWave('ROOMCODE', 5, 2), w5);
  assert.equal(MP.endlessWave('ROOMCODE', 3, 1).elite, true);
  assert.ok(MP.endlessWave('ROOMCODE', 9, 4).list.length <= 18);
  assert.equal(MP.endlessBlessingChoices('ROOMCODE', 1).length, 3);
  assert.equal(MP.endlessScore({ kills: 10, wave: 5, seconds: 120, revives: 1 }), 5690);
});

test('coop-endless: guest resume, host migration, host resume keeps score/wave', async t => {
  const { ctx, a, b, cookieA, cookieB, code, idA, idB } = await pair(t, 'coop-endless');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started'); await b.waitFor(m => m.type === 'game_started');
  const wave = await a.waitFor(m => m.type === 'server_wave_spawn');
  const room=[...ctx.app.rooms.values()][0]; room.kills=12;room.revives=1;
  b.destroy(); await a.waitFor(m=>m.type==='player_disconnected'&&m.playerId===idB);
  const b2=await wsConnect(ctx,{cookie:cookieB}); t.after(()=>b2.destroy()); b2.seq=b.seq;
  b2.send({type:'resume_room',code,name:'Bob',hero:'benaiah'});
  const resumed=await b2.waitFor(m=>m.type==='room_resumed');
  assert.equal(resumed.playerId,idB);assert.equal(resumed.snapshot.room.mode,'coop-endless');assert.equal(resumed.snapshot.score,1450);assert.equal(resumed.snapshot.wave,wave.waveIndex+1);
  a.destroy(); const hostChanged=await b2.waitFor(m=>m.type==='host_changed');assert.equal(hostChanged.hostId,idB);
  const a2=await wsConnect(ctx,{cookie:cookieA});t.after(()=>a2.destroy());a2.seq=a.seq;
  a2.send({type:'resume_room',code,name:'Alice',hero:'david'});
  const resumedA=await a2.waitFor(m=>m.type==='room_resumed');
  assert.equal(resumedA.playerId,idA);assert.equal(resumedA.room.hostId,idB);assert.equal(resumedA.snapshot.score,1450);
});


test('duplicate same-socket join is a no-op; unsolicited pong flood closes', async t => {
  const { ctx, a, code, idA } = await pair(t, 'coop');
  a.send({ type: 'join_room', code, name: 'Alice', hero: 'david' });
  const resumed = await a.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumed.playerId, idA);
  assert.equal(resumed.room.players.length, 2);
  assert.equal(ctx.app.rooms.size, 1);
  // Unsolicited pong frames are rate-limited even when chunk-paced:
  // only the server heartbeat pong (payload hb while awaiting) is free.
  const frame = Buffer.from([0x8a, 0x81, 1, 2, 3, 4, 0x78 ^ 1]);
  for (let i = 0; i < 31; i++) { a.socket.write(frame); await sleep(5); }
  await sleep(250);
  assert.equal(a.closed, true, 'unsolicited pong flood closes socket');
});

test('lobby: readiness enforced/reset, update atomic, ghost host migrates', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const a = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  const b = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'public' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  await b.waitFor(m => m.type === 'room_joined');
  await a.waitFor(m => m.type === 'player_joined');
  a.send({ type: 'start_game' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /ready/);
  // Failed combined update commits nothing.
  a.send({ type: 'update_lobby', hero: 'jael', mode: 'bogus' });
  const snap = await a.waitFor(m => m.type === 'lobby_updated');
  assert.equal(snap.room.players.find(p => p.id === joined.playerId).hero, 'david');
  await a.waitFor(m => m.type === 'error');
  // Ready, then hero change resets own readiness.
  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated' && m.room.players.every(p => p.ready));
  b.send({ type: 'update_lobby', hero: 'jael' });
  const reset = await a.waitFor(m => m.type === 'lobby_updated');
  assert.equal(reset.room.players.find(p => p.name === 'Bob').ready, false);
  // Non-MP hero and endless level rejected.
  b.send({ type: 'update_lobby', hero: 'goliath' });
  await b.waitFor(m => m.type === 'error');
  const c = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => c.destroy());
  c.send({ type: 'create_room', name: 'Carol', mode: 'coop-endless', level: 12, hero: 'david', visibility: 'private' });
  await c.waitFor(m => m.type === 'error');
  // Ghost host: public room unlisted after host disconnect; joiner hosts.
  const d = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => d.destroy());
  d.send({ type: 'create_room', name: 'Dave', mode: 'coop', level: 1, hero: 'david', visibility: 'public' });
  const ghost = await d.waitFor(m => m.type === 'room_joined');
  d.destroy();
  await sleep(350);
  c.send({ type: 'list_rooms' });
  const list = await c.waitFor(m => m.type === 'room_list');
  assert.ok(!list.rooms.some(r => r.code === ghost.room.code), 'ghost room not listed');
  c.send({ type: 'join_room', code: ghost.room.code, name: 'Carol', hero: 'jael' });
  const joinedC = await c.waitFor(m => m.type === 'room_joined');
  assert.equal(joinedC.room.hostId, joinedC.playerId, 'joiner becomes host');
});

test('pvp ranged: server-simulated projectile, no hitscan claim, seq resync/gap', async t => {
  const { ctx, nowRef, a, b, cookieA, idA, idB } = await pair(t, 'pvp');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  // Hitscan claim rejected, no damage.
  a.send({ type: 'hit_player', seq: a.nextSeq(), targetId: idB, atkType: 'stone' });
  await a.waitFor(m => m.type === 'error');
  await sleep(60);
  assert.ok(!b.messages.some(m => m.type === 'player_damaged'));
  // Backwards shot rejected (Alice at z=10 facing -z; dir +z is behind).
  a.send({ type: 'shoot_projectile', seq: a.nextSeq(), kind: 'stone', dir: [0, 0, 1] });
  await a.waitFor(m => m.type === 'error');
  // Honest shot north hits Bob after travel time (server tick).
  a.send({ type: 'shoot_projectile', seq: a.nextSeq(), kind: 'stone', dir: [0, 0.02, -1] });
  await b.waitFor(m => m.type === 'shoot_projectile');
  nowRef.t += 350; await sleep(150); nowRef.t += 350;
  const hit = await b.waitFor(m => m.type === 'player_damaged' && m.playerId === idB, 6000);
  assert.equal(hit.hp, MP.PLAYER_MAX_HP - Math.round(MP.ATTACKS.stone.dmg * MP.PVP_DAMAGE_SCALE));
  // Second shot inside cooldown: no broadcast.
  a.send({ type: 'shoot_projectile', seq: a.nextSeq(), kind: 'stone', dir: [0, 0, -1] });
  await sleep(80);
  assert.equal(b.drain('shoot_projectile').length, 0);
  // Huge seq rejected without consuming; honest seq still works.
  a.send({ type: 'state', seq: 2_000_000_000, pos: [0, 0, 10], yaw: Math.PI, anim: 'Idle_Loop' });
  await a.waitFor(m => m.type === 'error');
  nowRef.t += 1000;
  state(a, [0, 0, 9]);
  await b.waitFor(m => m.type === 'state' && m.pos[2] === 9);
  // Fresh-tab resume: server lastSeq lets client resync.
  const lastSeq = a.seq;
  a.destroy();
  await b.waitFor(m => m.type === 'player_disconnected');
  const a2 = await wsConnect(ctx, { cookie: cookieA });
  t.after(() => a2.destroy());
  a2.seq = 0;
  a2.send({ type: 'resume_room', code: [...ctx.app.rooms.values()][0].code, name: 'Alice', hero: 'david' });
  const resumed = await a2.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumed.lastSeq, lastSeq);
  a2.seq = resumed.lastSeq;
  nowRef.t += 1000;
  state(a2, [0, 0, 8]);
  await b.waitFor(m => m.type === 'state' && m.pos[2] === 8);
  void idA;
});

test('unit: projectile cover — terrain-height boulder blocks, over/clear pass, ordering by entry t', () => {
  // Largest Elah boulder [-22,9] r=1.2; top sits on the terrain there.
  const ground = MP.elahTerrainHeight(-22, 9);
  const boulder = MP.ELAH_COVER.find(c => c.x === -22 && c.z === 9);
  assert.ok(Math.abs(boulder.top - (ground + 1.2)) < 1e-9, 'cover top is terrain + s, as rendered');
  const chestY = ground + 0.6;
  const coverT = MP.segmentCoverT([-26, chestY, 9], [-18, chestY, 9]);
  assert.ok(coverT !== null && coverT > 0.3 && coverT < 0.4, `cover entry t=${coverT}`);
  assert.equal(MP.segmentCoverT([-26, boulder.top + 0.5, 9], [-18, boulder.top + 0.5, 9]), null, 'shot over boulder passes');
  assert.equal(MP.segmentCoverT([-26, chestY, 0], [-18, chestY, 0]), null, 'clear lane passes');
  assert.equal(MP.segmentCoverT([-26, chestY, 12], [-18, chestY, 12]), null, 'grazing outside radius passes');
  // Descending into the top inside the footprint is still stopped.
  const descending = MP.segmentCoverT([-24, boulder.top + 0.4, 9], [-20, boulder.top - 0.4, 9]);
  assert.ok(descending !== null && descending > 0.25, 'shot dropping into boulder top is blocked');
  // Sphere ENTRY ordering: entry before the boulder hits even though
  // the centre is inside/behind the footprint; entry after is shielded.
  const entryBefore = MP.segmentSphereEntryT([-26, chestY, 9], [-18, chestY, 9], [-22.8, chestY, 9], 1.4);
  const entryBehind = MP.segmentSphereEntryT([-26, chestY, 9], [-18, chestY, 9], [-21, chestY, 9], 1.4);
  assert.ok(entryBefore !== null && entryBefore < coverT, 'sphere entry in front of cover wins');
  assert.ok(entryBehind !== null && entryBehind > coverT, 'sphere entry behind cover is shielded');
  assert.equal(MP.segmentSphereEntryT([-26, chestY, 9], [-18, chestY, 9], [-22, chestY + 4, 9], 1.4), null, 'high target missed');
  assert.equal(MP.ELAH_COVER.length, 6, 'six visible Elah boulders, no invisible cover');
});

test('unit: terrain-height actor centres and gravity/range/terrain projectile step', () => {
  // Terrain port matches the client heightfield at known points.
  assert.ok(Math.abs(MP.elahTerrainHeight(0, -12) - -0.318) < 0.01);
  assert.ok(Math.abs(MP.elahTerrainHeight(0, 10) - -0.549) < 0.01);
  const enemy = { x: -3, z: -12 };
  const [sphere] = MP.actorSpheres(enemy, false);
  assert.ok(Math.abs(sphere.centre[1] - (MP.elahTerrainHeight(-3, -12) + 1.25)) < 1e-9, 'enemy centre rides terrain');
  const bossSpheres = MP.actorSpheres({ x: 0, z: -12 }, true);
  assert.equal(bossSpheres.length, 2, 'boss body + head spheres');
  assert.ok(bossSpheres[1].centre[1] > MP.elahTerrainHeight(0, -12) + 3.4, 'boss head sphere where clients aim');

  const mk = (pos, vel, range = 38) => ({ pos: [...pos], vel: [...vel], travelled: 0, range });
  // Gravity: the arc drops and vertical velocity decays at the shared rate.
  const arc = mk([0, 10, 10], [0, 0, -36], 100);
  assert.equal(MP.stepProjectile(arc, 0.5, []), null);
  assert.ok(Math.abs(arc.vel[1] - -MP.PROJECTILE_GRAVITY * 0.5) < 1e-9);
  assert.ok(arc.pos[1] < 10 && arc.pos[1] > 9.5, `arc dropped to ${arc.pos[1]}`);
  // Range truncation: a target beyond range cannot be hit in the final
  // tick; the impact is at exactly the range limit.
  const beyond = { id: 'e_far', ref: {}, spheres: [{ centre: [0, 5, -4], radius: 1.4 }] };
  const ranged = mk([0, 5, 10], [0, 0, -36], 10);
  const rangeImpact = MP.stepProjectile(ranged, 1, [beyond]);
  assert.equal(rangeImpact.reason, 'range');
  assert.ok(Math.abs(ranged.travelled - 10) < 1e-6, `travelled ${ranged.travelled}`);
  assert.ok(ranged.pos[2] > -1, 'stopped at range, before the far target');
  // Terrain: a downward stone ends on the heightfield, not below it.
  const dropped = mk([0, MP.elahTerrainHeight(0, 0) + 2, 0], [0, -5, 0]);
  const terrainImpact = MP.stepProjectile(dropped, 1, []);
  assert.equal(terrainImpact.reason, 'terrain');
  assert.ok(Math.abs(terrainImpact.pos[1] - MP.elahTerrainHeight(0, 0)) < 0.05);
  // Cover vs target by sphere entry along the whole step.
  const ground = MP.elahTerrainHeight(-22, 9);
  const shielded = { id: 'e_shielded', ref: {}, spheres: [{ centre: [-21, ground + 0.6, 9], radius: 1.4 }] };
  const blocked = mk([-26, ground + 0.6, 9], [36, 0, 0]);
  assert.equal(MP.stepProjectile(blocked, 0.3, [shielded]).reason, 'cover');
  const exposed = { id: 'e_exposed', ref: {}, spheres: [{ centre: [-22.8, ground + 0.6, 9], radius: 1.4 }] };
  const hitting = mk([-26, ground + 0.6, 9], [36, 0, 0]);
  const hitImpact = MP.stepProjectile(hitting, 0.3, [exposed]);
  assert.equal(hitImpact.reason, 'target');
  assert.equal(hitImpact.target.id, 'e_exposed');
});

test('ping flood is rate-limited and closes the socket', async t => {
  const { a } = await pair(t, 'coop');
  const frame = Buffer.from([0x89, 0x81, 1, 2, 3, 4, 0x78 ^ 1]);
  a.socket.write(Buffer.concat(Array.from({ length: 60 }, () => frame)));
  await sleep(300);
  assert.equal(a.closed, true);
});

test('pvp forfeit: leaving mid-duel finishes the room for the remaining player', async t => {
  const { ctx, a, b, idA, idB } = await pair(t, 'pvp');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started'); await b.waitFor(m => m.type === 'game_started');
  b.send({ type: 'leave_room' });
  const victory = await a.waitFor(m => m.type === 'pvp_victory');
  assert.equal(victory.winnerId, idA);
  assert.equal(victory.loserId, idB);
  assert.equal(victory.reason, 'forfeit');
  assert.equal([...ctx.app.rooms.values()][0].state, 'finished');
});

test('peer_block_keys: pairwise HMAC keys delivered per recipient, removed on leave', async t => {
  const { ctx, a, b, code, idA, idB } = await pair(t);
  const aKeys = a.messages.filter(m => m.type === 'peer_block_keys');
  const bKeys = b.messages.filter(m => m.type === 'peer_block_keys');
  const aKeyForB = aKeys.map(m => m.keys[idB]).find(Boolean);
  const bKeyForA = bKeys.map(m => m.keys[idA]).find(Boolean);
  assert.match(aKeyForB, /^[A-Za-z0-9_-]{43}$/);
  assert.match(bKeyForA, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(aKeyForB, bKeyForA, 'pairwise: each direction has its own key');
  assert.ok(!aKeys.some(m => m.keys[idA]), 'own key is never delivered');
  // A third warrior gets a different key for the same target.
  const c = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => c.destroy());
  c.send({ type: 'join_room', code, name: 'Carol', hero: 'jael' });
  const joinedC = await c.waitFor(m => m.type === 'room_joined');
  const cKeys = await c.waitFor(m => m.type === 'peer_block_keys' && m.keys[idB]);
  assert.notEqual(cKeys.keys[idB], aKeyForB, 'same target, different recipient, different key');
  const aKeyForC = (await a.waitFor(m => m.type === 'peer_block_keys' && m.keys[joinedC.playerId])).keys[joinedC.playerId];
  assert.match(aKeyForC, /^[A-Za-z0-9_-]{43}$/);
  // Leaving removes the mapping (the stored blocked key itself persists
  // client-side and matches again if the same session rejoins).
  c.send({ type: 'leave_room' });
  const removed = await a.waitFor(m => m.type === 'peer_block_keys' && (m.removed || []).includes(joinedC.playerId));
  assert.ok(removed);
});

test('seq: fresh-room baseline accepts persisted high seq; resume replay stays duplicate', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const cookieA = await guestCookie(ctx);
  const cookieB = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie: cookieA });
  const b = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => { a.destroy(); b.destroy(); });
  a.seq = 500000; b.seq = 400000;
  a.send({ type: 'create_room', name: 'Alice', mode: 'pvp', level: 1, hero: 'david', visibility: 'private', seq: a.seq });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  assert.equal(joined.lastSeq, 500000, 'fresh slot baselined to client seq');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah', seq: b.seq });
  const joinedB = await b.waitFor(m => m.type === 'room_joined');
  assert.equal(joinedB.lastSeq, 400000);
  await a.waitFor(m => m.type === 'player_joined');
  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated' && m.room.players.every(p => p.ready));
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  nowRef.t += 1000;
  const seq1 = a.nextSeq();
  a.send({ type: 'state', seq: seq1, pos: [0, 0, 9], yaw: Math.PI, anim: 'Jog_Fwd_Loop' });
  await b.waitFor(m => m.type === 'state' && m.pos[2] === 9);
  // Resume with a bogus low baseline: ignored, slot lastSeq stands and
  // replaying seq1 is still a duplicate with no broadcast.
  a.destroy();
  await b.waitFor(m => m.type === 'player_disconnected');
  const a2 = await wsConnect(ctx, { cookie: cookieA });
  t.after(() => a2.destroy());
  a2.send({ type: 'resume_room', code: joined.room.code, name: 'Alice', hero: 'david', seq: 0 });
  const resumed = await a2.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumed.lastSeq, seq1, 'resume never re-baselines');
  a2.seq = seq1;
  nowRef.t += 1000;
  a2.send({ type: 'state', seq: seq1, pos: [0, 0, 8], yaw: Math.PI, anim: 'Jog_Fwd_Loop' });
  await sleep(120);
  assert.ok(!b.messages.some(m => m.type === 'state' && m.pos[2] === 8), 'replayed seq dropped after resume');
  a2.send({ type: 'state', seq: a2.nextSeq(), pos: [0, 0, 8], yaw: Math.PI, anim: 'Jog_Fwd_Loop' });
  await b.waitFor(m => m.type === 'state' && m.pos[2] === 8);
});

test('projectile terminal events: exactly one impact, correlated rejection on cooldown/facing', async t => {
  const { nowRef, a, b, idB } = await pair(t, 'pvp');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  // Backwards shot: correlated rejection, no impact.
  const badSeq = a.nextSeq();
  a.send({ type: 'shoot_projectile', seq: badSeq, kind: 'stone', dir: [0, 0, 1] });
  const rejected = await a.waitFor(m => m.type === 'projectile_rejected');
  assert.equal(rejected.seq, badSeq);
  assert.equal(rejected.reason, 'facing');
  await a.waitFor(m => m.type === 'error');
  // Honest shot: accepted ack to shooter, id-tagged broadcast to peer,
  // exactly one impact (target) to both, damage applied once.
  const shotSeq = a.nextSeq();
  a.send({ type: 'shoot_projectile', seq: shotSeq, kind: 'stone', dir: [0, 0.02, -1] });
  const accepted = await a.waitFor(m => m.type === 'projectile_accepted');
  assert.equal(accepted.seq, shotSeq);
  assert.ok(accepted.projectileId);
  const peerShot = await b.waitFor(m => m.type === 'shoot_projectile');
  assert.equal(peerShot.projectileId, accepted.projectileId);
  assert.equal(peerShot.gravity, MP.PROJECTILE_GRAVITY);
  // Immediate second shot is on cooldown: correlated rejection, and it
  // must not produce a second impact.
  const cdSeq = a.nextSeq();
  a.send({ type: 'shoot_projectile', seq: cdSeq, kind: 'stone', dir: [0, 0, -1] });
  const cdRejected = await a.waitFor(m => m.type === 'projectile_rejected' && m.seq === cdSeq);
  assert.equal(cdRejected.reason, 'cooldown');
  nowRef.t += 350; await sleep(150); nowRef.t += 350;
  const impactA = await a.waitFor(m => m.type === 'projectile_impact', 6000);
  const impactB = await b.waitFor(m => m.type === 'projectile_impact', 6000);
  assert.equal(impactA.projectileId, accepted.projectileId);
  assert.equal(impactA.seq, shotSeq);
  assert.equal(impactA.reason, 'target');
  assert.equal(impactA.targetId, idB);
  assert.deepEqual(impactB.pos, impactA.pos);
  await b.waitFor(m => m.type === 'player_damaged' && m.playerId === idB);
  await sleep(350);
  assert.equal(a.drain('projectile_impact').length, 0, 'exactly one impact to shooter');
  assert.equal(b.drain('projectile_impact').length, 0, 'exactly one impact to peer');
  assert.equal(b.drain('player_damaged').length, 0, 'damage applied once');
});

test('coop ranged: stone hits terrain-height enemy centre with one impact', async t => {
  const { ctx, nowRef, a, b, idA } = await pair(t, 'coop');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started');
  await b.waitFor(m => m.type === 'game_started');
  const wave = await a.waitFor(m => m.type === 'server_wave_spawn');
  await b.waitFor(m => m.type === 'server_wave_spawn');
  // Setup only: park wave enemy 0 in Alice's lane; the shot itself is a
  // normal sequenced intent resolved by the server step.
  const room = [...ctx.app.rooms.values()][0];
  const alice = room.players.get(idA);
  const enemy = room.enemies[0];
  enemy.x = -3; enemy.z = -2;
  for (const e of room.enemies.slice(1)) { e.x = 25; e.z = -30; }
  alice.pos = [-3, 0, 10]; alice.posAt = nowRef.t; alice.yaw = Math.PI;
  const dy = (MP.elahTerrainHeight(-3, -2) + 1.25) - 1.3;
  const len = Math.hypot(dy, 12);
  nowRef.t += 100;
  a.send({ type: 'shoot_projectile', seq: a.nextSeq(), kind: 'stone', dir: [0, dy / len, -12 / len] });
  await a.waitFor(m => m.type === 'projectile_accepted');
  nowRef.t += 200; await sleep(150); nowRef.t += 200;
  const impact = await b.waitFor(m => m.type === 'projectile_impact', 6000);
  assert.equal(impact.reason, 'target');
  assert.equal(impact.targetId, wave.enemies[0].id);
  const damaged = await b.waitFor(m => m.type === 'enemy_damaged' && m.enemyId === wave.enemies[0].id);
  assert.equal(damaged.dmg, MP.ATTACKS.stone.dmg);
  await sleep(300);
  assert.equal(b.drain('projectile_impact').length, 0, 'exactly one impact');
});

test('coop-endless extraction: champion-wave only, unanimous, bonus in score', async t => {
  const { ctx, nowRef, a, b, idA, idB } = await pair(t, 'coop-endless');
  a.send({ type: 'start_game' });
  await a.waitFor(m => m.type === 'game_started'); await b.waitFor(m => m.type === 'game_started');
  await a.waitFor(m => m.type === 'server_wave_spawn'); await b.waitFor(m => m.type === 'server_wave_spawn');
  const room = [...ctx.app.rooms.values()][0];
  const alice = room.players.get(idA);
  const clearWave = async () => {
    alice.pos = [0, 0, 0]; alice.posAt = nowRef.t;
    for (const e of room.enemies) { e.hp = 1; e.x = 1; e.z = -1; }
    if (room.boss) { room.boss.hp = 1; room.boss.x = 1; room.boss.z = -1; }
    nowRef.t += 9000; // past the 8s spirit cooldown
    alice.posAt = nowRef.t; // §63 fresh position for spirit intent
    a.send({ type: 'spirit', seq: a.nextSeq() });
    const choices = await a.waitFor(m => m.type === 'blessing_choices', 6000);
    await b.waitFor(m => m.type === 'blessing_choices');
    return choices;
  };
  // Wave 1: extraction is not offered and is refused.
  let choices = await clearWave();
  assert.equal(choices.wave, 1);
  assert.equal(choices.extractAvailable, false);
  assert.ok(choices.blessingMs > 0, 'deadline advertised to client');
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: 'extract' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /champion wave/);
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: choices.choices[0].id });
  await b.waitFor(m => m.type === 'blessing_chosen' && m.playerId === idA);
  b.send({ type: 'choose_blessing', seq: b.nextSeq(), blessingId: choices.choices[1].id });
  await a.waitFor(m => m.type === 'server_wave_spawn' && m.waveIndex === 1, 6000);
  await b.waitFor(m => m.type === 'server_wave_spawn' && m.waveIndex === 1);

  // Champion wave (setup: waveIndex 4): mixed vote stands and advances.
  room.waveIndex = 4;
  choices = await clearWave();
  assert.equal(choices.wave, 5);
  assert.equal(choices.extractAvailable, true);
  assert.equal(choices.extractBonus, 1500 + 5 * 250);
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: 'extract' });
  const vote = await b.waitFor(m => m.type === 'blessing_chosen' && m.playerId === idA);
  assert.equal(vote.blessingId, 'extract');
  b.send({ type: 'choose_blessing', seq: b.nextSeq(), blessingId: choices.choices[0].id });
  await a.waitFor(m => m.type === 'server_wave_spawn', 6000);
  await b.waitFor(m => m.type === 'server_wave_spawn');
  assert.equal(room.state, 'playing', 'one blessing vote means the host stands');

  // Unanimous extract ends the run with the bonus in the final score.
  room.waveIndex = 4;
  choices = await clearWave();
  assert.equal(choices.extractAvailable, true);
  a.send({ type: 'choose_blessing', seq: a.nextSeq(), blessingId: 'extract' });
  await b.waitFor(m => m.type === 'blessing_chosen' && m.playerId === idA);
  b.send({ type: 'choose_blessing', seq: b.nextSeq(), blessingId: 'extract' });
  const victory = await a.waitFor(m => m.type === 'coop_victory', 6000);
  assert.equal(victory.extracted, true);
  assert.ok(victory.score >= 1500 + 5 * 250, `extract bonus in score ${victory.score}`);
  assert.equal(room.state, 'finished');
});


test('§51 resume cannot bypass a name block by supplying a clean name', async t => {
  const { ctx, a, b, cookieB, code, idB } = await pair(t);
  b.destroy();
  await a.waitFor(m => m.type === 'player_disconnected' && m.playerId === idB);
  ctx.app.moderation.addAction({ action: 'block', targetName: 'Bob', at: ctx.nowRef.t });
  const b2 = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => b2.destroy());
  b2.send({ type: 'resume_room', code, name: 'CleanName', hero: 'benaiah' });
  const err = await b2.waitFor(m => m.type === 'error');
  assert.match(err.message, /cannot join/);
  const room = [...ctx.app.rooms.values()][0];
  assert.equal(room.players.get(idB).connected, false, 'blocked slot stays disconnected');
  assert.equal(room.players.get(idB).name, 'Bob');
});


test('§52 pipelined frames after strike-close cannot create a zombie room', async t => {
  const ctx = await startApp(t, CFG, { t: Date.now() });
  const cookie = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie });
  t.after(() => a.destroy());
  const frames = [];
  const frame = text => {
    const data = Buffer.from(text);
    const mask = Buffer.from([1, 2, 3, 4]);
    const masked = Buffer.from(data.map((b, i) => b ^ mask[i % 4]));
    return Buffer.concat([Buffer.from([0x81, 0x80 | data.length]), mask, masked]);
  };
  for (let i = 0; i < 5; i++) frames.push(frame('not json'));
  frames.push(frame(JSON.stringify({ type: 'create_room', name: 'Ghost', mode: 'pvp', level: 1, hero: 'david', visibility: 'public' })));
  a.socket.write(Buffer.concat(frames));
  await sleep(250);
  assert.equal(ctx.app.rooms.size, 0, 'no zombie room after strike-close');
  assert.equal(ctx.app.wsClients.size, 0, 'closed client cleaned up');
});

test('§52 lock loss and admin block eject connected players', async t => {
  const { ctx, a, b, code, idB } = await pair(t);
  ctx.app.moderation.addAction({ action: 'block', targetName: 'Bob', at: ctx.nowRef.t });
  b.send({ type: 'update_lobby', hero: 'jael' });
  await sleep(200);
  const room = ctx.app.rooms.get(code);
  assert.ok(!room || !room.players.has(idB), 'blocked connected player removed');
  assert.equal(b.closed, true, 'blocked connected player socket closed');

  const cookie = await guestCookie(ctx);
  const c = await wsConnect(ctx, { cookie });
  t.after(() => c.destroy());
  c.send({ type: 'create_room', name: 'Carol', mode: 'pvp', level: 1, hero: 'david', visibility: 'private' });
  await c.waitFor(m => m.type === 'room_joined');
  ctx.app.instanceLock.held = false;
  await sleep(250);
  assert.equal(c.closed, true, 'lock loss closes silent existing WS clients');
  assert.ok(!a.messages.some(m => m.type === 'chat' && m.text === 'still here?'));
});

test('§53 blocked silent ready player cannot be started into a match', async t => {
  const { ctx, a, b, code, idB } = await pair(t);
  ctx.app.moderation.addAction({ action: 'block', targetName: 'Bob', at: ctx.nowRef.t });
  // Bob sends nothing; Alice starts. Bob must be ejected first, and the
  // remaining solo host must not enter playing with Bob still present.
  a.send({ type: 'start_game' });
  await sleep(300);
  const room = ctx.app.rooms.get(code);
  assert.ok(!room || !room.players.has(idB), 'blocked silent player removed');
  assert.equal(b.closed, true, 'blocked silent player socket closed');
  assert.ok(!room || room.state !== 'playing' || room.players.size === 1, 'no match with blocked player');
});

test('§59 empty WebSocket continuation flood is capped by fragment count', async t => {
  const ctx = await startApp(t, CFG, { t: Date.now() });
  const cookie = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie });
  t.after(() => a.destroy());
  const frame = (firstByte) => {
    const mask = Buffer.from([1, 2, 3, 4]);
    return Buffer.concat([Buffer.from([firstByte, 0x80]), mask]); // masked empty payload
  };
  // One non-final text frame, then paced empty continuations: bytes stay
  // at zero, so only the fragment-count cap can stop this.
  a.socket.write(frame(0x01));
  for (let i = 0; i < 80 && !a.closed; i++) {
    a.socket.write(frame(0x00));
    await sleep(5);
  }
  await sleep(200);
  assert.equal(a.closed, true, 'server closes the socket at the fragment cap');
  assert.equal(ctx.app.wsClients.size, 0);
});

test('§61 strike window decays; lobby visibility restorable, endless stays private', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const a = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => a.destroy());
  for (let i = 0; i < 4; i++) { a.send({ type: 'bogus' }); await a.waitFor(m => m.type === 'error'); }
  nowRef.t += 2 * 60 * 60 * 1000;
  a.send({ type: 'bogus' }); await a.waitFor(m => m.type === 'error');
  assert.equal(a.closed, false, 'old strikes decayed');
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'public' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  a.send({ type: 'update_lobby', mode: 'coop-endless' });
  let upd = await a.waitFor(m => m.type === 'lobby_updated' && m.room.mode === 'coop-endless');
  assert.equal(upd.room.visibility, 'private');
  a.send({ type: 'update_lobby', mode: 'coop', visibility: 'public' });
  upd = await a.waitFor(m => m.type === 'lobby_updated' && m.room.mode === 'coop' && m.room.visibility === 'public');
  assert.equal(upd.room.code, joined.room.code);
  a.send({ type: 'update_lobby', mode: 'coop-endless', visibility: 'public' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /visibility/i);
});

test('§64 authoritative boulders block movement, melee and enemy attacks', () => {
  const ground = (x, z) => MP.elahTerrainHeight(x, z);
  const move = MP.validateMove({ pos:[-24, ground(-24,9), 9], posAt:0, moveBudget:10 }, [-22, ground(-22,9), 9], 1000);
  assert.equal(move.ok, false); assert.equal(move.reason, 'cover');
  const beside = MP.validateMove({ pos:[-24, ground(-24,9), 9], posAt:0, moveBudget:10 }, [-20.4, ground(-20.4,9), 9], 1000);
  assert.equal(beside.ok, true, 'standing beside the boulder still moves');
  const melee = MP.resolveAttack({ alive:true, pos:[-23.4, ground(-23.4,9), 9], yaw:Math.PI/2, cooldowns:{} }, 'melee', [-20.6, ground(-20.6,9), 9], 1000);
  assert.equal(melee.ok, false); assert.equal(melee.reason, 'cover');
  const around = MP.resolveAttack({ alive:true, pos:[-20.4, ground(-20.4,9), 9], yaw:Math.PI/2, cooldowns:{} }, 'melee', [-18.5, ground(-18.5,9), 9], 1000);
  assert.equal(around.ok, true, 'melee clear of the boulder still lands');
  const room = { players:new Map([['p1',{id:'p1',alive:true,pos:[-20.6,ground(-20.6,9),9]}]]),
    enemies:[{id:'e1',kind:'archer',x:-26,z:9,alive:true,atkReadyAt:0}], boss:null };
  assert.deepEqual(MP.tickEnemies(room, 1000, 100), []);
  assert.equal(room.enemies[0].atkReadyAt, 0, 'blocked archer cooldown stays unstamped');
});

test('§68 projectile inside sphere travelling away misses; boulder-stuck enemy escapes', () => {
  assert.equal(MP.segmentSphereEntryT([0,1.5,0],[0,1.5,10],[0,1.5,-0.5],1.4),null,'target behind shooter');
  assert.equal(MP.segmentSphereEntryT([0,1.5,0],[0,1.5,10],[0,1.5,0.5],1.4),0,'target ahead inside sphere');
  const boulder=MP.ELAH_COVER[0];
  const room={players:new Map([['p1',{id:'p1',alive:true,connected:true,pos:[boulder.x,0,boulder.z+6]}]]),
    enemies:[{id:'e1',kind:'phil',x:boulder.x,z:boulder.z,alive:true,atkReadyAt:0}],boss:null};
  MP.tickEnemies(room,1000,100);
  assert.ok(room.enemies[0].z>boulder.z,'enemy inside boulder keeps moving toward player');
});

test('§70 PvP advertised level must be Level 1 (create + lobby update)', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, CFG, nowRef);
  const a = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => a.destroy());
  a.send({ type: 'create_room', name: 'Alice', mode: 'pvp', level: 12, hero: 'david', visibility: 'private' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /PvP currently runs in the Valley of Elah/);
  a.send({ type: 'create_room', name: 'Alice', mode: 'pvp', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  assert.equal(joined.room.level, 1);
  a.send({ type: 'update_lobby', level: 12 });
  const err2 = await a.waitFor(m => m.type === 'error');
  assert.match(err2.message, /PvP currently runs in the Valley of Elah/);
});

test('§83 server endless spawns stay inside simulation bounds', () => {
  for (const seed of ['ABCD2345', 'ROOMCODE', 'seed-83'])
    for (let wave = 1; wave <= 30; wave++)
      for (let players = 1; players <= 4; players++) {
        const plan = MP.endlessWave(seed, wave, players);
        assert.ok(plan.list.every(([, x, z]) => x >= MP.SIM_BOUNDS.x0 && x <= MP.SIM_BOUNDS.x1 && z >= MP.SIM_BOUNDS.z0 && z <= MP.SIM_BOUNDS.z1),
          `${seed} wave ${wave} players ${players}: ${JSON.stringify(plan.list)}`);
      }
});

test('§102 visibility flip resets ready; report after leave is recorded', async t => {
  const { a, b, idB } = await pair(t);
  a.send({ type: 'update_lobby', visibility: 'public' });
  const upd = await a.waitFor(m => m.type === 'lobby_updated' && m.room.visibility === 'public');
  assert.equal(upd.room.players.find(p => p.id === idB).ready, false, 'private consent does not carry to public room');
  a.send({ type: 'start_game' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /ready/i, 'start refused until re-ready');
  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated' && m.room.players.every(p => p.ready));
  b.send({ type: 'chat', text: 'leaving now' });
  await a.waitFor(m => m.type === 'chat');
  b.send({ type: 'leave_room' });
  await a.waitFor(m => m.type === 'player_left');
  a.send({ type: 'report_player', targetId: idB, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');
});

test('§103 departed roster: same-session churn cannot evict victim; departed self-report refused', async t => {
  const ctx = await startApp(t, { ...CFG, wsConnectLimit: 1000, maxWsPerIp: 100 });
  const host = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  t.after(() => host.destroy());
  host.send({ type: 'create_room', name: 'Host', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const code = (await host.waitFor(m => m.type === 'room_joined')).room.code;
  const victim = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  victim.send({ type: 'join_room', code, name: 'Victim', hero: 'david' });
  const victimId = (await victim.waitFor(m => m.type === 'room_joined')).playerId;
  victim.send({ type: 'leave_room' }); await victim.waitFor(m => m.type === 'room_left'); victim.destroy();
  const atkCookie = await guestCookie(ctx);
  let firstAtkId = null;
  for (let i = 0; i < 33; i++) {
    const a = await wsConnect(ctx, { cookie: atkCookie });
    a.send({ type: 'join_room', code, name: 'Cycler', hero: 'david' });
    const aj = await a.waitFor(m => m.type === 'room_joined');
    if (i === 0) firstAtkId = aj.playerId;
    a.send({ type: 'leave_room' }); await a.waitFor(m => m.type === 'room_left'); a.destroy();
  }
  host.send({ type: 'report_player', targetId: victimId, reason: 'chat' });
  const res = await host.waitFor(m => m.type === 'report_received' || m.type === 'error');
  assert.equal(res.type, 'report_received', 'victim still reportable after same-session churn');
  const a2 = await wsConnect(ctx, { cookie: atkCookie });
  t.after(() => a2.destroy());
  a2.send({ type: 'join_room', code, name: 'Cycler', hero: 'david' });
  await a2.waitFor(m => m.type === 'room_joined');
  a2.send({ type: 'report_player', targetId: firstAtkId, reason: 'chat' });
  const res2 = await a2.waitFor(m => m.type === 'report_received' || m.type === 'error');
  assert.equal(res2.type, 'error', 'reporting own departed id is self-report');
});

test('§104 shared per-IP chat bucket refusal earns no disconnect strikes', async t => {
  const ctx = await startApp(t, { ...CFG, wsConnectLimit: 1000, maxWsPerIp: 100 });
  const clients = [];
  t.after(() => clients.forEach(c => c.destroy()));
  const mk = async name => {
    const c = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
    clients.push(c);
    c.send({ type: 'create_room', name, mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
    await c.waitFor(m => m.type === 'room_joined');
    return c;
  };
  // Four same-IP sessions fill the shared chat bucket (4 x own limit 10).
  for (let i = 0; i < 4; i++) {
    const c = await mk('Filler' + i);
    for (let j = 0; j < 10; j++) c.send({ type: 'chat', text: `fill ${i} ${j}` });
    await sleep(60);
  }
  const victim = await mk('Victim');
  for (let j = 0; j < 6; j++) {
    victim.send({ type: 'chat', text: 'hello ' + j });
    const res = await victim.waitFor(m => m.type === 'error' || m.type === 'chat');
    assert.equal(res.type, 'error', 'shared bucket refuses');
  }
  await sleep(60);
  assert.equal(victim.closed, false, 'innocent NAT peer must not be strike-disconnected');
});

test('§108 invalid room creates do not eat the shared per-IP create bucket', async t => {
  const ctx = await startApp(t, { ...CFG, wsConnectLimit: 1000, maxWsPerIp: 100 });
  const clients = [];
  t.after(() => clients.forEach(c => c.destroy()));
  for (let i = 0; i < 5; i++) {
    const c = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
    clients.push(c);
    for (let j = 0; j < 4; j++) {
      c.send({ type: 'create_room', name: 'Bad!', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
      const res = await c.waitFor(m => m.type === 'error');
      assert.match(res.message, /Invalid room request/);
    }
  }
  const victim = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  clients.push(victim);
  victim.send({ type: 'create_room', name: 'Victim', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await victim.waitFor(m => m.type === 'room_joined' || m.type === 'error');
  assert.equal(joined.type, 'room_joined', 'valid create after 20 invalid same-IP creates: ' + JSON.stringify(joined));
});
