// Character-reference evidence for delight review: David / Goliath /
// Deborah (translated) / Esther (translated) / versus.
// Headless Chromium + SwiftShader only: shape/material/costume judgement,
// never device FPS or photorealism evidence. Uses the dev QA hook; the
// public bundle strips that hook (scripts/strip_qa.js). ?nomerge=1 keeps
// rigid gear unmerged so the bald-scalp shot can hide only the helmet.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || path.join(ROOT, 'docs/david-goliath');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function launch() {
  const candidates = [process.env.ELAH_CHROME, path.join(process.env.HOME, '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean);
  for (const bin of candidates) {
    const dir = fs.mkdtempSync('/tmp/elah-dg-chrome-');
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--window-size=1280,800', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const ws = await new Promise(resolve => { let buf = ''; const to = setTimeout(() => resolve(null), 15000); proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } }); proc.on('error', () => { clearTimeout(to); resolve(null); }); proc.on('exit', () => { clearTimeout(to); resolve(null); }); });
    if (ws) return { proc, ws, bin };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error('No Chromium found; set ELAH_CHROME');
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elah-dg-data-'));
  const port = 19791 + Math.floor(Math.random() * 400);
  const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), ELAH_DATA_DIR: dataDir, ELAH_ONLINE: '0', ELAH_DEV_SOURCE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
    await S('Page.navigate', { url: `${base}/?q=high&nomerge=1` });
    await wait(`window.__elah && window.__elah.quality === 'high'`, 'game boot high quality');
    await sleep(2500);
    await ev(`(()=>{const st=document.createElement('style');st.textContent='#menu,#title,#hud,#touch,#pwa-banner,#pwa-update-banner,.install-banner{display:none!important}';document.head.appendChild(st);return true;})()`);
    const smile = `window._fs._fx=[0.04,-0.12,0.45,0.65,0.10,0.06];window._fs.update(0.05)`;
    const angry = `window._fs._fx=[0.22,1,0.55,-0.5,0.34,0.28];window._fs.update(0.05)`;
    const warm = `window._fs._fx=[0.03,-0.18,0.5,0.7,0.08,0.05];window._fs.update(0.05)`;
    const calm = `window._fs._fx=[0.01,-0.08,0.22,0.3,0.12,0.04];window._fs.update(0.05)`;
    // David full body, Valley light.
    await ev(`window._fsd=2.55;window._fsy=-0.52;window.__elah.faceshot('david');${smile}`);
    await sleep(900); await shot('david-full.png');
    // David face close-up.
    await ev(`window._fsd=0.82;window._fsy=-0.10;window.__elah.faceshot('david');${smile}`);
    await sleep(900); await shot('david-face.png');
    // Goliath face close-up as he appears in campaign (bronze helmet, 1 Sam 17:5).
    await ev(`window._fsd=0.62;window._fsy=-0.05;window.__elah.faceshot('goliath','goliath',2.25);${angry}`);
    await sleep(900); await shot('goliath-face.png');
    // Same actor, helmet hidden (dev capture only): bald scalp, beard, scars.
    report.hiddenHelmetMeshes = await ev(`(()=>{let n=0;window._fs.root.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.parent&&o.parent.name==='Head'&&!/^HAIR_/.test(o.name)){o.visible=false;n++;}});return n;})()`);
    await sleep(700); await shot('goliath-bald-beard.png');
    // Deborah, translated default: adult biblical prophetess/judge, curly
    // silhouette visible, warm woven layers; no felt/glasses/phone.
    await ev(`window._fsd=0.85;window._fsy=-0.08;window.__elah.faceshot('moses','deborah');${warm}`);
    await sleep(900); await shot('deborah-face.png');
    await ev(`window._fsd=2.45;window._fsy=-0.52;window.__elah.faceshot('moses','deborah');${warm}`);
    await sleep(900); await shot('deborah-full.png');
    // Esther, translated: sleek dark hair, low gold circlet, layered robe
    // volume, gold collar/jewellery/sceptre, calm authority; no modern fashion.
    await ev(`window._fsd=0.85;window._fsy=-0.08;window.__elah.faceshot('esther','esther');${calm}`);
    await sleep(900); await shot('esther-face.png');
    await ev(`window._fsd=2.45;window._fsy=-0.52;window.__elah.faceshot('esther','esther');${calm}`);
    await sleep(900); await shot('esther-full.png');
    // Versus at true in-game scales (David 0.94, Goliath 2.25), grounded.
    await ev(`window.__elah.versus()`);
    await sleep(1100); await shot('versus.png');
    report.versusGrounding = await ev(`window._vsGround`);
    report.goliathSpearWorldLen = await ev(`(()=>{const g=window._vs[1];g.weapon.geometry.computeBoundingBox();const b=g.weapon.geometry.boundingBox;return +((b.max.z-b.min.z)*g.scale).toFixed(2);})()`);
    report.quality = await ev(`window.__elah.quality`);
    report.ok = !report.consoleErrors.length && !report.exceptions.length && !report.failedRequests.length && report.hiddenHelmetMeshes > 0 && report.versusGrounding && report.versusGrounding.patchHeightRange < 0.35 && report.goliathSpearWorldLen < 4.3;
  } catch (e) { report.ok = false; report.error = e.message; }
  finally { fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); try { chrome && chrome.proc.kill('SIGKILL'); } catch {} try { server.kill('SIGKILL'); } catch {} process.exit(report.ok ? 0 : 1); }
})();
