import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startApp, guestCookie, wsConnect, sleep } from './ws_test_client.mjs';

const require = createRequire(import.meta.url);
const { containsBlockedTerm, identityNameKey, isReservedName, ModerationStore, trimReports, trimActions, trimScoreFlags, cleanNote, sessionHash, MAX_ACTIONS, MAX_REPORTS } = require('../server/moderation.js');
const { cleanDisplayName, cleanChatText, parseCookies, RateLimiter } = require('../server/security.js');
const { LeaderboardStore } = require('../server/store.js');
const { executeAdminAction } = require('../server/admin_actions.js');
const execFileAsync = promisify(execFile);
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
  // §76 lowercase reserved compounds, inflections, upsilon homoglyph.
  for (const n of ['adminteam','officialelah','officialteam','modteam','staffteam','supportteam','elahteam','blossomteam','teamadmin','theadmin','realadmin','sysadmin','devteam']) assert.equal(isReservedName(n), true, n);
  for (const t of ['fucks','fucked','fuckers','shits','bastards','pussies','niggers','faggots','retards','motherfuckers','f\u03c5ck']) assert.equal(containsBlockedTerm(t), true, t);
  for (const t of ['classes','glass','retardant','hello friend']) assert.equal(containsBlockedTerm(t), false, t);
  // §78 trailing leet punctuation glued a letter onto the term; leading
  // digits impersonated reserved names. Ordinary exclamations stay allowed.
  for (const t of ['fuck!','shit!','bitch!','kys!','fucking!','kill yourself!','Fuck1','Shit1','Bitch7']) assert.equal(containsBlockedTerm(t), true, t);
  for (const t of ['hello friend!','shiitake mushrooms!','Dickens']) assert.equal(containsBlockedTerm(t), false, t);
  assert.equal(isReservedName('123admin'), true);
  assert.equal(isReservedName('123ola'), false);
  for (const bad of ['admin', 'mod', 'official', 'admin team', 'mod_ola', 'support123']) assert.equal(isReservedName(bad), true, bad);
  assert.equal(cleanChatText('hello warrior'), 'hello warrior');
  assert.equal(cleanChatText('f.u.c.k'), null);
  // §51 homoglyphs cannot impersonate reserved names or evade profanity.
  assert.equal(cleanDisplayName('\u0430dmin'), null);
  assert.equal(cleanDisplayName('EL\u0410H'), null);
  assert.equal(cleanChatText('sh\u0456t'), null);
  assert.equal(cleanDisplayName('Modupe'), 'Modupe');
  assert.equal(cleanDisplayName('Olaoluwa'), 'Olaoluwa');
  assert.equal(cleanDisplayName('M\u1ecd\u0301d\u00fap\u1eb9\u0301'), 'M\u1ecd\u0301d\u00fap\u1eb9\u0301');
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
  assert.equal(after.leaderboard[0].flagged, true, 'admin row carries flagged state');
  assert.equal(after.leaderboard[0].kills, 10);
  const byLevel = await (await fetch(ctx.base + '/api/admin/moderation?level=1&limit=10&offset=0', { headers: adminHeaders })).json();
  assert.deepEqual(byLevel.leaderboard.map(r => r.id), ['score-1']);
  assert.equal(byLevel.leaderboardLevel, 1);
  assert.equal((await fetch(ctx.base + '/api/admin/moderation?level=37', { headers: adminHeaders })).status, 400);
  assert.equal((await fetch(ctx.base + '/api/admin/moderation?limit=0', { headers: adminHeaders })).status, 400);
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
  assert.deepEqual(trimScoreFlags({ 'bad\nid': { flaggedAt: 1 }, ok: { flaggedAt: 2 } }), { ok: { flaggedAt: 2, note: '' } });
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
  assert.deepEqual(parseCookies('elah_session=real; elah_session=planted'), {}); // §71 duplicate dropped
  assert.equal(parseCookies('x='+'a'.repeat(5000)+'; elah_session=real').elah_session,'real');
  const limiter = new RateLimiter({ now: () => 1000 });
  assert.equal(limiter.hit('k', 1, NaN).ok, true); // NaN window cannot wedge the bucket
  assert.equal(limiter.hit('k', 1, NaN).ok, false);
  assert.equal(limiter.hit('k2', undefined, 1000).ok, false); // missing limit fails closed
});


test('admin mutation+audit commit atomically; persist failure rolls both back', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-atomic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  const report = moderation.addReport({ reporterName: 'Alice', reporterSessionId: 'a', targetName: 'Bob', targetSessionId: 'b', reason: 'chat', at: 1000 });
  const out = executeAdminAction({ moderation, store, action: 'resolve_report', reportId: report.id, note: 'reviewed', at: 2000 });
  assert.equal(out.body.report.status, 'resolved');
  assert.equal(moderation.snapshot().audit.length, 1, 'mutation and audit in one commit');
  assert.equal(moderation.snapshot().audit[0].action, 'resolve_report');
  // Break persistence: neither the mute nor its audit may survive.
  fs.rmSync(path.join(dir, 'moderation.json'));
  fs.mkdirSync(path.join(dir, 'moderation.json'));
  assert.throws(() => executeAdminAction({ moderation, store, action: 'mute', targetName: 'Bob', minutes: 60, at: 3000 }));
  assert.equal(moderation.isMuted({ name: 'Bob' }, 4000), false, 'failed persist: mutation rolled back');
  assert.equal(moderation.snapshot().audit.length, 1, 'failed persist: no orphan audit entry');
  assert.equal(moderation.snapshot().actions.length, 0);
});

test('admin not-found persists nothing; idempotency replays without re-applying', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-idem-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  store.addScore({ id: 'score-1', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, verified: true, date: '2026-12-23' });
  const filesBefore = ['moderation.json', 'moderation.json.bak', 'leaderboard.json', 'leaderboard.json.bak']
    .map(f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } });
  for (const fields of [
    { action: 'resolve_report', reportId: 'missing' },
    { action: 'hide_score', scoreId: 'missing' },
    { action: 'restore_score', scoreId: 'missing' },
    { action: 'flag_score', scoreId: 'missing' },
    { action: 'unflag_score', scoreId: 'missing' },
  ]) {
    assert.throws(() => executeAdminAction({ moderation, store, at: 1000, ...fields }),
      e => e.status === 404, fields.action);
  }
  const filesAfter = ['moderation.json', 'moderation.json.bak', 'leaderboard.json', 'leaderboard.json.bak']
    .map(f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return null; } });
  assert.deepEqual(filesAfter, filesBefore, 'not-found admin actions write no file');
  assert.equal(moderation.snapshot().audit.length, 0);
  assert.equal(moderation.pendingIntentCount, 0, 'no intent left by not-found hide');

  const t0 = Date.now();
  const mute = { moderation, store, action: 'mute', targetName: 'Bob', minutes: 60, note: 'spam', at: t0, idempotencyKey: 'mute-bob-0001' };
  const first = executeAdminAction(mute);
  const replay = executeAdminAction({ ...mute, at: t0 + 1000 });
  assert.equal(replay.replayed, true);
  assert.equal(replay.body.action.id, first.body.action.id, 'replay returns the stored result');
  assert.equal(moderation.snapshot().actions.length, 1, 'replay does not re-apply');
  assert.equal(moderation.snapshot().audit.length, 1, 'replay does not re-audit');
  assert.throws(() => executeAdminAction({ ...mute, minutes: 61 }),
    e => e.status === 409, 'same key, different request conflicts');
  assert.throws(() => executeAdminAction({ ...mute, idempotencyKey: 'short' }),
    e => e.status === 400, 'short idempotency key refused');

  const hide = { moderation, store, action: 'hide_score', scoreId: 'score-1', at: t0 + 2000, idempotencyKey: 'hide-score-01' };
  assert.equal(executeAdminAction(hide).body.score.hidden, true);
  assert.equal(executeAdminAction({ ...hide, at: t0 + 3000 }).replayed, true);
  assert.equal(moderation.snapshot().audit.filter(a => a.action === 'hide_score').length, 1);
  assert.equal(moderation.pendingIntentCount, 0);
  // Idempotency survives reopen (stored in the same commit).
  const reopened = new ModerationStore(dir);
  assert.equal(executeAdminAction({ ...mute, moderation: reopened, at: t0 + 4000 }).replayed, true);
});

test('hide/restore pending intent reconciles after crash in either window', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-intent-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let moderation = new ModerationStore(dir);
  let store = new LeaderboardStore(dir);
  store.addScore({ id: 'score-1', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, verified: true, date: '2026-12-23' });
  // Crash window 1: intent durable, leaderboard untouched.
  moderation.beginScoreVisibilityIntent({ action: 'hide_score', scoreId: 'score-1', hidden: true, at: 1000, idempotencyKey: 'hide-crash-01', fingerprint: 'f'.repeat(64) });
  moderation = new ModerationStore(dir); store = new LeaderboardStore(dir);
  assert.equal(moderation.pendingIntentCount, 1);
  assert.equal(store.getScore('score-1').hidden, undefined);
  assert.equal(moderation.reconcileScoreVisibilityIntents(store), 1);
  assert.equal(store.getScore('score-1').hidden, true, 'reconcile rolls the intent forward');
  assert.equal(moderation.snapshot().audit.filter(a => a.action === 'hide_score').length, 1);
  assert.equal(moderation.pendingIntentCount, 0);
  // Crash window 2: leaderboard written, audit not yet.
  const begun = moderation.beginScoreVisibilityIntent({ action: 'restore_score', scoreId: 'score-1', hidden: false, at: 2000, fingerprint: 'e'.repeat(64) });
  store.setScoreHidden('score-1', false);
  moderation = new ModerationStore(dir); store = new LeaderboardStore(dir);
  assert.equal(moderation.pendingIntentCount, 1);
  moderation.reconcileScoreVisibilityIntents(store);
  assert.equal(store.getScore('score-1').hidden, false);
  assert.equal(moderation.snapshot().audit.filter(a => a.action === 'restore_score').length, 1, 'audit completed exactly once');
  void begun;
  // Intent for a vanished score: dropped, no audit for a non-mutation.
  moderation.beginScoreVisibilityIntent({ action: 'hide_score', scoreId: 'gone', hidden: true, at: 3000, fingerprint: 'd'.repeat(64) });
  moderation.reconcileScoreVisibilityIntents(store);
  assert.equal(moderation.pendingIntentCount, 0);
  assert.equal(moderation.snapshot().audit.length, 2);
});

test('CLI takes the instance lock, reconciles, and honours idempotency key', async t => {
  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN });
  const cli = (args, env = {}) => execFileAsync(process.execPath,
    [path.join(process.cwd(), 'scripts/moderation_admin.js'), ...args],
    { env: { ...process.env, ELAH_MODERATION_ADMIN: '1', ELAH_DATA_DIR: ctx.dataDir, ...env } });
  // Server owns the data dir: CLI refuses instead of racing it.
  await assert.rejects(cli(['list']), e => /another ELAH instance owns/.test(e.stderr));
  await ctx.app.shutdown();
  const listed = JSON.parse((await cli(['list'])).stdout);
  assert.ok(Array.isArray(listed.reports));
  const env = { ELAH_IDEMPOTENCY_KEY: 'cli-mute-bob-1' };
  const first = JSON.parse((await cli(['mute', 'Bob', '60', 'spam'], env)).stdout);
  const replay = JSON.parse((await cli(['mute', 'Bob', '60', 'spam'], env)).stdout);
  assert.equal(replay.action.id, first.action.id, 'CLI retry replays, does not re-apply');
  const after = JSON.parse((await cli(['list'])).stdout);
  assert.equal(after.actions.length, 1);
  assert.equal(after.audit.length, 1);
  await assert.rejects(cli(['hide-score', 'missing']), e => /Score not found/.test(e.stderr));
});


test('admin API works with online off; public API stays closed', async t => {
  const ctx = await startApp(t, { online: false, moderationAdmin: true, adminToken: ADMIN });
  const headers = { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' };
  assert.equal((await fetch(ctx.base + '/api/admin/moderation', { headers })).status, 200);
  const mute = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers,
    body: JSON.stringify({ action: 'mute', targetName: 'Bob', minutes: 5, idempotencyKey: 'offline-mute-01' }),
  });
  assert.equal(mute.status, 201);
  const replay = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST', headers,
    body: JSON.stringify({ action: 'mute', targetName: 'Bob', minutes: 5, idempotencyKey: 'offline-mute-01' }),
  });
  assert.equal((await replay.json()).idempotentReplay, true);
  assert.equal((await fetch(ctx.base + '/api/leaderboard')).status, 503, 'online API remains disabled');
});


test('§51 admin scores: chapter filter and offset reach retained rows beyond global 200', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-admin-scores-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  store.data.scores = [
    ...Array.from({ length: 250 }, (_, i) => ({ id: 's' + i, name: 'Warrior' + i, level: 1, kills: 250 - i, time: 60, hidden: false })),
    { id: 'deep', name: 'DeepChapter', level: 30, kills: 1, time: 90, hidden: false },
  ];
  assert.equal(store.adminListScores(200).some(r => r.id === 'deep'), false);
  assert.deepEqual(store.adminListScores(1000, 30).map(r => r.id), ['deep']);
  assert.equal(store.adminListScores(10, null, 245).some(r => r.id === 'deep'), true);
});

test('closed reports refuse 409; idempotent replay of the closing action still returns', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-closed-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  const report = moderation.addReport({ reporterName: 'Alice', reporterSessionId: 'a', targetName: 'Bob', targetSessionId: 'b', reason: 'chat', at: 1000 });
  const close = { moderation, store, action: 'resolve_report', reportId: report.id, note: 'reviewed', at: 2000, idempotencyKey: 'close-report-01' };
  const first = executeAdminAction(close);
  assert.equal(first.body.report.status, 'resolved');
  // Replay (same key + same request) returns the stored result, even
  // though the report is now closed.
  const replay = executeAdminAction({ ...close, at: 3000 });
  assert.equal(replay.replayed, true);
  assert.equal(replay.body.report.resolvedAt, 2000);
  // Any new attempt to close it again refuses 409 and changes nothing.
  for (const fields of [
    { action: 'dismiss_report', reportId: report.id, note: 'changed my mind', at: 4000 },
    { action: 'resolve_report', reportId: report.id, note: 'reviewed', at: 4000 },
    { action: 'resolve_report', reportId: report.id, note: 'reviewed', at: 4000, idempotencyKey: 'close-report-02' },
  ]) {
    assert.throws(() => executeAdminAction({ moderation, store, ...fields }),
      e => e.status === 409 && /already closed/.test(e.message), fields.action);
  }
  const after = moderation.snapshot().reports[0];
  assert.equal(after.status, 'resolved');
  assert.equal(after.resolvedAt, 2000);
  assert.equal(after.resolution, 'reviewed');
  assert.equal(moderation.snapshot().audit.length, 1, 'refused re-close adds no audit entry');
  // Direct store path refuses too.
  assert.throws(() => moderation.setReportStatus(report.id, 'dismissed', 'x', 5000),
    e => e.status === 409);

  // Same contract over the HTTP admin API.
  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN });
  const seeded = ctx.app.moderation.addReport({ reporterName: 'Alice', reporterSessionId: 'a2', targetName: 'Bob', targetSessionId: 'b2', reason: 'chat', at: 1000 });
  const headers = { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' };
  const post = body => fetch(ctx.base + '/api/admin/moderation/action', { method: 'POST', headers, body: JSON.stringify(body) });
  const body = { action: 'dismiss_report', reportId: seeded.id, note: 'no action', idempotencyKey: 'api-close-0001' };
  assert.equal((await post(body)).status, 200);
  const apiReplay = await post(body);
  assert.equal(apiReplay.status, 200);
  assert.equal((await apiReplay.json()).idempotentReplay, true);
  assert.equal((await post({ action: 'resolve_report', reportId: seeded.id, note: 'reopen?' })).status, 409);
});

test('admin moderation paging: snapshot, API and CLI share limit/offset + totals', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-paging-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  for (let i = 0; i < 3; i++) {
    moderation.addReport({ reporterName: 'Alice' + i, reporterSessionId: 'a' + i, targetName: 'Bob', targetSessionId: 'b', reason: 'chat', at: 1000 + i });
    store.addScore({ id: 'score-' + i, name: 'Bob' + i, hero: 'david', level: 1, kills: 10 - i, time: 60, verified: true, date: '2026-12-23' });
  }
  moderation.addAction({ action: 'mute', targetName: 'Bob', minutes: 5, at: 2000 });
  moderation.addAction({ action: 'block', targetName: 'Cy', minutes: 5, at: 3000 });
  moderation.recordAudit({ action: 'mute', at: 2000 });
  moderation.recordAudit({ action: 'block', at: 3000 });

  const page1 = moderation.snapshot(2, 0);
  assert.equal(page1.reports.length, 2);
  assert.equal(page1.reports[0].reporterName, 'Alice2', 'newest first');
  assert.deepEqual(page1.totals, { reports: 3, actions: 2, audit: 2, scoreFlags: 0, pendingIntents: 0 });
  assert.equal(page1.limit, 2); assert.equal(page1.offset, 0);
  const page2 = moderation.snapshot(2, 2);
  assert.deepEqual(page2.reports.map(r => r.reporterName), ['Alice0']);
  assert.equal(page2.actions.length, 0);
  assert.equal(page2.totals.reports, 3, 'totals describe the whole queue, not the page');
  assert.equal(moderation.snapshot(2, 99).reports.length, 0);
  assert.equal(moderation.snapshot().reports.length, 3, 'default page still covers small queues');

  // API: one limit/offset pages moderation sections and leaderboard.
  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN });
  for (let i = 0; i < 3; i++) {
    ctx.app.moderation.addReport({ reporterName: 'Alice' + i, reporterSessionId: 'x' + i, targetName: 'Bob', targetSessionId: 'y', reason: 'chat', at: 1000 + i });
    ctx.app.store.addScore({ id: 'api-score-' + i, name: 'Bob' + i, hero: 'david', level: 1, kills: 10 - i, time: 60, verified: true, date: '2026-12-23' });
  }
  const headers = { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1' };
  const apiPage = await (await fetch(ctx.base + '/api/admin/moderation?limit=2&offset=1', { headers })).json();
  assert.equal(apiPage.reports.length, 2);
  assert.equal(apiPage.reports[0].reporterName, 'Alice1');
  assert.equal(apiPage.leaderboard.length, 2);
  assert.equal(apiPage.limit, 2); assert.equal(apiPage.offset, 1);
  assert.equal(apiPage.totals.reports, 3);
  assert.equal(apiPage.totals.leaderboard, 3);
  assert.equal(apiPage.leaderboardTotal, 3);
  assert.equal((await fetch(ctx.base + '/api/admin/moderation?offset=-1', { headers })).status, 400);
  assert.equal((await fetch(ctx.base + '/api/admin/moderation?offset=abc', { headers })).status, 400);
  assert.equal((await fetch(ctx.base + '/api/admin/moderation?limit=1001', { headers })).status, 400);

  // CLI: list [level] [limit] [offset] with the same totals contract.
  const cli = args => execFileAsync(process.execPath,
    [path.join(process.cwd(), 'scripts/moderation_admin.js'), ...args],
    { env: { ...process.env, ELAH_MODERATION_ADMIN: '1', ELAH_DATA_DIR: dir } });
  const listed = JSON.parse((await cli(['list', '1', '2', '1'])).stdout);
  assert.equal(listed.reports.length, 2);
  assert.equal(listed.reports[0].reporterName, 'Alice1');
  assert.equal(listed.leaderboard.length, 2);
  assert.equal(listed.limit, 2); assert.equal(listed.offset, 1);
  assert.equal(listed.totals.reports, 3);
  assert.equal(listed.totals.leaderboard, 3);
  await assert.rejects(cli(['list', '1', '0']), e => /limit must be 1-1000/.test(e.stderr));
  await assert.rejects(cli(['list', '1', '2', 'x']), e => /non-negative integers/.test(e.stderr));

  // UI wiring: paging controls + totals + closed reports lose their buttons.
  const uiJs = fs.readFileSync(new URL('../js/moderation-dev.js', import.meta.url), 'utf8');
  const uiHtml = fs.readFileSync(new URL('../moderation-dev.html', import.meta.url), 'utf8');
  assert.match(uiHtml, /id="page-prev"/); assert.match(uiHtml, /id="page-next"/);
  assert.match(uiHtml, /id="page-limit"/); assert.match(uiHtml, /id="page-info"/);
  assert.match(uiJs, /limit=\$\{limit\}&offset=\$\{pageOffset\}/);
  assert.match(uiJs, /totals/);
  assert.match(uiJs, /r\.status==='open'/, 'closed reports render without resolve/dismiss');
});

async function makeRoomPair(ctx, i) {
  const a = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  const b = await wsConnect(ctx, { cookie: await guestCookie(ctx) });
  a.send({ type: 'create_room', name: 'Host' + i, mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Guest' + i, hero: 'benaiah' });
  const joinedB = await b.waitFor(m => m.type === 'room_joined');
  return { a, b, joinedB };
}

test('aggregate IP chat bucket (40/30s) applies across players, per-player limit intact', async t => {
  const ctx = await startApp(t, {});
  // Four hosts from one IP chat their per-player 10 each = aggregate 40.
  for (let i = 0; i < 4; i++) {
    const { a, b } = await makeRoomPair(ctx, i);
    for (let j = 0; j < 10; j++) a.send({ type: 'chat', text: `pair${i} message ${j}` });
    await a.waitFor(m => m.type === 'chat' && m.text === `pair${i} message 9`);
    if (i === 0) {
      a.send({ type: 'chat', text: 'one too many for this player' });
      const err = await a.waitFor(m => m.type === 'error');
      assert.match(err.message, /Chat rate limit/, 'per-player 10/30s still enforced');
    }
    a.destroy(); b.destroy(); await sleep(30);
  }
  // A fifth, fresh player from the same IP is aggregate-limited on
  // their very first chat (reconnect/new playerId cannot evade it).
  const { a, b } = await makeRoomPair(ctx, 4);
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'chat', text: 'first chat from a fresh player' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /Chat rate limit/, 'aggregate IP 40/30s enforced');
  assert.ok(!b.messages.some(m => m.type === 'chat'), 'aggregate-limited chat is not broadcast');
});

test('aggregate IP report bucket (20/60s) applies across players, per-player limit intact', async t => {
  const ctx = await startApp(t, {});
  const reasons = ['chat', 'name', 'griefing', 'cheating'];
  // Five reporters from one IP file 4 unique reports each = aggregate 20.
  // (§102 deduped repeats no longer eat the shared bucket.)
  for (let i = 0; i < 5; i++) {
    const { a, b, joinedB } = await makeRoomPair(ctx, i);
    for (const reason of reasons) {
      a.send({ type: 'report_player', targetId: joinedB.playerId, reason });
      await a.waitFor(m => m.type === 'report_received');
    }
    if (i === 0) {
      a.send({ type: 'report_player', targetId: joinedB.playerId, reason: 'chat' });
      await a.waitFor(m => m.type === 'report_received'); // deduped: no shared-bucket spend
      a.send({ type: 'report_player', targetId: joinedB.playerId, reason: 'chat' });
      await a.waitFor(m => m.type === 'report_received'); // §110 deduped ack charges no per-player bucket either
    }
    a.destroy(); b.destroy(); await sleep(30);
  }
  const { a, b, joinedB } = await makeRoomPair(ctx, 5);
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'report_player', targetId: joinedB.playerId, reason: 'chat' });
  const err = await a.waitFor(m => m.type === 'error');
  assert.match(err.message, /Report rate limit/, 'aggregate IP 20/60s enforced for a fresh player');
});

test('§56 non-Latin sanction identity, split-chunk profanity, trim resurrection', () => {
  assert.notEqual(identityNameKey('李雷'), '');
  assert.notEqual(identityNameKey('a李'), identityNameKey('a雷'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod56-'));
  const store = new ModerationStore(dir);
  store.addAction({ action: 'block', targetName: '李雷' });
  assert.equal(store.isBlocked({ name: '李雷', sessionId: 'sess123' }), true);
  assert.equal(store.isBlocked({ name: '韩梅', sessionId: 'other' }), false);
  for (const bad of ['Fu Ck', 'f uck', 'fu ck', 'sh it', 'b itch', 'kill your self']) {
    assert.equal(containsBlockedTerm(bad), true, bad);
    assert.equal(cleanChatText(bad), null, bad);
  }
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
  assert.equal(containsBlockedTerm('Kyson'), false);
  const hash = require('node:crypto').createHash('sha256').update('victim-session').digest('hex');
  const actions = [
    { action: 'block', targetNameKey: 'bob', targetSessionHash: '', expiresAt: null },
    { action: 'unblock', targetNameKey: '', targetSessionHash: hash, expiresAt: null },
    { action: 'mute', targetNameKey: 'filler', targetSessionHash: '', expiresAt: null },
  ];
  const trimmed = trimActions(actions, 2);
  assert.ok(!trimmed.some(a => a.action === 'unblock'), '§67 hash-only unblock with no earlier hash sanction is inert (separate channels)');
  const many = Array.from({ length: 50000 }, (_, i) => ({ status: i % 2 ? 'open' : 'resolved' }));
  assert.equal(trimReports(many, 1000).length, 1000);
});


test('§57 limiter cap eviction; unblock permanence superseded by §59', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod57-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  store.addAction({ action: 'block', targetName: 'Alice', minutes: 0, at: 1000 });
  store.addAction({ action: 'unblock', targetName: 'Alice', minutes: 1, at: 2000 });
  assert.equal(store.isBlocked({ name: 'Alice' }, 3000), false);
  assert.equal(store.isBlocked({ name: 'Alice' }, 2000 + 61000), false, '§59: timed unblock no longer reactivates the sanction');
  const limiter = new RateLimiter({ now: () => 1000, maxKeys: 10 });
  for (let i = 0; i < 10; i++) limiter.hit('k' + i, 1, 60000);
  assert.equal(limiter.hit('new-legit', 1, 60000).ok, false, '§97 full limiter fails closed for new keys instead of evicting live buckets');
});

test('§59 unmute/unblock permanent; hide/flag replay survives score eviction', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod59-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  const t0 = Date.now();
  moderation.addAction({ action: 'block', targetName: 'Bob', at: t0 });
  const unblock = executeAdminAction({ moderation, store, action: 'unblock', targetName: 'Bob', minutes: 1440, at: t0, idempotencyKey: 'unblock-bob-59' });
  assert.equal(unblock.body.action.minutes, 0);
  assert.equal(unblock.body.action.expiresAt, null);
  assert.equal(moderation.isBlocked({ name: 'Bob' }, t0 + 25 * 3600e3), false);
  // A stored legacy timed un-action also stays permanent.
  moderation.addAction({ action: 'mute', targetName: 'Carol', at: t0 });
  moderation.data.actions.push({ id: 'legacy-unmute', action: 'unmute', targetName: 'Carol', targetNameKey: identityNameKey('Carol'), targetSessionHash: '', minutes: 1, note: '', actor: 'test', at: t0, expiresAt: t0 + 60000 });
  assert.equal(moderation.isMuted({ name: 'Carol' }, t0 + 25 * 3600e3), false);

  store.addScore({ id: 'score-59', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, verified: true, date: '2026-12-25' });
  const hide = { moderation, store, action: 'hide_score', scoreId: 'score-59', at: t0 + 1000, idempotencyKey: 'hide-score-59' };
  const flag = { moderation, store, action: 'flag_score', scoreId: 'score-59', at: t0 + 2000, idempotencyKey: 'flag-score-59' };
  assert.equal(executeAdminAction(hide).status, 200);
  assert.equal(executeAdminAction(flag).status, 200);
  store.data.scores = store.data.scores.filter(s => s.id !== 'score-59'); // retention eviction
  assert.equal(store.getScore('score-59'), null);
  assert.equal(executeAdminAction({ ...hide, at: t0 + 3000 }).replayed, true);
  assert.equal(executeAdminAction({ ...flag, at: t0 + 4000 }).replayed, true);
  assert.throws(() => executeAdminAction({ moderation, store, action: 'hide_score', scoreId: 'score-59', at: t0 + 5000, idempotencyKey: 'hide-new-59x' }), e => e.status === 404);
});

test('§60 trimActions preserves unique active sanction over duplicates, linear at scale', () => {
  const now=10000;
  const acts=[
    {id:'exp',action:'mute',targetNameKey:'a',expiresAt:1},
    {id:'b',action:'mute',targetNameKey:'b',expiresAt:null},
    {id:'a1',action:'mute',targetNameKey:'a',expiresAt:null},
    {id:'a2',action:'mute',targetNameKey:'a',targetSessionHash:'h',expiresAt:null},
    {id:'h',action:'mute',targetSessionHash:'h',expiresAt:null},
    {id:'block',action:'block',targetNameKey:'a',expiresAt:null},
  ];
  const kept=trimActions(acts,4,now).map(a=>a.id);
  assert.ok(kept.includes('b'),kept.join(',')); assert.ok(kept.includes('block'));
  const many=Array.from({length:50000},(_,i)=>({id:String(i),action:'mute',targetNameKey:'k'+(i%100),expiresAt:null}));
  const t0=Date.now(); assert.equal(trimActions(many,2000,now).length,2000); assert.ok(Date.now()-t0<2000);
});

test('§61 exact-session sanctions, channel un-actions, trim identity sets', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod61-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  const hash = require('node:crypto').createHash('sha256').update('offender-session').digest('hex');
  const out = executeAdminAction({ moderation, store, action: 'mute', targetName: '', targetSessionHash: hash, minutes: 0, at: 1000, idempotencyKey: 'exact-mute-61' });
  assert.equal(out.status, 201);
  assert.equal(moderation.isMuted({ name: 'Bob', sessionId: 'offender-session' }, 2000), true);
  assert.equal(moderation.isMuted({ name: 'Bob', sessionId: 'innocent-session' }, 2000), false);
  assert.equal(moderation.isMuted({ name: 'Robert', sessionId: 'offender-session' }, 2000), true);
  moderation.addAction({ action: 'unmute', targetName: 'Anyone', at: 3000 });
  assert.equal(moderation.isMuted({ name: 'Anyone', sessionId: 'offender-session' }, 4000), true, 'name-only unmute does not cancel exact mute');
  moderation.addAction({ action: 'unmute', targetSessionHash: hash, at: 5000 });
  assert.equal(moderation.isMuted({ name: 'Anyone', sessionId: 'offender-session' }, 6000), false);
  const acts=[
    {id:'m1',action:'mute',targetNameKey:'bob',targetSessionHash:'h1',expiresAt:null},
    {id:'m2',action:'mute',targetNameKey:'bob',targetSessionHash:'h2',expiresAt:null},
    {id:'dup1',action:'block',targetNameKey:'zed',expiresAt:null},
    {id:'dup2',action:'block',targetNameKey:'zed',expiresAt:null},
  ];
  const kept=trimActions(acts,3,10000).map(a=>a.id);
  assert.ok(kept.includes('m1')&&kept.includes('m2'),kept.join(','));
  const ui=fs.readFileSync(new URL('../js/moderation-dev.js',import.meta.url),'utf8');
  assert.match(ui,/Mute exact session/); assert.match(ui,/targetSessionHash:b\.dataset\.hash/);
  const cli=fs.readFileSync(new URL('../scripts/moderation_admin.js',import.meta.url),'utf8');
  assert.match(cli,/mute-session/);
});

test('§62 cap fail-closed, restored bounds, proto flag, filter compounds', t => {
  const crypto = require('node:crypto');
  const hash = i => crypto.createHash('sha256').update('cap-' + i).digest('hex');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod62-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const actions = Array.from({ length: MAX_ACTIONS }, (_, i) => ({
    id: 'a' + i, action: 'block', targetName: '', targetSessionHash: hash(i),
    minutes: 0, note: '', actor: 'x', at: 1, expiresAt: null,
  }));
  fs.writeFileSync(path.join(dir, 'moderation.json'), JSON.stringify({
    version: 1,
    reports: [{ id: 'r1', status: 'open', at: 1, targetName: 'x'.repeat(100000), reason: { bad: 1 } }],
    actions, scoreFlags: {},
    audit: [{ action: 'x'.repeat(1000), at: 1, detail: 'y'.repeat(100000) }],
    adminIntents: [], idempotency: {},
  }));
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), JSON.stringify({
    version: 1,
    scores: [
      { id: 'ok', name: 'A', hero: 'david', level: 1, kills: 1, time: 60, date: '2026-12-25', extra: 'x'.repeat(10000) }, // §105 restored row meets per-level plausibility
      { id: 'bad', name: 'B', hero: 'x'.repeat(100000), level: 1, kills: 2, time: 1, date: { x: 1 } },
    ],
    usedNonces: {},
  }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  assert.equal(moderation.data.reports[0].targetName.length, 40);
  assert.equal(moderation.data.reports[0].reason, '');
  assert.equal(moderation.data.audit[0].detail.length, 160);
  assert.deepEqual(store.listScores().map(r => r.hero), ['david']);
  assert.equal('extra' in store.adminListScores()[0], false);
  assert.throws(
    () => executeAdminAction({ moderation, store, action: 'mute', targetName: 'NewOffender', minutes: 5, at: Date.now(), idempotencyKey: 'cap-mute-62' }),
    e => e.status === 503);
  assert.equal(moderation.data.actions.length, MAX_ACTIONS);
  assert.equal(moderation.isMuted({ name: 'NewOffender' }), false);
  assert.equal(moderation.data.audit.length, 1, 'refused action adds no audit entry');
  const flag = moderation.setScoreFlag('__proto__', true, 'x', Date.now());
  assert.equal(flag.flagged, true);
  assert.equal(Object.hasOwn(moderation.data.scoreFlags, '__proto__'), true);
  for (const w of ['FuckYou', 'motherfucker', 'bullshit', 'shithead', 'assholes', 'bitches']) {
    assert.equal(containsBlockedTerm(w), true, w);
  }
  for (const w of ['Kyson', 'retardant']) assert.equal(containsBlockedTerm(w), false, w);
  for (const w of ['AdminTeam', 'OfficialElah', 'ModeratorTeam', 'SystemAdmin', 'Admins', 'Moderators', 'SupportTeam']) {
    assert.equal(isReservedName(w), true, w);
  }
  for (const w of ['Modupe', 'Model', 'Modern', 'Supporter']) assert.equal(isReservedName(w), false, w);
});

test('§63 expired sanction does not wedge capacity; derivatives blocked', t => {
  const crypto = require('node:crypto');
  const hash = i => crypto.createHash('sha256').update('cap63-' + i).digest('hex');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod63-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = Date.now();
  const actions = [
    { id:'perm', action:'block', targetName:'Alice', targetNameKey:'alice', targetSessionHash:'', minutes:0, note:'', actor:'x', at:1, expiresAt:null },
    { id:'exp', action:'block', targetName:'Alice', targetNameKey:'alice', targetSessionHash:'', minutes:1, note:'', actor:'x', at:2, expiresAt:now-1000 },
    ...Array.from({ length: MAX_ACTIONS - 2 }, (_, i) => ({
      id:'a'+i, action:'block', targetName:'', targetSessionHash:hash(i),
      minutes:0, note:'', actor:'x', at:1, expiresAt:null,
    })),
  ];
  fs.writeFileSync(path.join(dir,'moderation.json'), JSON.stringify({version:1,reports:[],actions,scoreFlags:{},audit:[],adminIntents:[],idempotency:{}}));
  const moderation = new ModerationStore(dir);
  assert.equal(moderation.isBlocked({name:'Alice'}, now), true);
  const entry = moderation.addAction({action:'mute', targetName:'Bob', minutes:5, at:now});
  assert.ok(entry.id);
  assert.equal(moderation.isBlocked({name:'Alice'}, now), true, 'permanent block survives trim');
  assert.equal(moderation.isMuted({name:'Bob'}, now), true);
  for (const w of ['fucking','fucker','fuckyou','shitty','bitchy']) assert.equal(containsBlockedTerm(w), true, w);
  for (const w of ['Dickens','Modupe','Model','Supporter']) assert.equal(containsBlockedTerm(w), false, w);
});

test('§64 small-caps/lookalike evasion, spoof chars, audit notes, orphan unflag, duplicate IDs', t => {
  for (const n of ['ᴍᴏᴅ', 'admın', 'ɑdmin', 'ᴏfficial']) {
    assert.equal(isReservedName(n), true, n);
    assert.equal(cleanDisplayName(n), null, n);
  }
  for (const n of ['fᴜck', 'ƒuck', 'shıt', 'bıtch', 'kıll yourself']) assert.equal(containsBlockedTerm(n), true, n);
  assert.equal(cleanChatText('fᴜck you'), null);
  for (const ok of ['Modupe', 'Łukasz', 'Æthel', '李雷']) assert.notEqual(cleanDisplayName(ok), null, ok);
  assert.equal(cleanNote('a\u061c\u180e\u206a\ufff9\u{e0001}b'), 'ab');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod64-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const report = { id:'dup', status:'open', roomCode:'', reporterId:'', reporterName:'A', reporterSessionHash:'', targetId:'', targetName:'B', targetSessionHash:'', reason:'chat', at:1, resolvedAt:null, resolution:'' };
  const intent = { id:'intent-dup', action:'hide_score', scoreId:'s1', hidden:true, actor:'x', at:1, fingerprint:'', idempotencyKeyHash:'', note:'evidence note' };
  fs.writeFileSync(path.join(dir,'moderation.json'), JSON.stringify({version:1,reports:[report,{...report}],actions:[],scoreFlags:{gone:{flaggedAt:1,note:'old'}},audit:[],adminIntents:[intent,{...intent}],idempotency:{}}));
  fs.writeFileSync(path.join(dir,'leaderboard.json'), JSON.stringify({version:1,scores:[{id:'s1',name:'A',hero:'david',level:1,kills:1,time:60,date:'2026-12-25'}],usedNonces:{}}));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  assert.equal(moderation.data.reports.length, 1);
  assert.equal(moderation.data.adminIntents.length, 1);
  moderation.reconcileScoreVisibilityIntents(store, 2000);
  assert.equal(moderation.data.audit.at(-1).note, 'evidence note');
  const unflag = executeAdminAction({ moderation, store, action:'unflag_score', scoreId:'gone', note:'score evicted', at:3000 });
  assert.equal(unflag.status, 200);
  assert.equal(Object.hasOwn(moderation.data.scoreFlags, 'gone'), false);
  assert.equal(moderation.data.audit.at(-1).note, 'score evicted');
  assert.throws(() => executeAdminAction({ moderation, store, action:'flag_score', scoreId:'missing', at:4000 }), e => e.status === 404);
});

test('§65 global report mutation budget: cap, dedupe/invalid spend none, refusal adds no strike or room record', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, {
    moderationAdmin: true, adminToken: ADMIN,
    globalReportMutationLimit: 2, globalReportMutationWindowMs: 5_000, /* §110 short window: bucket burn observable */
  }, nowRef);
  const cookies = [];
  for (let i = 0; i < 4; i++) cookies.push(await guestCookie(ctx));
  // Run token issued before the clock advance, spent later while the
  // report budget is exhausted (separate buckets).
  const runRes = await fetch(ctx.base + '/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ctx.origin, 'X-ELAH-Client': '1', Cookie: cookies[0] },
    body: JSON.stringify({ level: 1 }),
  });
  assert.equal(runRes.status, 201);
  const runToken = (await runRes.json()).token;
  nowRef.t += 65_000;
  const clients = [];
  for (const cookie of cookies) clients.push(await wsConnect(ctx, { cookie }));
  const [a, b, c, d] = clients;
  t.after(() => clients.forEach(client => client.destroy()));
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  const ids = { Alice: joined.playerId };
  for (const [client, name, hero] of [[b, 'Bob', 'benaiah'], [c, 'Carol', 'jael'], [d, 'Dave', 'samson']]) {
    client.send({ type: 'join_room', code: joined.room.code, name, hero });
    ids[name] = (await client.waitFor(m => m.type === 'room_joined')).playerId;
  }
  const room = [...ctx.app.rooms.values()][0];
  const reportCount = () => ctx.app.moderation.snapshot().totals.reports;
  // Invalid report first: refused before the budget check, spends none,
  // so both valid slots below are still available.
  d.send({ type: 'report_player', targetId: ids.Dave, reason: 'chat' });
  assert.match((await d.waitFor(m => m.type === 'error')).message, /Invalid report/);
  a.send({ type: 'report_player', targetId: ids.Bob, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');
  c.send({ type: 'report_player', targetId: ids.Bob, reason: 'chat' });
  await c.waitFor(m => m.type === 'report_received');
  assert.equal(reportCount(), 2);
  assert.equal(room.reports.length, 2, 'room record only after successful persist');
  // Exhausted: Dave's valid report is refused plainly, with no room
  // record and nothing persisted.
  d.send({ type: 'report_player', targetId: ids.Bob, reason: 'chat' });
  assert.match((await d.waitFor(m => m.type === 'error')).message, /Report rate limit/);
  assert.equal(reportCount(), 2);
  assert.equal(room.reports.length, 2, 'budget refusal leaves no room.reports entry');
  // Deduped repeats are acked while exhausted and spend no budget
  // (§110: five repeats would exhaust Alice's per-player bucket if
  // deduped acks charged it, blocking her next new report below).
  for (let i = 0; i < 5; i++) {
    a.send({ type: 'report_player', targetId: ids.Bob, reason: 'chat' });
    await a.waitFor(m => m.type === 'report_received');
  }
  assert.equal(reportCount(), 2);
  assert.equal(room.reports.length, 2, 'deduped repeat adds no duplicate room record');
  // Three more refusals: with the earlier invalid report, Dave would
  // reach five strikes and be disconnected if refusals used wsError.
  for (const reason of ['griefing', 'cheating', 'name']) {
    d.send({ type: 'report_player', targetId: ids.Bob, reason });
    assert.match((await d.waitFor(m => m.type === 'error')).message, /Report rate limit/);
  }
  assert.equal(d.closed, false, 'global-budget refusals add no strike');
  d.send({ type: 'chat', text: 'hello warriors' });
  assert.equal((await d.waitFor(m => m.type === 'chat')).text, 'hello warriors');
  // Admin moderation is exempt while the report budget is exhausted.
  const mute = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST',
    headers: { 'X-ELAH-Admin': ADMIN, Origin: ctx.origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'mute', targetName: 'Mallory', minutes: 5, note: 'budget test' }),
  });
  assert.equal(mute.status, 201, 'admin succeeds while global report budget exhausted');
  // The score bucket is separate: Alice's score still persists.
  const scoreRes = await fetch(ctx.base + '/api/score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ctx.origin, 'X-ELAH-Client': '1', Cookie: cookies[0] },
    body: JSON.stringify({ name: 'Alice', hero: 'david', level: 1, kills: 18, time: 60, token: runToken }),
  });
  assert.equal(scoreRes.status, 201, 'score succeeds while report budget exhausted');
  // Fixed-window rollover (global window only; the 60s buckets have
  // not rolled): Dave's refused report now goes through, proving the
  // refusals burned no per-player bucket (§110).
  nowRef.t += 6_000;
  d.send({ type: 'report_player', targetId: ids.Bob, reason: 'chat' });
  await d.waitFor(m => m.type === 'report_received');
  assert.equal(reportCount(), 3);
  assert.equal(room.reports.length, 3);
  // Alice's deduped repeats likewise left her bucket intact.
  a.send({ type: 'report_player', targetId: ids.Carol, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');
  assert.equal(reportCount(), 4);
});

test('§65 report queue full of open reports refuses instead of evicting evidence; peek is exact', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-65-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const reports = Array.from({ length: MAX_REPORTS }, (_, i) => ({
    id: `r-${i}`, status: 'open', roomCode: 'ABCD2345',
    reporterId: `p-${i}`, reporterName: 'Alice',
    reporterSessionHash: sessionHash(i === 0 ? 'a-session' : `a-${i}`),
    targetId: 'target', targetName: 'Bob',
    targetSessionHash: sessionHash(i === 0 ? 'b-session' : `b-${i}`),
    reason: 'chat', at: 1000 + i, resolvedAt: null, resolution: '',
  }));
  fs.writeFileSync(path.join(dir, 'moderation.json'),
    JSON.stringify({ version: 1, reports, actions: [], scoreFlags: {} }));
  const store = new ModerationStore(dir);
  assert.equal(store.snapshot().totals.reports, MAX_REPORTS);
  assert.equal(store.isReportQueueFull(), true);
  const existingInput = { reporterName: 'Alice', reporterSessionId: 'a-session', targetName: 'Bob', targetSessionId: 'b-session', reason: 'chat', at: 5000 };
  assert.equal(store.hasOpenReport(existingInput), true);
  assert.equal(store.hasOpenReport({ ...existingInput, reason: 'griefing' }), false, 'different reason is not deduped');
  assert.equal(store.hasOpenReport({ ...existingInput, reporterSessionId: 'someone-else' }), false, 'different reporter is not deduped');
  const file = path.join(dir, 'moderation.json');
  const inoBefore = fs.statSync(file).ino;
  // Deduped repeat still returns the existing report, persisting nothing.
  const deduped = store.addReport(existingInput);
  assert.equal(deduped.id, 'r-0'); assert.equal(deduped.deduped, true);
  assert.equal(fs.statSync(file).ino, inoBefore, 'deduped report keeps inode');
  // A genuinely new report is refused; the oldest open evidence stays.
  assert.throws(
    () => store.addReport({ reporterName: 'Carol', reporterSessionId: 'c-session', targetName: 'Dave', targetSessionId: 'd-session', reason: 'chat', at: 6000 }),
    e => e.code === 'REPORT_QUEUE_FULL' && e.status === 503);
  assert.equal(fs.statSync(file).ino, inoBefore, 'queue-full refusal persists nothing');
  assert.equal(store.snapshot().totals.reports, MAX_REPORTS);
  assert.ok(store.snapshot(MAX_REPORTS).reports.some(r => r.id === 'r-0'), 'oldest open report not evicted');
  // Closing one frees a slot (the closed record trims first) and the
  // closed report no longer dedupes.
  store.setReportStatus('r-0', 'resolved', 'reviewed', 7000);
  assert.equal(store.isReportQueueFull(), false);
  assert.equal(store.hasOpenReport(existingInput), false, 'closed report does not dedupe');
  const added = store.addReport({ reporterName: 'Carol', reporterSessionId: 'c-session', targetName: 'Dave', targetSessionId: 'd-session', reason: 'chat', at: 8000 });
  assert.ok(added.id);
  assert.equal(store.snapshot().totals.reports, MAX_REPORTS);
  assert.equal(store.snapshot(MAX_REPORTS).reports.filter(r => r.status === 'open').length, MAX_REPORTS);
});

test('§65 moderation store: single stringify per mutation, no-op keeps inode', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-65-mutate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  store.addReport({ reporterName: 'Alice', reporterSessionId: 'a', targetName: 'Bob', targetSessionId: 'b', reason: 'chat', at: 1000 });
  store.setScoreFlag('score-1', true, 'check', 1500); // second persist creates the backup
  const file = path.join(dir, 'moderation.json');
  const inoBefore = fs.statSync(file).ino;
  const bakInoBefore = fs.statSync(file + '.bak').ino;
  store.setScoreFlag('missing-score', false, '', 2000); // unflagging nothing is a no-op
  assert.equal(fs.statSync(file).ino, inoBefore, 'no-op keeps main inode');
  assert.equal(fs.statSync(file + '.bak').ino, bakInoBefore, 'no-op keeps backup inode');
  const realStringify = JSON.stringify;
  let stringifyCalls = 0;
  JSON.stringify = (...args) => { stringifyCalls++; return realStringify(...args); };
  try { store.addAction({ action: 'mute', targetName: 'Bob', minutes: 5, at: 3000 }); }
  finally { JSON.stringify = realStringify; }
  assert.equal(stringifyCalls, 1, 'one stringify per _mutate');
  assert.notEqual(fs.statSync(file).ino, inoBefore, 'real mutation persists via rename');
});


test('§66 permanent sanction requires explicit minutes; backup fsync wiring', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod66-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  assert.throws(() => executeAdminAction({ moderation, store, action: 'mute', targetName: 'Bob', at: 1000 }), /minutes is required/);
  assert.throws(() => executeAdminAction({ moderation, store, action: 'block', targetName: 'Bob', at: 1000 }), /minutes is required/);
  const out = executeAdminAction({ moderation, store, action: 'mute', targetName: 'Bob', minutes: 0, at: 1000, idempotencyKey: 'perm-mute-66' });
  assert.equal(out.status, 201);
  assert.equal(moderation.isMuted({ name: 'Bob', sessionId: 'x' }, 999999999), true, 'explicit 0 is permanent');
  for (const f of ['../server/store.js', '../server/moderation.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.match(src, /bakTmp/); assert.match(src, /fsyncSync\(bakFd\)/); assert.match(src, /renameSync\(bakTmp, this\.backup\)/);
  }
});

test('§67 trim mixed-channel, identity keys, expiry derivation, limiter LRU', t => {
  const now=100000, H='a'.repeat(64), H2='b'.repeat(64);
  const acts=[
    {id:'b1',action:'block',targetName:'Alice',targetNameKey:identityNameKey('Alice'),targetSessionHash:H2,at:1,expiresAt:null},
    {id:'u1',action:'unblock',targetName:'Alice',targetNameKey:identityNameKey('Alice'),targetSessionHash:H,at:2,expiresAt:null},
    {id:'u2',action:'unblock',targetName:'Carol',targetNameKey:identityNameKey('Carol'),targetSessionHash:'',at:3,expiresAt:null},
    {id:'b2',action:'block',targetName:'Bob',targetNameKey:identityNameKey('Bob'),targetSessionHash:'',at:4,expiresAt:null}];
  assert.deepEqual(trimActions(acts,3,now).map(a=>a.id),['b1','u1','b2'],'inert Carol unblock dropped, not Alice cancel');
  assert.notEqual(identityNameKey('Ade1'),identityNameKey('Adei'));
  assert.notEqual(identityNameKey('Bolaaa'),identityNameKey('Bolaa'));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'elah-mod67-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'moderation.json'),JSON.stringify({version:1,reports:[],scoreFlags:{},
    actions:[{id:'x',action:'block',targetName:'Eve',targetSessionHash:'',minutes:1,at:1000,expiresAt:9999999999999}],
    adminIntents:[{id:'i1',action:'hide_score',scoreId:'s1',hidden:true,at:1000}]}));
  const store=new ModerationStore(dir);
  assert.equal(store.data.actions[0].expiresAt,61000,'expiry derived from minutes');
  assert.equal(store.data.adminIntents.length,1,'valid intent kept (mismatched now fails closed, §103)');
  const lim=new RateLimiter({now:()=>1000,maxKeys:10});
  for(let i=0;i<5;i++)lim.hit('admin',5,60000);
  for(let i=0;i<9;i++)lim.hit('k'+i,5,60000);
  lim.hit('admin',5,60000); // refresh LRU
  for(let i=0;i<5;i++)lim.hit('flood'+i,5,60000);
  assert.equal(lim.hit('admin',5,60000).ok,false,'active admin bucket survives eviction');
});

test('§68 trim cannot resurrect cancelled permanent sanction; duplicates first-wins', t => {
  const now=100000;
  const acts=[
    {id:'perm',action:'mute',targetNameKey:'bob',expiresAt:null},
    {id:'un',action:'unmute',targetNameKey:'bob',expiresAt:null},
    {id:'timed',action:'mute',targetNameKey:'bob',expiresAt:now+60000},
    {id:'f1',action:'block',targetNameKey:'zed',expiresAt:null},
    {id:'f2',action:'block',targetNameKey:'amy',expiresAt:null},
  ];
  const kept=trimActions(acts,3,now).map(a=>a.id);
  assert.deepEqual(kept,['timed','f1','f2'],'§83 cancelled permanent pair leaves together; timed expiry cannot resurrect it');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'elah-mod68-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'moderation.json'),JSON.stringify({version:1,actions:[],scoreFlags:{},reports:[
    {id:'r1',status:'open',reason:'first',at:1},{id:'r1',status:'open',reason:'second',at:2}],
    adminIntents:[{id:'i1',action:'hide_score',scoreId:'s1',hidden:true,at:1},{id:'i1',action:'restore_score',scoreId:'s1',hidden:false,at:2}]}));
  const moderation=new ModerationStore(dir);
  assert.equal(moderation.data.reports.length,1);
  assert.equal(moderation.data.reports[0].reason,'first','report duplicate first-wins');
  assert.equal(moderation.data.adminIntents[0].action,'hide_score','intent duplicate first-wins');
});

test('§70 staff/brand reserved names; stores refuse oversize persist; paging ignores audit', t => {
  for (const bad of ['Staff', 'Dev', 'Developer', 'Owner', 'Blossom', 'Blossom Staff', 'dev_ola'])
    assert.equal(isReservedName(bad), true, bad);
  for (const ok of ['Modupe', 'Model', 'Modern', 'Devotion', 'Ownership', 'Blossoming'])
    assert.equal(isReservedName(ok), false, ok);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod70-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  assert.throws(() => moderation._persist('x'.repeat(8 * 1024 * 1024 + 1)), /exceeds size bound/);
  const store = new LeaderboardStore(dir);
  assert.throws(() => store._persist('x'.repeat(8 * 1024 * 1024 + 1)), /exceeds size bound/);
  const ui = fs.readFileSync(new URL('../js/moderation-dev.js', import.meta.url), 'utf8');
  assert.match(ui, /\['reports','actions','leaderboard'\]/);
  assert.doesNotMatch(ui, /\['reports','actions','audit','leaderboard'\]/);
});

test('§73 report triage: open/repeat-target first, closed cannot bury open', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod73-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const oldOpen = moderation.addReport({ reporterName: 'Old', reporterSessionId: 'old-reporter', targetName: 'Solo', targetSessionId: 'solo', reason: 'chat', at: 1000 });
  const repeat1 = moderation.addReport({ reporterName: 'R1', reporterSessionId: 'r1', targetName: 'Repeat', targetSessionId: 'repeat', reason: 'chat', at: 2000 });
  const repeat2 = moderation.addReport({ reporterName: 'R2', reporterSessionId: 'r2', targetName: 'Repeat', targetSessionId: 'repeat', reason: 'cheat', at: 3000 });
  for (let i = 0; i < 60; i++) {
    const closed = moderation.addReport({ reporterName: 'C' + i, reporterSessionId: 'closed-' + i, targetName: 'Closed' + i, targetSessionId: 'closed-target-' + i, reason: 'chat', at: 10000 + i });
    moderation.setReportStatus(closed.id, 'resolved', 'done', 20000 + i);
  }
  const page1 = moderation.snapshot(50, 0);
  assert.deepEqual(page1.reports.slice(0, 3).map(r => r.id), [repeat2.id, repeat1.id, oldOpen.id]);
  assert.equal(page1.reports.filter(r => r.status === 'open').length, 3, 'all open reports on page 1');
  assert.equal(page1.totals.reports, 63);
  const page2 = moderation.snapshot(50, 50);
  assert.ok(page2.reports.every(r => r.status !== 'open'), 'closed history follows open queue');
});

test('§77 post-NFKD confusable fold: micro-sign and Cherokee evasions blocked', () => {
  assert.equal(containsBlockedTerm('f\u00b5ck'), true);
  assert.equal(isReservedName('\u13aa' + 'dmin'), true);
  assert.equal(identityNameKey('f\u00b5ck'), identityNameKey('fuck'));
  assert.equal(isReservedName('Modupe'), false);
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
});

test('§79 confusable and invisible-filler evasions blocked, ordinary names pass', () => {
  assert.equal(isReservedName('ad\u13b7in'), true);
  assert.equal(isReservedName('m\u1946d'), true);
  assert.equal(containsBlockedTerm('f\u057dck'), true);
  assert.equal(containsBlockedTerm('\u15b4uck'), true);
  assert.equal(identityNameKey('Ade\u3164'), identityNameKey('Ade'));
  assert.equal(cleanDisplayName('Ade\u3164'), 'Ade');
  assert.equal(cleanDisplayName('Modupe'), 'Modupe');
  assert.equal(cleanDisplayName('Olaoluwa'), 'Olaoluwa');
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
});

test('§80 Cherokee/Canadian I/O/U/A lookalikes blocked, ordinary names pass', () => {
  for (const n of ['adm\u13a2n', 'm\u13a3d', 's\u13a4pport', 'adm\u1403n', 'm\u1405d', '\u1405fficial']) assert.equal(isReservedName(n), true, n);
  for (const t of ['sh\u13a2t', 'b\u13a2tch', 'f\u13a4ck']) assert.equal(containsBlockedTerm(t), true, t);
  assert.equal(identityNameKey('adm\u13a2n'), identityNameKey('admin'));
  for (const ok of ['Modupe', 'Olaoluwa', 'Gideon']) assert.equal(isReservedName(ok), false, ok);
});

test('§81 leading-leet reserved names and 1-as-l chat evasion', () => {
  for (const n of ['4dmin', '0fficial', '0wner', '5upport', '5ystem', '3lah']) assert.equal(isReservedName(n), true, n);
  for (const ok of ['Modupe', 'Supporter', 'Ola']) assert.equal(isReservedName(ok), false, ok);
  assert.equal(containsBlockedTerm('ki11 yourself'), true);
  assert.equal(containsBlockedTerm('assho1e'), true);
  assert.equal(containsBlockedTerm('hello'), false);
  assert.equal(containsBlockedTerm('class'), false);
});

test('§82 compact self-harm, compounds and reserved affixes', () => {
  for (const t of ['killyourself','killurself','kill urself','kill ur self','fuckoff','fuckface','fvck','fvcking','phuck']) assert.equal(containsBlockedTerm(t), true, t);
  for (const n of ['elahng','blossomng','adminng','elahhq','staffonly','adminonly','elahonline']) assert.equal(isReservedName(n), true, n);
  for (const ok of ['Modupe','Model','Modern','Supporter','Devon','Elahson','Ola']) assert.equal(isReservedName(ok), false, ok);
  assert.equal(containsBlockedTerm('hello'), false);
  assert.equal(containsBlockedTerm('class'), false);
});

test('§83 trim drops cancelled pair before unique active sanction', () => {
  const now = 100000;
  const a = (id, action, targetNameKey, expiresAt = null) => ({ id, action, targetNameKey, targetSessionHash: '', expiresAt });
  assert.deepEqual(trimActions([
    a('mute', 'mute', 'ade'), a('unmute', 'unmute', 'ade'),
    a('bola', 'block', 'bola', now + 1000), a('chi', 'block', 'chi'),
  ], 2, now).map(x => x.id), ['bola', 'chi']);
  // An earlier sanction means the un-action still protects against
  // resurrection; trimming must not keep that earlier sanction active.
  const kept = trimActions([
    a('m0', 'mute', 'ade'), a('m1', 'mute', 'ade'), a('un', 'unmute', 'ade'), a('b', 'block', 'bola'),
  ], 2, now).map(x => x.id);
  assert.ok(kept.includes('b') && kept.includes('un') && !kept.includes('m0') && !kept.includes('m1'), kept.join(','));
});

test('§84 trim superset un-action drops sanction alone, reverse subset does not', () => {
  const a = (id, action, name, hash = '', expiresAt = null) => ({ id, action, targetNameKey: name, targetSessionHash: hash, expiresAt });
  // Superset unblock still cancels name:a, so only the block leaves and
  // both unique active mutes survive.
  assert.deepEqual(trimActions([
    a('0', 'mute', 'b', '', 2000), a('1', 'mute', 'c', '', 2000),
    a('2', 'block', 'a'), a('3', 'unblock', 'a', 'h1'),
  ], 3, 1000).map(x => x.id), ['0', '1', '3']);
  // Reverse subset: dropping the name+hash block would resurrect the
  // hash channel, so the pair is kept and the fallback evicts instead.
  const kept = trimActions([
    a('0', 'mute', 'b', '', 2000), a('1', 'mute', 'c', '', 2000),
    a('2', 'block', 'a', 'h1'), a('3', 'unblock', 'a'),
  ], 3, 1000).map(x => x.id);
  assert.ok(kept.includes('2') && kept.includes('3'), kept.join(','));
});

test('§85 trim shadowed sanction: timed pair survives name-only unmute at capacity', () => {
  const now = 1000000000000, H = 'b'.repeat(64);
  const kept = trimActions([
    { id: 'm-name', action: 'mute', targetNameKey: 'a', targetSessionHash: '', expiresAt: null, at: now - 3000 },
    { id: 'm-pair', action: 'mute', targetNameKey: 'a', targetSessionHash: H, expiresAt: now + 3600000, at: now - 2000 },
    { id: 'un-name', action: 'unmute', targetNameKey: 'a', targetSessionHash: '', expiresAt: null, at: now - 1000 },
  ], 2, now).map(x => x.id);
  assert.deepEqual(kept, ['m-pair', 'un-name']);
});

test('§86 trim cancelled-pair phase is indexed at capacity', () => {
  const now = 100000;
  const acts = Array.from({ length: 8000 }, (_, i) => ({
    id: 'm' + i, action: 'mute', targetNameKey: 'k' + i, targetSessionHash: '', expiresAt: null,
  }));
  acts.push(
    { id: 'pair-mute', action: 'mute', targetNameKey: 'pair', targetSessionHash: '', expiresAt: null },
    { id: 'pair-unmute', action: 'unmute', targetNameKey: 'pair', targetSessionHash: '', expiresAt: null },
    { id: 'unique', action: 'block', targetNameKey: 'unique', targetSessionHash: '', expiresAt: null },
  );
  const t0 = Date.now();
  const kept = trimActions(acts, 8001, now).map(a => a.id);
  assert.ok(Date.now() - t0 < 2000, 'distinct sanctions at capacity must not trim quadratically');
  assert.equal(kept.length, 8001);
  assert.ok(kept.includes('unique'));
  assert.ok(!kept.includes('pair-mute') && !kept.includes('pair-unmute'), 'cancelled pair leaves before unique sanction');
});

test('§87 trim-preservation check is not quadratic at capacity', () => {
  const now = Date.now();
  const acts = [];
  for (let i = 0; i < 1000; i++) {
    acts.push({ id: 'm' + i, action: 'mute', targetName: 'u' + i, targetNameKey: 'u' + i, targetSessionHash: '', minutes: 60 + i, at: now - 1000, expiresAt: now + (60 + i) * 60000 });
    acts.push({ id: 'u' + i, action: 'unmute', targetName: 'u' + i, targetNameKey: 'u' + i, targetSessionHash: '', minutes: 0, at: now - 500, expiresAt: null });
  }
  const store = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod87-')));
  store.data.actions = acts;
  const t0 = Date.now();
  store._applyAction({ action: 'mute', targetName: 'newcomer', minutes: 60, at: now });
  assert.ok(Date.now() - t0 < 2000, 'at-capacity sanction must not stall the event loop');
  assert.ok(store.data.actions.some(a => a.targetNameKey === 'newcomer'));
});

test('§88 sanction minutes validated in shared path; filter precomputed', () => {
  for (const minutes of [999999999, 525601, -5, null, NaN, 1.5, '60']) {
    const moderation = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod88-')));
    assert.throws(
      () => executeAdminAction({ moderation, store: {}, action: 'mute', targetName: 'Bob', minutes, at: 1000 }),
      e => e.status === 400, String(minutes));
    assert.equal(moderation.data.actions.length, 0, `no sanction persisted for ${String(minutes)}`);
    assert.equal(moderation.data.audit.length, 0, `no audit persisted for ${String(minutes)}`);
  }
  const moderation = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod88-ok-')));
  const ok = executeAdminAction({ moderation, store: {}, action: 'mute', targetName: 'Bob', minutes: 60, at: 1000 });
  assert.equal(ok.body.action.minutes, 60);
  assert.equal(ok.body.action.expiresAt, 3601000);
  const cli = fs.readFileSync(new URL('../scripts/moderation_admin.js', import.meta.url), 'utf8');
  assert.doesNotMatch(cli, /Math\.min\(525600/);
  const worst = 'h3ll0 br0th3r! st@nd f1rm, '.repeat(10).slice(0, 240);
  // §100 best of 3 after warmup: parallel test files on a shared VM
  // pushed a single timing run over the bound though the filter is
  // precomputed; a recomputing filter is slow on every attempt.
  let best = Infinity;
  for (let attempt = 0; attempt < 4; attempt++) {
    const t0 = Date.now();
    for (let i = 0; i < 500; i++) assert.equal(containsBlockedTerm(worst), false);
    if (attempt > 0) best = Math.min(best, Date.now() - t0);
  }
  assert.ok(best < 1500, `filter must not recompute term data per message (best ${best}ms/500)`);
  assert.equal(containsBlockedTerm('f u c k'), true);
  assert.equal(isReservedName('AdminTeam'), true);
  assert.equal(isReservedName('Modupe'), false);
});

test('§89 future score flags, duplicate sanction at capacity, snapshot isolation', () => {
  const now = Date.now();
  const future = {}; for (let i = 0; i < 1000; i++) future['old' + i] = { flaggedAt: now + 10 * 365 * 86400000, note: 'x' };
  assert.deepEqual(trimScoreFlags(future, 1000, now), {}, 'future flags dropped, cannot evict new flags');
  const moderation = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod89-')));
  moderation.data.scoreFlags = future;
  const res = moderation.setScoreFlag('score1', true, '', now);
  assert.equal(res.flagged, true);
  assert.ok(Object.hasOwn(moderation.data.scoreFlags, 'score1'));
  const snap = moderation.snapshot();
  snap.scoreFlags.score1.note = 'mutated';
  assert.notEqual(moderation.data.scoreFlags.score1.note, 'mutated');
  const dup = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod89-dup-')));
  dup.data.actions = Array.from({ length: MAX_ACTIONS }, (_, i) => ({
    id: 'a' + i, action: 'mute', targetName: 'User' + i, targetNameKey: 'user' + i,
    targetSessionHash: '', minutes: 0, note: '', actor: 'test', at: now, expiresAt: null,
  }));
  assert.throws(() => dup._applyAction({ action: 'mute', targetName: 'User0', minutes: 0, at: now }),
    e => e.code === 'MODERATION_CAPACITY', 'discarded duplicate must not report success');
});

test('§93 restored sanction normalisation fails closed; duplicate IDs first-wins; controls stripped', t => {
  const now = Date.now();
  const writeStore = (actions, backupActions) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod93-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const body = acts => JSON.stringify({ version: 1, reports: [], scoreFlags: {}, actions: acts });
    fs.writeFileSync(path.join(dir, 'moderation.json'), body(actions));
    if (backupActions) fs.writeFileSync(path.join(dir, 'moderation.json.bak'), body(backupActions));
    return new ModerationStore(dir);
  };
  const good = { id: 'good', action: 'mute', targetName: 'Good', targetSessionHash: '', minutes: 60, note: '', actor: 'mod', at: now - 1000 };
  // Malformed minutes must never become permanent (0): the store
  // fails closed to the backup, whose sanction survives untouched.
  for (const minutes of [-5, null, 'abc', undefined, NaN, 1.5, 525601]) {
    const store = writeStore([{ ...good, id: 'bad', targetName: 'Bad', minutes }], [good]);
    assert.equal(store.healthy, true, String(minutes));
    assert.deepEqual(store.data.actions.map(a => a.id), ['good'], `minutes=${String(minutes)} must fail closed to backup`);
  }
  // Future-dated `at` cannot extend a timed sanction years out.
  const future = writeStore([{ ...good, id: 'bad', at: now + 365 * 86400000 }], [good]);
  assert.deepEqual(future.data.actions.map(a => a.id), ['good'], 'future at fails closed to backup');
  // No backup: unhealthy, never a silently-permanent sanction.
  const noBackup = writeStore([{ ...good, minutes: 'abc' }], null);
  assert.equal(noBackup.healthy, false);
  // Legitimate restore preserved: explicit permanent, max timed,
  // legacy unmute minutes, duplicate IDs first-wins, controls stripped.
  const legit = writeStore([
    { ...good, id: 'perm', minutes: 0 },
    { ...good, id: 'perm', targetName: 'Second', minutes: 60 },
    { ...good, id: 'year', minutes: 525600 },
    { ...good, id: 'un', action: 'unmute', minutes: 1440 },
    { ...good, id: 'ctrl', targetName: 'Bo\u0007b', note: 'a\u0000b', actor: 'm\u001fd' },
  ], null);
  assert.equal(legit.healthy, true);
  assert.deepEqual(legit.data.actions.map(a => a.id), ['perm', 'year', 'un', 'ctrl'], 'duplicate action ID first-wins');
  assert.equal(legit.data.actions[0].expiresAt, null, 'explicit minutes 0 stays permanent');
  assert.equal(legit.data.actions[1].expiresAt, legit.data.actions[1].at + 525600 * 60000);
  assert.equal(legit.data.actions[2].minutes, 0, 'unmute stays a permanent cancellation');
  const ctrl = legit.data.actions[3];
  assert.ok(!/[\u0000-\u001f\u007f]/.test(ctrl.targetName + ctrl.note + ctrl.actor), 'control chars stripped from name/note/actor');
});

test('§93 trim pair sanction covered per-channel frees capacity', () => {
  const now = Date.now(), H = 'a'.repeat(64);
  const pair = { id: 'pair', action: 'mute', targetName: 'A', targetNameKey: 'a', targetSessionHash: H, minutes: 60, note: '', actor: 'mod', at: now - 3000, expiresAt: now + 3600000 };
  const coverName = { ...pair, id: 'cover-name', targetSessionHash: '', minutes: 120, at: now - 2000, expiresAt: now + 7200000 };
  const coverHash = { ...pair, id: 'cover-hash', targetName: '', targetNameKey: '', minutes: 120, at: now - 1000, expiresAt: now + 7200000 };
  const unique = { ...pair, id: 'unique', targetName: 'Zed', targetNameKey: 'zed', targetSessionHash: '', minutes: 0, expiresAt: null };
  assert.deepEqual(trimActions([pair, coverName, coverHash, unique], 3, now).map(a => a.id),
    ['cover-name', 'cover-hash', 'unique'], 'pair redundant when each channel is covered at least as long');
  // An intervening un-action on a channel breaks that channel's
  // earlier cover: the pair after it reactivates the name channel.
  const un = { ...pair, id: 'un', action: 'unmute', targetSessionHash: '', minutes: 0, at: now - 2500, expiresAt: null };
  const kept = trimActions([coverName, coverHash, un, pair, unique], 4, now).map(a => a.id);
  assert.ok(kept.includes('pair') && kept.includes('unique'), 'intervening unmute keeps the pair');
  // Reproduced capacity refusal: at the 2000 cap an unmute and a new
  // mute both succeed by trimming the redundant pair, state preserved.
  for (const next of [
    { action: 'unmute', targetName: 'A', minutes: 0, at: now },
    { action: 'mute', targetName: 'Newcomer', minutes: 60, at: now },
  ]) {
    const store = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod93-cap-')));
    store.data.actions = [
      ...Array.from({ length: MAX_ACTIONS - 3 }, (_, i) => ({
        id: 'u' + i, action: 'mute', targetName: 'User' + i, targetNameKey: 'user' + i,
        targetSessionHash: '', minutes: 0, note: '', actor: 'mod', at: now - 10000, expiresAt: null,
      })),
      pair, coverName, coverHash,
    ];
    const entry = store._applyAction(next);
    assert.ok(store.data.actions.some(a => a.id === entry.id), `${next.action} accepted at capacity`);
    assert.ok(!store.data.actions.some(a => a.id === 'pair'), 'redundant pair trimmed');
    assert.ok(store.data.actions.some(a => a.id === 'cover-name') && store.data.actions.some(a => a.id === 'cover-hash'), 'covers kept');
  }
});

test('§94 five-chunk split evasion, capacity no-op, restored future records', () => {
  assert.equal(containsBlockedTerm('ki ll yo ur se lf'), true);
  assert.equal(containsBlockedTerm('stand firm, brother'), false);
  const now = Date.now();
  const store = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod94-cap-')));
  store.data.actions = Array.from({ length: MAX_ACTIONS }, (_, i) => ({
    id: 'u' + i, action: 'mute', targetName: 'User' + i, targetNameKey: 'user' + i,
    targetSessionHash: '', minutes: 0, note: '', actor: 'mod', at: now - 10000, expiresAt: null,
  }));
  // Unmute of a never-muted name is a no-op at capacity, not a 503
  // refusal loop; duplicate sanction keeps the §89 refusal.
  assert.ok(store._applyAction({ action: 'unmute', targetName: 'NeverMuted', minutes: 0, at: now }).id);
  assert.equal(store.data.actions.length, MAX_ACTIONS);
  assert.throws(() => store._applyAction({ action: 'mute', targetName: 'BrandNew', minutes: 0, at: now }),
    e => e.code === 'MODERATION_CAPACITY');
});

test('§95 Cherokee lowercase confusable; capacity unmute decision is order-based', () => {
  assert.equal(isReservedName('\uab70dmin'), true);
  assert.equal(isReservedName('offici\uab70l'), true);
  assert.equal(containsBlockedTerm('\uab70sshole'), true);
  assert.equal(identityNameKey('\uab70de'), identityNameKey('Ade'));
  const now = Date.now();
  const store = new ModerationStore(fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod95-cap-')));
  // Restored store: unmute precedes the mute in insertion order but
  // carries a later `at` (clock correction). State is order-based, so
  // Target is muted; a fresh unmute must not report success as a
  // no-op while the mute stays (it either applies or refuses).
  store.data.actions = [
    ...Array.from({ length: MAX_ACTIONS - 2 }, (_, i) => ({
      id: 'u' + i, action: 'mute', targetName: 'User' + i, targetNameKey: 'user' + i,
      targetSessionHash: '', minutes: 0, note: '', actor: 'mod', at: now - 10000, expiresAt: null,
    })),
    { id: 'un', action: 'unmute', targetName: 'Target', targetNameKey: 'target', targetSessionHash: '', minutes: 0, note: '', actor: 'mod', at: now + 1000, expiresAt: null },
    { id: 'mu', action: 'mute', targetName: 'Target', targetNameKey: 'target', targetSessionHash: '', minutes: 0, note: '', actor: 'mod', at: now - 1000, expiresAt: null },
  ];
  assert.equal(store.isMuted({ name: 'Target' }, now), true);
  let applied = false;
  try {
    store._applyAction({ action: 'unmute', targetName: 'Target', minutes: 0, at: now });
    applied = true;
  } catch (e) {
    assert.equal(e.code, 'MODERATION_CAPACITY', 'refusal must be honest, not false success');
  }
  if (applied) assert.equal(store.isMuted({ name: 'Target' }, now), false, 'reported unmute must lift the mute');
});

test('§97 limiter flood cannot reset an exhausted bucket', () => {
  let now = 1000;
  const lim = new RateLimiter({ now: () => now, maxKeys: 100 });
  for (let i = 0; i < 15; i++) lim.hit('victim', 15, 60000);
  assert.equal(lim.hit('victim', 15, 60000).ok, false);
  for (let i = 0; i < 5000; i++) lim.hit('flood' + i, 5, 60000);
  assert.equal(lim.hit('victim', 15, 60000).ok, false, 'silent victim keeps exhausted bucket');
  now += 61000;
  assert.equal(lim.hit('victim', 15, 60000).ok, true, 'window roll restores quota');
  assert.equal(lim.hit('new-after-roll', 5, 60000).ok, true, 'expired buckets pruned for new keys');
});

test('§98 unmute at cap: permanent then expired timed sanction is still active', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod98-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  const now = Date.now();
  store.data.actions = [
    { id: 'perm', action: 'mute', targetName: 'Victim', targetNameKey: identityNameKey('Victim'), targetSessionHash: '', minutes: 0, note: '', actor: 'a', at: now - 100000, expiresAt: null },
    { id: 'timed', action: 'mute', targetName: 'Victim', targetNameKey: identityNameKey('Victim'), targetSessionHash: '', minutes: 1, note: '', actor: 'a', at: now - 90000, expiresAt: now - 30000 },
  ];
  for (let i = store.data.actions.length; i < MAX_ACTIONS; i++)
    store.data.actions.push({ id: 'f' + i, action: 'mute', targetName: 'Filler' + i, targetNameKey: identityNameKey('Filler' + i), targetSessionHash: '', minutes: 0, note: '', actor: 'a', at: now - 80000, expiresAt: null });
  assert.equal(store.isMuted({ name: 'Victim' }, now), true, 'expired timed mute leaves permanent mute active');
  const entry = store._applyAction({ action: 'unmute', targetName: 'Victim', at: now });
  assert.ok(store.data.actions.some(a => a.id === entry.id), 'real unmute is appended (expired entry trimmed), not a false no-op');
  assert.equal(store.isMuted({ name: 'Victim' }, now), false);
});

test('§100 live audit detail strips bidi spoof characters like note', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod100-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ModerationStore(dir);
  const entry = store._auditEntry({ action: 'hide-score', detail: 'score ab\u202ecd', note: 'x\u202ey' });
  assert.ok(!entry.detail.includes('\u202e'), 'detail bidi stripped: ' + JSON.stringify(entry.detail));
  assert.ok(!entry.note.includes('\u202e'));
});

test('§102 restored store with excess open reports fails closed; closed trim loads', (t) => {
  const mk = (status, n, prefix) => Array.from({ length: n }, (_, i) => ({
    id: prefix + i, status, roomCode: 'ABCD2345', reporterId: 'a', reporterName: 'A',
    reporterSessionHash: 'a'.repeat(64), targetId: 'b', targetName: 'B',
    targetSessionHash: 'b'.repeat(64), reason: 'chat', at: Date.now() - i,
    resolvedAt: status === 'open' ? null : Date.now(), resolution: '',
  }));
  const dir1 = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod102-open-'));
  t.after(() => fs.rmSync(dir1, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir1, 'moderation.json'),
    JSON.stringify({ version: 1, reports: mk('open', MAX_REPORTS + 1, 'r'), actions: [], scoreFlags: {} }));
  const open = new ModerationStore(dir1);
  assert.equal(open.healthy, false, 'oldest open report must not silently vanish on restore');
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod102-closed-'));
  t.after(() => fs.rmSync(dir2, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir2, 'moderation.json'),
    JSON.stringify({ version: 1, reports: [...mk('open', 1, 'o'), ...mk('resolved', MAX_REPORTS, 'c')], actions: [], scoreFlags: {} }));
  const closed = new ModerationStore(dir2);
  assert.equal(closed.healthy, true, 'closed-only excess still trims and loads');
  assert.equal(closed.data.reports.length, MAX_REPORTS);
  assert.ok(closed.data.reports.some(r => r.id === 'o0'), 'open report kept');
});

test('§103 malformed pending intent / wrong-typed containers fail closed to backup', t => {
  const base = { version: 1, reports: [], actions: [], scoreFlags: {}, audit: [], adminIntents: [], idempotency: {} };
  const variants = [
    { ...base, adminIntents: [{ id: 'i1', action: 'hide_score', scoreId: 's1', hidden: false, at: 1000 }] },
    { ...base, adminIntents: [{ id: 'i1', action: 'hide_score', scoreId: 's1', hidden: true, at: Date.now() + 3600_000 }] },
    { ...base, adminIntents: [{ id: 'i1', action: 'hide_score', scoreId: 's1', hidden: true, at: 1000, fingerprint: 'zz' }] },
    { ...base, audit: 'nope' },
    { ...base, adminIntents: 'nope' },
    { ...base, idempotency: 'nope' },
  ];
  for (const [i, data] of variants.entries()) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod103-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'moderation.json'), JSON.stringify(data));
    assert.equal(new ModerationStore(dir).healthy, false, `variant ${i} must not silently drop records`);
    // A good backup is consulted instead of the corrupt main.
    fs.writeFileSync(path.join(dir, 'moderation.json.bak'), JSON.stringify(base));
    assert.equal(new ModerationStore(dir).healthy, true, `variant ${i} recovers from backup`);
  }
  // Legacy missing keys still default and load.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod103-legacy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'moderation.json'),
    JSON.stringify({ version: 1, reports: [], actions: [], scoreFlags: {} }));
  assert.equal(new ModerationStore(dir).healthy, true, 'legacy store without new keys loads');
});

test('§103 intent completed after idempotency TTL keeps its replay record', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod103-idem-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const moderation = new ModerationStore(dir);
  const store = new LeaderboardStore(dir);
  store.addScore({ id: 'score-1', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, verified: true, date: '2026-12-23' });
  const begunAt = Date.now() - 8 * 24 * 3600_000;
  moderation.beginScoreVisibilityIntent({ action: 'hide_score', scoreId: 'score-1', hidden: true, at: begunAt, idempotencyKey: 'hide-late-103', fingerprint: 'f'.repeat(64) });
  assert.equal(moderation.reconcileScoreVisibilityIntents(store), 1);
  assert.equal(store.getScore('score-1').hidden, true);
  const replay = moderation.peekIdempotency('hide-late-103', 'f'.repeat(64));
  assert.ok(replay && replay.replayed, 'replay record survives late completion');
});

test('§103 CLI unmute keeps a leading numeric note word', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod103-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cli = args => execFileAsync(process.execPath,
    [path.join(process.cwd(), 'scripts/moderation_admin.js'), ...args],
    { env: { ...process.env, ELAH_MODERATION_ADMIN: '1', ELAH_DATA_DIR: dir } });
  await cli(['mute', 'Ade', '60', 'spam']);
  await cli(['unmute', 'Ade', '123', 'appeal']);
  const data = JSON.parse(fs.readFileSync(path.join(dir, 'moderation.json'), 'utf8'));
  const unmute = data.actions.find(a => a.action === 'unmute');
  assert.equal(unmute.note, '123 appeal', 'numeric first note word is not eaten as minutes');
});

test('§104 malformed individual records fail closed to backup', t => {
  const base = { version: 1, reports: [], actions: [], scoreFlags: {}, audit: [], adminIntents: [], idempotency: {} };
  const variants = [
    { ...base, reports: [{ id: 'r1', status: 'opem', at: 1000 }] },
    { ...base, actions: [{ id: 'a1', action: 'blok', at: 1000, minutes: 60, targetName: 'Bob' }] },
    { ...base, actions: [{ id: 'a1', action: 'block', at: 1000, minutes: 60, targetSessionHash: 'zz', targetName: '' }] },
    { ...base, audit: [{ action: 42, at: 1000 }] },
    { ...base, scoreFlags: { s1: { flaggedAt: 'soon' } } },
    { ...base, idempotency: { ['a'.repeat(64)]: { fingerprint: 'zz', at: Date.now(), status: 200, result: null } } },
  ];
  for (const [i, data] of variants.entries()) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod104-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'moderation.json'), JSON.stringify(data));
    assert.equal(new ModerationStore(dir).healthy, false, `variant ${i} must not silently drop the record`);
    fs.writeFileSync(path.join(dir, 'moderation.json.bak'), JSON.stringify(base));
    assert.equal(new ModerationStore(dir).healthy, true, `variant ${i} recovers from backup`);
  }
});

test('§105 restored nonces bounded, implausible rows dropped, restore retains, audit stripped', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod105-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = Date.now();
  const nonces = {};
  for (let i = 0; i < 15000; i++) nonces['k' + i] = now + 100 * 365 * 86400e3;
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), JSON.stringify({ version: 1, usedNonces: nonces, scores: [
    { id: 'bad', name: 'Bob', hero: 'david', level: 1, kills: 1000, time: 0, date: '2026-12-26' },
    { id: 'good', name: 'Bob', hero: 'david', level: 1, kills: 10, time: 60, date: '2026-12-26' },
  ] }));
  const store = new LeaderboardStore(dir);
  assert.equal(store.healthy, true);
  assert.deepEqual(store.listScores({ level: 1 }).map(s => s.kills), [10], 'implausible restored row must not top the board');
  assert.equal(Object.keys(store.data.usedNonces).length, 0, 'far-future non-hex nonces must not pin capacity');
  // Restore-all stays within the retention union.
  for (let i = 0; i < 130; i++) store.addScore({ id: 'a' + i, name: 'Bob', hero: 'david', level: 2, kills: i % 100, time: 60 + i, date: '2026-12-26' });
  for (let i = 0; i < 100; i++) store.setScoreHidden('a' + i, true);
  for (let i = 0; i < 130; i++) store.addScore({ id: 'b' + i, name: 'Bob', hero: 'david', level: 2, kills: i % 100, time: 60 + i, date: '2026-12-26' });
  for (let i = 0; i < 100; i++) store.setScoreHidden('a' + i, false);
  assert.ok(store.data.scores.filter(s => s.level === 2 && !s.hidden).length <= 240, 'restore-all exceeded retention union');
  // Audit action/id spoof characters stripped on restore.
  const mdir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod105b-'));
  t.after(() => fs.rmSync(mdir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(mdir, 'moderation.json'), JSON.stringify({ version: 1, reports: [], actions: [], scoreFlags: {}, adminIntents: [], idempotency: {},
    audit: [{ id: 'r\u202e1\u0001', action: 'mute\u202e<script>\u0001', actor: 'admin', detail: 'x', note: '', at: now }] }));
  const moderation = new ModerationStore(mdir);
  assert.equal(moderation.healthy, true);
  assert.equal(moderation.data.audit.length, 1);
  const audit = moderation.data.audit[0];
  assert.ok(!/[\u202e\u0001]/.test(audit.action || ''), 'audit action spoof survived: ' + JSON.stringify(audit));
  assert.ok(!/[\u202e\u0001]/.test(audit.id || ''), 'audit id spoof survived');
});

test('§107 malformed score flag past the cap fails closed, not silently dropped', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod107-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const flags = {};
  for (let i = 0; i < 1000; i++) flags['s' + i] = { flaggedAt: 1000 + i, note: '' };
  flags.bad = { flaggedAt: 'tomorrow', note: '' };
  fs.writeFileSync(path.join(dir, 'moderation.json'),
    JSON.stringify({ version: 1, reports: [], actions: [], scoreFlags: flags }));
  const moderation = new ModerationStore(dir);
  assert.equal(moderation.healthy, false, 'malformed flag past cap must fail closed to backup');
});
