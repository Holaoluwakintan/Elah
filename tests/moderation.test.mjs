import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startApp, guestCookie, wsConnect, sleep } from './ws_test_client.mjs';

const require = createRequire(import.meta.url);
const { containsBlockedTerm, isReservedName, ModerationStore, trimReports, trimActions, trimScoreFlags, cleanNote } = require('../server/moderation.js');
const { cleanDisplayName, cleanChatText, parseCookies, RateLimiter } = require('../server/security.js');
const ADMIN = 'local-admin-token-at-least-32-characters';

test('moderation filters catch separator/leet/reserved variants without blocking ordinary names', () => {
  assert.equal(containsBlockedTerm('f u c k'), true);
  assert.equal(containsBlockedTerm('sh1t'), true);
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
  assert.equal(containsBlockedTerm('Kyson'), false);
  assert.equal(containsBlockedTerm('retardant'), false);
  assert.equal(containsBlockedTerm("the sky's blue"), false);
  assert.equal(containsBlockedTerm('k y s'), true);
  assert.equal(isReservedName('Admin1'), true);
  assert.equal(isReservedName('ELAH Staff'), true);
  assert.equal(cleanDisplayName('Admin1'), null);
  assert.equal(cleanDisplayName('Olaoluwa'), 'Olaoluwa');
  for (const ok of ['Modupe', 'Model', 'Modern', 'Supporter', 'Elahi', 'Modupeola', 'Gideon']) assert.equal(isReservedName(ok), false, ok);
  for (const bad of ['admin', 'mod', 'official', 'admin team', 'mod_ola', 'support123']) assert.equal(isReservedName(bad), true, bad);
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
  // Main deleted: backup recovers instead of silently resetting sanctions.
  fs.rmSync(path.join(dir, 'moderation.json'));
  const recovered = new ModerationStore(dir);
  assert.equal(recovered.healthy, true);
  assert.ok(recovered.snapshot().reports.length >= 1, 'reports recovered from backup');
  const reopened = new ModerationStore(dir);
  assert.equal(reopened.snapshot().reports[0].id, report.id);
});

test('admin API is 404 unless local opt-in + token; reports persist and actions enforce', async t => {
  const off = await startApp(t, { moderationAdmin: false, adminToken: ADMIN });
  assert.equal((await fetch(off.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': ADMIN } })).status, 404);

  const multi = await startApp(t, { moderationAdmin: true, adminToken: 'é'.repeat(32) });
  assert.equal((await fetch(multi.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': 'a'.repeat(32) } })).status, 404);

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

test('report/action caps evict closed/inert records before open reports or active sanctions', () => {
  const reports = [
    { id: 'open-1', status: 'open' }, { id: 'done-1', status: 'resolved' },
    { id: 'open-2', status: 'open' }, { id: 'done-2', status: 'dismissed' },
    { id: 'open-3', status: 'open' },
  ];
  assert.deepEqual(trimReports(reports, 3).map(r => r.id), ['open-1', 'open-2', 'open-3']);
  assert.equal(trimReports(reports, 2).length, 2); // bound still holds when all open
  const now = 10_000;
  const actions = [
    { id: 'block', action: 'block', targetNameKey: 'bob', targetSessionHash: '', expiresAt: null },
    { id: 'expired', action: 'mute', targetNameKey: 'amy', targetSessionHash: '', expiresAt: 5_000 },
    { id: 'unmute-inert', action: 'unmute', targetNameKey: 'amy', targetSessionHash: '', expiresAt: null },
    { id: 'mute', action: 'mute', targetNameKey: 'cy', targetSessionHash: '', expiresAt: 99_000 },
    { id: 'unmute-live', action: 'unmute', targetNameKey: 'cy', targetSessionHash: '', expiresAt: null },
  ];
  // Expired mute + its now-inert unmute go first; the permanent block,
  // the live mute and the unmute cancelling it all survive.
  assert.deepEqual(trimActions(actions, 3, now).map(a => a.id), ['block', 'mute', 'unmute-live']);
  const flags = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`s${i}`, { flaggedAt: i }]));
  assert.deepEqual(Object.keys(trimScoreFlags(flags, 2)), ['s3', 's4']);
  assert.deepEqual(trimScoreFlags({ 'bad\nid': { flaggedAt: 1 }, ok: { flaggedAt: 2 } }), { ok: { flaggedAt: 2 } });
});

test('duplicate open reports dedupe; spoofing characters are stripped; snapshot limit clamps', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-dedupe-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  const input = { roomCode: 'ABCD2345', reporterName: 'Alice', reporterSessionId: 'a-session', targetName: 'Bob', targetSessionId: 'b-session', reason: 'chat', at: 1000 };
  const first = store.addReport(input);
  const again = store.addReport({ ...input, at: 2000 });
  assert.equal(again.id, first.id); assert.equal(again.deduped, true);
  assert.equal(store.snapshot().reports.length, 1);
  // A different reason is a different report; closing re-opens the slot.
  assert.notEqual(store.addReport({ ...input, reason: 'griefing' }).id, first.id);
  store.setReportStatus(first.id, 'resolved', 'reviewed', 3000);
  assert.notEqual(store.addReport(input).id, first.id);
  assert.equal(store.snapshot(0).reports.length, 1); // slice(-0) must not dump the store
  assert.equal(store.snapshot(NaN).reports.length, 3);
  assert.equal(cleanChatText('hi\u202ethere\u200b warrior'), 'hithere warrior');
  assert.equal(cleanChatText('\u200b\u202e'), null);
  assert.equal(cleanNote('look\u2066here'), 'lookhere');
  assert.deepEqual(parseCookies('elah_session=real; elah_session=planted'), { elah_session: 'real' });
  const limiter = new RateLimiter({ now: () => 1000 });
  assert.equal(limiter.hit('k', 1, NaN).ok, true); // NaN window cannot wedge the bucket
  assert.equal(limiter.hit('k', 1, NaN).ok, false);
  assert.equal(limiter.hit('k2', undefined, 1000).ok, false); // missing limit fails closed
});
