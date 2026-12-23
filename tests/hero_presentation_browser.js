// Close-up hero/Valley presentation evidence for delight review.
// Headless Chromium + SwiftShader only: shape/material/costume judgement,
// never device FPS or photorealism evidence. Uses the dev QA hook; the
// public bundle strips that hook (scripts/strip_qa.js).
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || path.join(ROOT, 'docs/hero-presentation');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function launch() {
  const candidates = [process.env.ELAH_CHROME, path.join(process.env.HOME, '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean);
  for (const bin of candidates) {
    const dir = fs.mkdtempSync('/tmp/elah-hero-chrome-');
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--window-size=1280,800', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const ws = await new Promise(resolve => { let buf = ''; const to = setTimeout(() => resolve(null), 15000); proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } }); proc.on('error', () => { clearTimeout(to); resolve(null); }); proc.on('exit', () => { clearTimeout(to); resolve(null); }); });
    if (ws) return { proc, ws, bin };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error('No Chromium found; set ELAH_CHROME');
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-hero-data-'));
  const port = 19391 + Math.floor(Math.random() * 400);
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), ELAH_DATA_DIR: dataDir, ELAH_ONLINE: '0', ELAH_DEV_SOURCE: '1' /* window.__elah faceshot/lineup hooks are source-only */ }, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = `http://127.0.0.1:${port}`;
  const report = { when: new Date().toISOString(), renderer: 'Chromium SwiftShader (software); not device evidence', consoleErrors: [], exceptions: [], failedRequests: [], shots: [] };
  let chrome;
  try {
    for (let i = 0; i < 60; i++) { try { const r = await fetch(base + '/healthz'); if (r.ok) break; } catch {} await sleep(250); }
    chrome = await launch();
    const ws = new WebSocket(chrome.ws);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    let id = 0; const pending = new Map(), handlers = [];
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } else if (m.method) handlers.forEach(h => h(m)); });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    handlers.push(m => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) report.consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ')); if (m.method === 'Runtime.exceptionThrown') report.exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) report.failedRequests.push({ url: m.params.response.url, status: m.params.response.status }); });
    const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 800)); return r.result.value; };
    const wait = async (expr, label, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(expr)) return; } catch {} await sleep(300); } throw new Error('timeout ' + label); };
    const shot = async name => { const { data } = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64')); report.shots.push(name); };
    await S('Page.navigate', { url: `${base}/?q=high` });
    await wait(`window.__elah && window.__elah.quality === 'high'`, 'game boot high quality');
    await sleep(2500);
    await ev(`(()=>{const st=document.createElement('style');st.textContent='#menu,#title,#hud,#touch,#pwa-banner,#pwa-update-banner,.install-banner{display:none!important}';document.head.appendChild(st);return true;})()`);
    // David full body in Valley light (lineup close view on first actor).
    await ev(`window._fsd = 2.55; window._fsy = -0.52; window.__elah.faceshot('david')`);
    await sleep(900); await shot('david-valley-closeup.png');
    // David face close-up: sculpted GLB face/hair/beard, no primitive overlays.
    await ev(`window._fsd = 0.88; window._fsy = -0.03; window.__elah.faceshot('david')`);
    await sleep(900); await shot('david-face-closeup.png');
    // Hero variants on the same sculpted base: costume/skin/hair/accessory only.
    await ev(`window.__elah.lineup(['david','moses','joshua','benaiah','deborah','esther'])`);
    await sleep(900); await shot('hero-variants-lineup.png');
    // Valley environment wide: tents, trees, brook, hosts, banners.
    await ev(`(()=>{const e=window.__elah; e.G.cine=null; e.G.phase='title'; return true;})()`);
    await S('Page.navigate', { url: `${base}/?q=high` });
    await wait(`window.__elah && window.__elah.quality === 'high'`, 'reload for valley wide');
    await sleep(3000);
    await ev(`(()=>{const st=document.createElement('style');st.textContent='#menu,#title,#hud,#touch,#pwa-banner,#pwa-update-banner,.install-banner{display:none!important}';document.head.appendChild(st);return true;})()`);
    await sleep(500); await shot('valley-environment.png');
    report.quality = await ev(`window.__elah.quality`);
    report.ok = !report.consoleErrors.length && !report.exceptions.length && !report.failedRequests.length;
  } catch (e) { report.ok = false; report.error = e.message; }
  finally { fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); try { chrome && chrome.proc.kill('SIGKILL'); } catch {} try { server.kill('SIGKILL'); } catch {} process.exit(report.ok ? 0 : 1); }
})();
