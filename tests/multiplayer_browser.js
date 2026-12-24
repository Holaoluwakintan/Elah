// Phase 8 two-client browser evidence (local online-dev only).
// Starts the real server with ELAH_ONLINE=1 + a throwaway secret, opens
// two isolated browser contexts at ?online=1, and drives visible UI:
// create room -> join by code -> host starts -> both reach play with
// server wave enemies. Captures console errors per client.
// Usage: ELAH_CHROME=/path/to/chrome node tests/multiplayer_browser.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { createElahServer } = require('../server.js');

const OUT = process.env.ELAH_OUT || '/tmp/elah-mp-browser';
const CHROME = process.env.ELAH_CHROME || '/opt/meta-chromium/chrome';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
      } else if (msg.method) this.handlers.forEach(h => h(msg));
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  on(fn) { this.handlers.push(fn); }
}

async function launchChrome() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mp-chrome-'));
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
    '--use-gl=swiftshader', '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio',
    '--window-size=1280,800', '--remote-debugging-port=0',
    `--user-data-dir=${userData}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve) => {
    let buf = '';
    const to = setTimeout(() => resolve(null), 20000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(to); resolve(m[1]); }
    });
    proc.on('exit', () => { clearTimeout(to); resolve(null); });
  });
  if (!wsUrl) throw new Error('Chrome did not start; set ELAH_CHROME');
  return { proc, wsUrl, userData };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-mp-data-'));
  const app = createElahServer({
    config: {
      online: true, singleInstance: true, secret: 'browser-test-secret-at-least-32-chars!!', secretOk: true,
      dataDir, allowedOrigins: [], trustProxy: false, waveDelayMs: 500,
      devSource: true, // ?online=1 gate exists only in source; public bundle strips it
    },
    log: { log() {}, error() {}, warn() {} },
  });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const chrome = await launchChrome();
  const report = { when: new Date().toISOString(), base, evidence: 'two browser contexts, visible clicks, local online-dev', clients: {}, consoleErrors: [], exceptions: [] };
  try {
    const ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);

    async function makeClient(label) {
      const { browserContextId } = await cdp.send('Target.createBrowserContext', {});
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => cdp.send(m, p, sessionId);
      await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
      await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
      cdp.on((msg) => {
        if (msg.sessionId !== sessionId) return;
        if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
          report.consoleErrors.push({ client: label, text: msg.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 400) });
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          report.exceptions.push({ client: label, text: String(msg.params.exceptionDetails?.text || '').slice(0, 400) });
        }
      });
      const evaluate = async (expr) => {
        const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(`${label} evaluate: ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
        return r.result.value;
      };
      const waitFor = async (expr, what, timeoutMs = 60000) => {
        const deadline = Date.now() + timeoutMs;
        for (;;) {
          const v = await evaluate(expr).catch(() => null);
          if (v) return v;
          if (Date.now() > deadline) throw new Error(`${label} timed out waiting for ${what}`);
          await sleep(500);
        }
      };
      const clickVisible = async (selector) => {
        const box = await waitFor(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (r.width < 2 || r.height < 2 || cs.display === 'none' || cs.visibility === 'hidden') return null; const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); if (!top || (top !== el && !el.contains(top))) return null; return { x, y }; })()`, selector);
        await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
        await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
      };
      await S('Page.navigate', { url: `${base}/?online=1&q=low&nomusic` });
      await waitFor(`!!(window.__elah && document.querySelector('#btn-mp') && !document.querySelector('#btn-mp').classList.contains('hidden'))`, 'menu + multiplayer button');
      return { label, S, evaluate, waitFor, clickVisible };
    }

    const a = await makeClient('host');
    const b = await makeClient('guest');

    await a.evaluate(`document.querySelector('#mp-name-input').value = 'Alice'`);
    await a.clickVisible('#btn-mp');
    await a.waitFor(`!document.querySelector('#mp-modal').classList.contains('hidden')`, 'mp modal');
    await a.waitFor(`!!document.querySelector('#mp-rooms-list .mp-empty-rooms, #mp-rooms-list .mp-room-item')`, 'room list (socket connected)');
    await a.clickVisible('#mp-btn-create');
    const code = await a.waitFor(`(() => { const el = document.querySelector('#mp-room-code'); const t = el && el.textContent.trim(); return /^[A-Z2-9]{8}$/.test(t || '') ? t : null; })()`, 'room code');
    report.roomCode = code;

    await b.evaluate(`document.querySelector('#mp-name-input').value = 'Bob'`);
    await b.clickVisible('#btn-mp');
    await b.waitFor(`!document.querySelector('#mp-modal').classList.contains('hidden')`, 'mp modal');
    await b.waitFor(`!!document.querySelector('#mp-rooms-list .mp-empty-rooms, #mp-rooms-list .mp-room-item')`, 'room list (socket connected)');
    await b.evaluate(`document.querySelector('#mp-code-input').value = ${JSON.stringify(code)}`);
    await b.clickVisible('#mp-btn-join');
    await b.waitFor(`document.querySelector('#mp-player-count')?.textContent === '2'`, 'guest in lobby');
    await a.waitFor(`document.querySelector('#mp-player-count')?.textContent === '2'`, 'host sees guest');

    await a.clickVisible('#mp-btn-start');
    for (const client of [a, b]) {
      const state = await client.waitFor(`(() => { const g = window.__elah && window.__elah.G; if (!g || g.phase !== 'play') return null; const alive = g.enemies.filter(e => e.alive && e.serverEnemyId).length; return alive >= 3 ? { phase: g.phase, serverEnemies: alive, hp: Math.round(window.__elah.player.hp) } : null; })()`, 'play with server wave', 90000);
      report.clients[client.label] = state;
      const shot = await client.S('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${client.label}.png`), Buffer.from(shot.data, 'base64'));
    }
    report.serverRooms = [...app.rooms.values()].map(r => ({ code: r.code, state: r.state, players: r.players.size, waveIndex: r.waveIndex }));
    report.ok = report.consoleErrors.length === 0 && report.exceptions.length === 0;
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    try { chrome.proc.kill('SIGKILL'); } catch { /* noop */ }
    await app.shutdown();
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(chrome.userData, { recursive: true, force: true });
  }
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
