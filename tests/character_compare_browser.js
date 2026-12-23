// Dev-only character quality gate evidence: hero GLB vs procedural
// prototype close-ups (docs/CHARACTER-QUALITY-GATE.md). SwiftShader only.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = process.env.ELAH_OUT || path.join(ROOT, 'docs/character-quality');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function launch() { const candidates = [process.env.ELAH_CHROME, path.join(process.env.HOME, '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean); for (const bin of candidates) { const dir = fs.mkdtempSync('/tmp/elah-cc-chrome-'); const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--window-size=1280,800', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] }); const ws = await new Promise(resolve => { let buf = ''; const to = setTimeout(() => resolve(null), 15000); proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } }); proc.on('error', () => { clearTimeout(to); resolve(null); }); proc.on('exit', () => { clearTimeout(to); resolve(null); }); }); if (ws) return { proc, ws, bin }; try { proc.kill('SIGKILL'); } catch {} } throw new Error('No Chromium found; set ELAH_CHROME'); }
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-cc-data-'));
  const port = 18991 + Math.floor(Math.random() * 400);
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), ELAH_DATA_DIR: dataDir, ELAH_DEV_SOURCE: '1', ELAH_DEV_ARENA: '1', ELAH_ONLINE: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = `http://127.0.0.1:${port}`;
  const report = { when: new Date().toISOString(), consoleErrors: [], exceptions: [], failedRequests: [] };
  let chrome;
  try {
    for (let i = 0; i < 60; i++) { try { const r = await fetch(base + '/healthz'); if (r.ok) break; } catch {} await sleep(250); }
    // Locked without dev flag env is server-side; page also requires ?dev=1.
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
    const shot = async name => { const { data } = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64')); };
    await S('Page.navigate', { url: `${base}/character-compare.html` });
    await wait(`window.__characterCompare && window.__characterCompare.locked === true`, 'locked');
    report.lockedWithoutDev = true;
    await S('Page.navigate', { url: `${base}/character-compare.html?dev=1` });
    await wait(`window.__characterCompare && window.__characterCompare.ready`, 'compare ready');
    await sleep(1200); await shot('compare-full.png');
    await ev(`window.__characterCompare.setView('face')`); await sleep(700); await shot('compare-face.png');
    await ev(`window.__characterCompare.setView('hands')`); await sleep(700); await shot('compare-hands.png');
    report.stats = await ev(`window.__characterCompare.stats`);
    report.ok = !report.consoleErrors.length && !report.exceptions.length && !report.failedRequests.length;
  } catch (e) { report.ok = false; report.error = e.message; }
  finally { fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); try { chrome && chrome.proc.kill('SIGKILL'); } catch {} try { server.kill('SIGKILL'); } catch {} process.exit(report.ok ? 0 : 1); }
})();
