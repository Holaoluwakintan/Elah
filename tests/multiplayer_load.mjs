// Phase 8 local load/abuse measurement (not part of npm test).
// Run: npm run test:mp-load
// Spins an ephemeral online-dev server on 127.0.0.1 with raised local
// caps (same-IP test clients), fills co-op rooms, bursts state intents,
// then disconnect-storms half the clients and resumes them. Prints
// measured numbers; asserts the server stays responsive and consistent.
import assert from 'node:assert/strict';
import { startApp, guestCookie, wsConnect, sleep } from './ws_test_client.mjs';

const ROOMS = 16;
const PER_ROOM = 4;
const STATE_BURST = 25;

const t = { after(fn) { this.fn = fn; } };
const started = Date.now();
const ctx = await startApp(t, {
  waveDelayMs: 20, nextWaveDelayMs: 20, respawnMs: 1000, reconnectGraceMs: 5000,
  maxRooms: 64, apiRateLimit: 100000, sessionRateLimit: 100000, maxWsClients: 256, maxWsPerIp: 256, wsConnectLimit: 10000,
});

const rooms = [];
for (let r = 0; r < ROOMS; r++) {
  const members = [];
  for (let i = 0; i < PER_ROOM; i++) {
    const cookie = await guestCookie(ctx);
    const ws = await wsConnect(ctx, { cookie });
    members.push({ ws, cookie, name: `R${r}P${i}` });
  }
  members[0].ws.send({ type: 'create_room', name: members[0].name, mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await members[0].ws.waitFor(m => m.type === 'room_joined');
  for (let i = 1; i < PER_ROOM; i++) {
    members[i].ws.send({ type: 'join_room', code: joined.room.code, name: members[i].name, hero: 'benaiah' });
    await members[i].ws.waitFor(m => m.type === 'room_joined');
  }
  for (let i = 1; i < PER_ROOM; i++) members[i].ws.send({ type: 'update_lobby', ready: true });
  await members[0].ws.waitFor(m => m.type === 'lobby_updated' && m.room.players.every(p => p.ready));
  members[0].ws.send({ type: 'start_game' });
  await members[0].ws.waitFor(m => m.type === 'server_wave_spawn');
  rooms.push({ code: joined.room.code, members });
}
const setupMs = Date.now() - started;

// State burst: every client sends 25 sequenced state intents.
const burstStart = Date.now();
let sent = 0;
for (const { members } of rooms) {
  for (const { ws } of members) {
    for (let i = 0; i < STATE_BURST; i++) {
      ws.send({ type: 'state', seq: ws.nextSeq(), pos: [-3 + (i % 5) * 0.1, 0, 10 - i * 0.05], yaw: Math.PI, anim: 'Jog_Fwd_Loop' });
      sent++;
    }
  }
}
await sleep(1500);
const burstMs = Date.now() - burstStart;
let received = 0;
for (const { members } of rooms) for (const { ws } of members) received += ws.messages.length;
const mem = process.memoryUsage();

// Disconnect storm: half the clients vanish, then resume same sessions.
const stormStart = Date.now();
const dropped = [];
for (const room of rooms) {
  for (let i = 2; i < PER_ROOM; i++) {
    room.members[i].ws.destroy();
    dropped.push({ room, member: room.members[i] });
  }
}
await sleep(400);
let resumed = 0;
for (const { room, member } of dropped) {
  const ws = await wsConnect(ctx, { cookie: member.cookie });
  ws.seq = member.ws.seq;
  ws.send({ type: 'resume_room', code: room.code, name: member.name, hero: 'benaiah' });
  const msg = await ws.waitFor(m => m.type === 'room_resumed');
  assert.equal(msg.snapshot.room.state, 'playing');
  member.ws = ws;
  resumed++;
}
const stormMs = Date.now() - stormStart;

// Server still healthy and rooms consistent.
const health = await (await fetch(ctx.base + '/healthz')).json();
assert.equal(health.ok, true);
assert.equal(ctx.app.rooms.size, ROOMS);
for (const room of ctx.app.rooms.values()) assert.equal(room.players.size, PER_ROOM);

console.log(JSON.stringify({
  rooms: ROOMS, clients: ROOMS * PER_ROOM, setupMs,
  stateIntentsSent: sent, burstMs, messagesBufferedAtClients: received,
  disconnectStorm: dropped.length, resumed, stormMs,
  heapUsedMB: +(mem.heapUsed / 1048576).toFixed(1),
  rssMB: +(mem.rss / 1048576).toFixed(1),
  totalMs: Date.now() - started,
}, null, 2));

for (const { members } of rooms) for (const { ws } of members) ws.destroy();
await t.fn();
console.log('mp-load OK');
