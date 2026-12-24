// Shared local test helpers: ephemeral server + masked WS client.
// Local only (127.0.0.1, temp data dirs); no external network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createElahServer } = require('../server.js');
export const SECRET = 'test-secret-that-is-at-least-32-chars-long';

export async function startApp(t, config = {}, nowRef = { t: Date.now() }) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mp-'));
  const app = createElahServer({
    config: { online: true, singleInstance: true, secret: SECRET, secretOk: true, dataDir, allowedOrigins: [], trustProxy: false, devSource: true, ...config }, // devSource: online requires verified bundle or explicit dev source (CI has no dist-web yet)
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

export async function guestCookie(ctx) {
  const res = await fetch(ctx.base + '/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ctx.origin, 'X-ELAH-Client': '1' },
    body: '{}',
  });
  if (res.status !== 200) throw new Error(`session ${res.status}`);
  return res.headers.get('set-cookie').split(';')[0];
}

export function wsConnect(ctx, { cookie, origin = ctx.origin } = {}) {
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

export class WsClient {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.messages = [];
    this.waiters = [];
    this.closed = false;
    this.seq = 0;
    socket.on('data', chunk => this._data(chunk));
    socket.on('close', () => { this.closed = true; this._wake(); });
    socket.on('error', () => { this.closed = true; this._wake(); });
  }
  nextSeq() { return ++this.seq; }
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
      } else if (opcode === 8) this.closed = true;
      else if (opcode === 9) this._sendFrame(10, payload);
      this._wake();
    }
  }
  _wake() { for (const w of this.waiters.splice(0)) w(); }
  _sendFrame(opcode, payload, { masked = true } = {}) {
    const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
    const mask = crypto.randomBytes(4);
    let header;
    if (data.length < 126) { header = Buffer.alloc(2); header[1] = data.length; }
    else if (data.length < 65536) { header = Buffer.alloc(4); header[1] = 126; header.writeUInt16BE(data.length, 2); }
    else { header = Buffer.alloc(10); header[1] = 127; header.writeBigUInt64BE(BigInt(data.length), 2); }
    header[0] = 0x80 | opcode;
    if (!masked) { this.socket.write(Buffer.concat([header, data])); return; }
    header[1] |= 0x80;
    const maskedData = Buffer.from(data);
    for (let i = 0; i < maskedData.length; i++) maskedData[i] ^= mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, maskedData]));
  }
  send(obj) { this._sendFrame(1, JSON.stringify(obj)); }
  async waitFor(pred, timeoutMs = 4000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const idx = this.messages.findIndex(pred);
      if (idx >= 0) return this.messages.splice(idx, 1)[0];
      if (this.closed) throw new Error('socket closed while waiting');
      if (Date.now() > deadline) throw new Error('timed out waiting for WS message');
      await new Promise(r => { this.waiters.push(r); setTimeout(r, 25); });
    }
  }
  drain(type) {
    const out = this.messages.filter(m => m.type === type);
    this.messages = this.messages.filter(m => m.type !== type);
    return out;
  }
  destroy() { this.socket.destroy(); }
}

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
