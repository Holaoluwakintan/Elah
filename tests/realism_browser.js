// ELAH realism-preview browser evidence harness (Phase 6).
// Real Chromium via CDP, localhost server, cache disabled, SwiftShader.
// Measures per quality tier: network requests/encoded bytes, renderer
// calls/triangles/geometries/textures/programs, texture GPU estimate from
// live texture images, labels/navigation, console errors/exceptions/failed
// requests. SwiftShader FPS is NOT a device claim.
// Usage: ELAH_CHROME=/path/to/chrome node tests/realism_browser.js
//        ELAH_TIERS=low,med ELAH_OUT=/tmp/elah-realism node tests/realism_browser.js
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.ELAH_OUT || '/tmp/elah-realism-browser';
const TIERS = (process.env.ELAH_TIERS || 'low,med,high').split(',').map(s => s.trim()).filter(Boolean);
const SAMPLE_MS = +(process.env.ELAH_SAMPLE_MS || 3500);
const CHROME_CANDIDATES = [process.env.ELAH_CHROME, path.join(process.env.HOME || '', '.cache/elah-chrome/chrome-linux64/chrome'), '/opt/meta-chromium/chrome', 'chromium', 'google-chrome'].filter(Boolean);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.hdr': 'application/octet-stream' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html';
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}
async function launchChrome() {
  const userData = fs.mkdtempSync('/tmp/elah-realism-chrome-');
  for (const bin of CHROME_CANDIDATES) {
    if (bin.includes('/') && !fs.existsSync(bin)) continue;
    const proc = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--window-size=1280,720', '--remote-debugging-port=0', `--user-data-dir=${userData}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise(resolve => {
      let buf = ''; const to = setTimeout(() => resolve(null), 15000);
      proc.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } });
      proc.on('error', () => { clearTimeout(to); resolve(null); });
      proc.on('exit', () => { clearTimeout(to); resolve(null); });
    });
    if (wsUrl) return { proc, wsUrl, bin, userData };
    try { proc.kill('SIGKILL'); } catch {}
  }
  throw new Error(`No usable Chromium. Tried ${CHROME_CANDIDATES.join(', ')}; set ELAH_CHROME.`);
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.addEventListener('message', ev => { const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) { const p = this.pending.get(msg.id); this.pending.delete(msg.id); msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result); }
      else if (msg.method) this.handlers.forEach(h => h(msg)); }); }
  send(method, params = {}, sessionId) { const id = ++this.id; return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }); }
  on(fn) { this.handlers.push(fn); }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const chrome = await launchChrome();
  const report = { when: new Date().toISOString(), chrome: chrome.bin, base, note: 'Chromium SwiftShader software rendering; FPS/timings are not device claims. Cache disabled; encoded bytes are localhost response bytes (no gzip in harness server).', gate: null, tiers: {}, consoleErrors: [], exceptions: [], failedRequests: [] };
  let current = 'boot';
  const net = new Map();
  try {
    const ws = new WebSocket(chrome.wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => cdp.send(m, p, sessionId);
    await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Network.enable');
    await S('Network.setCacheDisabled', { cacheDisabled: true });
    await S('Network.setBypassServiceWorker', { bypass: true }).catch(() => {});
    await S('Emulation.setDeviceMetricsOverride', { width: +(process.env.ELAH_VIEW_W || 960), height: +(process.env.ELAH_VIEW_H || 540), deviceScaleFactor: +(process.env.ELAH_DSF || 1.5), mobile: false });
    await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    cdp.on(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) report.consoleErrors.push({ where: current, text: msg.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 500) });
      if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; report.exceptions.push({ where: current, text: String(d.exception?.description || d.text || '').slice(0, 800) }); }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') report.consoleErrors.push({ where: current, text: String(msg.params.entry.text).slice(0, 500) });
      if (msg.method === 'Network.requestWillBeSent') net.set(msg.params.requestId, { where: current, url: msg.params.request.url, type: msg.params.type, finished: false });
      if (msg.method === 'Network.responseReceived') { const r = net.get(msg.params.requestId) || { url: msg.params.response.url, type: msg.params.type }; Object.assign(r, { status: msg.params.response.status }); net.set(msg.params.requestId, r);
        if (msg.params.response.status >= 400) report.failedRequests.push({ where: current, url: msg.params.response.url, status: msg.params.response.status }); }
      if (msg.method === 'Network.loadingFinished') { const r = net.get(msg.params.requestId); if (r) { r.finished = true; r.encodedBytes = msg.params.encodedDataLength || 0; } }
      if (msg.method === 'Network.loadingFailed') report.failedRequests.push({ where: current, error: msg.params.errorText, type: msg.params.type, url: net.get(msg.params.requestId)?.url });
    });
    const evaluate = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
    const waitFor = async (expr, timeoutMs, label) => { const t0 = Date.now(); while (Date.now() - t0 < timeoutMs) { try { if (await evaluate(expr)) return Date.now() - t0; } catch {} await sleep(400); } throw new Error(`timeout waiting for ${label}`); };
    const navigate = async url => { await S('Page.navigate', { url }); await sleep(300); };
    const screenshot = async name => { const { data } = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(data, 'base64')); };
    const clickVisible = async selector => {
      const rect = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); const cs = getComputedStyle(el); const vis = r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && !el.hidden; return vis && (hit === el || el.contains(hit)) ? { x: r.x + r.width/2, y: r.y + r.height/2 } : { debug: { rect: [r.x,r.y,r.width,r.height], hit: hit ? hit.tagName + '#' + hit.id : null, hidden: el.hidden } }; })()`);
      if (!rect || rect.debug) throw new Error(`refusing to click non-visible ${selector} ${JSON.stringify(rect?.debug || null)}`);
      await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    };
    const snapshot = where => {
      const rows = [...net.values()].filter(r => r.where === where && r.finished);
      const byType = {};
      for (const r of rows) { const t = r.type || 'Other'; byType[t] = byType[t] || { requests: 0, encodedBytes: 0 }; byType[t].requests++; byType[t].encodedBytes += r.encodedBytes || 0; }
      return { requests: rows.length, encodedBytes: rows.reduce((n, r) => n + (r.encodedBytes || 0), 0), byType,
        largest: rows.slice().sort((a, b) => (b.encodedBytes || 0) - (a.encodedBytes || 0)).slice(0, 12).map(r => ({ url: r.url.replace(base, ''), type: r.type, status: r.status, encodedBytes: r.encodedBytes || 0 })),
        urls: rows.map(r => r.url.replace(base, '')) };
    };
    const sceneState = () => evaluate(`(() => {
      const rt = window.__rt; if (!rt) return null;
      const tex = new Map(); let objects = 0, meshes = 0, instanced = 0, instances = 0;
      const addTex = (t, kind) => { if (!t || tex.has(t.uuid)) return; const im = t.image || {}; const w = im.width || im.videoWidth || 0, h = im.height || im.videoHeight || 0;
        const bytesPerPixel = t.type === 1016 ? 8 : 4; // HalfFloatType=1016
        tex.set(t.uuid, { kind, w, h, bytes: Math.round(w * h * bytesPerPixel * (t.generateMipmaps === false ? 1 : 4/3)) }); };
      rt.scene.traverse(o => { objects++; if (o.isMesh) meshes++; if (o.isInstancedMesh) { instanced++; instances += o.count; }
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) for (const k of ['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap','aoMap']) addTex(m[k], k);
        if (o.isLight && o.shadow && o.shadow.map) addTex(o.shadow.map.texture, 'shadow'); });
      addTex(rt.scene.environment, 'environment');
      const texRows = [...tex.values()];
      let shadow = null; rt.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) shadow = { mapSize: o.shadow.mapSize.x, hasMap: !!o.shadow.map }; });
      return { phase: rt.G.phase, info: rt.info, fpsHist: rt.PERF.hist.slice(-5), canvas: [document.getElementById('c').width, document.getElementById('c').height],
        objects, meshes, instancedMeshes: instanced, instances, shadow,
        textureEstimate: { textures: texRows.length, bytes: texRows.reduce((n,t)=>n+t.bytes,0), largest: texRows.sort((a,b)=>b.bytes-a.bytes).slice(0,8) },
        labels: { title: document.title, loadText: document.getElementById('load').innerText.slice(0, 500), endText: document.getElementById('end').innerText.slice(0, 300),
          backLinks: [...document.querySelectorAll('a[href="index.html"]')].map(a => ({ text: a.textContent.trim(), visible: !!(a.offsetWidth || a.offsetHeight) })) } };
    })()`);

    // Gate / landing: no heavy preview assets should load before explicit start.
    current = 'gate';
    await navigate(`${base}/realism.html`);
    await sleep(2500);
    report.gate = { network: snapshot('gate'), state: await evaluate(`(() => ({ title: document.title, loadText: document.getElementById('load').innerText.slice(0,600), goVisible: !document.getElementById('go').hidden, startVisible: !!document.querySelector('#start-preview:not([hidden])'), backLinks: [...document.querySelectorAll('a[href="index.html"]')].map(a=>a.textContent.trim()) }))()`) };
    await screenshot('gate.png');

    for (const tier of TIERS) {
      current = `tier-${tier}`;
      const t0 = Date.now();
      await navigate(`${base}/realism.html?q=${tier}&mute&stats&start=1`);
      const readyMs = await waitFor(`!!window.__rt && window.__rt.ready && !document.getElementById('go').hidden`, 120000, `${tier} ready`);
      await sleep(800);
      const beforeBegin = { network: snapshot(current), state: await sceneState() };
      await clickVisible('#go');
      await sleep(SAMPLE_MS);
      // Skip intro visibly via keyboard if still cinematic, then sample play-ish frame.
      await S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(1500);
      const afterBegin = { network: snapshot(current), state: await sceneState() };
      if (!process.env.ELAH_NO_SHOTS) await screenshot(`realism-${tier}.png`);
      report.tiers[tier] = { readyMs, totalMs: Date.now() - t0, beforeBegin, afterBegin };
      console.log(`${tier}: ready ${readyMs}ms requests ${afterBegin.network.requests} bytes ${afterBegin.network.encodedBytes} calls ${afterBegin.state?.info?.calls} tris ${afterBegin.state?.info?.tris} texEst ${afterBegin.state?.textureEstimate?.bytes}`);
    }
    // Main-menu link label check.
    current = 'menu-link';
    await navigate(`${base}/?q=low&nomusic`);
    await waitFor(`!!window.__elah && document.getElementById('menu').classList.contains('show')`, 60000, 'menu');
    report.menuLink = await evaluate(`(() => { const a = document.querySelector('a[href="realism.html"]'); return a ? { text: a.textContent.trim(), visible: !!(a.offsetWidth || a.offsetHeight) } : null; })()`);
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    try { chrome.proc.kill('SIGKILL'); } catch {}
    server.close();
    try { fs.rmSync(chrome.userData, { recursive: true, force: true }); } catch {}
  }
  console.log(`report: ${path.join(OUT, 'report.json')}`);
  console.log(`errors ${report.consoleErrors.length} exceptions ${report.exceptions.length} failed ${report.failedRequests.length}`);
  if (report.consoleErrors.length || report.exceptions.length || report.failedRequests.length) process.exit(1);
}
main().catch(e => { console.error(e); process.exit(1); });
