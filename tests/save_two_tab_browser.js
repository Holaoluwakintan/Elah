// ELAH two-tab save evidence harness.
//
// Two Chromium targets in the SAME default browser context share one
// localStorage origin, so real `storage` events fire between them (the
// multiplayer harness isolates contexts and proves nothing here).
// Seeded localStorage is QA setup and labelled as such; every player
// action (settings, language, recovery restore/delete, reset) is a real
// mouse click on a verified-visible element. Direct localStorage writes
// simulate "the other tab saved" and are labelled synthetic. This is
// headless evidence, not human/device evidence.
//
// Usage: node tests/save_two_tab_browser.js   (ELAH_OUT=/tmp/dir optional)
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || '/tmp/elah-two-tab';
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'].filter(Boolean);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const assert = (cond, label) => { if (!cond) throw new Error('assert: ' + label); process.stdout.write('ok - ' + label + '\n'); };
const step = (label) => process.stdout.write('.. ' + label + '\n');

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function launchChrome() {
  const userData = fs.mkdtempSync('/tmp/elah-two-tab-chrome-');
  for (const bin of CHROME_CANDIDATES) {
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
      '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio',
      '--window-size=1280,800', '--remote-debugging-port=0', `--user-data-dir=${userData}`, 'about:blank'],
      { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise((resolve) => {
      let buf = ''; const to = setTimeout(() => resolve(null), 15000);
      proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } });
      proc.on('error', () => { clearTimeout(to); resolve(null); });
      proc.on('exit', () => { clearTimeout(to); resolve(null); });
    });
    if (wsUrl) return { proc, wsUrl, bin };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error('No usable Chromium found. Set ELAH_CHROME.');
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', (ev) => { const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result); }
      else if (msg.method) this.handlers.forEach(h => h(msg)); }); }
  send(method, params = {}, sessionId) { const id = ++this.id;
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 20000);
      this.pending.set(id, { resolve: (v) => { clearTimeout(to); resolve(v); }, reject: (e) => { clearTimeout(to); reject(e); } });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }); }
  on(fn) { this.handlers.push(fn); }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}/`;
  const chrome = await launchChrome();
  const errors = [];
  try {
    const ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    cdp.on((msg) => {
      if (msg.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text || '').slice(0, 300));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console: ' + msg.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    });
    async function makeTab(name) {
      // No createBrowserContext: same default context = shared storage.
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => cdp.send(m, p, sessionId);
      await S('Page.enable'); await S('Runtime.enable');
      await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
      const tab = { name, S,
        evaluate: async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
          if (r.exceptionDetails) throw new Error(name + ' evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; },
        waitFor: async (expr, label, timeoutMs = 30000) => { const t0 = Date.now();
          while (Date.now() - t0 < timeoutMs) { try { if (await tab.evaluate(expr)) return; } catch {} await sleep(300); }
          throw new Error(name + ' timeout: ' + label); },
        clickVisible: async (selector) => {
          await S('Page.bringToFront').catch(() => {});
          const rect = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) return null; el.scrollIntoView({ block: 'center' });
            const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
            return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, vis: cs.visibility, disp: cs.display }; })()`);
          assert(rect && rect.w > 0 && rect.h > 0 && rect.vis !== 'hidden' && rect.disp !== 'none', `${name} visible click target ${selector}`);
          await sleep(250);
          const r2 = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
          for (const type of ['mousePressed', 'mouseReleased'])
            await S('Input.dispatchMouseEvent', { type, x: r2.x, y: r2.y, button: 'left', clickCount: 1 });
          await sleep(350);
        },
        bringFront: async () => { await S('Page.bringToFront').catch(() => {}); },
        screenshot: async (file) => { const { data } = await S('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(OUT, file), Buffer.from(data, 'base64')); },
      };
      return tab;
    }
    const A = await makeTab('A'), B = await makeTab('B');
    const menuReady = `document.querySelector('#menu.show') && document.querySelector('#btn-settings')`;
    await A.S('Page.navigate', { url: base });
    await A.waitFor(menuReady, 'A menu');
    // QA seed: settings past first-run, current save, backup + quarantine kinds.
    await A.evaluate(`(() => {
      localStorage.setItem('elah-settings', JSON.stringify({ flashWarningSeen: true, setupDone: true, lang: 'en', q: 'low', auto: 'low' }));
      localStorage.setItem('elah-save-v2', JSON.stringify({ _v: 2, done: { 1: true, 4: true }, level: 6, coins: 222 }));
      localStorage.setItem('elah-save-v2-backup-before-import', JSON.stringify({ _v: 2, done: { 1: true, 4: true, 6: true }, level: 8, coins: 111 }));
      localStorage.setItem('elah-save-v2-quarantine', JSON.stringify({ _v: 3, done: { 1: true }, coins: 999 }));
      localStorage.setItem('elah-save-v2-quarantine-2', '{broken');
      localStorage.setItem('elah-save-v2-quarantine-3', JSON.stringify({ _v: 1, done: { 1: true }, coins: 7 }));
      return true; })()`);
    await A.S('Page.reload', {});
    await A.waitFor(menuReady, 'A menu after seed');
    await B.S('Page.navigate', { url: base });
    await B.waitFor(menuReady, 'B menu');
    assert(await B.evaluate(`document.getElementById('mcont').textContent.includes('Level 3')`), 'B menu Continue shows seeded level');

    step('1. Adoption');
    // 1. Adoption without reload (synthetic other-tab save write).
    await B.evaluate(`window.__tabMark = 1; true`);
    await A.evaluate(`localStorage.setItem('elah-save-v2', JSON.stringify({ _v: 2, done: { 1: true, 4: true, 6: true }, level: 8, coins: 333 })); true`);
    await B.waitFor(`document.getElementById('mcont').textContent.includes('Level 4')`, 'B adopts save');
    assert(await B.evaluate(`window.__tabMark === 1`), 'B adopted save without reload');

    step('2. Language');
    // 2. Language adoption + focus preservation in B's Settings.
    await B.clickVisible('#btn-settings');
    await B.waitFor(`document.querySelector('#settings.show')`, 'B settings');
    await B.clickVisible('#remap-summary');
    const remapAction = await B.evaluate(`(() => { const b = document.querySelector('#remap-grid button'); b.focus(); return document.activeElement === b ? b.dataset.remap : 'focus-failed'; })()`);
    assert(remapAction !== 'focus-failed', 'B remap control focused before cross-tab change');
    await A.clickVisible('#btn-settings');
    await A.waitFor(`document.querySelector('#settings.show')`, 'A settings');
    await A.clickVisible('#set-lang button[data-lang="yo"]');
    await B.waitFor(`document.documentElement.lang === 'yo'`, 'B adopts Yoruba draft');
    const focusNow = await B.evaluate(`document.activeElement ? (document.activeElement.id || document.activeElement.dataset.remap || document.activeElement.tagName) : 'none'`);
    assert(focusNow === remapAction,
      `B focused remap control keeps focus across cross-tab re-render (want ${remapAction}, got ${focusNow})`);
    await B.screenshot('two-tab-settings-yo.png');
    await A.clickVisible('#set-lang button[data-lang="en"]');
    await B.waitFor(`document.documentElement.lang === 'en'`, 'B adopts English back');

    step('3. Restore');
    // 3. Restore backup (111) over current (333), then undo by restoring again.
    const ensureRecovery = async (tab) => {
      await tab.waitFor(`!document.getElementById('save-recovery-box').hidden`, tab.name + ' recovery box shown');
      if (!(await tab.evaluate(`document.getElementById('save-recovery-box').open`)))
        await tab.clickVisible('#save-recovery-summary');
    };
    await ensureRecovery(A); await ensureRecovery(B);
    const listText = await A.evaluate(`document.getElementById('save-recovery-list').textContent`);
    assert(/newer game version/.test(listText) && /unreadable/.test(listText) && /older format/.test(listText),
      'recovery list classifies future/unreadable/salvageable');
    assert(!(await A.evaluate(`!!document.querySelector('[data-rec-key="elah-save-v2-quarantine"][data-rec-action="restore"]')`)),
      'future copy exposes no Restore');
    await A.screenshot('two-tab-recovery-en.png');
    await A.evaluate(`window.__tabMark = 1; true`);
    await A.clickVisible('[data-rec-key="elah-save-v2-backup-before-import"][data-rec-action="restore"]');
    await A.waitFor(`document.querySelector('#confirm-dialog.show')`, 'restore confirm');
    assert(await A.evaluate(`document.activeElement.id === 'confirm-cancel'`), 'restore confirm focuses safe Cancel');
    await A.clickVisible('#confirm-ok');
    await A.waitFor(`!window.__tabMark && ${menuReady}`, 'A reloads after restore', 45000);
    assert(await A.evaluate(`JSON.parse(localStorage.getItem('elah-save-v2')).coins === 111`), 'restored backup coins live');
    assert(await A.evaluate(`JSON.parse(localStorage.getItem('elah-save-v2-backup-before-import')).coins === 333`),
      'pre-restore progress kept as backup (undo copy)');
    await B.waitFor(`document.getElementById('mcont').textContent.includes('Level 4')`, 'B adopts restored save');
    // Undo: restore the backup again -> 333 returns.
    await A.clickVisible('#btn-settings');
    await A.waitFor(`document.querySelector('#settings.show')`, 'A settings again');
    await ensureRecovery(A);
    await A.evaluate(`window.__tabMark = 1; true`);
    await A.clickVisible('[data-rec-key="elah-save-v2-backup-before-import"][data-rec-action="restore"]');
    await A.waitFor(`document.querySelector('#confirm-dialog.show')`, 'undo confirm');
    await A.clickVisible('#confirm-ok');
    await A.waitFor(`!window.__tabMark && ${menuReady}`, 'A reloads after undo', 45000);
    assert(await A.evaluate(`JSON.parse(localStorage.getItem('elah-save-v2')).coins === 333`), 'undo restore swaps back');

    step('4. Delete');
    // 4. Delete future copy in A; B's open list updates live.
    await A.clickVisible('#btn-settings');
    await A.waitFor(`document.querySelector('#settings.show')`, 'A settings for delete');
    await ensureRecovery(A);
    await A.clickVisible('[data-rec-key="elah-save-v2-quarantine"][data-rec-action="delete"]');
    await A.waitFor(`document.querySelector('#confirm-dialog.show')`, 'delete confirm');
    await A.clickVisible('#confirm-ok');
    await B.waitFor(`!document.querySelector('[data-rec-key="elah-save-v2-quarantine"]')`, 'B list drops deleted copy live');
    assert(await B.evaluate(`localStorage.getItem('elah-save-v2-quarantine') === null`), 'future copy deleted');

    step('5. Corrupt');
    // 5. Corrupt then future save written by A forces B reload + recovery.
    await B.evaluate(`window.__tabMark = 1; true`);
    await A.evaluate(`localStorage.setItem('elah-save-v2', '{broken2'); true`);
    await B.bringFront();
    await B.waitFor(`!window.__tabMark && ${menuReady}`, 'B reloads on corrupt save', 45000);
    assert(await B.evaluate(`[1,2,3,4,5].some(i => localStorage.getItem('elah-save-v2-quarantine' + (i===1?'':'-'+i)) === '{broken2')`),
      'corrupt blob quarantined verbatim');
    await B.evaluate(`window.__tabMark = 1; true`);
    await A.evaluate(`localStorage.setItem('elah-save-v2', JSON.stringify({ _v: 3, done: { 1: true }, coins: 555 })); true`);
    await B.bringFront();
    await B.waitFor(`!window.__tabMark && ${menuReady}`, 'B reloads on future save', 45000);
    await B.clickVisible('#btn-settings');
    await B.waitFor(`document.querySelector('#settings.show')`, 'B settings future');
    await ensureRecovery(B);
    assert(await B.evaluate(`!document.getElementById('save-recovery-readonly').hidden`), 'future save shows read-only warning');
    assert(await B.evaluate(`JSON.parse(localStorage.getItem('elah-save-v2')).coins === 555`), 'future blob never rewritten as v2');

    step('6. Reset');
    // 6. Reset in A reloads B; B writing afterwards cannot resurrect progress.
    await A.evaluate(`localStorage.setItem('elah-save-v2', JSON.stringify({ _v: 2, done: { 1: true, 4: true }, level: 6, coins: 222 })); true`);
    await A.S('Page.reload', {}); await A.waitFor(menuReady, 'A menu pre-reset');
    await B.S('Page.reload', {}); await B.waitFor(menuReady, 'B menu pre-reset');
    await B.evaluate(`window.__tabMark = 1; true`);
    await A.clickVisible('#btn-reset');
    await A.waitFor(`document.querySelector('#confirm-dialog.show')`, 'reset confirm');
    await A.clickVisible('#confirm-ok');
    await B.bringFront();
    await B.waitFor(`!window.__tabMark && ${menuReady}`, 'B reloads on reset epoch', 45000);
    await A.waitFor(menuReady, 'A menu after reset', 45000);
    await B.clickVisible('#btn-settings');
    await B.waitFor(`document.querySelector('#settings.show')`, 'B settings post-reset');
    await B.clickVisible('#set-subs');
    await sleep(600);
    const after = await B.evaluate(`(() => { const s = JSON.parse(localStorage.getItem('elah-save-v2') || '{}');
      return { coins: s.coins || 0, done: Object.keys(s.done || {}).length }; })()`);
    assert(after.coins === 0 && after.done === 0, 'no progress resurrection after reset + B write');

    assert(errors.length === 0, 'zero console errors/exceptions: ' + errors.join(' | '));
    console.log(JSON.stringify({ ok: true, evidence: 'headless two-tab, seeded storage QA setup, visible clicks', out: OUT }));
  } finally {
    try { chrome.proc.kill('SIGKILL'); } catch {}
    server.close();
  }
}
main().catch((e) => { console.error(e.stack || e); process.exit(1); });
