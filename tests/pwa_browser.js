// Phase 9 PWA browser evidence: real server (CSP headers, online disabled),
// fresh profile. Verifies the service worker activates, the versioned
// cache holds the shell + hero, the update/install banners stay hidden
// when they should, and an offline reload still reaches the menu.
// Usage: ELAH_CHROME=/path/to/chrome node tests/pwa_browser.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { createElahServer } = require('../server.js');

const OUT = process.env.ELAH_OUT || '/tmp/elah-pwa-browser';
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean);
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
  for (const bin of CHROME_CANDIDATES) {
    const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-pwa-chrome-'));
    const proc = spawn(bin, [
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
      proc.on('error', () => { clearTimeout(to); resolve(null); });
      proc.on('exit', () => { clearTimeout(to); resolve(null); });
    });
    if (wsUrl) return { proc, wsUrl, bin, userData };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error(`No usable Chromium. Tried ${CHROME_CANDIDATES.join(', ')}; set ELAH_CHROME.`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  // Public path: server serves the built QA-stripped dist-web by default,
  // so build it fresh (also proves the current SW precaches that bundle).
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build_web.js')], { stdio: 'inherit' });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-pwa-data-'));
  const app = createElahServer({
    config: { online: false, secret: '', secretOk: false, dataDir, allowedOrigins: [], trustProxy: false },
    log: { log() {}, error() {}, warn() {} },
  });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const chrome = await launchChrome();
  const report = { when: new Date().toISOString(), base, chrome: chrome.bin, evidence: 'fresh profile, real server CSP, online disabled', consoleErrors: [], exceptions: [], failedRequests: [] };
  let ws;
  try {
    ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m, p) => cdp.send(m, p, sessionId);
    cdp.on((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') report.consoleErrors.push(msg.params.args.map(a => a.value || a.description || '').join(' '));
      if (msg.method === 'Runtime.exceptionThrown') report.exceptions.push(msg.params.exceptionDetails.text || 'exception');
      if (msg.method === 'Network.loadingFailed' && !/ERR_ABORTED/.test(msg.params.errorText || '')) report.failedRequests.push(msg.params.errorText);
    });
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    const evaluate = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluate failed');
      return r.result.value;
    };
    const waitFor = async (expr, label, timeout = 60000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) { if (await evaluate(expr)) return; await sleep(500); }
      throw new Error('timeout waiting for ' + label);
    };

    await send('Page.navigate', { url: `${base}/index.html?q=low&nomusic` });
    await waitFor(`!!document.querySelector('#btn-play') && document.querySelector('#menu').classList.contains('show')`, 'menu');
    report.menuVisible = true;
    report.updateBannerHidden = await evaluate(`document.getElementById('update-banner').classList.contains('hidden')`);
    // Headless Chromium fires beforeinstallprompt when the PWA is
    // installable, so a shown install banner is positive evidence.
    report.installBannerShown = await evaluate(`!document.getElementById('pwa-banner').classList.contains('hidden')`);
    report.onlineHidden = await evaluate(`getComputedStyle(document.getElementById('btn-mp')).display === 'none'`);
    await waitFor(`navigator.serviceWorker && navigator.serviceWorker.controller !== null`, 'SW controller', 90000);
    report.sw = await evaluate(`(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const keys = await caches.keys();
      const cache = await caches.open(keys[0]);
      const reqs = (await cache.keys()).map(r => new URL(r.url).pathname);
      return { scope: reg && reg.scope, active: !!(reg && reg.active), cacheNames: keys,
        cachedCount: reqs.length, hasIndex: reqs.some(p => p.endsWith('/index.html')),
        hasGame: reqs.some(p => p.endsWith('/js/game.js')), hasHero: reqs.some(p => p.endsWith('/assets/hero2.glb')),
        hasManifest: reqs.some(p => p.endsWith('/manifest.webmanifest')) };
    })()`);
    report.manifest = await evaluate(`fetch('manifest.webmanifest').then(r => r.json()).then(m => ({ name: m.name, display: m.display, icons: m.icons.length, theme: m.theme_color }))`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'menu-online.png'), Buffer.from(shot.data, 'base64'));

    // Offline reload: the precached shell must reach the menu with no network.
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await send('Page.reload', { ignoreCache: false });
    await waitFor(`!!document.querySelector('#btn-play') && document.querySelector('#menu').classList.contains('show')`, 'offline menu', 90000);
    report.offlineMenuVisible = true;
    const shot2 = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'menu-offline.png'), Buffer.from(shot2.data, 'base64'));
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

    const ok = report.menuVisible && report.updateBannerHidden && report.onlineHidden && report.offlineMenuVisible
      && report.sw.active && report.sw.hasIndex && report.sw.hasGame && report.sw.hasHero && report.sw.hasManifest
      && report.consoleErrors.length === 0 && report.exceptions.length === 0;
    report.ok = ok;
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    if (!ok) process.exitCode = 1;
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.proc.kill('SIGKILL'); } catch {}
    await new Promise(r => app.server.close(r));
    fs.rmSync(chrome.userData, { recursive: true, force: true });
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
