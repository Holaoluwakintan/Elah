'use strict';
/*
 * ELAH server — Phase 7 security rebuild (local foundation).
 *
 * Online stays OFF by default. ELAH_ONLINE=1 is an explicit local-dev
 * opt-in only, and even then the API/WebSocket fail closed unless
 * ELAH_HMAC_SECRET (>=32 chars, environment only) is set. Nothing here
 * is a public launch switch: Phase 8 fairness + delight's hosting /
 * account / moderation decisions still gate going public.
 *
 * One HTTP router. Static files come from an allowlist only; server
 * code, docs, scripts, data and dotfiles are never web-readable.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const {
  HEROES, MODES, isPlainObject, hasOnlyKeys, cleanDisplayName, cleanChatText,
  intIn, numIn, vec3, direction, RateLimiter, issueSigned, verifySigned,
  parseCookies, validateScoreInput, scorePlausibility,
} = require('./server/security');
const { LeaderboardStore } = require('./server/store');

const ROOT = __dirname;
const SESSION_COOKIE = 'elah_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RUN_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 8192;
const MAX_WS_MESSAGE_BYTES = 16384;
const MAX_ROOMS = 100;
const MAX_WS_CLIENTS = 200;
const MAX_WS_PER_IP = 8;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
};
// Only these root files and directories may ever be served.
const STATIC_ROOT_FILES = new Set([
  'index.html', 'realism.html', 'credits.html', 'style.css', 'realism.css',
  'sw.js', 'manifest.webmanifest', 'icon.svg', 'og.jpg',
]);
const STATIC_DIRS = new Set(['js', 'assets', 'audio', 'vendor']);

const COOP_WAVES = {
  1: [
    { name: 'WAVE 1 · PHILISTINE ADVANCE SCOUTS', list: [['phil', -3, -12], ['phil', 3, -14], ['phil', 0, -20]] },
    { name: 'WAVE 2 · THE VANGUARD & CAPTAIN', list: [['phil', -8, -24], ['phil', 8, -24], ['captain', 0, -28], ['phil', -20, -10], ['phil', 20, -10]] },
    { name: 'WAVE 3 · THE HOST OF GATH', list: [['phil', -8, -30], ['phil', 8, -30], ['captain', -14, -32], ['captain', 14, -32], ['phil', -26, 2], ['phil', 26, 4], ['phil', 0, -36]] },
  ],
};

function envConfig(env = process.env) {
  const secret = env.ELAH_HMAC_SECRET || '';
  return {
    port: Number(env.PORT || 8791),
    online: env.ELAH_ONLINE === '1',
    secret,
    secretOk: typeof secret === 'string' && secret.length >= 32,
    dataDir: env.ELAH_DATA_DIR || path.join(ROOT, '.elah-data'),
    allowedOrigins: (env.ELAH_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
    trustProxy: env.ELAH_TRUST_PROXY === '1',
  };
}

function createElahServer(options = {}) {
  const config = { ...envConfig(options.env || process.env), ...options.config };
  const now = options.now || (() => Date.now());
  const log = options.log || console;
  const store = options.store || new LeaderboardStore(config.dataDir);
  const limiter = new RateLimiter({ now });
  const rooms = new Map();
  const wsClients = new Set();
  let nextPlayerSeq = 1;

  const onlineReady = () => config.online && config.secretOk && store.healthy;

  function clientIp(req) {
    if (config.trustProxy && typeof req.headers['x-forwarded-for'] === 'string') {
      const first = req.headers['x-forwarded-for'].split(',')[0].trim();
      if (/^[0-9a-fA-F:.]+$/.test(first)) return first;
    }
    return req.socket.remoteAddress || 'unknown';
  }
  function isHttps(req) {
    return Boolean(req.socket.encrypted) ||
      (config.trustProxy && req.headers['x-forwarded-proto'] === 'https');
  }
  function originAllowed(req) {
    const origin = req.headers.origin;
    if (!origin) return false;
    if (config.allowedOrigins.includes(origin)) return true;
    try {
      const u = new URL(origin);
      return (u.protocol === 'http:' || u.protocol === 'https:') && u.host === req.headers.host;
    } catch { return false; }
  }
  function securityHeaders(req) {
    const h = {
      'Content-Security-Policy': [
        "default-src 'self'",
        // Inline boot/importmap scripts still exist in index/realism HTML;
        // removing them is Phase 9 work. Everything else is locked down.
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "worker-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
      ].join('; '),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
    };
    if (isHttps(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    return h;
  }
  function corsHeaders(req) {
    if (!originAllowed(req)) return {};
    return {
      'Access-Control-Allow-Origin': req.headers.origin,
      'Access-Control-Allow-Credentials': 'true',
      'Vary': 'Origin',
    };
  }
  function sendJson(req, res, status, obj, extra = {}) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      ...securityHeaders(req), ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      ...extra,
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  function sendError(req, res, status, message, extra = {}) {
    sendJson(req, res, status, { error: message }, extra);
  }
  function rateLimited(req, res, key, limit, windowMs) {
    const r = limiter.hit(key, limit, windowMs);
    if (r.ok) return false;
    sendError(req, res, 429, 'Too many requests', { 'Retry-After': String(r.retryAfterSec) });
    return true;
  }

  // ------------------------------------------------------------ sessions
  function sessionFromRequest(req) {
    if (!config.secretOk) return null;
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const payload = verifySigned(config.secret, token, 'guest-session', now());
    if (!payload || typeof payload.sid !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(payload.sid)) return null;
    return payload;
  }
  function issueSessionCookie(req, res) {
    const t = now();
    const payload = { v: 1, typ: 'guest-session', sid: crypto.randomBytes(24).toString('base64url'), iat: t, exp: t + SESSION_TTL_MS };
    const token = issueSigned(config.secret, payload);
    const attrs = [
      `${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ];
    if (isHttps(req)) attrs.push('Secure');
    res.setHeader('Set-Cookie', attrs.join('; '));
    return payload;
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (type !== 'application/json') { reject(Object.assign(new Error('content-type'), { status: 415 })); req.resume(); return; }
      const declared = Number(req.headers['content-length'] || 0);
      if (declared > MAX_BODY_BYTES) { reject(Object.assign(new Error('too large'), { status: 413 })); req.resume(); return; }
      const chunks = [];
      let size = 0;
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; reject(Object.assign(new Error('timeout'), { status: 408 })); req.destroy(); } }, 10000);
      req.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES && !done) {
          done = true; clearTimeout(timer);
          reject(Object.assign(new Error('too large'), { status: 413 }));
          req.resume();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (done) return;
        done = true; clearTimeout(timer);
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(Object.assign(new Error('invalid json'), { status: 400 })); }
      });
      req.on('error', () => {
        if (!done) { done = true; clearTimeout(timer); reject(Object.assign(new Error('read error'), { status: 400 })); }
      });
    });
  }

  // ------------------------------------------------------------ API
  async function handleApi(req, res, url) {
    const ip = clientIp(req);
    if (req.method === 'OPTIONS') {
      if (!originAllowed(req)) return sendError(req, res, 403, 'Origin not allowed');
      res.writeHead(204, {
        ...securityHeaders(req), ...corsHeaders(req),
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-ELAH-Client',
        'Access-Control-Max-Age': '600',
        'Content-Length': '0',
      });
      return res.end();
    }
    if (!config.online) return sendError(req, res, 503, 'Online features are disabled');
    if (!config.secretOk) return sendError(req, res, 503, 'Online features are not configured');
    if (!store.healthy) return sendError(req, res, 503, 'Online storage unavailable');
    if (rateLimited(req, res, `api:${ip}`, 180, 60_000)) return;

    const route = `${req.method} ${url.pathname}`;
    const stateChanging = req.method !== 'GET' && req.method !== 'HEAD';
    if (stateChanging) {
      // CSRF defence in depth: same/allowlisted Origin + custom header
      // (cross-origin simple requests cannot set it without preflight).
      if (!originAllowed(req)) return sendError(req, res, 403, 'Origin not allowed');
      if (req.headers['x-elah-client'] !== '1') return sendError(req, res, 403, 'Missing client header');
    }

    try {
      if (route === 'POST /api/session') {
        if (rateLimited(req, res, `session:${ip}`, 30, 60_000)) return;
        await readJsonBody(req).catch(e => { if (e.status !== 415) throw e; });
        const existing = sessionFromRequest(req);
        const session = existing || issueSessionCookie(req, res);
        return sendJson(req, res, 200, { guest: true, expiresAt: new Date(session.exp).toISOString() });
      }
      if (route === 'DELETE /api/session') {
        res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
        return sendJson(req, res, 200, { ok: true });
      }
      if (route === 'GET /api/leaderboard') {
        if (rateLimited(req, res, `board:${ip}`, 90, 60_000)) return;
        const limitRaw = url.searchParams.get('limit');
        const levelRaw = url.searchParams.get('level');
        const limit = limitRaw === null ? 50 : intIn(Number(limitRaw), 1, 100);
        const level = levelRaw === null ? null : intIn(Number(levelRaw), 1, 12);
        if (limit === null || (levelRaw !== null && level === null)) return sendError(req, res, 400, 'Invalid query');
        return sendJson(req, res, 200, { scores: store.listScores({ limit, level }) });
      }
      if (route === 'POST /api/runs') {
        if (rateLimited(req, res, `runs:${ip}`, 30, 60_000)) return;
        const session = sessionFromRequest(req);
        if (!session) return sendError(req, res, 401, 'Guest session required');
        const body = await readJsonBody(req);
        if (!isPlainObject(body) || !hasOnlyKeys(body, ['level'])) return sendError(req, res, 400, 'Invalid run request');
        const level = intIn(body.level, 1, 12);
        if (level === null) return sendError(req, res, 400, 'Invalid level');
        const t = now();
        const token = issueSigned(config.secret, {
          v: 1, typ: 'run', sid: session.sid, level,
          nonce: crypto.randomBytes(18).toString('base64url'),
          iat: t, exp: t + RUN_TTL_MS,
        });
        return sendJson(req, res, 201, { token, level, expiresAt: new Date(t + RUN_TTL_MS).toISOString() });
      }
      if (route === 'POST /api/score') {
        if (rateLimited(req, res, `score:${ip}`, 15, 60_000)) return;
        const session = sessionFromRequest(req);
        if (!session) return sendError(req, res, 401, 'Guest session required');
        const body = await readJsonBody(req);
        const input = validateScoreInput(body);
        if (!input) return sendError(req, res, 400, 'Invalid score payload');
        const run = verifySigned(config.secret, input.token, 'run', now());
        if (!run || run.sid !== session.sid || run.level !== input.level ||
            typeof run.nonce !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(run.nonce)) {
          return sendError(req, res, 403, 'Score verification failed');
        }
        const implausible = scorePlausibility(input, run, now());
        if (implausible) return sendError(req, res, 403, 'Score verification failed');
        const nonceHash = crypto.createHash('sha256').update(run.nonce).digest('hex');
        if (!store.consumeNonce(nonceHash, run.exp, now())) {
          return sendError(req, res, 409, 'Run token already used');
        }
        const entry = {
          id: crypto.randomBytes(12).toString('base64url'),
          name: input.name, hero: input.hero, level: input.level,
          kills: input.kills, time: input.time, verified: true,
          date: new Date(now()).toISOString().slice(0, 10),
        };
        const rank = store.addScore(entry);
        return sendJson(req, res, 201, { rank });
      }
      if (url.pathname.startsWith('/api/')) {
        const known = ['/api/session', '/api/leaderboard', '/api/runs', '/api/score'];
        if (known.includes(url.pathname)) {
          return sendError(req, res, 405, 'Method not allowed', { Allow: 'GET, POST, DELETE, OPTIONS' });
        }
        return sendError(req, res, 404, 'Not found');
      }
    } catch (e) {
      if (e && e.status) return sendError(req, res, e.status, e.status === 413 ? 'Payload too large' : 'Bad request');
      log.error('API error:', e && e.message);
      return sendError(req, res, 500, 'Internal error');
    }
    return sendError(req, res, 404, 'Not found');
  }

  // ------------------------------------------------------------ static
  function resolveStatic(urlPath) {
    let decoded;
    try { decoded = decodeURIComponent(urlPath); } catch { return null; }
    if (decoded.includes('\0') || decoded.includes('\\')) return null;
    if (decoded === '/') decoded = '/index.html';
    const parts = decoded.split('/').filter(Boolean);
    if (!parts.length || parts.some(p => p === '.' || p === '..' || p.startsWith('.'))) return null;
    const allowed = parts.length === 1
      ? STATIC_ROOT_FILES.has(parts[0])
      : STATIC_DIRS.has(parts[0]);
    if (!allowed) return null;
    const ext = path.extname(parts[parts.length - 1]).toLowerCase();
    if (!MIME[ext]) return null;
    const candidate = path.join(ROOT, ...parts);
    const rel = path.relative(ROOT, candidate);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return candidate;
  }

  function handleStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendError(req, res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    }
    const filePath = resolveStatic(url.pathname);
    if (!filePath) return sendError(req, res, 404, 'Not found');
    fs.realpath(filePath, (realErr, realPath) => {
      if (realErr) return sendError(req, res, 404, 'Not found');
      const rel = path.relative(ROOT, realPath);
      const top = rel.split(path.sep)[0];
      const confined = !rel.startsWith('..') && !path.isAbsolute(rel) &&
        (STATIC_DIRS.has(top) || STATIC_ROOT_FILES.has(rel));
      if (!confined) return sendError(req, res, 404, 'Not found');
      fs.stat(realPath, (err, stats) => {
        if (err || !stats.isFile()) return sendError(req, res, 404, 'Not found');
        const ext = path.extname(realPath).toLowerCase();
        const etag = `W/"${stats.size}-${Math.floor(stats.mtimeMs)}"`;
        const noCache = ext === '.html' || path.basename(realPath) === 'sw.js';
        const headers = {
          ...securityHeaders(req),
          'Content-Type': MIME[ext],
          'ETag': etag,
          'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600, stale-while-revalidate=86400',
          'Accept-Ranges': 'bytes',
          'Vary': 'Accept-Encoding',
        };
        if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
        const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if (range && (range[1] || range[2])) {
          let start = range[1] ? parseInt(range[1], 10) : Math.max(0, stats.size - parseInt(range[2], 10));
          let end = range[1] && range[2] ? Math.min(parseInt(range[2], 10), stats.size - 1) : stats.size - 1;
          if (start > end || start >= stats.size) {
            res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stats.size}` });
            return res.end();
          }
          res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stats.size}`, 'Content-Length': end - start + 1 });
          if (req.method === 'HEAD') return res.end();
          return fs.createReadStream(realPath, { start, end }).pipe(res);
        }
        const compressible = ['.html', '.js', '.css', '.json', '.webmanifest', '.svg'].includes(ext);
        if (compressible && stats.size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
          res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' });
          if (req.method === 'HEAD') return res.end();
          return fs.createReadStream(realPath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
        }
        res.writeHead(200, { ...headers, 'Content-Length': stats.size });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(realPath).pipe(res);
      });
    });
  }

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname === '/healthz') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return sendError(req, res, 405, 'Method not allowed');
        return sendJson(req, res, 200, { ok: true, online: onlineReady() });
      }
      if (url.pathname.startsWith('/api/') || req.method === 'OPTIONS') {
        handleApi(req, res, url).catch(e => {
          log.error('API handler error:', e && e.message);
          if (!res.headersSent) sendError(req, res, 500, 'Internal error');
        });
        return;
      }
      handleStatic(req, res, url);
    } catch (e) {
      log.error('Request error:', e && e.message);
      if (!res.headersSent) sendError(req, res, 400, 'Bad request');
    }
  });
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.maxRequestsPerSocket = 200;

  // ------------------------------------------------------------ WebSocket
  function wsFrame(opcode, payload) {
    const len = payload.length;
    let header;
    if (len < 126) { header = Buffer.alloc(2); header[1] = len; }
    else if (len < 65536) { header = Buffer.alloc(4); header[1] = 126; header.writeUInt16BE(len, 2); }
    else { header = Buffer.alloc(10); header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
    header[0] = 0x80 | opcode;
    return Buffer.concat([header, payload]);
  }
  function sendWS(client, data) {
    if (client.socket.destroyed || !client.socket.writable) return;
    client.socket.write(wsFrame(1, Buffer.from(JSON.stringify(data))));
  }
  function closeWS(client, code = 1000) {
    if (client.closed) return;
    client.closed = true;
    try {
      const payload = Buffer.alloc(2);
      payload.writeUInt16BE(code, 0);
      client.socket.write(wsFrame(8, payload));
    } catch { /* socket already gone */ }
    client.socket.end();
    cleanupClient(client);
  }
  function roomSnapshot(room) {
    return {
      code: room.code, mode: room.mode, level: room.level, hostId: room.hostId,
      state: room.state, visibility: room.visibility,
      players: [...room.players.values()].map(p => ({
        id: p.id, name: p.name, hero: p.hero, isHost: p.id === room.hostId, ready: p.ready,
      })),
    };
  }
  function broadcast(room, data, except = null) {
    for (const p of room.players.values()) if (p.client !== except) sendWS(p.client, data);
  }
  function leaveRoom(client, notify = true) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;
    room.players.delete(client.playerId);
    if (room.players.size === 0) { rooms.delete(room.code); return; }
    if (room.hostId === client.playerId) room.hostId = room.players.keys().next().value;
    if (notify) broadcast(room, { type: 'player_left', playerId: client.playerId, room: roomSnapshot(room) });
  }
  function cleanupClient(client) {
    if (client.cleaned) return;
    client.cleaned = true;
    clearInterval(client.heartbeat);
    leaveRoom(client);
    wsClients.delete(client);
  }
  function makeRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(8);
      for (const b of bytes) code += chars[b % chars.length];
      if (!rooms.has(code)) return code;
    }
    return null;
  }
  function spawnWave(room, waveIndex) {
    const waves = COOP_WAVES[room.level] || COOP_WAVES[1];
    if (waveIndex >= waves.length) {
      room.waveState = 'boss';
      room.boss = { hp: 500, maxHp: 500, alive: true };
      broadcast(room, { type: 'server_boss_spawn', boss: { kind: 'goliath', hp: 500, maxHp: 500 } });
      return;
    }
    const w = waves[waveIndex];
    room.waveIndex = waveIndex;
    room.waveState = 'active';
    room.enemies = w.list.map((def, idx) => ({
      id: `e_${waveIndex}_${idx}`, kind: def[0], x: def[1], z: def[2],
      hp: def[0] === 'captain' ? 130 : 66,
      maxHp: def[0] === 'captain' ? 130 : 66, alive: true,
    }));
    broadcast(room, { type: 'server_wave_spawn', waveIndex, name: w.name, enemies: room.enemies });
  }

  function wsError(client, message) {
    client.strikes += 1;
    sendWS(client, { type: 'error', message });
    if (client.strikes >= 5) closeWS(client, 1008);
  }

  function handleWsMessage(client, msg) {
    if (!isPlainObject(msg) || typeof msg.type !== 'string') return wsError(client, 'Invalid message');
    const ip = client.ip;
    const limited = (key, limit, windowMs) => !limiter.hit(`ws:${key}:${ip}:${client.playerId}`, limit, windowMs).ok;
    if (limited('all', 600, 10_000)) return closeWS(client, 1008);

    if (msg.type === 'list_rooms') {
      if (!hasOnlyKeys(msg, ['type']) || limited('list', 30, 60_000)) return wsError(client, 'Invalid message');
      const list = [...rooms.values()]
        .filter(r => r.visibility === 'public' && r.state === 'lobby' && r.players.size < (r.mode === 'pvp' ? 2 : 4))
        .slice(0, 50)
        .map(r => ({ code: r.code, mode: r.mode, level: r.level, playersCount: r.players.size, maxPlayers: r.mode === 'pvp' ? 2 : 4 }));
      return sendWS(client, { type: 'room_list', rooms: list });
    }
    if (msg.type === 'create_room') {
      if (!hasOnlyKeys(msg, ['type', 'name', 'mode', 'level', 'hero', 'visibility']) || limited('room', 10, 60_000)) return wsError(client, 'Invalid room request');
      const name = cleanDisplayName(msg.name);
      const mode = MODES.has(msg.mode) ? msg.mode : null;
      const level = intIn(msg.level === undefined ? 1 : msg.level, 1, 12);
      const hero = HEROES.has(msg.hero) ? msg.hero : null;
      const visibility = msg.visibility === undefined ? 'private' : msg.visibility;
      if (!name || !mode || level === null || !hero || !['public', 'private'].includes(visibility)) return wsError(client, 'Invalid room request');
      if (rooms.size >= MAX_ROOMS) return wsError(client, 'Room capacity reached');
      const code = makeRoomCode();
      if (!code) return wsError(client, 'Could not create room');
      leaveRoom(client);
      const room = { code, mode, level, visibility, hostId: client.playerId, state: 'lobby', players: new Map(), kills: 0, waveIndex: 0, enemies: null, boss: null };
      room.players.set(client.playerId, { id: client.playerId, name, hero, ready: true, client });
      rooms.set(code, room);
      client.roomCode = code;
      return sendWS(client, { type: 'room_joined', playerId: client.playerId, room: roomSnapshot(room) });
    }
    if (msg.type === 'join_room') {
      if (!hasOnlyKeys(msg, ['type', 'code', 'name', 'hero']) || limited('room', 20, 60_000)) return wsError(client, 'Invalid join request');
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const name = cleanDisplayName(msg.name);
      const hero = HEROES.has(msg.hero) ? msg.hero : null;
      if (!/^[A-Z2-9]{8}$/.test(code) || !name || !hero) return wsError(client, 'Invalid join request');
      const room = rooms.get(code);
      if (!room) return wsError(client, 'Room not found');
      if (room.state !== 'lobby') return wsError(client, 'Match already started');
      if (room.players.size >= (room.mode === 'pvp' ? 2 : 4)) return wsError(client, 'Room is full');
      leaveRoom(client);
      room.players.set(client.playerId, { id: client.playerId, name, hero, ready: false, client });
      client.roomCode = code;
      sendWS(client, { type: 'room_joined', playerId: client.playerId, room: roomSnapshot(room) });
      return broadcast(room, {
        type: 'player_joined',
        player: { id: client.playerId, name, hero },
        room: roomSnapshot(room),
      }, client);
    }
    if (msg.type === 'leave_room') {
      if (!hasOnlyKeys(msg, ['type'])) return wsError(client, 'Invalid message');
      leaveRoom(client);
      return sendWS(client, { type: 'room_left' });
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room || !room.players.has(client.playerId)) return wsError(client, 'Join a room first');
    const player = room.players.get(client.playerId);

    switch (msg.type) {
      case 'update_lobby': {
        if (room.state !== 'lobby' || !hasOnlyKeys(msg, ['type', 'hero', 'ready', 'level', 'mode'])) return wsError(client, 'Invalid lobby update');
        if (msg.hero !== undefined) { if (!HEROES.has(msg.hero)) return wsError(client, 'Invalid hero'); player.hero = msg.hero; }
        if (msg.ready !== undefined) { if (typeof msg.ready !== 'boolean') return wsError(client, 'Invalid ready state'); player.ready = msg.ready; }
        if (msg.level !== undefined) {
          if (room.hostId !== client.playerId || intIn(msg.level, 1, 12) === null) return wsError(client, 'Invalid level');
          room.level = msg.level;
        }
        if (msg.mode !== undefined) {
          if (room.hostId !== client.playerId || !MODES.has(msg.mode)) return wsError(client, 'Invalid mode');
          room.mode = msg.mode;
        }
        return broadcast(room, { type: 'lobby_updated', room: roomSnapshot(room) });
      }
      case 'start_game': {
        if (!hasOnlyKeys(msg, ['type']) || room.hostId !== client.playerId || room.state !== 'lobby') return wsError(client, 'Cannot start match');
        if (room.mode === 'pvp' && room.players.size < 2) return wsError(client, 'PvP needs two players');
        room.state = 'playing';
        room.kills = 0;
        broadcast(room, { type: 'game_started', room: roomSnapshot(room) });
        if (room.mode === 'coop') {
          setTimeout(() => { if (rooms.get(room.code) === room && room.state === 'playing') spawnWave(room, 0); }, 1500).unref();
        }
        return;
      }
      case 'chat': {
        if (!hasOnlyKeys(msg, ['type', 'text']) || limited('chat', 10, 30_000)) return wsError(client, 'Chat rate limit');
        const text = cleanChatText(msg.text);
        if (!text) return wsError(client, 'Invalid chat message');
        // Name comes from the server-side player record, never the client.
        return broadcast(room, { type: 'chat', senderId: client.playerId, name: player.name, text });
      }
      case 'state': {
        if (room.state !== 'playing' || !hasOnlyKeys(msg, ['type', 'pos', 'yaw', 'anim', 'hp']) || limited('state', 400, 10_000)) return;
        const pos = vec3(msg.pos, 150);
        const yaw = numIn(msg.yaw, -Math.PI * 4, Math.PI * 4);
        const hp = intIn(msg.hp, 0, 1000);
        if (!pos || pos[1] < -10 || pos[1] > 30 || yaw === null || hp === null ||
            typeof msg.anim !== 'string' || !/^[A-Za-z0-9_ -]{1,40}$/.test(msg.anim)) return wsError(client, 'Invalid state');
        return broadcast(room, { type: 'state', senderId: client.playerId, pos, yaw, anim: msg.anim, hp }, client);
      }
      case 'attack': {
        if (room.state !== 'playing' || !hasOnlyKeys(msg, ['type', 'atkType', 'dir']) || limited('attack', 120, 10_000)) return wsError(client, 'Invalid attack');
        const dir = direction(msg.dir);
        if (!dir || !['staff', 'sword', 'jaw', 'tentpeg', 'sling', 'bow'].includes(msg.atkType)) return wsError(client, 'Invalid attack');
        return broadcast(room, { type: 'attack', senderId: client.playerId, atkType: msg.atkType, dir }, client);
      }
      case 'shoot_projectile': {
        if (room.state !== 'playing' || !hasOnlyKeys(msg, ['type', 'kind', 'pos', 'dir', 'speed']) || limited('projectile', 120, 10_000)) return wsError(client, 'Invalid projectile');
        const pos = vec3(msg.pos, 150);
        const dir = direction(msg.dir);
        const speed = numIn(msg.speed, 1, 90);
        if (!pos || !dir || speed === null || !['arrow', 'stone'].includes(msg.kind)) return wsError(client, 'Invalid projectile');
        return broadcast(room, { type: 'shoot_projectile', senderId: client.playerId, kind: msg.kind, pos, dir, speed }, client);
      }
      case 'spirit': {
        if (room.state !== 'playing' || !hasOnlyKeys(msg, ['type', 'hero', 'pos']) || limited('spirit', 20, 10_000)) return wsError(client, 'Invalid spirit event');
        const pos = vec3(msg.pos, 150);
        if (!pos || !HEROES.has(msg.hero)) return wsError(client, 'Invalid spirit event');
        return broadcast(room, { type: 'spirit', senderId: client.playerId, hero: msg.hero, pos }, client);
      }
      case 'hit_player': {
        if (room.mode !== 'pvp' || room.state !== 'playing' ||
            !hasOnlyKeys(msg, ['type', 'targetId', 'dmg', 'dir']) || limited('hit', 80, 10_000)) return wsError(client, 'Invalid hit');
        const dmg = intIn(msg.dmg, 1, 80);
        const dir = direction(msg.dir);
        const target = typeof msg.targetId === 'string' ? room.players.get(msg.targetId) : null;
        if (!target || target.id === client.playerId || dmg === null || !dir) return wsError(client, 'Invalid hit');
        return sendWS(target.client, { type: 'hit_player', senderId: client.playerId, targetId: target.id, dmg, dir });
      }
      case 'hit_enemy': {
        if (room.mode !== 'coop' || room.state !== 'playing' || !room.enemies ||
            !hasOnlyKeys(msg, ['type', 'enemyIdx', 'enemyId', 'dmg', 'dir']) || limited('hit', 120, 10_000)) return wsError(client, 'Invalid hit');
        const dmg = intIn(msg.dmg, 1, 120);
        const dir = direction(msg.dir);
        const enemy = room.enemies.find(e => e.id === msg.enemyId) ||
          (Number.isInteger(msg.enemyIdx) ? room.enemies[msg.enemyIdx] : null);
        if (!enemy || !enemy.alive || dmg === null || !dir) return;
        enemy.hp = Math.max(0, enemy.hp - dmg);
        if (enemy.hp <= 0) {
          enemy.alive = false;
          room.kills += 1;
          broadcast(room, { type: 'enemy_died', enemyId: enemy.id, killerId: client.playerId, kills: room.kills });
          if (room.enemies.every(e => !e.alive)) {
            room.waveState = 'cleared';
            broadcast(room, { type: 'wave_cleared', waveIndex: room.waveIndex });
            setTimeout(() => { if (rooms.get(room.code) === room && room.state === 'playing') spawnWave(room, room.waveIndex + 1); }, 3200).unref();
          }
        } else {
          broadcast(room, { type: 'enemy_damaged', enemyId: enemy.id, hp: enemy.hp, dmg, dir });
        }
        return;
      }
      case 'hit_boss': {
        if (room.mode !== 'coop' || room.state !== 'playing' || !room.boss || !room.boss.alive ||
            !hasOnlyKeys(msg, ['type', 'dmg', 'dir']) || limited('hit', 120, 10_000)) return wsError(client, 'Invalid hit');
        const dmg = intIn(msg.dmg, 1, 120);
        if (dmg === null || !direction(msg.dir)) return wsError(client, 'Invalid hit');
        room.boss.hp = Math.max(0, room.boss.hp - dmg);
        if (room.boss.hp <= 0) {
          room.boss.alive = false;
          room.kills += 1;
          room.state = 'finished';
          broadcast(room, { type: 'coop_victory', kills: room.kills });
        } else {
          broadcast(room, { type: 'boss_damaged', hp: room.boss.hp, dmg });
        }
        return;
      }
      case 'sync_enemies': {
        // Host snapshots are a Phase 8 fairness problem; Phase 7 only
        // bounds and validates them and restricts them to the host.
        if (room.mode !== 'coop' || room.state !== 'playing' || room.hostId !== client.playerId ||
            !hasOnlyKeys(msg, ['type', 'enemies']) || limited('sync', 160, 10_000)) return wsError(client, 'Invalid sync');
        if (!Array.isArray(msg.enemies) || msg.enemies.length > 32) return wsError(client, 'Invalid sync');
        const enemies = [];
        for (const e of msg.enemies) {
          if (!isPlainObject(e) || !hasOnlyKeys(e, ['i', 'hp', 'px', 'pz', 'alive'])) return wsError(client, 'Invalid sync');
          const i = intIn(e.i, 0, 127);
          const hp = intIn(e.hp, 0, 5000);
          const px = numIn(e.px, -150, 150);
          const pz = numIn(e.pz, -150, 150);
          if (i === null || hp === null || px === null || pz === null || typeof e.alive !== 'boolean') return wsError(client, 'Invalid sync');
          enemies.push({ i, hp, px, pz, alive: e.alive });
        }
        return broadcast(room, { type: 'sync_enemies', senderId: client.playerId, enemies }, client);
      }
      default:
        // No generic relay: forged victory/defeat/spawn/death events and
        // every other unlisted type are rejected here.
        return wsError(client, 'Unknown message type');
    }
  }

  server.on('upgrade', (req, socket) => {
    const reject = (status, text) => {
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    let url;
    try { url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`); }
    catch { return reject(400, 'Bad Request'); }
    if (url.pathname !== '/ws') return reject(404, 'Not Found');
    if (!onlineReady()) return reject(503, 'Service Unavailable');
    if (!originAllowed(req)) return reject(403, 'Forbidden');
    const session = sessionFromRequest(req);
    if (!session) return reject(401, 'Unauthorized');
    const ip = clientIp(req);
    if (!limiter.hit(`ws-connect:${ip}`, 30, 60_000).ok) return reject(429, 'Too Many Requests');
    if (wsClients.size >= MAX_WS_CLIENTS) return reject(503, 'Service Unavailable');
    if ([...wsClients].filter(c => c.ip === ip).length >= MAX_WS_PER_IP) return reject(429, 'Too Many Requests');
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key)) return reject(400, 'Bad Request');
    if (String(req.headers['sec-websocket-version']) !== '13') return reject(426, 'Upgrade Required');

    const accept = crypto.createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n'));
    socket.setTimeout(0);
    socket.setNoDelay(true);

    const client = {
      socket, ip, sessionId: session.sid,
      playerId: `p${nextPlayerSeq++}_${crypto.randomBytes(6).toString('base64url')}`,
      roomCode: null, strikes: 0, closed: false, cleaned: false,
      lastSeen: now(), awaitingPongSince: 0, heartbeat: null,
    };
    wsClients.add(client);
    client.heartbeat = setInterval(() => {
      const t = now();
      if (t - client.lastSeen > 90_000) return closeWS(client, 1001);
      if (client.awaitingPongSince && t - client.awaitingPongSince > 45_000) return closeWS(client, 1001);
      if (!client.awaitingPongSince) {
        client.awaitingPongSince = t;
        if (!socket.destroyed && socket.writable) socket.write(wsFrame(9, Buffer.from('hb')));
      }
    }, 30_000);
    client.heartbeat.unref();

    let buffer = Buffer.alloc(0);
    let fragments = [];
    let fragmentBytes = 0;
    const decoder = new TextDecoder('utf-8', { fatal: true });

    socket.on('data', chunk => {
      client.lastSeen = now();
      buffer = Buffer.concat([buffer, chunk]);
      if (buffer.length > MAX_WS_MESSAGE_BYTES + 14) return closeWS(client, 1009);
      while (buffer.length >= 2) {
        const byte0 = buffer[0];
        const byte1 = buffer[1];
        const fin = (byte0 & 0x80) !== 0;
        const rsv = byte0 & 0x70;
        const opcode = byte0 & 0x0f;
        const masked = (byte1 & 0x80) !== 0;
        let payloadLen = byte1 & 0x7f;
        let offset = 2;
        if (rsv !== 0 || !masked) return closeWS(client, 1002); // client frames must be masked, no extensions
        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          const big = buffer.readBigUInt64BE(2);
          if (big > BigInt(MAX_WS_MESSAGE_BYTES)) return closeWS(client, 1009);
          payloadLen = Number(big);
          offset = 10;
        }
        if (payloadLen > MAX_WS_MESSAGE_BYTES) return closeWS(client, 1009);
        if (opcode >= 8 && (!fin || payloadLen > 125)) return closeWS(client, 1002);
        if (buffer.length < offset + 4 + payloadLen) return;
        const maskKey = buffer.subarray(offset, offset + 4);
        offset += 4;
        const payload = Buffer.from(buffer.subarray(offset, offset + payloadLen));
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i % 4];
        buffer = buffer.subarray(offset + payloadLen);

        if (opcode === 8) return closeWS(client, 1000);
        if (opcode === 9) { if (!socket.destroyed) socket.write(wsFrame(10, payload)); continue; }
        if (opcode === 10) { client.awaitingPongSince = 0; continue; }
        if (opcode === 2) return closeWS(client, 1003); // text only
        if (opcode === 1) {
          if (fragments.length) return closeWS(client, 1002);
          fragments = [payload];
          fragmentBytes = payload.length;
        } else if (opcode === 0) {
          if (!fragments.length) return closeWS(client, 1002);
          fragments.push(payload);
          fragmentBytes += payload.length;
          if (fragmentBytes > MAX_WS_MESSAGE_BYTES) return closeWS(client, 1009);
        } else {
          return closeWS(client, 1002);
        }
        if (!fin) continue;
        const whole = Buffer.concat(fragments);
        fragments = [];
        fragmentBytes = 0;
        let text;
        try { text = decoder.decode(whole); }
        catch { return closeWS(client, 1007); }
        let msg;
        try { msg = JSON.parse(text); }
        catch { wsError(client, 'Invalid JSON'); continue; }
        try { handleWsMessage(client, msg); }
        catch (e) { log.error('WS handler error:', e && e.message); wsError(client, 'Internal error'); }
        if (client.closed) return;
      }
    });
    socket.on('close', () => cleanupClient(client));
    socket.on('error', () => cleanupClient(client));
  });

  function shutdown() {
    for (const client of [...wsClients]) closeWS(client, 1001);
    if (server.closeAllConnections) server.closeAllConnections();
    return new Promise(resolve => server.close(() => resolve()));
  }

  return { server, config, store, rooms, wsClients, shutdown, onlineReady };
}

if (require.main === module) {
  const app = createElahServer();
  app.server.listen(app.config.port, () => {
    console.log(`Server listening on http://localhost:${app.config.port}`);
    if (!app.config.online) console.log('Online features disabled (set ELAH_ONLINE=1 only for local development)');
    else if (!app.config.secretOk) console.log('Online requested but ELAH_HMAC_SECRET is missing/short; API and WebSocket fail closed');
    else if (!app.store.healthy) console.log('Online requested but leaderboard storage is corrupt; API and WebSocket fail closed');
    else console.log('Online development features enabled on /api and /ws (not a public launch)');
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => app.shutdown().then(() => process.exit(0)));
  }
}

module.exports = { createElahServer, envConfig };
