// ELAH browser smoke / playthrough-evidence harness (Phase 1/2).
//
// Drives a real Chromium via the DevTools Protocol (no puppeteer/playwright
// dependency; Node >= 22 global WebSocket + fetch). Serves the repo on
// localhost, captures console errors, exceptions and failed requests, takes
// screenshots, and samples window.__elah game state.
//
// Honesty rules:
//  - Menu/pause/retry interactions use real mouse events on elements that are
//    verified visible first. Hidden UI is never clicked by this harness.
//  - Level starts use the existing ?bot&l=N QA flags (direct level flag +
//    in-game autoplay bot). That is START evidence, not proof a human can
//    finish the level. The in-game bot also auto-dismisses story cards and
//    picks covenant/relic/upgrade options programmatically.
//  - Lose/retry is set up with the __elah.hurt() QA hook, then the visible
//    RISE AGAIN button is clicked with the mouse. Labelled as such.
//
// Usage:
//   node tests/browser_smoke.js
//   ELAH_LEVELS=1,7,12 ELAH_SECONDS=20 node tests/browser_smoke.js
//   ELAH_CHROME=/path/to/chrome ELAH_OUT=/tmp/elah-qa node tests/browser_smoke.js
// Exit code 1 if boot/menu fails, any level fails to reach play, or any
// console error / exception / failed request is captured.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || '/tmp/elah-browser-smoke';
const LEVELS = (process.env.ELAH_LEVELS || '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number).filter(Boolean);
const SECONDS = +(process.env.ELAH_SECONDS || 18);
const SKIP_MENU = !!process.env.ELAH_SKIP_MENU;
const SKIP_PAUSE = !!process.env.ELAH_SKIP_PAUSE;
const TRANSITIONS = !!process.env.ELAH_TRANSITIONS; // lose/retry/next/menu beyond level 1 (QA-hook setup, visible clicks)
const VIEW_W = +(process.env.ELAH_VIEW_W || 960), VIEW_H = +(process.env.ELAH_VIEW_H || 540);
// Optional seeded campaign save (QA evidence, labelled in report):
// ELAH_SEED_UP=sword:2,bow:2,bronze:2,men:1 simulates upgrades a player
// would carry into a later level from earlier campaign levels.
const SEED_UP = process.env.ELAH_SEED_UP || '';
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.hdr': 'application/octet-stream' };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function launchChrome() {
  const userData = fs.mkdtempSync('/tmp/elah-chrome-');
  for (const bin of CHROME_CANDIDATES) {
    const proc = spawn(bin, [
      '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', ...(process.env.ELAH_CHROME_FLAGS ? process.env.ELAH_CHROME_FLAGS.split(' ') : []),
      '--autoplay-policy=no-user-gesture-required', '--mute-audio',
      `--window-size=${process.env.ELAH_MENU_W || 1280},${process.env.ELAH_MENU_H || 800}`, '--remote-debugging-port=0',
      `--user-data-dir=${userData}`, 'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise((resolve) => {
      let buf = '';
      const to = setTimeout(() => resolve(null), 15000);
      proc.stderr.on('data', (d) => {
        buf += d;
        const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m) { clearTimeout(to); resolve(m[1]); }
      });
      proc.on('error', () => { clearTimeout(to); resolve(null); });
      proc.on('exit', () => { clearTimeout(to); resolve(null); });
    });
    if (wsUrl) return { proc, wsUrl, bin, userData };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error(`No usable Chromium found. Tried: ${CHROME_CANDIDATES.join(', ')}. Set ELAH_CHROME.`);
}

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

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const chrome = await launchChrome();
  const report = { when: new Date().toISOString(), chrome: chrome.bin, base, secondsPerLevel: SECONDS, seedUp: SEED_UP || null, evidence: SEED_UP ? 'bot + seeded campaign upgrades (QA)' : 'bot, fresh save (QA)', menu: null, levels: [], pauseResume: null, loseRetry: null, transitions: null, consoleErrors: [], exceptions: [], failedRequests: [], perf: { note: 'Chromium SwiftShader software rendering; timings/FPS are not device claims', network: [], snapshots: {} } };
  const netById = new Map();
  const netSnapshot = (label) => {
    const rows = [...netById.values()].filter(r => r.finished);
    const byType = {};
    for (const r of rows) { const t = r.type || 'Other'; byType[t] = byType[t] || { requests: 0, encodedBytes: 0 }; byType[t].requests++; byType[t].encodedBytes += r.encodedBytes || 0; }
    report.perf.snapshots[label] = { requests: rows.length, encodedBytes: rows.reduce((n, r) => n + (r.encodedBytes || 0), 0), byType,
      largest: rows.slice().sort((a, b) => (b.encodedBytes || 0) - (a.encodedBytes || 0)).slice(0, 12).map(r => ({ url: r.url.replace(base, ''), type: r.type, status: r.status, encodedBytes: r.encodedBytes || 0, fromCache: !!r.fromCache })) };
    return report.perf.snapshots[label];
  };
  let current = 'boot'; const harnessT0 = Date.now(); const elapsed = () => +((Date.now() - harnessT0) / 1000).toFixed(1);
  try {
    const ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => cdp.send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    if (process.env.ELAH_BYPASS_SW) await S('Network.setBypassServiceWorker', { bypass: true }).catch(() => {}); // perf runs: count real asset bytes, not SW-cache 0s
    await S('Page.bringToFront').catch(() => {});
    await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {}); // keep headless page 'visible' so visibilitychange does not auto-pause mid-test
    cdp.on((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
        report.consoleErrors.push({ where: current, t: elapsed(), text: msg.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 500) });
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        report.exceptions.push({ where: current, t: elapsed(), text: (d.exception && d.exception.description || d.text || '').slice(0, 800) });
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        report.consoleErrors.push({ where: current, t: elapsed(), text: String(msg.params.entry.text).slice(0, 500) });
      }
      if (msg.method === 'Network.requestWillBeSent') {
        netById.set(msg.params.requestId, { where: current, t: elapsed(), url: msg.params.request.url, type: msg.params.type, finished: false });
      }
      if (msg.method === 'Network.responseReceived') {
        const r = netById.get(msg.params.requestId) || { url: msg.params.response.url, type: msg.params.type };
        Object.assign(r, { status: msg.params.response.status, fromCache: !!msg.params.response.fromDiskCache, mimeType: msg.params.response.mimeType });
        netById.set(msg.params.requestId, r);
        if (msg.params.response.status >= 400) {
          report.failedRequests.push({ where: current, t: elapsed(), url: msg.params.response.url, status: msg.params.response.status });
        }
      }
      if (msg.method === 'Network.loadingFinished') {
        const r = netById.get(msg.params.requestId); if (r) { r.finished = true; r.encodedBytes = msg.params.encodedDataLength || 0; }
      }
      if (msg.method === 'Network.loadingFailed') {
        report.failedRequests.push({ where: current, t: elapsed(), error: msg.params.errorText, type: msg.params.type });
      }
    });
    const evaluate = async (expr) => {
      const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
      return r.result.value;
    };
    const waitFor = async (expr, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        try { if (await evaluate(expr)) return true; } catch {}
        await sleep(400);
      }
      throw new Error(`timeout waiting for ${label}`);
    };
    const navigate = async (url) => { await S('Page.navigate', { url }); await sleep(300); };
    const screenshot = async (name) => {
      const { data } = await S('Page.captureScreenshot', { format: 'png' });
      const file = path.join(OUT, name);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      return file;
    };
    // Real mouse click, only after verifying the element is visible.
    const clickVisible = async (selector, fast = false) => {
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); return !!el; })()`);
      if (!fast) await sleep(700); // let scroll-snap settle before hit-testing
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; let a = el.parentElement; while (a) { if (a.scrollWidth > a.clientWidth + 4) { const r = el.getBoundingClientRect(); a.scrollLeft += (r.x + r.width / 2) - innerWidth / 2; break; } a = a.parentElement; } return true; })()`);
      if (!fast) await sleep(400);
      const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (hit !== el && !el.contains(hit)) return { debug: { rect: [r.x,r.y,r.width,r.height], hit: hit ? hit.tagName + '.' + hit.className + '#' + hit.id : null, inner: [innerWidth, innerHeight] } }; const cs = getComputedStyle(el); const vis = r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0; return vis ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
      if (!rect || rect.debug) throw new Error(`refusing to click non-visible ${selector} ${rect ? JSON.stringify(rect.debug) : ''}`);
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    };
    const state = () => evaluate(`(() => { const e = window.__elah; if (!e) return null; const G = e.G; const vis = (id) => { const el = document.getElementById(id); return !!el && el.classList.contains('show'); }; return { level: e.level, world: e.world, phase: G.phase, stage: G.stage, seq: e.seq, paused: G.paused, flowId: G.flowId, hidden: document.hidden, kills: G.kills, spirit: Math.round(G.spirit), fps: G.fps || null, enemiesAlive: G.enemies.filter(x => x.alive).length, enemiesTotal: e.enemiesTotal, spoils: e.spoils, captives: e.captives, fin: e.fin, enemies: G.enemies.filter(x=>x.alive).map(x=>({kind:x.kind,hp:Math.round(x.hp),maxHp:Math.round(x.maxHp),shieldHp:x.shieldHp||0,state:x.state,dist:+x.pos.distanceTo({x:e.player.pos[0],y:e.player.pos[1],z:e.player.pos[2]}).toFixed(1)})), allies: e.allies, logCounts: G.log.reduce((m,l)=>(m[l.type]=(m[l.type]||0)+1,m),{}), wave: G.wave, gameT: G.t0 ? +(performance.now()/1000 - G.t0).toFixed(1) : null, player: e.player, boss: e.boss, tris: e.tris, drawCalls: e.renderer ? e.renderer.info.render.calls : null, rendererInfo: e.renderer ? { calls: e.renderer.info.render.calls, triangles: e.renderer.info.render.triangles, geometries: e.renderer.info.memory.geometries, textures: e.renderer.info.memory.textures, programs: e.renderer.info.programs ? e.renderer.info.programs.length : null } : null, sceneObjects: e.sceneStats ? e.sceneStats().n : null, quality: e.quality, dpr: e.dpr, screens: { menu: vis('menu'), title: vis('title'), card: vis('card'), upgrade: vis('upgrade'), covenant: vis('covenant-screen'), relic: vis('relic-screen'), win: vis('win'), lose: vis('lose'), paused: vis('paused') }, logTail: G.log.slice(-6).map(l => l.type) }; })()`);

    const waitPlayWithSkip = async (timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ui = await evaluate(`(() => ({ phase: window.__elah && window.__elah.G.phase, story: document.getElementById('story').classList.contains('on'), cinema: !!document.getElementById('cinema-overlay'), card: document.getElementById('card').classList.contains('show'), covenant: document.getElementById('covenant-screen').classList.contains('show') }))()`).catch(() => null);
        if (ui && ui.phase === 'play') return true;
        if (ui && (ui.story || ui.cinema)) { await S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); await S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); }
        else if (ui && ui.card) await clickVisible('#card-btn').catch(() => {});
        else if (ui && ui.covenant) await clickVisible('#covenant-cards > *').catch(() => {});
        await sleep(800);
      }
      throw new Error(`timeout waiting for ${label}`);
    };

    // --- Menu boot (no bot): visible buttons, online hidden, level select ---
    if (!SKIP_MENU) {
    current = 'menu';
    await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic`);
    await waitFor(`!!window.__elah && document.getElementById('menu').classList.contains('show')`, 60000, 'menu');
    // First-run flashing-lights warning (fresh profile): it must appear
    // once over the menu, focus the safe CONTINUE choice, offer Reduce
    // Flashes, and persist flashWarningSeen after a visible click.
    await waitFor(`document.getElementById('confirm-dialog').classList.contains('show')`, 10000, 'flash warning');
    report.flashWarning = await evaluate(`(() => ({ title: document.getElementById('confirm-title').textContent, text: document.getElementById('confirm-text').textContent, ok: document.getElementById('confirm-ok').textContent, cancel: document.getElementById('confirm-cancel').textContent, role: document.getElementById('confirm-dialog').getAttribute('role'), focused: document.activeElement && document.activeElement.id }))()`);
    await screenshot('flash-warning.png');
    await clickVisible('#confirm-cancel');
    await waitFor(`!document.getElementById('confirm-dialog').classList.contains('show')`, 10000, 'flash warning dismissed');
    // §41 first-run setup: Settings opens with banner, language focused.
    await waitFor(`document.getElementById('settings').classList.contains('show') && !document.getElementById('setup-banner').hidden`, 10000, 'first-run setup');
    report.setup = await evaluate(`(() => ({ banner: document.getElementById('setup-banner').textContent, focusedLang: document.activeElement && document.activeElement.dataset && document.activeElement.dataset.lang, order: ['set-save-label','play-title','a11y-title','controls-title','graphics-title','set-erase-all'].map(id => document.getElementById(id).getBoundingClientRect().y + document.querySelector('#settings .setbox').scrollTop) }))()`);
    await clickVisible('#set-done');
    await waitFor(`!document.getElementById('settings').classList.contains('show') && document.getElementById('menu').classList.contains('show')`, 10000, 'setup done');
    report.flashWarning.after = await evaluate(`(() => { try { const s = JSON.parse(localStorage.getItem('elah-settings') || '{}'); return { seen: s.flashWarningSeen, flashReduction: !!s.flashReduction, setupDone: s.setupDone }; } catch { return null; } })()`);
    report.setup.ok = /choose language/.test(report.setup.banner) && report.setup.focusedLang === 'en'
      && report.setup.order.every((v, i) => i === 0 || v > report.setup.order[i - 1])
      && report.flashWarning.after && report.flashWarning.after.setupDone === true;
    if (!report.setup.ok) throw new Error('first-run setup evidence failed: ' + JSON.stringify(report.setup));
    report.flashWarning.ok = /Flashing lights warning/.test(report.flashWarning.title)
      && report.flashWarning.ok === 'Reduce Flashes' && report.flashWarning.cancel === 'CONTINUE'
      && report.flashWarning.role === 'alertdialog' && report.flashWarning.focused === 'confirm-cancel'
      && report.flashWarning.after && report.flashWarning.after.seen === true && report.flashWarning.after.flashReduction === false;
    if (!report.flashWarning.ok) throw new Error('flash warning evidence failed: ' + JSON.stringify(report.flashWarning));
    report.menu = await evaluate(`(() => { const vis = (id) => { const el = document.getElementById(id); if (!el) return 'missing'; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none'; }; return { play: vis('btn-play'), levels: vis('btn-levels'), multiplayerVisible: vis('btn-mp'), leaderboardVisible: vis('btn-leaderboard'), realismLink: !!document.querySelector('a[href="realism.html"]') }; })()`);
    await sleep(1500); report.menu.perf = netSnapshot('menuReady'); report.menu.state = await state();
    await screenshot('menu.png');
    await clickVisible('#btn-levels');
    await waitFor(`document.getElementById('title').classList.contains('show')`, 10000, 'level select');
    report.menu.levelCards = await evaluate(`document.querySelectorAll('.lvc:not(.soon)').length`);
    await sleep(1500); report.menu.levelSelectPerf = netSnapshot('levelSelect');
    await screenshot('level-select.png');
    // Strict locking (delight, 2026-12-22): fresh save, click the locked
    // Level 2 card (run 4) visibly; it must only explain + BACK, never start.
    const levelBefore = await evaluate(`window.__elah.level`);
    await clickVisible('.lvc[data-l="4"]');
    await waitFor(`document.getElementById('card').classList.contains('show')`, 10000, 'locked card');
    const lockedCard = await evaluate(`(() => ({ who: document.getElementById('card-who').textContent, text: document.getElementById('card-text').textContent, btn: document.getElementById('card-btn').textContent, btn2Visible: document.getElementById('card-btn2').style.display !== 'none' }))()`);
    await screenshot('locked-card.png');
    await clickVisible('#card-btn');
    await waitFor(`document.getElementById('title').classList.contains('show')`, 10000, 'back to level select');
    const levelAfter = await evaluate(`window.__elah.level`);
    // ?l= without ?bot must not jump past locking.
    await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic&l=7`);
    await waitFor(`!!window.__elah && document.getElementById('menu').classList.contains('show')`, 60000, 'menu after ?l=7');
    const levelAfterQuery = await evaluate(`window.__elah.level`);
    report.menu.strictLocking = { levelBefore, lockedCard, levelAfter, levelAfterQueryNoBot: levelAfterQuery,
      ok: levelBefore === 1 && /LOCKED/.test(lockedCard.who) && lockedCard.btn === 'BACK' && !lockedCard.btn2Visible && !/preview/i.test(lockedCard.text) && levelAfter === 1 && levelAfterQuery === 1 };
    // Phase 3 accessibility evidence: dialog focus trap, reduced-motion
    // setting, touch-layout mirroring, fake-gamepad menu navigation.
    // Buttons are clicked visibly; PUSH/EXECUTE are force-shown and the
    // gamepad is injected (both labelled QA setup, not human evidence).
    current = 'a11y';
    const key = async (k, code, vk, modifiers = 0) => { await S('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers }); await S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers }); await sleep(250); };
    await clickVisible('#btn-settings');
    await waitFor(`document.getElementById('settings').classList.contains('show')`, 10000, 'settings dialog');
    const dialog0 = await evaluate(`(() => { const d = document.getElementById('settings'); return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), labelledby: d.getAttribute('aria-labelledby'), focusInside: d.contains(document.activeElement), focusId: document.activeElement && document.activeElement.id }; })()`);
    await key('Tab', 'Tab', 9);
    const tabInside = await evaluate(`document.getElementById('settings').contains(document.activeElement)`);
    await key('Tab', 'Tab', 9, 8); // Shift+Tab
    const shiftTabInside = await evaluate(`document.getElementById('settings').contains(document.activeElement)`);
    await clickVisible('#set-motion');
    const motionOn = await evaluate(`(() => ({ pressed: document.getElementById('set-motion').getAttribute('aria-pressed'), bodyClass: document.body.classList.contains('reduced-motion'), saved: JSON.parse(localStorage.getItem('elah-settings') || '{}').reducedMotion }))()`);
    await clickVisible('#set-touch-layout button[data-tl="left"]');
    const southpaw = await evaluate(`(() => { document.getElementById('touch').classList.remove('hidden'); document.getElementById('b-push').classList.add('on'); document.getElementById('b-exec').classList.remove('hidden'); const c = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(r.x + r.width / 2); }; return { pushCx: c('b-push'), execCx: c('b-exec'), attackCx: c('b-attack'), mid: Math.round(innerWidth / 2) }; })()`);
    await clickVisible('#set-touch-layout button[data-tl="large"]');
    await sleep(600); // let any width transition settle before measuring
    const large = await evaluate(`(() => { const w = (id) => Math.round(document.getElementById(id).getBoundingClientRect().width); return { pushW: w('b-push'), execW: w('b-exec'), touchClass: document.getElementById('touch').className, setting: window.__elah.settings().touchLayout }; })()`);
    await clickVisible('#set-touch-layout button[data-tl="standard"]');
    await clickVisible('#set-motion'); // restore reduced motion off for later levels
    await evaluate(`(() => { document.getElementById('b-push').classList.remove('on'); document.getElementById('b-exec').classList.add('hidden'); window.__fakeGp = { connected: true, id: 'QA Fake Pad', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__fakeGp]; document.getElementById('set-q').querySelector('button').focus(); return document.activeElement.textContent; })()`);
    const padBefore = await evaluate(`document.activeElement.textContent`);
    await evaluate(`window.__fakeGp.buttons[13].pressed = true`); await sleep(400);
    await evaluate(`window.__fakeGp.buttons[13].pressed = false`); await sleep(300);
    const padAfterDown = await evaluate(`(() => ({ id: document.activeElement.id, text: document.activeElement.textContent, inside: document.getElementById('settings').contains(document.activeElement) }))()`);
    await evaluate(`document.getElementById('set-done').focus(); window.__fakeGp.buttons[0].pressed = true`); await sleep(400);
    await evaluate(`window.__fakeGp.buttons[0].pressed = false`);
    await waitFor(`document.getElementById('menu').classList.contains('show') && !document.getElementById('settings').classList.contains('show')`, 10000, 'gamepad A closes settings');
    const focusAfterDone = await evaluate(`document.activeElement && document.activeElement.id`);
    await clickVisible('#btn-settings');
    await waitFor(`document.getElementById('settings').classList.contains('show')`, 10000, 'settings reopen');
    await key('Escape', 'Escape', 27);
    const escapeClosed = await evaluate(`!document.getElementById('settings').classList.contains('show') && document.getElementById('menu').classList.contains('show')`);
    const focusAfterEscape = await evaluate(`document.activeElement && document.activeElement.id`);
    await screenshot('a11y-menu.png');
    report.menu.a11y = { dialog: dialog0, tabInside, shiftTabInside, motionOn, southpaw, large, padBefore, padAfterDown, gamepadAClosed: true, escapeClosed, focusAfterDone, focusAfterEscape,
      setup: 'visible clicks; PUSH/EXECUTE force-shown for geometry; injected fake gamepad',
      ok: dialog0.role === 'dialog' && dialog0.modal === 'true' && dialog0.focusInside && tabInside && shiftTabInside
        && motionOn.pressed === 'true' && motionOn.bodyClass && motionOn.saved === true
        && southpaw.pushCx < southpaw.mid && southpaw.execCx < southpaw.mid && southpaw.attackCx < southpaw.mid
        && large.setting === 'large' && large.pushW >= 110 && large.execW >= 86 && padAfterDown.inside && padAfterDown.text !== padBefore && escapeClosed && focusAfterDone === 'btn-settings' && focusAfterEscape === 'btn-settings' };
    console.log('menu:', JSON.stringify(report.menu));
    } else report.menu = { skipped: true };

    // Smaller viewport for level sampling (SwiftShader speed); menu needs 1280x800 to fit.
    await S('Emulation.setDeviceMetricsOverride', { width: VIEW_W, height: VIEW_H, deviceScaleFactor: +(process.env.ELAH_SCALE || 1), mobile: false });
    // --- Per-level bot start sampling ---
    for (const display of LEVELS) {
      current = `level-${display}`;
      const entry = { display, reachedPlay: false, won: false, lost: false, samples: [], error: null };
      try {
        if (SEED_UP) {
          await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic`);
          await evaluate(`(() => { const up = {}; for (const part of ${JSON.stringify(SEED_UP)}.split(',')) { const [k, v] = part.split(':'); if (k) up[k.trim()] = +v || 0; } localStorage.setItem('elah-save-v2', JSON.stringify({ _v: 2, open: {}, unlocked: 13, coins: 0, armour: 0, up, done: {}, level: 1, feats: {} })); return true; })()`);
        }
        await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic&bot&l=${display}`);
        const bootT0 = Date.now(); await waitFor(`!!window.__elah && (document.getElementById('title').classList.contains('show') || document.getElementById('menu').classList.contains('show'))`, 120000, `level ${display} boot`); entry.bootMs = Date.now() - bootT0;
        const t0 = Date.now();
        let last = null;
        while (Date.now() - t0 < SECONDS * 1000) {
          // Human-style progression: skip cinematics with Space, click visible cards/choices.
          try {
            const ui = await evaluate(`(() => { const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'; }; return { story: document.getElementById('story').classList.contains('on'), cinema: !!document.getElementById('cinema-overlay'), card: vis('#card.show #card-btn'), covenant: vis('#covenant-screen.show .cvcards > *'), relic: vis('#relic-screen.show .rlcards > *'), upgrade: vis('#upgrade.show #up-go') }; })()`);
            if (ui.story || ui.cinema) { await S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); await S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }); }
            else if (ui.card) await clickVisible('#card-btn');
            else if (ui.covenant) await clickVisible('#covenant-cards > *');
            else if (ui.relic) await clickVisible('#relic-cards > *');
            else if (ui.upgrade) await clickVisible('#up-go');
          } catch {}
          last = await state();
          if (last) {
            entry.samples.push({ t: +((Date.now() - t0) / 1000).toFixed(1), phase: last.phase, stage: last.stage, seq: last.seq, wave: last.wave, kills: last.kills, enemiesAlive: last.enemiesAlive, enemiesTotal: last.enemiesTotal, spoils: last.spoils, captives: last.captives, fin: last.fin, enemies: last.enemies, allies: last.allies, spirit: last.spirit, logCounts: last.logCounts, hp: last.player && Math.round(last.player.hp), playerState: last.player && last.player.state, playerPos: last.player && last.player.pos, bossHp: last.boss && Math.round(last.boss.hp), bossState: last.boss && last.boss.state, fps: last.fps, gameT: last.gameT, tris: last.tris, drawCalls: last.drawCalls, rendererInfo: last.rendererInfo, sceneObjects: last.sceneObjects });
            if (entry.samples.length % 5 === 1) console.log(`  [${display}] t=${entry.samples[entry.samples.length-1].t}s phase=${last.phase} stage=${last.stage} kills=${last.kills} enemies=${last.enemiesAlive}/${last.enemiesTotal} spoils=${JSON.stringify(last.spoils)} hp=${last.player&&Math.round(last.player.hp)} spirit=${last.spirit} fin=${last.fin?last.fin.prog:'-'} boss=${last.boss?Math.round(last.boss.hp)+'/'+last.boss.state+'@'+last.boss.dist:'-'} pos=${JSON.stringify(last.player&&last.player.pos)} pst=${last.player&&last.player.state} near=${last.enemies&&last.enemies.length?Math.min(...last.enemies.map(e=>e.dist)):'-'} log=${JSON.stringify(last.logCounts)}`);
            if (last.phase === 'play') entry.reachedPlay = true;
            if (last.phase === 'won' || last.screens.win) { entry.won = true; break; }
            if (last.phase === 'lost' || last.screens.lose) { entry.lost = true; break; }
          }
          await sleep(2000);
        }
        entry.final = last;
        entry.screenshot = await screenshot(`level-${display}.png`);
      } catch (e) { entry.error = String(e.message || e); }
      report.levels.push(entry);
      console.log(`level ${display}: play=${entry.reachedPlay} won=${entry.won} lost=${entry.lost} kills=${entry.final ? entry.final.kills : '?'} phase=${entry.final ? entry.final.phase : '?'} stage=${entry.final ? entry.final.stage : '?'} fps=${entry.final ? entry.final.fps : '?'}${entry.error ? ' ERROR ' + entry.error : ''}`);
    }

    // --- Pause/resume + lose/retry on level 1 (visible clicks) ---
    current = 'pause-lose-retry';
    if (SKIP_PAUSE) { report.pauseResume = { skipped: true }; report.loseRetry = { skipped: true }; }
    else try {
      await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic&bot&l=1`);
      await waitPlayWithSkip(180000, 'level 1 play');
      await clickVisible('#btn-pause');
      await sleep(600);
      const pausedState = await state();
      await screenshot('paused.png');
      await clickVisible('#btn-resume');
      await sleep(600);
      const resumedState = await state();
      report.pauseResume = { paused: pausedState.paused && pausedState.screens.paused, resumed: !resumedState.paused };
      // QA-hook setup for death, then visible retry click.
      await evaluate(`window.__elah.G.angelUsed = true; window.__elah.hurt(99999)`); // QA setup: bypass angel rescue so death is deterministic
      await waitFor(`document.getElementById('lose').classList.contains('show')`, 15000, 'lose screen');
      await screenshot('lose.png');
      await clickVisible('#btn-retry');
      await sleep(3000);
      const retryState = await state();
      report.loseRetry = { loseShown: true, afterRetryPhase: retryState.phase, afterRetryHp: retryState.player && Math.round(retryState.player.hp), setup: '__elah.hurt(99999) QA hook; retry clicked visibly' };
      await screenshot('after-retry.png');
    } catch (e) { report.pauseResume = { error: String(e.message || e) }; }
    // --- Transitions beyond level 1: pause-during-death, lose/retry,
    // win/next, pause/menu on Joshua (display 7). Death/win are set up with
    // __elah QA hooks; every button is clicked visibly. This proves the
    // transition wiring, not natural human win/lose.
    if (TRANSITIONS) {
      current = 'transitions-joshua';
      try {
        await navigate(`${base}/?q=${process.env.ELAH_Q || 'low'}&nomusic&bot&l=7`);
        await waitPlayWithSkip(180000, 'joshua play');
        const runBefore = await evaluate(`window.__elah.level`);
        await evaluate(`window.__elah.G.angelUsed = true; window.__elah.hurt(99999)`); // QA setup: bypass angel rescue
        await clickVisible('#btn-pause', true);
        await sleep(3200);
        const duringDeath = await state(); console.log('duringDeath:', JSON.stringify({paused:duringDeath.paused,flowId:duringDeath.flowId,phase:duringDeath.phase,player:duringDeath.player,screens:duringDeath.screens}));
        await clickVisible('#btn-resume');
        await waitFor(`document.getElementById('lose').classList.contains('show')`, 15000, 'joshua lose after resume');
        await screenshot('joshua-lose.png');
        await clickVisible('#btn-retry');
        await waitPlayWithSkip(180000, 'joshua retry play');
        const afterRetry = await state();
        await evaluate(`window.__elah.win()`);
        await waitFor(`document.getElementById('win').classList.contains('show')`, 15000, 'joshua win screen');
        await screenshot('joshua-win.png');
        await clickVisible('#btn-next');
        await waitFor(`window.__elah.level !== ${runBefore} && (window.__elah.G.phase === 'play' || window.__elah.G.phase === 'cine')`, 60000, 'next level started');
        const afterNext = await state();
        await waitPlayWithSkip(180000, 'next level play');
        await clickVisible('#btn-pause');
        await sleep(600);
        await clickVisible('#btn-menu');
        await waitFor(`!!window.__elah && (document.getElementById('menu').classList.contains('show') || window.__elah.G.phase === 'title' || window.__elah.G.phase === 'play')`, 120000, 'back to menu'); // ?bot auto-starts after reload, so menu may be transient
        report.transitions = {
          display: 7, runBefore,
          pauseDuringDeathHeldLose: duringDeath.paused && !duringDeath.screens.lose,
          loseAfterResume: true,
          retryPhase: afterRetry.phase, retryHp: afterRetry.player && Math.round(afterRetry.player.hp), retryPaused: afterRetry.paused,
          nextRun: afterNext.level, nextPhase: afterNext.phase,
          menuShown: true,
          setup: '__elah.hurt/win QA hooks; pause/resume/retry/next/menu clicked visibly',
        };
      } catch (e) { report.transitions = { error: String(e.message || e), debugState: await state().catch(() => null) }; }
      console.log('transitions:', JSON.stringify(report.transitions));
    }

    console.log('pause/resume:', JSON.stringify(report.pauseResume));
    console.log('lose/retry:', JSON.stringify(report.loseRetry));
  } finally {
    netSnapshot('final'); report.perf.network = [...netById.values()].map(r => ({ where: r.where, url: r.url.replace(base, ''), type: r.type, status: r.status, encodedBytes: r.encodedBytes || 0, fromCache: !!r.fromCache }));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    try { chrome.proc.kill('SIGKILL'); } catch {}
    server.close();
  }
  console.log(`\nconsole errors: ${report.consoleErrors.length}, exceptions: ${report.exceptions.length}, failed requests: ${report.failedRequests.length}`);
  const seenErr = new Map();
  for (const e of [...report.exceptions, ...report.consoleErrors]) { const k = e.where + '|' + e.text.split('\n')[0]; if (!seenErr.has(k)) seenErr.set(k, { ...e, n: 0 }); seenErr.get(k).n++; }
  for (const e of [...seenErr.values()].slice(0, 5)) console.log(`  ERR x${e.n} first t=${e.t}s`, e.where, e.text);
  for (const f of report.failedRequests) console.log('  FAILREQ', f.where, f.status || f.error, f.url || '');
  console.log(`report: ${path.join(OUT, 'report.json')}`);
  const menuOk = SKIP_MENU || (report.menu && report.menu.play && !report.menu.multiplayerVisible && !report.menu.leaderboardVisible && report.menu.strictLocking && report.menu.strictLocking.ok);
  const levelsOk = report.levels.every(l => l.reachedPlay && !l.error);
  const transitionsOk = !TRANSITIONS || (report.transitions && !report.transitions.error && report.transitions.pauseDuringDeathHeldLose && report.transitions.retryPhase === 'play' && !report.transitions.retryPaused && report.transitions.menuShown);
  if (!menuOk || !levelsOk || !transitionsOk || report.consoleErrors.length || report.exceptions.length || report.failedRequests.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
