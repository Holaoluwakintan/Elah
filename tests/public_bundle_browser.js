// Public-bundle browser smoke: the shipped artifact, not the source tree.
//
// Builds dist-web fresh (scripts/build_web.js, QA-stripped), serves it via
// the real server.js in its default public mode (no ELAH_DEV_SOURCE), then
// loads the exact QA-attack URL a player could paste:
//   /?bot&l=36&qaSpeed=4&botMenu&online=1
// Asserts: menu reached (no level jump into play), window.__elah is
// undefined, multiplayer stays hidden, strict locking holds on the level
// select (locked card = LOCKED + BACK only, no preview), and zero console
// errors / exceptions / failed requests.
//
// Usage: node tests/public_bundle_browser.js
//        ELAH_CHROME=/path/to/chrome ELAH_OUT=/tmp/elah-public node tests/public_bundle_browser.js
//        ELAH_SKIP_BUILD=1 node tests/public_bundle_browser.js  (reuse dist-web)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { createElahServer } = require('../server.js');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || '/tmp/elah-public-bundle';
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launchChrome() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-public-chrome-'));
  for (const bin of CHROME_CANDIDATES) {
    const proc = spawn(bin, [
      '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader',
      '--autoplay-policy=no-user-gesture-required', '--mute-audio',
      '--window-size=1280,800', '--remote-debugging-port=0',
      `--user-data-dir=${userData}`, 'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise(resolve => {
      let buf = '';
      const to = setTimeout(() => resolve(null), 15000);
      proc.stderr.on('data', d => {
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
    ws.addEventListener('message', ev => {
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
  if (!process.env.ELAH_SKIP_BUILD) {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build_web.js')], { stdio: 'inherit' });
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build_web.js'), '--check'], { stdio: 'inherit' });
  }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-public-data-'));
  // Default public mode: no devSource, no staticDir override -> dist-web.
  const app = createElahServer({
    config: { online: false, secret: '', secretOk: false, dataDir, allowedOrigins: [], trustProxy: false, devSource: false, staticDir: '' },
    log: { log() {}, error() {}, warn() {} },
  });
  if (!app.staticReady) throw new Error(`public bundle not verified at ${app.staticRoot} — run node scripts/build_web.js`);
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const chrome = await launchChrome();
  const report = { when: new Date().toISOString(), chrome: chrome.bin, base, staticRoot: app.staticRoot,
    url: '/?bot&l=36&qaSpeed=4&botMenu&online=1', checks: {}, consoleErrors: [], exceptions: [], failedRequests: [] };
  const failures = [];
  const check = (name, ok, detail) => { report.checks[name] = detail === undefined ? ok : { ok, detail }; if (!ok) failures.push(name); };
  let ws;
  try {
    ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => cdp.send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    cdp.on(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
        report.consoleErrors.push(msg.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 500));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        report.exceptions.push(String((d.exception && d.exception.description) || d.text || '').slice(0, 800));
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        report.consoleErrors.push(String(msg.params.entry.text).slice(0, 500));
      }
      if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
        report.failedRequests.push({ url: msg.params.response.url.replace(base, ''), status: msg.params.response.status });
      }
      if (msg.method === 'Network.loadingFailed' && !/ERR_ABORTED/.test(msg.params.errorText || '')) {
        report.failedRequests.push({ error: msg.params.errorText, type: msg.params.type });
      }
    });
    const evaluate = async expr => {
      const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
      return r.result.value;
    };
    const waitFor = async (expr, label, timeoutMs = 60000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        try { if (await evaluate(expr)) return; } catch {}
        await sleep(400);
      }
      throw new Error(`timeout waiting for ${label}`);
    };
    const clickVisible = async selector => {
      await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); return !!el; })()`);
      await sleep(600);
      const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (hit !== el && !el.contains(hit)) return { debug: [r.x, r.y, r.width, r.height, hit ? hit.tagName + '.' + hit.className : null] }; const cs = getComputedStyle(el); return (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0) ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
      if (!rect || rect.debug) throw new Error(`refusing to click non-visible ${selector} ${rect ? JSON.stringify(rect.debug) : ''}`);
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    };
    const screenshot = async name => {
      const { data } = await S('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64'));
    };

    // The QA-attack URL: every gate in it must be inert in the public bundle.
    await S('Page.navigate', { url: base + report.url });
    try {
      await waitFor(`document.getElementById('menu') && document.getElementById('menu').classList.contains('show')`, 'menu', 120000);
    } catch (e) {
      report.bootTimeout = await evaluate(`(() => ({ ready: document.readyState, menu: document.getElementById('menu') && document.getElementById('menu').className, elahType: typeof window.__elah, body: document.body.className }))()`).catch(() => null);
      await screenshot('public-menu-timeout.png').catch(() => {});
      throw e;
    }
    await sleep(2000); // let any (stripped) bot/online init attempt settle
    const boot = await evaluate(`(() => {
      const vis = id => { const el = document.getElementById(id); if (!el) return 'missing'; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && !el.classList.contains('hidden'); };
      return {
        menuShown: document.getElementById('menu').classList.contains('show'),
        titleShown: document.getElementById('title').classList.contains('show'),
        elahType: typeof window.__elah,
        playVisible: vis('btn-play'),
        multiplayerVisible: vis('btn-mp'),
        leaderboardVisible: vis('btn-leaderboard'),
      };
    })()`);
    report.boot = boot;
    check('menu reached, no ?bot&l=36 jump into play', boot.menuShown && !boot.titleShown, boot);
    check('window.__elah undefined', boot.elahType === 'undefined', boot.elahType);
    check('online hidden despite ?online=1', boot.multiplayerVisible === false && boot.leaderboardVisible === false, boot);
    await screenshot('public-menu.png');

    // First-run flash warning overlays the menu on a fresh profile (no bot
    // in the public bundle to skip it): assert + dismiss like a player.
    const flash = await evaluate(`(() => { const d = document.getElementById('confirm-dialog'); return { shown: !!(d && d.classList.contains('show')), title: document.getElementById('confirm-title')?.textContent }; })()`);
    check('first-run flash warning shown', flash.shown && /Flashing lights warning/.test(flash.title || ''), flash);
    await clickVisible('#confirm-cancel');
    await waitFor(`!document.getElementById('confirm-dialog').classList.contains('show')`, 'flash warning dismissed');
    await waitFor(`document.getElementById('settings').classList.contains('show') && !document.getElementById('setup-banner').hidden`, 'first-run setup');
    check('first-run setup shown after flash warning', true);
    await clickVisible('#set-done');
    await waitFor(`!document.getElementById('settings').classList.contains('show') && document.getElementById('menu').classList.contains('show')`, 'setup done');

    // Strict locking on a fresh save: locked level card explains + BACK only.
    await clickVisible('#btn-levels');
    await waitFor(`document.getElementById('title').classList.contains('show')`, 'level select');
    await clickVisible('.lvc[data-l="4"]'); // locked Level 2 card (run 4), as in browser_smoke
    await waitFor(`document.getElementById('card').classList.contains('show')`, 'locked card');
    const locked = await evaluate(`(() => ({
      who: document.getElementById('card-who').textContent,
      text: document.getElementById('card-text').textContent,
      btn: document.getElementById('card-btn').textContent,
      btn2Visible: document.getElementById('card-btn2').style.display !== 'none',
      elahType: typeof window.__elah,
    }))()`);
    report.lockedCard = locked;
    check('locked level: LOCKED + BACK only, no preview, no start',
      /LOCKED/.test(locked.who) && locked.btn === 'BACK' && !locked.btn2Visible && !/preview/i.test(locked.text), locked);
    await screenshot('public-locked-card.png');
    await clickVisible('#card-btn');
    await waitFor(`document.getElementById('title').classList.contains('show') && !document.getElementById('card').classList.contains('show')`, 'back to level select');
    check('BACK returns to level select (still not in play)', true);
    check('window.__elah still undefined after locking flow', locked.elahType === 'undefined', locked.elahType);
  } finally {
    check('zero console errors', report.consoleErrors.length === 0, report.consoleErrors);
    check('zero exceptions', report.exceptions.length === 0, report.exceptions);
    check('zero failed requests', report.failedRequests.length === 0, report.failedRequests);
    report.ok = failures.length === 0;
    fs.writeFileSync(path.join(OUT, 'public-bundle-report.json'), JSON.stringify(report, null, 2));
    try { if (ws) ws.close(); } catch {}
    try { chrome.proc.kill('SIGKILL'); } catch {}
    await app.shutdown().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(chrome.userData, { recursive: true, force: true });
  }
  console.log(JSON.stringify({ ok: report.ok, checks: report.checks, boot: report.boot, lockedCard: report.lockedCard }, null, 2));
  if (!report.ok) { console.error('✗ public bundle smoke FAILED:', failures.join(', ')); process.exit(1); }
  console.log(`✓ public bundle smoke passed (report: ${path.join(OUT, 'public-bundle-report.json')})`);
}

main().catch(e => { console.error('✗ public bundle smoke error:', e.message); try { console.error(fs.readFileSync(path.join(OUT, 'public-bundle-report.json'), 'utf8')); } catch {} process.exit(1); });
