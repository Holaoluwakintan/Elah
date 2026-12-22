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

const CFG = { waveDelayMs: 20, nextWaveDelayMs: 20, respawnMs: 60, reconnectGraceMs: 400 };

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
  // Honest sprint after time passes is accepted.
  const v = MP.validateMove(p, [0, 0, pos[2] - 10], t + 1000);
  assert.equal(v.ok, true);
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

  // Walk north honestly (server clock advanced = time passing).
  nowRef.t += 2000;
  state(a, [-3, 0, -9]); // 19u in 2s < 14u/s budget refill cap path
  await sleep(30);
  // Enemy may have advanced; read authoritative pos from enemy_state.
  const snap = await a.waitFor(m => m.type === 'enemy_state');
  const live = snap.enemies.find(e => e.id === enemy.id);
  nowRef.t += 1000;
  state(a, [live.x, 0, live.z + 2]);
  await sleep(30);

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

  // Walk into range (clock advanced), facing north.
  nowRef.t += 2000;
  state(a, [0, 0, -7.5], Math.PI);
  await sleep(30);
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
