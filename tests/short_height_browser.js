// Short-height landscape menu acceptance (P1-10): PLAY fully visible/hittable
// without scroll at 640x360, 740x360, 844x390, 915x412 in public bundle.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { createElahServer } = require('../server.js');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || '/tmp/elah-short-height';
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
  if (!process.env.ELAH_SKIP_BUILD) execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build_web.js')], { stdio: 'inherit' });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-short-data-'));
  const app = createElahServer({ config: { online: false, secret: '', secretOk: false, dataDir, allowedOrigins: [], trustProxy: false, devSource: false, staticDir: '' }, log: { log() {}, error() {}, warn() {} } });
  if (!app.staticReady) throw new Error('public bundle not verified');
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const chrome = await launchChrome();
  const errors = []; const results = [];
  let ws;
  try {
    ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => cdp.send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    cdp.on(msg => { if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') errors.push('exception');
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
      if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) errors.push('http ' + msg.params.response.status);
    });
    const evaluate = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0,400)); return r.result.value; };
    await S('Emulation.setDeviceMetricsOverride', { width: 640, height: 360, deviceScaleFactor: 1, mobile: true });
    await S('Page.navigate', { url: base + '/' });
    const t0 = Date.now();
    while (!(await evaluate(`document.getElementById('menu')?.classList.contains('show')`))) { if (Date.now()-t0 > 120000) throw new Error('menu timeout'); await sleep(400); }
    // First-run flash warning overlays the menu on a fresh profile: dismiss
    // it like a player (CONTINUE) before measuring PLAY hittability.
    await evaluate(`(() => { const d = document.getElementById('confirm-dialog'); if (d && d.classList.contains('show')) document.getElementById('confirm-cancel').click(); return true; })()`);
    await sleep(300);
    await evaluate(`(() => { if (document.getElementById('settings').classList.contains('show')) document.getElementById('set-done').click(); return true; })()`);
    await sleep(300);
    for (const [width, height] of [[640,360],[740,360],[844,390],[915,412]]) {
      await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      await sleep(700);
      const m = await evaluate(`(() => { const menu=document.getElementById('menu'); menu.scrollTop=0; const r=id=>{const e=document.getElementById(id); if(!e) return null; const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom,right:b.right};}; const play=r('btn-play'); const hit=play?document.elementFromPoint(play.x+play.w/2, play.y+play.h/2):null; return {inner:[innerWidth,innerHeight], play, playHit: !!(hit && (hit.id==='btn-play'||document.getElementById('btn-play').contains(hit))), menuScroll:[menu.scrollHeight, menu.clientHeight], fps:document.getElementById('fps-badge')?.textContent}; })()`);
      const shot = await S('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `menu-${width}x${height}.png`), Buffer.from(shot.data, 'base64'));
      const ok = m.play && m.play.y >= 0 && m.play.bottom <= height && m.play.x >= 0 && m.play.right <= width && m.playHit;
      results.push({ width, height, ok, ...m });
      if (!ok) throw new Error(`PLAY not fully visible/hittable at ${width}x${height}: ${JSON.stringify(m)}`);
    }
    if (errors.length) throw new Error('browser errors: ' + errors.join(' | '));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ ok: true, results, errors }, null, 2));
    console.log(JSON.stringify({ ok: true, results }, null, 2));
  } finally {
    try { if (ws) ws.close(); } catch {}
    try { chrome.proc.kill('SIGKILL'); } catch {}
    await app.shutdown().catch(() => {});
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(chrome.userData, { recursive: true, force: true });
  }
}
main().catch(e => { console.error(e); process.exit(1); });
