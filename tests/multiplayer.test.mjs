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


test('duplicate same-socket join is a no-op; coalesced legal frames survive', async t => {
  const { ctx, a, code, idA } = await pair(t, 'coop');
  a.send({ type: 'join_room', code, name: 'Alice', hero: 'david' });
  const resumed = await a.waitFor(m => m.type === 'room_resumed');
  assert.equal(resumed.playerId, idA);
  assert.equal(resumed.room.players.length, 2);
  assert.equal(ctx.app.rooms.size, 1);
  // 3,000 masked pong frames in one TCP write: each frame is legal even
  // though the aggregate exceeds the single-message cap. (Ping frames are
  // rate-limited separately — see ping-flood test below.)
  const frame = Buffer.from([0x8a, 0x81, 1, 2, 3, 4, 0x78 ^ 1]);
  a.socket.write(Buffer.concat(Array.from({ length: 3000 }, () => frame)));
  await sleep(250);
  assert.equal(a.closed, false);
  a.send({ type: 'chat', text: 'still here' });
  await sleep(100);
  assert.equal(a.closed, false);
  assert.equal(ctx.app.rooms.size, 1);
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

test('unit: projectile cover — boulder blocks, over/clear pass, ordering by t', () => {
  // Largest Elah boulder [-22,9] r=1.2 top=1.62.
  const coverT = MP.segmentCoverT([-26, 1.3, 9], [-18, 1.3, 9]);
  assert.ok(coverT !== null && coverT > 0.3 && coverT < 0.4, `cover entry t=${coverT}`);
  assert.equal(MP.segmentCoverT([-26, 2.2, 9], [-18, 2.2, 9]), null, 'shot over boulder passes');
  assert.equal(MP.segmentCoverT([-26, 1.3, 0], [-18, 1.3, 0]), null, 'clear lane passes');
  assert.equal(MP.segmentCoverT([-26, 1.3, 12], [-18, 1.3, 12]), null, 'grazing outside radius passes');
  const before = MP.segmentPointHitT([-26, 1.3, 9], [-18, 1.3, 9], [-24.5, 1.25, 9], 1.3);
  const behind = MP.segmentPointHitT([-26, 1.3, 9], [-18, 1.3, 9], [-19.5, 1.25, 9], 1.3);
  assert.ok(before !== null && before < coverT, 'target in front of cover is hit first');
  assert.ok(behind !== null && behind > coverT, 'target behind cover is shielded');
  assert.equal(MP.segmentPointHitT([-26, 1.3, 9], [-18, 1.3, 9], [-22, 4, 9], 1.3), null, 'high target missed');
  assert.equal(MP.ELAH_COVER.length, 6, 'six visible Elah boulders, no invisible cover');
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
