import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startApp, guestCookie, wsConnect, sleep } from './ws_test_client.mjs';

const require = createRequire(import.meta.url);
const { containsBlockedTerm, isReservedName, ModerationStore } = require('../server/moderation.js');
const { cleanDisplayName, cleanChatText } = require('../server/security.js');
const ADMIN = 'local-admin-token-at-least-32-characters';

test('moderation filters catch separator/leet/reserved variants without blocking ordinary names', () => {
  assert.equal(containsBlockedTerm('f u c k'), true);
  assert.equal(containsBlockedTerm('sh1t'), true);
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
  assert.equal(isReservedName('Admin1'), true);
  assert.equal(isReservedName('ELAH Staff'), true);
  assert.equal(cleanDisplayName('Admin1'), null);
  assert.equal(cleanDisplayName('Olaoluwa'), 'Olaoluwa');
  assert.equal(cleanChatText('hello warrior'), 'hello warrior');
  assert.equal(cleanChatText('f.u.c.k'), null);
});

test('moderation store persists reports/actions and expiry/unmute semantics', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  const report = store.addReport({ roomCode: 'ABCD2345', reporterName: 'Alice', reporterSessionId: 'a-session', targetName: 'Bob', targetSessionId: 'b-session', reason: 'chat', at: 1000 });
  assert.ok(report.reporterSessionHash && !JSON.stringify(report).includes('a-session'));
  store.addAction({ action: 'mute', targetName: 'Bob', minutes: 10, at: 1000 });
  assert.equal(store.isMuted({ name: 'Bob' }, 2000), true);
  assert.equal(store.isMuted({ name: 'Bob' }, 1000 + 11 * 60000), false);
  store.addAction({ action: 'block', targetName: 'Bob', at: 2000 });
  assert.equal(store.isBlocked({ name: 'Bob' }, 3000), true);
  store.addAction({ action: 'unblock', targetName: 'Bob', at: 4000 });
  assert.equal(store.isBlocked({ name: 'Bob' }, 5000), false);
  const reopened = new ModerationStore(dir);
  assert.equal(reopened.snapshot().reports[0].id, report.id);
});

test('admin API is 404 unless local opt-in + token; reports persist and actions enforce', async t => {
  const off = await startApp(t, { moderationAdmin: false, adminToken: ADMIN });
  assert.equal((await fetch(off.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': ADMIN } })).status, 404);

  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN });
  assert.equal((await fetch(ctx.base + '/api/admin/moderation')).status, 404);
  const adminHeaders = { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' };
  const cookieA = await guestCookie(ctx);
  const cookieB = await guestCookie(ctx);
  const a = await wsConnect(ctx, { cookie: cookieA });
  const b = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  const joinedB = await b.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'chat', text: 'f.u.c.k' });
  const blockedChat = await b.waitFor(m => m.type === 'error');
  assert.match(blockedChat.message, /filter/);
  a.send({ type: 'report_player', targetId: joinedB.playerId, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');

  const listRes = await fetch(ctx.base + '/api/admin/moderation', { headers: adminHeaders });
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.equal(list.reports.length, 1);
  assert.equal(list.reports[0].targetName, 'Bob');
  assert.ok(!JSON.stringify(list).includes('elah_session'));

  const muteRes = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ action: 'mute', targetName: 'Bob', minutes: 60, note: 'test mute' }),
  });
  assert.equal(muteRes.status, 201);
  b.send({ type: 'chat', text: 'hello' });
  const muted = await b.waitFor(m => m.type === 'error');
  assert.match(muted.message, /muted/);

  const resolveRes = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ action: 'resolve_report', reportId: list.reports[0].id, note: 'reviewed' }),
  });
  assert.equal((await resolveRes.json()).report.status, 'resolved');

  // Leaderboard review: hide/restore and flag without deleting.
  ctx.app.store.addScore({ id: 'score-1', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, verified: true, date: '2026-12-23' });
  assert.equal(ctx.app.store.listScores().length, 1);
  const hideRes = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ action: 'hide_score', scoreId: 'score-1', note: 'review' }),
  });
  assert.equal(hideRes.status, 200);
  assert.equal(ctx.app.store.listScores().length, 0);
  assert.equal(ctx.app.store.adminListScores()[0].hidden, true);
  await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ action: 'flag_score', scoreId: 'score-1', note: 'check replay' }),
  });
  const after = await (await fetch(ctx.base + '/api/admin/moderation', { headers: adminHeaders })).json();
  assert.ok(after.scoreFlags['score-1']);
  await sleep(10);
});

test('admin API rate-limits auth guessing and audits successful mutations', async t => {
  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN, adminAuthRateLimit: 3, adminRateLimit: 50 });
  for (let i = 0; i < 3; i++)
    assert.equal((await fetch(ctx.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': 'wrong-token-wrong-token-wrong-token-1' } })).status, 404);
  const limited = await fetch(ctx.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': 'wrong-token-wrong-token-wrong-token-1' } });
  assert.equal(limited.status, 429); assert.ok(limited.headers.get('retry-after'));
  // Correct token still works (separate bucket) and mutations are audited.
  const headers = { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' };
  const mute = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers, body: JSON.stringify({ action: 'mute', targetName: 'Bob', minutes: 5, note: 'test' }) });
  assert.equal(mute.status, 201);
  const snap = await (await fetch(ctx.base + '/api/admin/moderation', { headers })).json();
  assert.equal(snap.audit.length, 1);
  assert.equal(snap.audit[0].action, 'mute'); assert.match(snap.audit[0].detail, /Bob/);
  assert.ok(!JSON.stringify(snap.audit).includes(ADMIN));
  // Audit survives reopen; pre-audit stores (no audit key) still load.
  const reopened = new ModerationStore(ctx.dataDir);
  assert.equal(reopened.snapshot().audit.length, 1);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-old-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'moderation.json'), JSON.stringify({ version: 1, reports: [], actions: [], scoreFlags: {} }));
  assert.deepEqual(new ModerationStore(dir).snapshot().audit, []);
});
